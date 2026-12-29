import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { SearchInput } from './SearchInput.tsx';

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
  colorDot?: string;
}

export interface DropdownProps<T extends string = string> {
  options: readonly DropdownOption<T>[];
  value: T;
  onChange: (value: T) => void;
  placeholder?: string;
  id?: string;
  name?: string;
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  size?: 'sm' | 'md';
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  minMenuWidth?: number;
  maxVisibleOptions?: number;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  placement?: 'auto' | 'bottom' | 'top';
  align?: 'left' | 'right';
  fullWidth?: boolean;
  prefixIcon?: ReactNode;
  onBlur?: () => void;
}

const SINGLE_LINE_ROW_PX = 36;
const DESCRIPTION_ROW_PX = 50;
const LIST_PADDING_PX = 8;
const VIEWPORT_GAP_PX = 8;
const MENU_OFFSET_PX = 6;
const SEARCH_AREA_PX = 48;
const FOOTER_AREA_PX = 28;

export function Dropdown<T extends string = string>({
  options,
  value,
  onChange,
  placeholder = 'Select an option',
  id,
  name,
  label,
  ariaLabel,
  disabled = false,
  required = false,
  error,
  size = 'md',
  className = '',
  buttonClassName = '',
  menuClassName = '',
  minMenuWidth = 0,
  maxVisibleOptions = 5,
  searchable = false,
  searchPlaceholder = 'Search options...',
  emptyMessage = 'No matching options',
  placement = 'auto',
  align = 'left',
  fullWidth = true,
  prefixIcon,
  onBlur,
}: DropdownProps<T>) {
  const generatedId = useId();
  const triggerId = id ?? generatedId;
  const listboxId = `${triggerId}-listbox`;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({
    position: 'fixed',
    visibility: 'hidden',
  });

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    if (!searchable || !searchQuery.trim()) return options;
    const q = searchQuery.trim().toLowerCase();
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.description && opt.description.toLowerCase().includes(q)),
    );
  }, [options, searchable, searchQuery]);

  const hasDescriptions = useMemo(
    () => filteredOptions.some((opt) => Boolean(opt.description)),
    [filteredOptions],
  );

  const rowHeightPx = hasDescriptions ? DESCRIPTION_ROW_PX : SINGLE_LINE_ROW_PX;
  const listMaxHeightPx =
    maxVisibleOptions * rowHeightPx + LIST_PADDING_PX;

  const findNextEnabledIndex = useCallback(
    (startIndex: number, direction: 1 | -1): number => {
      if (filteredOptions.length === 0) return -1;
      let idx = startIndex;
      for (let i = 0; i < filteredOptions.length; i++) {
        idx = (idx + direction + filteredOptions.length) % filteredOptions.length;
        if (!filteredOptions[idx].disabled) return idx;
      }
      return -1;
    },
    [filteredOptions],
  );

  const findEdgeEnabledIndex = useCallback(
    (edge: 'start' | 'end'): number => {
      if (edge === 'start') {
        return filteredOptions.findIndex((opt) => !opt.disabled);
      }
      for (let i = filteredOptions.length - 1; i >= 0; i--) {
        if (!filteredOptions[i].disabled) return i;
      }
      return -1;
    },
    [filteredOptions],
  );

  const closeMenu = useCallback(
    (restoreFocus = false) => {
      setIsOpen(false);
      setSearchQuery('');
      setHighlightedIndex(-1);
      if (restoreFocus) {
        triggerRef.current?.focus();
      }
      onBlur?.();
    },
    [onBlur],
  );

  const openMenu = useCallback(() => {
    if (disabled) return;
    setSearchQuery('');
    const selectedIdx = options.findIndex(
      (opt) => opt.value === value && !opt.disabled,
    );
    const fallbackIdx = options.findIndex((opt) => !opt.disabled);
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : fallbackIdx);
    setIsOpen(true);
  }, [disabled, options, value]);

  const handleSelect = useCallback(
    (option: DropdownOption<T>) => {
      if (option.disabled) return;
      onChange(option.value);
      closeMenu(true);
    },
    [closeMenu, onChange],
  );

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;

    const visibleRows = Math.min(
      Math.max(filteredOptions.length, 1),
      maxVisibleOptions,
    );
    const estimatedListHeight = visibleRows * rowHeightPx + LIST_PADDING_PX;
    const estimatedTotalHeight =
      estimatedListHeight +
      (searchable ? SEARCH_AREA_PX : 0) +
      (filteredOptions.length > maxVisibleOptions ? FOOTER_AREA_PX : 0);

    const spaceBelow = viewportHeight - rect.bottom - VIEWPORT_GAP_PX;
    const spaceAbove = rect.top - VIEWPORT_GAP_PX;

    let openUpward = false;
    if (placement === 'top') {
      openUpward = true;
    } else if (placement === 'auto') {
      openUpward = spaceBelow < estimatedTotalHeight && spaceAbove > spaceBelow;
    }

    const desiredWidth = Math.max(rect.width, minMenuWidth);
    const width = Math.min(desiredWidth, viewportWidth - VIEWPORT_GAP_PX * 2);

    let left = align === 'right' ? rect.right - width : rect.left;
    if (left + width > viewportWidth - VIEWPORT_GAP_PX) {
      left = Math.max(VIEWPORT_GAP_PX, viewportWidth - VIEWPORT_GAP_PX - width);
    }
    if (left < VIEWPORT_GAP_PX) {
      left = VIEWPORT_GAP_PX;
    }

    if (openUpward) {
      setMenuStyle({
        position: 'fixed',
        bottom: Math.max(VIEWPORT_GAP_PX, viewportHeight - rect.top + MENU_OFFSET_PX),
        left,
        width,
        zIndex: 70,
        visibility: 'visible',
      });
    } else {
      setMenuStyle({
        position: 'fixed',
        top: Math.max(VIEWPORT_GAP_PX, rect.bottom + MENU_OFFSET_PX),
        left,
        width,
        zIndex: 70,
        visibility: 'visible',
      });
    }
  }, [
    align,
    filteredOptions.length,
    maxVisibleOptions,
    minMenuWidth,
    placement,
    rowHeightPx,
    searchable,
  ]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu(false);
    };

    const handleViewportChange = (event: Event) => {
      if (
        event.type === 'scroll' &&
        menuRef.current &&
        event.target instanceof Node &&
        menuRef.current.contains(event.target)
      ) {
        return;
      }
      updatePosition();
    };

    const handleKeyDownWindow = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (
          searchable &&
          searchQuery &&
          event.target === searchInputRef.current
        ) {
          setSearchQuery('');
          setHighlightedIndex(options.findIndex((opt) => !opt.disabled));
          return;
        }
        closeMenu(true);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('keydown', handleKeyDownWindow, true);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('keydown', handleKeyDownWindow, true);
    };
  }, [closeMenu, isOpen, options, searchQuery, searchable, updatePosition]);

  useEffect(() => {
    if (!isOpen || highlightedIndex < 0 || !listRef.current) return;
    const item = listRef.current.querySelector<HTMLLIElement>(
      `[data-option-index="${highlightedIndex}"]`,
    );
    item?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex, isOpen]);

  useEffect(() => {
    if (!isOpen || !searchable) return;
    const frameId = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frameId);
  }, [isOpen, searchable]);

  const handleNavigationKey = (
    event: KeyboardEvent<HTMLButtonElement | HTMLInputElement>,
    allowSpaceToggle: boolean,
  ) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        openMenu();
      } else {
        setHighlightedIndex((prev) => findNextEnabledIndex(prev, 1));
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        openMenu();
      } else {
        setHighlightedIndex((prev) => findNextEnabledIndex(prev, -1));
      }
    } else if (event.key === 'Home' && isOpen) {
      event.preventDefault();
      setHighlightedIndex(findEdgeEnabledIndex('start'));
    } else if (event.key === 'End' && isOpen) {
      event.preventDefault();
      setHighlightedIndex(findEdgeEnabledIndex('end'));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!isOpen) {
        openMenu();
      } else if (
        highlightedIndex >= 0 &&
        filteredOptions[highlightedIndex] &&
        !filteredOptions[highlightedIndex].disabled
      ) {
        handleSelect(filteredOptions[highlightedIndex]);
      }
    } else if (event.key === ' ' && allowSpaceToggle) {
      event.preventDefault();
      if (!isOpen) {
        openMenu();
      } else if (
        highlightedIndex >= 0 &&
        filteredOptions[highlightedIndex] &&
        !filteredOptions[highlightedIndex].disabled
      ) {
        handleSelect(filteredOptions[highlightedIndex]);
      }
    } else if (event.key === 'Tab' && isOpen) {
      closeMenu(false);
    }
  };

  const triggerSizeClass =
    size === 'sm'
      ? 'rounded-lg px-2.5 py-1.5 text-xs gap-1.5'
      : 'rounded-xl px-3.5 py-2 text-sm gap-2';

  const errorBorderClass = error
    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20 dark:border-rose-500'
    : 'border-slate-300 hover:border-slate-400 focus:border-indigo-500 focus:ring-indigo-500/20 dark:border-slate-700 dark:hover:border-slate-600';

  const activeDescendant =
    isOpen && highlightedIndex >= 0
      ? `${listboxId}-opt-${highlightedIndex}`
      : undefined;

  const hasScroll = filteredOptions.length > maxVisibleOptions;

  return (
    <div className={`${fullWidth ? 'w-full' : 'inline-block'} ${className}`}>
      {label && (
        <label
          htmlFor={triggerId}
          className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
        >
          {label}
          {required && <span className="ml-0.5 text-rose-500">*</span>}
        </label>
      )}

      <button
        ref={triggerRef}
        id={triggerId}
        name={name}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-required={required || undefined}
        aria-invalid={Boolean(error) || undefined}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-activedescendant={activeDescendant}
        onClick={() => (isOpen ? closeMenu(false) : openMenu())}
        onKeyDown={(e) => handleNavigationKey(e, true)}
        className={`flex items-center justify-between border bg-white text-slate-900 transition outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-950 dark:text-slate-100 ${
          fullWidth ? 'w-full' : ''
        } ${triggerSizeClass} ${errorBorderClass} ${
          isOpen
            ? 'border-indigo-500 ring-2 ring-indigo-500/20 dark:border-indigo-500'
            : ''
        } ${buttonClassName}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 text-left">
          {prefixIcon && (
            <span className="shrink-0 text-slate-400 dark:text-slate-500">
              {prefixIcon}
            </span>
          )}
          {selectedOption?.colorDot && (
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10"
              style={{ backgroundColor: selectedOption.colorDot }}
              aria-hidden="true"
            />
          )}
          <span
            className={`truncate ${
              selectedOption
                ? 'text-slate-900 dark:text-slate-100'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`shrink-0 text-slate-400 transition-transform duration-150 dark:text-slate-500 ${
            size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'
          } ${isOpen ? 'rotate-180 text-indigo-500 dark:text-indigo-400' : ''}`}
          aria-hidden="true"
        />
      </button>

      {error && (
        <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{error}</p>
      )}

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            style={menuStyle}
            className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40 ${menuClassName}`}
          >
            {searchable && (
              <div className="border-b border-slate-100 p-2 dark:border-slate-800">
                <SearchInput
                  ref={searchInputRef}
                  size="sm"
                  value={searchQuery}
                  onChange={(nextQuery) => {
                    setSearchQuery(nextQuery);
                    const q = nextQuery.trim().toLowerCase();
                    const firstMatch = q
                      ? options.findIndex(
                          (opt) =>
                            !opt.disabled &&
                            (opt.label.toLowerCase().includes(q) ||
                              Boolean(
                                opt.description?.toLowerCase().includes(q),
                              )),
                        )
                      : options.findIndex((opt) => !opt.disabled);
                    setHighlightedIndex(firstMatch);
                  }}
                  placeholder={searchPlaceholder}
                  label={searchPlaceholder}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      if (searchQuery) {
                        return;
                      }
                      e.preventDefault();
                      closeMenu(true);
                      return;
                    }
                    handleNavigationKey(e, false);
                  }}
                />
              </div>
            )}

            <ul
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel ?? label ?? placeholder}
              style={{ maxHeight: `${listMaxHeightPx}px` }}
              className="overflow-y-auto overscroll-contain p-1 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300 dark:[&::-webkit-scrollbar-thumb]:bg-slate-700 [&::-webkit-scrollbar-track]:bg-transparent"
            >
              {filteredOptions.length === 0 ? (
                <li className="px-3 py-2.5 text-center text-xs text-slate-500 dark:text-slate-400">
                  {emptyMessage}
                </li>
              ) : (
                filteredOptions.map((option, index) => {
                  const isSelected = option.value === value;
                  const isHighlighted = index === highlightedIndex;
                  return (
                    <li
                      key={`${option.value}-${index}`}
                      id={`${listboxId}-opt-${index}`}
                      data-option-index={index}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={option.disabled || undefined}
                      onMouseEnter={() => {
                        if (!option.disabled) setHighlightedIndex(index);
                      }}
                      onMouseDown={(e) => {
                        e.preventDefault();
                      }}
                      onClick={() => handleSelect(option)}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 transition-colors select-none ${
                        hasDescriptions ? 'h-[50px]' : 'h-9'
                      } ${
                        option.disabled
                          ? 'cursor-not-allowed opacity-50'
                          : isSelected
                            ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                            : isHighlighted
                              ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                              : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-2">
                        {option.colorDot && (
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10"
                            style={{ backgroundColor: option.colorDot }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block truncate ${
                              size === 'sm' ? 'text-xs' : 'text-sm'
                            }`}
                          >
                            {option.label}
                          </span>
                          {option.description && (
                            <span className="block truncate text-[11px] font-normal text-slate-500 dark:text-slate-400">
                              {option.description}
                            </span>
                          )}
                        </span>
                      </span>
                      {isSelected && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400"
                          aria-hidden="true"
                        />
                      )}
                    </li>
                  );
                })
              )}
            </ul>

            {hasScroll && (
              <div className="border-t border-slate-100 bg-slate-50/80 px-3 py-1 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400">
                Showing {maxVisibleOptions} of {filteredOptions.length} · Scroll for more
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
