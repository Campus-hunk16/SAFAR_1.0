import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  FileText,
  HeartPulse,
  Luggage,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Shirt,
  Smartphone,
  Sparkles,
  SprayCan,
  Trash2,
  Watch,
  X,
  type LucideIcon,
} from 'lucide-react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import Alert from '../ui/Alert';
import Spinner from '../ui/Spinner';
import { useToast } from '../../hooks/useToast';
import { getErrorMessage } from '../../services/api';
import {
  PACKING_CATEGORIES,
  addPackingItem,
  deletePackingItem,
  fetchPacking,
  generatePacking,
  updatePackingItem,
  type PackingCategory,
  type PackingItem,
} from '../../services/packingService';

const META: Record<PackingCategory, { label: string; icon: LucideIcon }> = {
  clothing: { label: 'Clothing', icon: Shirt },
  toiletries: { label: 'Toiletries', icon: SprayCan },
  documents: { label: 'Documents', icon: FileText },
  electronics: { label: 'Electronics', icon: Smartphone },
  health: { label: 'Medicines & essentials', icon: HeartPulse },
  accessories: { label: 'Travel accessories', icon: Watch },
  other: { label: 'Other', icon: Package },
};

const fieldCls =
  'h-10 rounded-xl border border-line bg-white px-3 text-sm focus:border-primary focus:ring-4 focus:ring-primary-100 focus:outline-none';

export default function PackingPanel({ tripId }: { tripId: string }) {
  const toast = useToast();
  const [items, setItems] = useState<PackingItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    fetchPacking(tripId)
      .then((l) => setItems(l.items))
      .catch((err) => setError(getErrorMessage(err)));
  }, [tripId]);
  useEffect(load, [load]);

  async function generate() {
    setGenerating(true);
    setGenError(null);
    try {
      const res = await generatePacking(tripId);
      setItems(res.items);
      toast.success(
        res.added
          ? `Added ${res.added} suggestion${res.added === 1 ? '' : 's'}${res.skippedDuplicates ? ` (skipped ${res.skippedDuplicates} you already had)` : ''}`
          : 'Your list already covers everything suggested',
      );
    } catch (err) {
      setGenError(getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  }

  /** Optimistic update with rollback if the server rejects it. */
  async function patch(item: PackingItem, change: Partial<PackingItem>) {
    setItems((list) => (list ?? []).map((i) => (i.id === item.id ? { ...i, ...change } : i)));
    try {
      const saved = await updatePackingItem(item.id, change);
      setItems((list) => (list ?? []).map((i) => (i.id === item.id ? saved : i)));
    } catch (err) {
      setItems((list) => (list ?? []).map((i) => (i.id === item.id ? item : i)));
      toast.error(getErrorMessage(err));
    }
  }

  async function remove(item: PackingItem) {
    setItems((list) => (list ?? []).filter((i) => i.id !== item.id));
    try {
      await deletePackingItem(item.id);
    } catch (err) {
      setItems((list) => [...(list ?? []), item]);
      toast.error(getErrorMessage(err));
    }
  }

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
  if (!items) return <Spinner label="Loading packing list" />;

  const packed = items.filter((i) => i.isPacked).length;
  const percent = items.length ? Math.round((packed / items.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold">{items.length ? `${packed} of ${items.length} packed` : 'Your packing list'}</h3>
            <div
              className="mt-2 h-2 max-w-md overflow-hidden rounded-full bg-primary-100"
              role="progressbar"
              aria-label="Packing progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
            >
              <div className={`h-full rounded-full transition-all ${percent === 100 ? 'bg-emerald-500' : 'bg-primary'}`} style={{ width: `${percent}%` }} />
            </div>
            {percent === 100 && items.length > 0 && <p className="mt-1.5 text-sm text-emerald-700">All packed — have a wonderful trip! ✨</p>}
          </div>
          <Button onClick={generate} loading={generating} variant={items.length ? 'secondary' : 'primary'}>
            <Sparkles className="h-4 w-4" aria-hidden /> {items.length ? 'Add AI suggestions' : 'Generate with AI'}
          </Button>
        </div>
        <p className="mt-3 text-xs text-muted">
          AI suggestions are based on your destination, dates, style and itinerary. They don’t use live weather — check the forecast before you go.
        </p>
        {genError && (
          <div className="mt-3">
            <Alert variant="error">{genError}</Alert>
          </div>
        )}
      </Card>

      <AddItemForm
        onAdd={async (item) => {
          const created = await addPackingItem(tripId, item);
          setItems((list) => [...(list ?? []), created]);
        }}
      />

      {items.length === 0 && !generating ? (
        <div className="flex flex-col items-center rounded-card border border-dashed border-primary-200 bg-white/60 px-6 py-10 text-center">
          <Luggage className="h-8 w-8 text-primary" aria-hidden />
          <p className="mt-3 font-semibold">Nothing on the list yet</p>
          <p className="mt-1 max-w-sm text-sm text-muted">Generate a tailored checklist with AI, or add your own items above.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {PACKING_CATEGORIES.map((cat) => {
            const group = items.filter((i) => i.category === cat);
            if (!group.length) return null;
            const { label, icon: Icon } = META[cat];
            return (
              <Card key={cat} padding="sm">
                <h4 className="flex items-center justify-between px-1 text-sm font-semibold">
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-primary" aria-hidden /> {label}
                  </span>
                  <span className="text-xs font-normal text-muted">
                    {group.filter((i) => i.isPacked).length}/{group.length}
                  </span>
                </h4>
                <ul className="mt-2 space-y-1">
                  {group.map((item) => (
                    <PackingRow key={item.id} item={item} onToggle={() => patch(item, { isPacked: !item.isPacked })} onSave={(c) => patch(item, c)} onDelete={() => remove(item)} />
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PackingRow({
  item,
  onToggle,
  onSave,
  onDelete,
}: {
  item: PackingItem;
  onToggle: () => void;
  onSave: (change: Partial<PackingItem>) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(String(item.quantity));

  if (editing) {
    return (
      <li className="flex items-center gap-2 rounded-lg bg-lavender p-1.5">
        <input aria-label="Item name" value={name} onChange={(e) => setName(e.target.value)} className={`${fieldCls} h-9 min-w-0 flex-1`} maxLength={150} />
        <input aria-label="Quantity" type="number" min={1} max={99} value={quantity} onChange={(e) => setQuantity(e.target.value)} className={`${fieldCls} h-9 w-16`} />
        <button
          type="button"
          aria-label="Save item"
          className="rounded-lg p-2 text-primary hover:bg-white"
          onClick={() => {
            const q = Number(quantity);
            if (!name.trim() || !Number.isInteger(q) || q < 1 || q > 99) return;
            onSave({ name: name.trim(), quantity: q });
            setEditing(false);
          }}
        >
          <Check className="h-4 w-4" aria-hidden />
        </button>
        <button type="button" aria-label="Cancel editing" className="rounded-lg p-2 text-muted hover:bg-white" onClick={() => setEditing(false)}>
          <X className="h-4 w-4" aria-hidden />
        </button>
      </li>
    );
  }

  return (
    <li className="group flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-lavender">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 py-1">
        <input type="checkbox" checked={item.isPacked} onChange={onToggle} className="h-4 w-4 shrink-0 rounded accent-[#4537BD]" />
        <span className={`truncate text-sm ${item.isPacked ? 'text-muted line-through' : ''}`}>
          {item.name}
          {item.quantity > 1 && <span className="ml-1 text-muted">×{item.quantity}</span>}
        </span>
        {item.source === 'ai' && (
          <span className="shrink-0 rounded bg-primary-50 px-1 text-[10px] font-medium text-primary" title="Suggested by AI">
            AI
          </span>
        )}
      </label>
      <button type="button" onClick={() => setEditing(true)} className="rounded-lg p-1.5 text-muted opacity-60 hover:bg-white hover:text-ink group-hover:opacity-100" aria-label={`Edit ${item.name}`}>
        <Pencil className="h-3.5 w-3.5" aria-hidden />
      </button>
      <button type="button" onClick={onDelete} className="rounded-lg p-1.5 text-muted opacity-60 hover:bg-white hover:text-red-600 group-hover:opacity-100" aria-label={`Remove ${item.name}`}>
        <Trash2 className="h-3.5 w-3.5" aria-hidden />
      </button>
    </li>
  );
}

function AddItemForm({ onAdd }: { onAdd: (item: { category: PackingCategory; name: string; quantity: number }) => Promise<void> }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<PackingCategory>('clothing');
  const [quantity, setQuantity] = useState('1');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const q = Number(quantity);
    if (!name.trim()) return setError('Give the item a name');
    if (!Number.isInteger(q) || q < 1 || q > 99) return setError('Quantity must be 1–99');
    setError(null);
    setSaving(true);
    try {
      await onAdd({ name: name.trim(), category, quantity: q });
      setName('');
      setQuantity('1');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card padding="sm">
      <form onSubmit={submit} noValidate className="flex flex-col gap-2 sm:flex-row" aria-label="Add a packing item">
        <input aria-label="Item to pack" value={name} onChange={(e) => setName(e.target.value)} placeholder="Add an item, e.g. Reusable water bottle" className={`${fieldCls} flex-1`} maxLength={150} />
        <div className="flex gap-2">
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value as PackingCategory)} className={`${fieldCls} flex-1 sm:w-44`}>
            {PACKING_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {META[c].label}
              </option>
            ))}
          </select>
          <input aria-label="Quantity" type="number" min={1} max={99} value={quantity} onChange={(e) => setQuantity(e.target.value)} className={`${fieldCls} w-16`} />
          <Button type="submit" loading={saving} className="h-10">
            <Plus className="h-4 w-4" aria-hidden /> Add
          </Button>
        </div>
      </form>
      {error && (
        <p role="alert" className="mt-2 px-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </Card>
  );
}
