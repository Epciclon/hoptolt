'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { rabbitService, type GetRabbitsParams } from '../services/rabbit.service';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { useAuthContext } from '@/modules/auth/contexts/AuthContext';

export function useRabbits(initialParams?: GetRabbitsParams) {
  const queryClient = useQueryClient();
  const { user } = useAuthContext();

  const [page, setPage] = useState(initialParams?.page || 1);
  const [limit, setLimit] = useState(initialParams?.limit || 12);
  const [search, setSearch] = useState(initialParams?.search || '');
  const [race, setRace] = useState(initialParams?.race || '');
  const [sex, setSex] = useState(initialParams?.sex || '');
  const [purpose, setPurpose] = useState(initialParams?.purpose || '');
  const debouncedSearch = useDebouncedValue(search, 300);

  const {
    data,
    isLoading: loading,
    error: queryError,
    refetch: fetchRabbits,
  } = useQuery({
    queryKey: ['rabbits', user?.activeGalponId, { page, limit, search: debouncedSearch, race, sex, purpose }],
    queryFn: () => rabbitService.getAll({ page, limit, search: debouncedSearch, race, sex, purpose }),
    enabled: Boolean(user?.activeGalponId),
    placeholderData: (previousData) => previousData,
  });

  const deleteRabbitMutation = useMutation({
    mutationFn: (id: number) => rabbitService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rabbits'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardCalendar'] });
      queryClient.invalidateQueries({ queryKey: ['birthCalendar'] });
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
      queryClient.invalidateQueries({ queryKey: ['assignedRabbits'] });
      queryClient.invalidateQueries({ queryKey: ['availableRabbits'] });
    },
  });

  const deleteRabbit = async (id: number): Promise<{ success: boolean; error?: string }> => {
    try {
      await deleteRabbitMutation.mutateAsync(id);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Error al eliminar el conejo' };
    }
  };

  return {
    rabbits: data?.rabbits || [],
    pagination: data?.pagination || { total: 0, page: 1, limit: 12, totalPages: 1 },
    loading,
    error: queryError ? (queryError as Error).message : null,
    fetchRabbits,
    deleteRabbit,
    setPage,
    setLimit,
    setSearch,
    setRace,
    setSex,
    setPurpose,
    filters: { page, limit, search, race, sex, purpose }
  };
}
