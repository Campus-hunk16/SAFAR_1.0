import { db, withTransaction } from '../database/db.js';
import { AppError } from '../utils/AppError.js';
import { fromPaise, splitByPercent, toPaise } from '../utils/money.js';
import { assertOwnTrip } from './trip.service.js';
import {
  EXPENSE_CATEGORIES,
  type AllocationInput,
  type CreateExpenseInput,
  type ExpenseCategory,
  type UpdateExpenseInput,
} from '../validators/budget.validators.js';

/** Starting split for a solo trip when the traveller hasn't planned one yet. Transparent and editable. */
export const SUGGESTED_SPLIT: Record<ExpenseCategory, number> = {
  transportation: 20,
  accommodation: 35,
  food: 20,
  activities: 15,
  shopping: 5,
  miscellaneous: 5,
};

export interface Expense {
  id: string;
  category: ExpenseCategory;
  amount: string;
  description: string | null;
  expenseDate: string;
  createdAt: string;
}

const EXPENSE_COLUMNS = `e.id, e.category, e.amount, e.description, e.expense_date AS "expenseDate", e.created_at AS "createdAt"`;

/**
 * Planned vs actual for one trip. Sums come from PostgreSQL (NUMERIC);
 * differences are computed in integer paise — never with floats.
 */
export async function getBudget(userId: string, tripId: string) {
  const { totalBudget } = await assertOwnTrip(userId, tripId);
  const [allocationRes, spentRes] = await Promise.all([
    db().query(`SELECT ${EXPENSE_CATEGORIES.join(', ')} FROM budgets WHERE trip_id = $1`, [tripId]),
    db().query<{ category: ExpenseCategory; spent: string; count: number }>(
      `SELECT category, SUM(amount)::text AS spent, count(*)::int AS count FROM expenses WHERE trip_id = $1 GROUP BY category`,
      [tripId],
    ),
  ]);

  const totalPaise = toPaise(totalBudget);
  const suggestedPaise = splitByPercent(totalPaise, SUGGESTED_SPLIT);
  const saved = allocationRes.rows[0] as Record<ExpenseCategory, string> | undefined;
  const plannedPaise = Object.fromEntries(
    EXPENSE_CATEGORIES.map((c) => [c, saved ? toPaise(saved[c]) : suggestedPaise[c]]),
  ) as Record<ExpenseCategory, number>;
  const spentBy = new Map(spentRes.rows.map((r) => [r.category, { paise: toPaise(r.spent), count: r.count }]));

  const categories = EXPENSE_CATEGORIES.map((category) => {
    const planned = plannedPaise[category];
    const spent = spentBy.get(category)?.paise ?? 0;
    return {
      category,
      planned: fromPaise(planned),
      spent: fromPaise(spent),
      remaining: fromPaise(planned - spent),
      expenseCount: spentBy.get(category)?.count ?? 0,
      percentUsed: planned > 0 ? Math.round((spent / planned) * 100) : spent > 0 ? 100 : 0,
      overspent: spent > planned,
    };
  });

  const plannedTotal = EXPENSE_CATEGORIES.reduce((s, c) => s + plannedPaise[c], 0);
  const spentTotal = categories.reduce((s, c) => s + toPaise(c.spent), 0);

  return {
    totalBudget: fromPaise(totalPaise),
    hasAllocation: !!saved,
    suggestedSplit: SUGGESTED_SPLIT,
    categories,
    totals: {
      planned: fromPaise(plannedTotal),
      unallocated: fromPaise(totalPaise - plannedTotal),
      spent: fromPaise(spentTotal),
      remaining: fromPaise(totalPaise - spentTotal),
      percentUsed: totalPaise > 0 ? Math.round((spentTotal / totalPaise) * 100) : 0,
      overBudget: spentTotal > totalPaise,
    },
  };
}

/** Saves the planned split. The split may not exceed the trip's total budget. */
export async function updateAllocation(userId: string, tripId: string, input: AllocationInput) {
  const { totalBudget } = await assertOwnTrip(userId, tripId);
  const sum = EXPENSE_CATEGORIES.reduce((s, c) => s + toPaise(input[c]), 0);
  if (sum > toPaise(totalBudget)) {
    throw AppError.validation(`Your plan adds up to ₹${fromPaise(sum)}, more than the trip budget of ₹${totalBudget}`, {
      allocation: ['Reduce some categories or increase the trip budget'],
    });
  }
  await db().query(
    `INSERT INTO budgets (trip_id, ${EXPENSE_CATEGORIES.join(', ')})
     VALUES ($1, ${EXPENSE_CATEGORIES.map((_, i) => `$${i + 2}`).join(', ')})
     ON CONFLICT (trip_id) DO UPDATE SET ${EXPENSE_CATEGORIES.map((c) => `${c} = EXCLUDED.${c}`).join(', ')}`,
    [tripId, ...EXPENSE_CATEGORIES.map((c) => input[c])],
  );
  return getBudget(userId, tripId);
}

export async function listExpenses(userId: string, tripId: string, category?: ExpenseCategory) {
  await assertOwnTrip(userId, tripId);
  const params: unknown[] = [tripId];
  let filter = '';
  if (category) {
    params.push(category);
    filter = 'AND e.category = $2';
  }
  const { rows } = await db().query<Expense>(
    `SELECT ${EXPENSE_COLUMNS} FROM expenses e WHERE e.trip_id = $1 ${filter}
      ORDER BY e.expense_date DESC, e.created_at DESC`,
    params,
  );
  return rows;
}

export async function createExpense(userId: string, tripId: string, input: CreateExpenseInput) {
  await assertOwnTrip(userId, tripId);
  const { rows } = await db().query<Expense>(
    `INSERT INTO expenses AS e (trip_id, user_id, category, amount, description, expense_date)
     VALUES ($1, $2, $3, $4, $5, COALESCE($6::date, CURRENT_DATE))
     RETURNING ${EXPENSE_COLUMNS}`,
    [tripId, userId, input.category, input.amount, input.description ?? null, input.expenseDate ?? null],
  );
  return rows[0];
}

/** Loads an expense only if it belongs to one of the caller's trips (404 otherwise). */
async function ownExpense(userId: string, expenseId: string) {
  const { rows } = await db().query<{ trip_id: string }>(
    `SELECT e.trip_id FROM expenses e JOIN trips t ON t.id = e.trip_id
      WHERE e.id = $1 AND t.user_id = $2`,
    [expenseId, userId],
  );
  if (!rows[0]) throw AppError.notFound('Expense not found');
  return rows[0];
}

export async function updateExpense(userId: string, expenseId: string, input: UpdateExpenseInput) {
  await ownExpense(userId, expenseId);
  const map: Record<string, string> = { category: 'category', amount: 'amount', description: 'description', expenseDate: 'expense_date' };
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(map)) {
    const value = input[key as keyof UpdateExpenseInput];
    if (value !== undefined) {
      values.push(value);
      sets.push(`${column} = $${values.length + 1}`);
    }
  }
  const { rows } = await db().query<Expense>(
    `UPDATE expenses e SET ${sets.join(', ')} WHERE e.id = $1 RETURNING ${EXPENSE_COLUMNS}`,
    [expenseId, ...values],
  );
  return rows[0];
}

export async function deleteExpense(userId: string, expenseId: string) {
  await withTransaction(async (client) => {
    const { rowCount } = await client.query(
      `DELETE FROM expenses e USING trips t WHERE e.id = $1 AND t.id = e.trip_id AND t.user_id = $2`,
      [expenseId, userId],
    );
    if (!rowCount) throw AppError.notFound('Expense not found');
  });
}
