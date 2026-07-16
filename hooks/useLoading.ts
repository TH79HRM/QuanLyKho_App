import { useState, useCallback } from 'react';

/**
 * Hook to manage local loading states with callback helpers.
 */
export function useLoading(initialState = false) {
  const [isLoading, setIsLoading] = useState(initialState);

  const startLoading = useCallback(() => setIsLoading(true), []);
  const stopLoading = useCallback(() => setIsLoading(false), []);

  const withLoading = useCallback(
    async <T>(asyncTask: () => Promise<T>): Promise<T> => {
      setIsLoading(true);
      try {
        const result = await asyncTask();
        return result;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  return {
    isLoading,
    startLoading,
    stopLoading,
    withLoading,
  };
}
