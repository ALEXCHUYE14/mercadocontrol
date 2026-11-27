'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KEYS } from '@/hooks/queryKeys';
import {
  addSupplier,
  getPriceTrend,
  getSupplierOverview,
  getSuppliers,
  registerSupplierPayment,
} from '@/lib/db/suppliers';

export function useSupplierOverview() {
  return useQuery({ queryKey: [...KEYS.suppliers, 'overview'], queryFn: getSupplierOverview });
}

export function useSuppliers(enabled = true) {
  return useQuery({ queryKey: [...KEYS.suppliers, 'list'], queryFn: getSuppliers, enabled });
}

export function usePriceTrend(productId: string | null) {
  return useQuery({
    queryKey: [...KEYS.priceTrend, productId],
    queryFn: () => getPriceTrend(productId as string),
    enabled: !!productId,
  });
}

function useInvalidateSuppliers() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: KEYS.suppliers });
}

export function useAddSupplier() {
  const invalidate = useInvalidateSuppliers();
  return useMutation({ mutationFn: addSupplier, onSuccess: invalidate });
}

export function useSupplierPayment() {
  const invalidate = useInvalidateSuppliers();
  return useMutation({ mutationFn: registerSupplierPayment, onSuccess: invalidate });
}
