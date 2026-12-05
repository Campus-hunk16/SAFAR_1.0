import { useCallback, useEffect, useState } from 'react';
import { useDebouncedValue } from './useDebouncedValue';
import { getErrorMessage } from '../services/api';
import type { PageMeta } from '../types/destination';

type Fetcher<T> = (query: Record<string, string | number | undefined>) => Promise<{ items: T[]; meta: PageMeta & Record<string, unknown> }>;

/** Search + filters + pagination + reload for admin tables. */
export function useAdminList<T>(fetcher: Fetcher<T>, pageSize = 20) {
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim(), 300);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<T[] | null>(null);
  const [meta, setMeta] = useState<(PageMeta & Record<string, unknown>) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => setPage(1), [q, filters]);

  useEffect(() => {
    let active = true;
    setError(null);
    fetcher({ q: q || undefined, page, limit: pageSize, ...filters })
      .then((r) => {
        if (!active) return;
        setItems(r.items);
        setMeta(r.meta);
      })
      .catch((err) => active && setError(getErrorMessage(err)));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, page, filters, version, pageSize]);

  const setFilter = useCallback((key: string, value: string) => setFilters((f) => ({ ...f, [key]: value })), []);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  return { search, setSearch, filters, setFilter, page, setPage, items, meta, error, reload, setItems };
}
