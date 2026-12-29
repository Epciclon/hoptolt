import { Button } from './Button';
import { CageGroupGrid, type CageGroupGridProps } from './CageGroupGrid';
import { FilterBar } from './FilterBar';
import { Pagination } from './Pagination';
import { SelectionActionBar } from './SelectionActionBar';

export interface RabbitBatchCatalogProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  totalRabbitsCount: number;
  isAllRabbitsSelected: boolean;
  onSelectAllRabbits: () => void;
  cageGroups: CageGroupGridProps['cageGroups'];
  selectedRabbitIds: number[];
  onToggleRabbit: (rabbitId: number) => void;
  onToggleCageRabbits: (rabbitIds: number[]) => void;
  renderExtras: CageGroupGridProps['renderExtras'];
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  buttonText: string;
  onRegister: () => void;
  isSubmitting: boolean;
  isDisabled?: boolean;
  canCreate: boolean;
}

export function RabbitBatchCatalog({
  searchTerm,
  onSearchChange,
  searchPlaceholder = 'Buscar por nombre, código o jaula...',
  totalRabbitsCount,
  isAllRabbitsSelected,
  onSelectAllRabbits,
  cageGroups,
  selectedRabbitIds,
  onToggleRabbit,
  onToggleCageRabbits,
  renderExtras,
  currentPage,
  totalPages,
  onPageChange,
  buttonText,
  onRegister,
  isSubmitting,
  isDisabled = false,
  canCreate,
}: Readonly<RabbitBatchCatalogProps>) {
  return (
    <>
      <div className="w-full relative z-10">
        <FilterBar
          searchValue={searchTerm}
          onSearchChange={onSearchChange}
          searchPlaceholder={searchPlaceholder}
        />
      </div>

      {totalRabbitsCount > 0 && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant={isAllRabbitsSelected ? 'success' : 'secondary'}
            size="sm"
            onClick={onSelectAllRabbits}
          >
            {isAllRabbitsSelected ? 'Deseleccionar todos' : 'Seleccionar todos'}
          </Button>
        </div>
      )}

      <CageGroupGrid
        cageGroups={cageGroups}
        selectedRabbitIds={selectedRabbitIds}
        onToggleRabbit={onToggleRabbit}
        onToggleCageRabbits={onToggleCageRabbits}
        renderExtras={renderExtras}
      />

      {totalPages > 1 && (
        <div className="mt-6 flex justify-center">
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={onPageChange}
          />
        </div>
      )}

      <SelectionActionBar
        count={selectedRabbitIds.length}
        itemName="conejo"
        buttonText={buttonText}
        onRegister={onRegister}
        isSubmitting={isSubmitting}
        isDisabled={isDisabled}
        canCreate={canCreate}
      />
    </>
  );
}
