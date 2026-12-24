import { CageGroupCard } from './CageGroupCard';
import { RabbitSelectableCard } from './RabbitSelectableCard';
import type { AssignedRabbit } from '@/modules/assignments/types/assignment.types';
import { ReactNode } from 'react';

export interface CageGroupGridProps {
  cageGroups: Array<{
    cageNumber: number;
    cageType: string;
    cageId: number;
    rabbits: AssignedRabbit[];
  }>;
  selectedRabbitIds: number[];
  onToggleRabbit: (rabbitId: number) => void;
  onToggleCageRabbits?: (rabbitIds: number[]) => void;
  renderExtras?: (rabbit: AssignedRabbit) => ReactNode;
}

export function CageGroupGrid({
  cageGroups,
  selectedRabbitIds,
  onToggleRabbit,
  onToggleCageRabbits,
  renderExtras
}: Readonly<CageGroupGridProps>) {
  if (cageGroups.length === 0) {
    return <p className="text-sm text-muted">No hay conejos con jaula asignada en el galpón activo.</p>;
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
      {cageGroups.map(group => {
        const hasLactatingRabbit = group.rabbits.some(r => (r as any).isLactating);
        const groupRabbitIds = group.rabbits.map(r => r.id);
        const allInGroupSelected = groupRabbitIds.length > 0 && groupRabbitIds.every(id => selectedRabbitIds.includes(id));
        return (
          <CageGroupCard
            key={group.cageNumber}
            cageNumber={group.cageNumber}
            cageType={group.cageType}
            headerBadge={hasLactatingRabbit ? (
              <span className="px-2.5 py-0.5 bg-sky-100 dark:bg-sky-900/30 text-sky-700 dark:text-sky-400 text-xs font-medium rounded-full whitespace-nowrap">
                Lactancia
              </span>
            ) : undefined}
            headerAction={onToggleCageRabbits && groupRabbitIds.length > 1 ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleCageRabbits(groupRabbitIds);
                }}
                className="px-2.5 py-0.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer bg-primary-500/10 text-primary-700 dark:text-primary-300 border-primary-500/30 hover:bg-primary-500/20"
              >
                {allInGroupSelected ? 'Quitar jaula' : 'Toda la jaula'}
              </button>
            ) : undefined}
          >
            {group.rabbits.map(rabbit => {
            const isSelected = selectedRabbitIds.includes(rabbit.id);
            return (
              <RabbitSelectableCard
                key={rabbit.id}
                rabbit={rabbit}
                isSelected={isSelected}
                onClick={() => onToggleRabbit(rabbit.id)}
                extras={renderExtras ? renderExtras(rabbit) : undefined}
              />
            );
          })}
        </CageGroupCard>
        );
      })}
    </div>
  );
}
