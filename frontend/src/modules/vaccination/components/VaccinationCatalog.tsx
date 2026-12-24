'use client';

import { useState } from 'react';

import { Button, LoadingMessage, CageGroupGrid, SelectionActionBar } from '@/shared/ui';
import { Pagination } from '@/shared/ui/Pagination';
import { useToast } from '@/shared/contexts/ToastContext';
import { useVaccination } from '../hooks/useVaccination';
import { useCageSelection, formatBatchRabbitError } from '@/shared/hooks/useCageSelection';
import { formatDateTime } from '@/shared/utils/dateUtils';

import { FilterBar } from '@/shared/ui/FilterBar';
import { usePermissions } from '@/modules/farmMember/hooks/usePermissions';

interface VaccinationCatalogProps {
  onSuccess?: () => void;
}

const VACCINES_STORAGE_KEY = 'vaccination_selected_vaccines';

export function VaccinationCatalog({ onSuccess }: Readonly<VaccinationCatalogProps>) {
  const [searchTerm, setSearchTerm] = useState('');
  const { assignedRabbits, galponVaccines, loading, createVaccination, vaccinations, isCreating } = useVaccination();
  const { showToast } = useToast();
  const { can } = usePermissions();
  const canCreate = can('vaccination', 'canCreate');
  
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

  const [selectedVaccines, setSelectedVaccines] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(VACCINES_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    }
    return [];
  });

  const getRabbitLastVaccination = (rabbitId: number) => {
    const rabbitVaccinations = vaccinations.filter(v => v.rabbitId === rabbitId);
    if (rabbitVaccinations.length === 0) return null;
    return rabbitVaccinations.sort((a, b) => new Date(b.vaccinationDate).getTime() - new Date(a.vaccinationDate).getTime())[0];
  };

  const handleVaccineSelect = (vaccine: string) => {
    if (!selectedVaccines.includes(vaccine)) {
      const newSelection = [...selectedVaccines, vaccine];
      setSelectedVaccines(newSelection);
      localStorage.setItem(VACCINES_STORAGE_KEY, JSON.stringify(newSelection));
    }
  };

  const handleVaccineRemove = (vaccine: string) => {
    const newSelection = selectedVaccines.filter(v => v !== vaccine);
    setSelectedVaccines(newSelection);
    localStorage.setItem(VACCINES_STORAGE_KEY, JSON.stringify(newSelection));
  };

  const handleRegister = () => {
    if (selectedRabbitIds.length === 0) {
      showToast('Selecciona al menos un conejo.', 'error');
      return;
    }
    if (selectedVaccines.length === 0) {
      showToast('Selecciona al menos una vacuna.', 'error');
      return;
    }

    void submitVaccination();
  };

  const submitVaccination = async () => {


    try {
      await createVaccination({
        rabbitIds: selectedRabbitIds,
        vaccines: selectedVaccines,
      });
      showToast('Vacunación registrada exitosamente.', 'success');
      clearSelection();
      onSuccess?.();
    } catch (err) {
      showToast(formatBatchRabbitError(err, selectedRabbitIds.length), 'error');
    }
  };

  if (loading) {
    return <LoadingMessage message="Cargando vacunaciones..." />;
  }

  return (
    <div className="flex flex-col gap-4">

      <div className="bg-card border border-default rounded-xl p-4 relative z-20">
        <span className="block text-sm font-semibold text-main mb-2.5">Vacunas</span>
        {galponVaccines.length === 0 ? (
          <p className="text-muted text-sm">No hay vacunas configuradas en este galpón.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {galponVaccines.map(vaccine => {
              const isSelected = selectedVaccines.includes(vaccine.name);
              return (
                <button
                  key={vaccine.name}
                  type="button"
                  onClick={() => (isSelected ? handleVaccineRemove(vaccine.name) : handleVaccineSelect(vaccine.name))}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                      : 'bg-theme-surface text-main border-default hover:border-emerald-500'
                  }`}
                >
                  {vaccine.name} - cada {vaccine.period} días
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="w-full relative z-10">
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
          const lastVaccination = getRabbitLastVaccination(rabbit.id);
          const vaccineTitle = lastVaccination ? lastVaccination.vaccines.join(', ') : 'Nunca';
          return (
            <div>
              <p className="text-xs text-muted mb-0.5">Última vacunación:</p>
              <p className="text-xs font-medium text-main truncate" title={vaccineTitle}>
                {vaccineTitle}
              </p>
              {lastVaccination && (
                <p className="text-xs text-muted mt-0.5">
                  {formatDateTime(lastVaccination.vaccinationDate)}
                </p>
              )}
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
        buttonText="Registrar Vacunación"
        onRegister={handleRegister}
        isSubmitting={isCreating}
        isDisabled={selectedVaccines.length === 0}
        canCreate={canCreate}
      />
    </div>
  );
}
