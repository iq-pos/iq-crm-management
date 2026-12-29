import { useCallback, useState } from 'react';

export function usePagination(initialPage = 1, initialLimit = 10) {
  const [page, setPageState] = useState(initialPage);
  const [limit, setLimitState] = useState(initialLimit);

  const setPage = useCallback((nextPage: number) => {
    setPageState(Math.max(1, nextPage));
  }, []);

  const setLimit = useCallback((nextLimit: number) => {
    setLimitState(nextLimit);
    setPageState(1);
  }, []);

  const reset = useCallback(() => {
    setPageState(1);
  }, []);

  return { page, limit, setPage, setLimit, reset };
}
