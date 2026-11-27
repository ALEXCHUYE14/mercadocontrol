'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KEYS } from '@/hooks/queryKeys';
import { addExpense, deleteExpense, getExpensesBetween } from '@/lib/db/expenses';

/** Gastos de un rango [from, to). */
export function useExpensesRange(from: number | null, to: number | null, enabled = true) {
  return useQuery({
    queryKey: [...KEYS.expenses, from, to],
    queryFn: () => getExpensesBetween(from as number, to as number),
    enabled: enabled && from !== null && to !== null,
  });
}

function useInvalidateExpenses() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: KEYS.expenses });
}

export function useAddExpense() {
  const invalidate = useInvalidateExpenses();
  return useMutation({ mutationFn: addExpense, onSuccess: invalidate });
}

export function useDeleteExpense() {
  const invalidate = useInvalidateExpenses();
  return useMutation({ mutationFn: deleteExpense, onSuccess: invalidate });
}
