'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KEYS } from '@/hooks/queryKeys';
import { addCategory, countProductsByCategory, deleteCategory, updateCategory, type CategoryInput } from '@/lib/db/categories';

export function useCategoryUsage() {
  return useQuery({ queryKey: [...KEYS.categories, 'usage'], queryFn: countProductsByCategory });
}

function useInvalidateCategories() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: KEYS.categories });
    qc.invalidateQueries({ queryKey: KEYS.products });
    qc.invalidateQueries({ queryKey: KEYS.metrics });
  };
}

export function useAddCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({ mutationFn: addCategory, onSuccess: invalidate });
}

export function useUpdateCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: (v: { id: string; input: CategoryInput }) => updateCategory(v.id, v.input),
    onSuccess: invalidate,
  });
}

export function useDeleteCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({ mutationFn: deleteCategory, onSuccess: invalidate });
}
