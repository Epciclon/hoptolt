'use client';

import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Table, Badge, Button, ConfirmDialog, TableRowsSkeleton } from '@/shared/ui';
import { FilterBar } from '@/shared/ui/FilterBar';
import { Pagination } from '@/shared/ui/Pagination';
import type { Column } from '@/shared/ui/Table';
import { useCages } from '../hooks/useCages';
import { useToast } from '@/shared/contexts/ToastContext';
import { usePermissions } from '@/modules/farmMember/hooks/usePermissions';
import type { Cage } from '../types/cage.types';

interface CageTableProps {
  onEdit?: (cage: Cage) => void;
}

export function CageTable({ onEdit }: Readonly<CageTableProps>) {
  const { cages, pagination, loading, deleteCage, setPage, setSearch, setType, setStatus, filters } = useCages();
  const { can } = usePermissions();
  const { showToast } = useToast();
  const [deleteTarget, setDeleteTarget] = useState<Cage | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    const { success, error: deleteError } = await deleteCage(deleteTarget.id);
    setDeleteLoading(false);
    setDeleteTarget(null);
    if (success) {
      showToast(`Jaula ${deleteTarget.number} eliminada correctamente.`, 'success');
    } else {
      showToast(deleteError || 'No se pudo eliminar la jaula.', 'error');
    }
  };

  const columns: Column<Cage>[] = [
    { key: 'number', header: 'N° Jaula', className: 'font-semibold' },
    {
      key: 'type',
      header: 'Tipo',
      render: (row) => (
        <Badge variant={row.type === 'reproducción' ? 'primary' : 'success'}>
          {row.type.charAt(0).toUpperCase() + row.type.slice(1)}
        </Badge>
      ),
    },
    { key: 'capacity', header: 'Capacidad', render: (row) => `${row.capacity} ${row.capacity === 1 ? 'conejo' : 'conejos'}` },
    {
      key: 'status',
      header: 'Estado',
      render: (row) => {
        if (row.status === 'mantenimiento') {
          return <Badge variant="warning">Mantenimiento</Badge>;
        }

        let occupancyLabel = '';
        let variant: 'success' | 'info' | 'danger' | 'warning' | 'primary' | 'neutral';

        switch (row.occupancyStatus) {
          case 'disponible':
            occupancyLabel = 'Libre';
            variant = 'success';
            break;
          case 'parcial':
            occupancyLabel = `Parcial ${row.assignedCount}/${row.capacity}`;
            variant = 'info';
            break;
          case 'llena':
            occupancyLabel = row.type === 'reproducción'
              ? 'Llena'
              : `Llena ${row.assignedCount}/${row.capacity}`;
            variant = 'danger';
            break;
          default:
            variant = 'success';
        }

        return (
          <div className="flex flex-col items-start leading-tight gap-0.5">
            <Badge variant={variant}>Operativa</Badge>
            {occupancyLabel && (
              <span className="text-xs text-muted font-medium pl-1">
                {occupancyLabel}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Acciones',
      render: (row) => {
        const canEdit = can('cages', 'canUpdate');
        const canDelete = can('cages', 'canDelete');

        if (!canEdit && !canDelete) {
          return <span className="text-xs text-muted">Solo consulta</span>;
        }

        return (
          <div className="flex items-center gap-2">
            {canEdit && (
              <Button
                size="sm"
                variant="outline"
                className="text-main"
                icon={<Pencil size={13} />}
                onClick={() => onEdit?.(row)}
              >
                Editar
              </Button>
            )}
            {canDelete && (
              <Button
                size="sm"
                variant="danger"
                icon={<Trash2 size={13} />}
                onClick={() => setDeleteTarget(row)}
              >
                Eliminar
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-2">
      <FilterBar
        searchValue={filters.search}
        onSearchChange={(val) => { setSearch(val); setPage(1); }}
        searchPlaceholder="Buscar por N° de Jaula..."
        filters={[
          {
            key: 'type',
            placeholder: 'Filtrar por tipo',
            options: [
              { label: 'Engorde', value: 'engorde' },
              { label: 'Reproducción', value: 'reproducción' }
            ],
            value: filters.type,
            onChange: (val) => { setType(val); setPage(1); }
          },
          {
            key: 'status',
            placeholder: 'Filtrar por estado',
            options: [
              { label: 'Operativa', value: 'operativa' },
              { label: 'Mantenimiento', value: 'mantenimiento' }
            ],
            value: filters.status,
            onChange: (val) => { setStatus(val); setPage(1); }
          }
        ]}
      />

      {loading ? (
        <TableRowsSkeleton rows={6} cols={5} />
      ) : (
        <>
          <Table
            columns={columns}
            data={cages}
            emptyMessage="No hay jaulas registradas."
            rowKey={(row) => row.id}
          />

          <Pagination
            currentPage={pagination.page}
            totalPages={pagination.totalPages}
            onPageChange={setPage}
          />
        </>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleteLoading}
        title="¿Eliminar jaula?"
        description={`Se eliminará permanentemente la Jaula ${deleteTarget?.number}. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
      />
    </div>
  );
}
