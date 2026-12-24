'use client';

import { Button, LoadingMessage, CageGroupGrid, SelectionActionBar } from '@/shared/ui';
import { Pagination } from '@/shared/ui/Pagination';
import { useToast } from '@/shared/contexts/ToastContext';
import { useDeworming } from '../hooks/useDeworming';
import { useCageSelection, formatBatchRabbitError } from '@/shared/hooks/useCageSelection';
import { formatDateTime } from '@/shared/utils/dateUtils';
import { FilterBar } from '@/shared/ui/FilterBar';
import { useState } from 'react';
import { usePermissions } from '@/modules/farmMember/hooks/usePermissions';

interface DewormingCatalogProps {
  onSuccess?: () => void;
}

export function DewormingCatalog({ onSuccess }: Readonly<DewormingCatalogProps>) {
  const [searchTerm, setSearchTerm] = useState('');
  const { assignedRabbits, dewormingPeriod, loading, createDeworming, dewormings, isCreating } = useDeworming();
  const { can } = usePermissions();
  const canCreate = can('deworming', 'canCreate');

  const { showToast } = useToast();
  
  const {
    selectedRabbitIds,
    setSelectedRabbitIds,
    toggleRabbit,
    selectAllRabbits,
    isAllRabbitsSelected,
    paginatedGroups,
    currentPage,
    totalPages,
    setCurrentPage,
    clearSelection
  } = useCageSelection(assignedRabbits, searchTerm);

  const toggleCageRabbits = (rabbitIds: number[]) => {
    setSelectedRabbitIds(prev => {
      const allSelected = rabbitIds.every(id => prev.includes(id));
      if (allSelected) return prev.filter(id => !rabbitIds.includes(id));
      return Array.from(new Set([...prev, ...rabbitIds]));
    });
  };

  const getRabbitLastDeworming = (rabbitId: number) => {
    const rabbitDewormings = dewormings.filter(d => d.rabbitId === rabbitId);
    if (rabbitDewormings.length === 0) return null;
    return rabbitDewormings.sort((a, b) => new Date(b.dewormingDate).getTime() - new Date(a.dewormingDate).getTime())[0];
  };

  const handleRegister = () => {
    if (selectedRabbitIds.length === 0) {
      showToast('Selecciona al menos un conejo.', 'error');
      return;
    }

    void submitDeworming();
  };

  const submitDeworming = async () => {
    try {
      await createDeworming({
        rabbitIds: selectedRabbitIds,
      });
      showToast('Desparasitación registrada exitosamente.', 'success');
      clearSelection();
      onSuccess?.();
    } catch (err) {
      showToast(formatBatchRabbitError(err, selectedRabbitIds.length), 'error');
    }
  };

  if (loading) {
    return <LoadingMessage message="Cargando desparasitaciones..." />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-lg shadow-sm">
        <p className="text-sm font-medium text-emerald-900 dark:text-emerald-300">
          Período de desparasitación configurado: <strong>{dewormingPeriod} días</strong>
        </p>
      </div>

      <div className="w-full relative z-10 mb-2">
        <FilterBar
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Buscar por nombre, código o jaula..."
        />
      </div>

      {assignedRabbits.length > 0 && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant={isAllRabbitsSelected ? 'success' : 'secondary'}
            size="sm"
            onClick={selectAllRabbits}
          >
            {isAllRabbitsSelected ? 'Deseleccionar todos' : 'Seleccionar todos'}
          </Button>
        </div>
      )}

      <CageGroupGrid
        cageGroups={paginatedGroups}
        selectedRabbitIds={selectedRabbitIds}
        onToggleRabbit={toggleRabbit}
        onToggleCageRabbits={toggleCageRabbits}
        renderExtras={(rabbit) => {
          const lastDeworming = getRabbitLastDeworming(rabbit.id);
          const formattedDate = lastDeworming ? formatDateTime(lastDeworming.dewormingDate) : 'Nunca';
          return (
            <div>
              <p className="text-xs text-muted mb-0.5">Última desparasitación:</p>
              <p className="text-xs font-medium text-main truncate" title={formattedDate}>
                {formattedDate}
              </p>
            </div>
          );
        }}
      />

      {totalPages > 1 && (
        <div className="mt-6 flex justify-center">
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      <SelectionActionBar
        count={selectedRabbitIds.length}
        itemName="conejo"
        buttonText="Registrar Desparasitación"
        onRegister={handleRegister}
        isSubmitting={isCreating}
        canCreate={canCreate}
      />
    </div>
  );
}
