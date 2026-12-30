export interface ComboboxOption {
  value: string;
  label: string;
  meta?: string;
}

export interface SearchableComboboxProps {
  id?: string;
  label: string;
  options: ComboboxOption[];
  value: string;
  selectedOption?: ComboboxOption | null;
  searchValue: string;
  onSearchChange: (search: string) => void;
  onSelect: (value: string) => void;
  placeholder?: string;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  totalCount?: number;
  hasMore?: boolean;
  onLoadMore?: () => void;
  disabled?: boolean;
}

function nextComboboxIndex(key: string, active: number, length: number): number | null {
  if (length <= 0) return null;
  if (key === 'ArrowDown') return (active + 1) % length;
  if (key === 'ArrowUp') return (active - 1 + length) % length;
  if (key === 'Home') return 0;
  if (key === 'End') return length - 1;
  return null;
}

export function handleComboboxKeyEvent(
  e: { key: string; preventDefault: () => void },
  opts: {
    open: boolean;
    searchValue: string;
    activeIndex: number;
    length: number;
    setOpen: (v: boolean) => void;
    onSearchChange: (v: string) => void;
    setActiveIndex: (v: number) => void;
    onSelect: (index: number) => void;
  }
) {
  if (e.key === 'Escape') {
    e.preventDefault();
    if (opts.open) opts.setOpen(false);
    else if (opts.searchValue) opts.onSearchChange('');
  } else if (!opts.open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault();
    opts.setOpen(true);
  } else if (opts.open && e.key === 'Enter') {
    e.preventDefault();
    opts.onSelect(opts.activeIndex);
  } else if (opts.open) {
    const nextIdx = nextComboboxIndex(e.key, opts.activeIndex, opts.length);
    if (nextIdx !== null) {
      e.preventDefault();
      opts.setActiveIndex(nextIdx);
    }
  }
}
