import { api, type ApiSuccess } from './api';

export const EXPENSE_CATEGORIES = ['transportation', 'accommodation', 'food', 'activities', 'shopping', 'miscellaneous'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface BudgetCategory {
  category: ExpenseCategory;
  planned: string;
  spent: string;
  remaining: string;
  expenseCount: number;
  percentUsed: number;
  overspent: boolean;
}

export interface BudgetSummary {
  totalBudget: string;
  hasAllocation: boolean;
  suggestedSplit: Record<ExpenseCategory, number>;
  categories: BudgetCategory[];
  totals: { planned: string; unallocated: string; spent: string; remaining: string; percentUsed: number; overBudget: boolean };
}

export interface Expense {
  id: string;
  category: ExpenseCategory;
  amount: string;
  description: string | null;
  expenseDate: string;
  createdAt: string;
}

export interface ExpenseInput {
  category: ExpenseCategory;
  amount: string;
  description?: string | null;
  expenseDate?: string;
}

export async function fetchBudget(tripId: string): Promise<BudgetSummary> {
  return (await api.get<ApiSuccess<BudgetSummary>>(`/trips/${tripId}/budget`)).data.data;
}

export async function saveAllocation(tripId: string, allocation: Record<ExpenseCategory, string>): Promise<BudgetSummary> {
  return (await api.put<ApiSuccess<BudgetSummary>>(`/trips/${tripId}/budget`, allocation)).data.data;
}

export async function fetchExpenses(tripId: string): Promise<Expense[]> {
  return (await api.get<ApiSuccess<Expense[]>>(`/trips/${tripId}/expenses`)).data.data;
}

export async function createExpense(tripId: string, input: ExpenseInput): Promise<Expense> {
  return (await api.post<ApiSuccess<Expense>>(`/trips/${tripId}/expenses`, input)).data.data;
}

export async function updateExpense(id: string, input: Partial<ExpenseInput>): Promise<Expense> {
  return (await api.put<ApiSuccess<Expense>>(`/expenses/${id}`, input)).data.data;
}

export async function deleteExpense(id: string): Promise<void> {
  await api.delete(`/expenses/${id}`);
}
