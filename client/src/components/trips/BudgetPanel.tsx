import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BedDouble,
  Bus,
  CircleEllipsis,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  ShoppingBag,
  Ticket,
  Trash2,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import Alert from '../ui/Alert';
import Modal from '../ui/Modal';
import Input from '../ui/Input';
import Select from '../ui/Select';
import EmptyState from '../ui/EmptyState';
import Spinner from '../ui/Spinner';
import { useToast } from '../../hooks/useToast';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import {
  EXPENSE_CATEGORIES,
  createExpense,
  deleteExpense,
  fetchBudget,
  fetchExpenses,
  saveAllocation,
  updateExpense,
  type BudgetSummary,
  type Expense,
  type ExpenseCategory,
} from '../../services/budgetService';
import { formatDateOnly, formatINR, todayYmd } from '../../utils/format';

export const CATEGORY_META: Record<ExpenseCategory, { label: string; icon: LucideIcon }> = {
  transportation: { label: 'Transport', icon: Bus },
  accommodation: { label: 'Stay', icon: BedDouble },
  food: { label: 'Food', icon: Utensils },
  activities: { label: 'Activities', icon: Ticket },
  shopping: { label: 'Shopping', icon: ShoppingBag },
  miscellaneous: { label: 'Other', icon: CircleEllipsis },
};
const categoryOptions = EXPENSE_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_META[c].label }));

/** Paise maths for live totals in the form (avoids float drift). */
const paise = (v: string) => Math.round((Number(v) || 0) * 100);

export default function BudgetPanel({ tripId }: { tripId: string }) {
  const toast = useToast();
  const [budget, setBudget] = useState<BudgetSummary | null>(null);
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError(null);
    Promise.all([fetchBudget(tripId), fetchExpenses(tripId)])
      .then(([b, e]) => {
        setBudget(b);
        setExpenses(e);
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, [tripId]);
  useEffect(load, [load]);

  const refreshBudget = () => fetchBudget(tripId).then(setBudget);

  if (error) {
    return (
      <div className="space-y-3">
        <Alert variant="error">{error}</Alert>
        <Button variant="secondary" onClick={load}>
          <RefreshCw className="h-4 w-4" aria-hidden /> Try again
        </Button>
      </div>
    );
  }
  if (!budget || !expenses) return <Spinner label="Loading budget" />;

  const t = budget.totals;
  const remainingNum = Number(t.remaining);

  return (
    <div className="space-y-6">
      {/* Headline numbers */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Trip budget" value={formatINR(budget.totalBudget)} />
        <Stat label="Spent so far" value={formatINR(t.spent)} hint={`${t.percentUsed}% of budget`} />
        <Stat
          label={remainingNum < 0 ? 'Over budget by' : 'Remaining'}
          value={formatINR(Math.abs(remainingNum))}
          tone={remainingNum < 0 ? 'danger' : 'default'}
        />
        <Stat label="Planned" value={formatINR(t.planned)} hint={Number(t.unallocated) > 0 ? `${formatINR(t.unallocated)} not allocated` : budget.hasAllocation ? 'Your split' : 'Suggested split'} />
      </div>

      {t.overBudget && (
        <Alert variant="warning" title="You're over budget">
          Spending is {formatINR(Math.abs(remainingNum))} above your {formatINR(budget.totalBudget)} trip budget.
        </Alert>
      )}

      {/* Category breakdown: one hue for spend against a planned track; red is reserved for over-budget and always comes with an icon + text. */}
      <Card>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold">Where the money goes</h3>
            <p className="text-sm text-muted">
              Spent vs planned, per category{budget.hasAllocation ? '' : ' · using a suggested split until you set your own'}
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setPlanOpen(true)}>
            <Pencil className="h-4 w-4" aria-hidden /> {budget.hasAllocation ? 'Edit plan' : 'Set my plan'}
          </Button>
        </div>
        <ul className="space-y-4">
          {budget.categories.map((c) => {
            const { label, icon: Icon } = CATEGORY_META[c.category];
            const width = Math.min(100, c.percentUsed);
            return (
              <li key={c.category}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 font-medium">
                    <Icon className="h-4 w-4 text-muted" aria-hidden /> {label}
                  </span>
                  <span className="text-right">
                    <span className="font-semibold">{formatINR(c.spent)}</span>
                    <span className="text-muted"> of {formatINR(c.planned)}</span>
                  </span>
                </div>
                <div
                  className="mt-1.5 h-2 overflow-hidden rounded-full bg-primary-100"
                  role="meter"
                  aria-label={`${label}: ${formatINR(c.spent)} spent of ${formatINR(c.planned)} planned`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={width}
                  title={`${label}: ${formatINR(c.spent)} of ${formatINR(c.planned)} (${c.percentUsed}%) · ${c.expenseCount} expense${c.expenseCount === 1 ? '' : 's'}`}
                >
                  <div className={`h-full rounded-full transition-all ${c.overspent ? 'bg-red-500' : 'bg-primary'}`} style={{ width: `${width}%` }} />
                </div>
                {c.overspent && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-red-600">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Over by {formatINR(Math.abs(Number(c.remaining)))}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      <AddExpenseForm
        tripId={tripId}
        onAdded={(e) => {
          setExpenses((list) => [e, ...(list ?? [])].sort((a, b) => b.expenseDate.localeCompare(a.expenseDate)));
          void refreshBudget();
        }}
      />

      {/* History */}
      <Card>
        <h3 className="mb-3 font-semibold">Expense history</h3>
        {expenses.length === 0 ? (
          <EmptyState icon={ReceiptText} title="No expenses yet" description="Add what you spend as you go — SAFAR keeps the totals exact." />
        ) : (
          <ul className="divide-y divide-line">
            {expenses.map((e) => {
              const { label, icon: Icon } = CATEGORY_META[e.category];
              return (
                <li key={e.id} className="flex items-center gap-3 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary">
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{e.description || label}</p>
                    <p className="text-xs text-muted">
                      {label} · {formatDateOnly(e.expenseDate, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                  <span className="text-sm font-semibold">{formatINR(e.amount, true)}</span>
                  <button type="button" onClick={() => setEditing(e)} className="rounded-lg p-2 text-muted hover:bg-primary-50 hover:text-ink" aria-label={`Edit ${e.description || label} expense`}>
                    <Pencil className="h-4 w-4" aria-hidden />
                  </button>
                  <button type="button" onClick={() => setDeleting(e)} className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${e.description || label} expense`}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <PlanModal
        open={planOpen}
        budget={budget}
        onClose={() => setPlanOpen(false)}
        onSave={async (allocation) => {
          setBudget(await saveAllocation(tripId, allocation));
          setPlanOpen(false);
          toast.success('Budget plan saved');
        }}
      />

      {editing && (
        <EditExpenseModal
          expense={editing}
          onClose={() => setEditing(null)}
          onSaved={(updated) => {
            setExpenses((list) => (list ?? []).map((x) => (x.id === updated.id ? updated : x)).sort((a, b) => b.expenseDate.localeCompare(a.expenseDate)));
            setEditing(null);
            void refreshBudget();
            toast.success('Expense updated');
          }}
        />
      )}

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete this expense?"
        description={deleting ? `${deleting.description || CATEGORY_META[deleting.category].label} · ${formatINR(deleting.amount, true)}` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)} disabled={busy}>
              Keep it
            </Button>
            <Button
              className="bg-red-600 hover:bg-red-700"
              loading={busy}
              onClick={async () => {
                if (!deleting) return;
                setBusy(true);
                try {
                  await deleteExpense(deleting.id);
                  setExpenses((list) => (list ?? []).filter((x) => x.id !== deleting.id));
                  void refreshBudget();
                  toast.success('Expense deleted');
                } catch (err) {
                  toast.error(getErrorMessage(err));
                } finally {
                  setBusy(false);
                  setDeleting(null);
                }
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">This can't be undone.</p>
      </Modal>
    </div>
  );
}

function Stat({ label, value, hint, tone = 'default' }: { label: string; value: string; hint?: string; tone?: 'default' | 'danger' }) {
  return (
    <div className="rounded-card border border-line bg-white p-4 shadow-soft">
      <p className="flex items-center gap-1 text-xs text-muted">
        {tone === 'danger' && <AlertTriangle className="h-3.5 w-3.5 text-red-600" aria-hidden />}
        {label}
      </p>
      <p className={`mt-1 font-display text-xl font-bold ${tone === 'danger' ? 'text-red-600' : 'text-ink'}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

function AddExpenseForm({ tripId, onAdded }: { tripId: string; onAdded: (e: Expense) => void }) {
  const toast = useToast();
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayYmd());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(amount);
    if (!amount || !(n > 0)) return setErrors({ amount: 'Enter an amount above ₹0' });
    if (!/^\d+(\.\d{1,2})?$/.test(amount.trim())) return setErrors({ amount: 'Use numbers only, at most 2 decimals' });
    setErrors({});
    setSaving(true);
    try {
      const created = await createExpense(tripId, { category, amount: amount.trim(), description: description.trim() || null, expenseDate: date || undefined });
      onAdded(created);
      setAmount('');
      setDescription('');
      toast.success(`${formatINR(created.amount, true)} added to ${CATEGORY_META[category].label}`);
    } catch (err) {
      const fe = getFieldErrors(err);
      if (Object.keys(fe).length) setErrors(fe);
      else toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <h3 className="mb-3 font-semibold">Add an expense</h3>
      <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[10rem_9rem_1fr_10rem_auto] lg:items-end">
        <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} options={categoryOptions} />
        <Input label="Amount (₹)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={errors.amount} placeholder="250" required />
        <Input label="What for?" value={description} onChange={(e) => setDescription(e.target.value)} error={errors.description} placeholder="e.g. Lakeside thali" maxLength={200} />
        <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} error={errors.expenseDate} />
        <Button type="submit" loading={saving} className="h-11">
          <Plus className="h-4 w-4" aria-hidden /> Add
        </Button>
      </form>
    </Card>
  );
}

function PlanModal({
  open,
  budget,
  onClose,
  onSave,
}: {
  open: boolean;
  budget: BudgetSummary;
  onClose: () => void;
  onSave: (allocation: Record<ExpenseCategory, string>) => Promise<void>;
}) {
  const fromBudget = () => Object.fromEntries(budget.categories.map((c) => [c.category, String(Number(c.planned))])) as Record<ExpenseCategory, string>;
  const [values, setValues] = useState<Record<ExpenseCategory, string>>(fromBudget);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setValues(fromBudget());
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const totalPaise = paise(budget.totalBudget);
  const sumPaise = EXPENSE_CATEGORIES.reduce((s, c) => s + paise(values[c]), 0);
  const over = sumPaise > totalPaise;

  function useSuggested() {
    let used = 0;
    const next = {} as Record<ExpenseCategory, string>;
    EXPENSE_CATEGORIES.forEach((c, i) => {
      const p = i === EXPENSE_CATEGORIES.length - 1 ? totalPaise - used : Math.floor((totalPaise * budget.suggestedSplit[c]) / 100);
      used += p;
      next[c] = (p / 100).toFixed(2);
    });
    setValues(next);
  }

  async function save() {
    if (EXPENSE_CATEGORIES.some((c) => values[c] !== '' && !/^\d+(\.\d{1,2})?$/.test(values[c].trim()))) {
      return setError('Use positive numbers with at most 2 decimals.');
    }
    if (over) return setError('Your plan is more than the trip budget.');
    setSaving(true);
    setError(null);
    try {
      await onSave(Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, values[c].trim() || '0'])) as Record<ExpenseCategory, string>);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Plan your budget"
      description={`Split your ${formatINR(budget.totalBudget)} across categories.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={over}>
            Save plan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert variant="error">{error}</Alert>}
        <div className="grid grid-cols-2 gap-3">
          {EXPENSE_CATEGORIES.map((c) => (
            <Input
              key={c}
              label={CATEGORY_META[c].label}
              inputMode="decimal"
              value={values[c]}
              onChange={(e) => setValues((v) => ({ ...v, [c]: e.target.value }))}
              icon={CATEGORY_META[c].icon}
            />
          ))}
        </div>
        <div className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm ${over ? 'bg-red-50 text-red-700' : 'bg-lavender'}`}>
          <span className="flex items-center gap-1">
            {over && <AlertTriangle className="h-4 w-4" aria-hidden />}
            Planned {formatINR(sumPaise / 100, true)} of {formatINR(budget.totalBudget, true)}
          </span>
          <span>{over ? `Over by ${formatINR((sumPaise - totalPaise) / 100, true)}` : `${formatINR((totalPaise - sumPaise) / 100, true)} left`}</span>
        </div>
        <button type="button" onClick={useSuggested} className="text-sm font-medium text-primary hover:underline">
          Use the suggested split (Stay 35% · Transport 20% · Food 20% · Activities 15% · Shopping 5% · Other 5%)
        </button>
      </div>
    </Modal>
  );
}

function EditExpenseModal({ expense, onClose, onSaved }: { expense: Expense; onClose: () => void; onSaved: (e: Expense) => void }) {
  const [category, setCategory] = useState<ExpenseCategory>(expense.category);
  const [amount, setAmount] = useState(String(Number(expense.amount)));
  const [description, setDescription] = useState(expense.description ?? '');
  const [date, setDate] = useState(expense.expenseDate);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!(Number(amount) > 0) || !/^\d+(\.\d{1,2})?$/.test(amount.trim())) return setError('Enter an amount above ₹0 with at most 2 decimals.');
    setSaving(true);
    setError(null);
    try {
      onSaved(await updateExpense(expense.id, { category, amount: amount.trim(), description: description.trim() || null, expenseDate: date }));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit expense"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <Alert variant="error">{error}</Alert>}
        <div className="grid grid-cols-2 gap-3">
          <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} options={categoryOptions} />
          <Input label="Amount (₹)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <Input label="What for?" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} />
        <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
    </Modal>
  );
}
