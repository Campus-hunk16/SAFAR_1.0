import { z } from 'zod';
import { isRealDate } from '../utils/dates.js';

export const EXPENSE_CATEGORIES = ['transportation', 'accommodation', 'food', 'activities', 'shopping', 'miscellaneous'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

/** INR with at most 2 decimals. Sent to PostgreSQL as a string so NUMERIC stays exact. */
const inr = (min: number, label = 'Amount') =>
  z.coerce
    .number({ error: `${label} must be a number` })
    .min(min, min > 0 ? `${label} must be more than ₹0` : `${label} cannot be negative`)
    .max(10_000_000, `${label} is too large`)
    .refine((n) => Number.isInteger(Number((n * 100).toFixed(6))), 'Use at most 2 decimal places')
    .transform((n) => n.toFixed(2));

export const allocationSchema = z.object(
  Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, inr(0, 'Allocation')])) as Record<ExpenseCategory, ReturnType<typeof inr>>,
);

const dateOnly = z.string().refine(isRealDate, 'Use a valid date (YYYY-MM-DD)');

export const createExpenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES, { error: 'Choose a category' }),
  amount: inr(0.01),
  description: z
    .string()
    .trim()
    .max(200)
    .transform((v) => v || null)
    .nullable()
    .optional(),
  expenseDate: dateOnly.optional(),
});

export const updateExpenseSchema = createExpenseSchema
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Nothing to update' });

export const expenseIdSchema = z.uuid('Invalid expense id');

export type AllocationInput = z.infer<typeof allocationSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
