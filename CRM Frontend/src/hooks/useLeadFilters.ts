import { useCallback, useState } from 'react';
import type { LeadPriority, LeadStatus, StoreType } from '../types/crm.ts';

export interface LeadFiltersState {
  search: string;
  status: LeadStatus | '';
  priority: LeadPriority | '';
  storeType: StoreType | '';
  assignedTo: string;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
}

const INITIAL_FILTERS: LeadFiltersState = {
  search: '',
  status: '',
  priority: '',
  storeType: '',
  assignedTo: '',
  sortBy: 'createdAt',
  sortOrder: 'desc',
};

export function useLeadFilters() {
  const [filters, setFilters] = useState<LeadFiltersState>(INITIAL_FILTERS);

  const setFilter = useCallback(
    <K extends keyof LeadFiltersState>(key: K, value: LeadFiltersState[K]) => {
      setFilters((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const toggleSort = useCallback((columnKey: string) => {
    setFilters((prev) => {
      if (prev.sortBy === columnKey) {
        return {
          ...prev,
          sortOrder: prev.sortOrder === 'asc' ? 'desc' : 'asc',
        };
      }
      return {
        ...prev,
        sortBy: columnKey,
        sortOrder: 'asc',
      };
    });
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS);
  }, []);

  const hasActiveFilters = Boolean(
    filters.search ||
      filters.status ||
      filters.priority ||
      filters.storeType ||
      filters.assignedTo,
  );

  return {
    filters,
    setFilter,
    toggleSort,
    resetFilters,
    hasActiveFilters,
  };
}
