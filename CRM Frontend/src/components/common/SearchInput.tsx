import { type KeyboardEvent, type Ref, useId, useRef } from 'react';
import { Loader2, Search, X } from 'lucide-react';

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  id?: string;
  className?: string;
  inputClassName?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md';
  isLoading?: boolean;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  ref?: Ref<HTMLInputElement>;
}

const SIZE_STYLES = {
  sm: {
    input: 'rounded-lg py-1.5 pr-8 pl-8 text-xs',
    searchIcon: 'left-2.5 h-3.5 w-3.5',
    clearBtn: 'right-2',
    clearIcon: 'h-3 w-3',
  },
  md: {
    input: 'rounded-xl py-2 pr-9 pl-9 text-sm',
    searchIcon: 'left-3 h-4 w-4',
    clearBtn: 'right-2.5',
    clearIcon: 'h-3.5 w-3.5',
  },
} as const;

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  label = 'Search records',
  id,
  className = '',
  inputClassName = '',
  autoFocus = false,
  disabled = false,
  size = 'md',
  isLoading = false,
  onKeyDown,
  ref,
}: SearchInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const localRef = useRef<HTMLInputElement>(null);
  const styles = SIZE_STYLES[size];

  const assignRef = (node: HTMLInputElement | null) => {
    localRef.current = node;
    if (typeof ref === 'function') {
      ref(node);
    } else if (ref && typeof ref === 'object') {
      (ref as { current: HTMLInputElement | null }).current = node;
    }
  };

  const handleClear = () => {
    onChange('');
    localRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event);
    if (!event.defaultPrevented && event.key === 'Escape' && value) {
      event.stopPropagation();
      handleClear();
    }
  };

  return (
    <div className={`relative ${className}`}>
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      {isLoading ? (
        <Loader2
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 animate-spin text-indigo-500 ${styles.searchIcon}`}
          aria-hidden="true"
        />
      ) : (
        <Search
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 ${styles.searchIcon}`}
          aria-hidden="true"
        />
      )}
      <input
        ref={assignRef}
        id={inputId}
        type="text"
        role="searchbox"
        value={value}
        autoFocus={autoFocus}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={`w-full border border-slate-300 bg-white text-slate-900 placeholder-slate-400 transition outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder-slate-500 ${styles.input} ${inputClassName}`}
      />
      {value && !disabled && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className={`absolute top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 ${styles.clearBtn}`}
        >
          <X className={styles.clearIcon} />
        </button>
      )}
    </div>
  );
}
