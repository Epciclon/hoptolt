'use client';

import { useReproduction } from '../hooks/useReproduction';
import { FilterBar } from '@/shared/ui/FilterBar';
import { Pagination } from '@/shared/ui/Pagination';
import type { Reproduction } from '../types/reproduction.types';
import { Dialog, Select, RabbitSelectableCard, CageGroupCard, Button } from '@/shared/ui';
import { useState, useMemo, useEffect, useRef } from 'react';
import { Calendar, Info } from 'lucide-react';
import { ReproductionForm } from './ReproductionForm';
import { ReproductionPairSection, ReproductionPhaseProgressCard } from './ReproductionSharedCards';
import { useToast } from '@/shared/contexts/ToastContext';
import { Input } from '@/shared/ui/Input';
import { formatDateString } from '@/shared/utils/dateUtils';
import { matchesSmartSearch } from '@/shared/utils/rabbitUtils';
import { usePermissions } from '@/modules/farmMember/hooks/usePermissions';

interface ReproductionCatalogProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
}

export function ReproductionCatalog({ searchTerm, onSearchChange }: Readonly<ReproductionCatalogProps>) {
  const { reproductions, cancelReproduction, registerBirth, fetchReproductions } = useReproduction({ status: 'gestacion', limit: 1000 });
  const onSuccess = fetchReproductions;
  const { showToast } = useToast();
  const { can } = usePermissions();
  const canCreate = can('reproduction', 'canCreate');
  const canUpdate = can('reproduction', 'canUpdate');
  const canDelete = can('reproduction', 'canDelete');
  const [page, setPage] = useState(1);
  const limit = 12;

  const [toCancel, setToCancel] = useState<Reproduction | null>(null);
  const [canceling, setCanceling] = useState(false);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [cancelReasonOther, setCancelReasonOther] = useState<string>('');

  const [toRegisterBirth, setToRegisterBirth] = useState<Reproduction | null>(null);
  const [actualBirthDate, setActualBirthDate] = useState<string>('');
  const [birthBornKits, setBirthBornKits] = useState<string>('');
  const [registeringBirth, setRegisteringBirth] = useState(false);

  const [editingReproduction, setEditingReproduction] = useState<Reproduction | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedDetails, setSelectedDetails] = useState<Reproduction | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const lastDetailsReproduction = useRef<Reproduction | null>(null);

  const [filterRace, setFilterRace] = useState('');

  const formatDateTime = formatDateString;

  const handleConfirmCancel = async () => {
    if (!toCancel?.id || !cancelReason) return;

    let action: 'delete' | 'fail' = 'delete';
    let finalReason = cancelReason;

    if (cancelReason === 'no_preniada') {
      finalReason = 'No quedó preñada';
    } else if (cancelReason === 'error') {
      finalReason = 'Error de registro';
    } else if (cancelReason === 'aborto') {
      action = 'fail';
      finalReason = 'Aborto';
    } else if (cancelReason === 'otro') {
      action = 'fail';
      if (!cancelReasonOther.trim()) {
        showToast('Debe especificar la razón.', 'error');
        return;
      }
      finalReason = cancelReasonOther.trim();
    }

    setCanceling(true);
    try {
      await cancelReproduction(toCancel.id, action, finalReason);

      setToCancel(null);
      setCancelReason('');
      setCancelReasonOther('');
      lastDetailsReproduction.current = null;
      showToast(action === 'delete' ? 'Monta eliminada correctamente.' : 'Cancelación registrada en el historial.', 'success');
      onSuccess?.();
    } catch (error: any) {
      showToast(error.response?.data?.message || 'Error al cancelar la monta.', 'error');
    } finally {
      setCanceling(false);
    }
  };

  const handleRegisterBirth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toRegisterBirth || !actualBirthDate) return;

    const payload: { actualBirthDate: string; bornKits?: number } = { actualBirthDate };
    if (birthBornKits !== '') {
      const parsed = Number(birthBornKits);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 25) {
        showToast('La cantidad de gazapos debe ser un entero entre 0 y 25.', 'error');
        return;
      }
      payload.bornKits = parsed;
    }

    setRegisteringBirth(true);
    try {
      await registerBirth(toRegisterBirth.id, payload);
      setToRegisterBirth(null);
      setActualBirthDate('');
      setBirthBornKits('');
      setExpandedId(null);
      showToast('Parto registrado exitosamente. La coneja pasó a Fase 3.', 'success');
    } catch (error: any) {
      showToast(error.response?.data?.message || 'Error al registrar el parto.', 'error');
    } finally {
      setRegisteringBirth(false);
    }
  };

  const isBirthDateReached = (dateString: string) => {
      const parts = dateString.split('-');
      if (parts.length !== 3) return false;
      const birthDate = new Date(Number.parseInt(parts[0]), Number.parseInt(parts[1]) - 1, Number.parseInt(parts[2]));

      const ecuadorDate = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Guayaquil' }));
      ecuadorDate.setHours(0, 0, 0, 0);
      birthDate.setHours(0, 0, 0, 0);

      return ecuadorDate >= birthDate;
  };

  const getDaysInGestation = (estimatedBirthDate: string) => {
    const parts = estimatedBirthDate.split('-');
    if (parts.length !== 3) return { days: 0, daysLeft: 0 };
    const birthDate = new Date(Number.parseInt(parts[0]), Number.parseInt(parts[1]) - 1, Number.parseInt(parts[2]));
    const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Guayaquil' }));
    today.setHours(0, 0, 0, 0);
    birthDate.setHours(0, 0, 0, 0);
    const daysLeft = Math.ceil((birthDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    const days = 30 - daysLeft;
    return { days: Math.max(0, days), daysLeft: Math.max(0, daysLeft) };
  };

  useEffect(() => {
    setPage(1);
  }, [searchTerm, filterRace]);

  const gestaciones = reproductions.filter(r => {
    if (r.status !== 'gestacion') return false;
    if (r.isFemaleDeleted) return false;
    if (filterRace && r.femaleRace !== filterRace) return false;
    return matchesSmartSearch(searchTerm, r.cageNumber, r.femaleCode, r.femaleName);
  });

  const uniqueRaces = Array.from(new Set(reproductions.filter(r => r.status === 'gestacion' && r.femaleRace).map(r => r.femaleRace)));

  type GroupedGestacion = { cageNumber: number; cageType: string; reproductions: typeof gestaciones };
  const groupedGestaciones = useMemo(() => {
    const map = gestaciones.reduce((acc, reproduction) => {
      const cageNumber = reproduction.cageNumber || 0;
      if (!acc[cageNumber]) {
        acc[cageNumber] = { cageNumber, cageType: reproduction.cageType || 'reproducción', reproductions: [] };
      }
      acc[cageNumber].reproductions.push(reproduction);
      return acc;
    }, {} as Record<number, GroupedGestacion>);
    return Object.values(map).sort((a, b) => a.cageNumber - b.cageNumber);
  }, [gestaciones]);

  const paginatedGroups = useMemo(() => {
    return groupedGestaciones.slice((page - 1) * limit, page * limit);
  }, [groupedGestaciones, page, limit]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1 items-start">
        <p className="text-sm sm:text-base font-medium text-main">Conejas gestantes con fecha estimada de parto. Al registrar el parto, la coneja avanzará automáticamente a la fase de lactancia.</p>
      </div>
      <FilterBar
        searchValue={searchTerm}
        onSearchChange={(val) => {
          onSearchChange(val);
          setPage(1);
        }}
        searchPlaceholder="Buscar por nombre, código o jaula..."
        filters={[
          {
            key: 'race',
            placeholder: 'Filtrar por raza',
            options: uniqueRaces.map((race) => ({
              value: race as string,
              label: String(race).charAt(0).toUpperCase() + String(race).slice(1)
            })),
            value: filterRace,
            onChange: setFilterRace
          }
        ]}
      />

      {gestaciones.length === 0 ? (
        <p className="text-sm text-muted bg-theme-surface p-4 rounded-lg border border-default">
          No hay conejas en etapa de gestación que coincidan con los filtros.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
          {paginatedGroups.map(group => (
            <CageGroupCard
              key={group.cageNumber}
              cageNumber={group.cageNumber}
              cageType={group.cageType}
              headerBadge={
                <span className="px-2.5 py-0.5 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-xs font-medium rounded-full whitespace-nowrap">
                  Gestación
                </span>
              }
            >
                {group.reproductions.map(reproduction => {
                  const isExpanded = expandedId === reproduction.id;
                  const { daysLeft } = getDaysInGestation(reproduction.estimatedBirthDate);
                  const nearBirth = daysLeft >= 0 && daysLeft <= 3;
                  const getGestationBannerText = (): string | null => {
                    if (daysLeft === 0) return '¡Parto estimado hoy!';
                    if (nearBirth && daysLeft > 0) {
                      const suffix = daysLeft === 1 ? '' : 's';
                      return `Parto estimado en ${daysLeft} día${suffix}`;
                    }
                    return null;
                  };

                  return (
              <RabbitSelectableCard
                key={reproduction.id}
                rabbit={{
                  id: reproduction.femaleId,
                  code: reproduction.femaleCode,
                  name: reproduction.femaleName,
                  race: reproduction.femaleRace,
                  imageUrl: reproduction.imageUrl,
                  cageNumber: reproduction.cageNumber,
                  age: reproduction.femaleAge,
                  weight: reproduction.femaleWeight
                }}
                isSelected={isExpanded}
                onClick={() => setExpandedId(isExpanded ? null : reproduction.id)}
              >

                <ReproductionPhaseProgressCard
                  phaseTitle="Gestación"
                  currentDay={30 - Math.max(0, daysLeft)}
                  isNearThreshold={nearBirth}
                  dateLabel="Parto estimado"
                  formattedDate={formatDateTime(reproduction.estimatedBirthDate)}
                  bannerText={getGestationBannerText()}
                  bannerTone="orange"
                />

                {isExpanded && (
                  <div
                    className="mt-3 flex flex-col gap-2 animate-in fade-in slide-in-from-top-1 duration-150"
                  >
                    {(canCreate || canUpdate) && (
                      <Button
                        type="button"
                        variant="primary"
                        className="w-full justify-center"
                        onClick={(e) => {
                          e.stopPropagation();
                          setToRegisterBirth(reproduction);
                          const ecuadorDate = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Guayaquil' }));
                          const y = ecuadorDate.getFullYear();
                          const m = String(ecuadorDate.getMonth() + 1).padStart(2, '0');
                          const d = String(ecuadorDate.getDate()).padStart(2, '0');
                          setActualBirthDate(`${y}-${m}-${d}`);
                        }}
                      >
                        Registrar Parto
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      icon={<Info size={16} />}
                      className="w-full justify-center gap-1.5"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDetails(reproduction);
                      }}
                    >
                      Ver Detalles
                    </Button>
                    {!(canCreate || canUpdate) && (
                      <span className="text-xs text-muted font-medium py-1 px-2 text-center w-full">
                        Solo consulta
                      </span>
                    )}
                  </div>
                )}
              </RabbitSelectableCard>
                  );
                })}
            </CageGroupCard>
          ))}
        </div>
      )}

      {groupedGestaciones.length > 0 && (
        <Pagination
          currentPage={page}
          totalPages={Math.max(1, Math.ceil(groupedGestaciones.length / limit))}
          onPageChange={setPage}
        />
      )}

      <Dialog
        open={!!toCancel}
        onClose={() => {
          setToCancel(null);
          setCancelReason('');
          setCancelReasonOther('');
          if (lastDetailsReproduction.current) {
            setSelectedDetails(lastDetailsReproduction.current);
            lastDetailsReproduction.current = null;
          }
        }}
        title={(() => {
          const label = toCancel?.femaleName ? `${toCancel.femaleName} - ${toCancel.femaleCode}` : (toCancel?.femaleCode ?? '');
          return `Cancelar Parto: ${label}`;
        })()}
      >
        <div className="space-y-4">
          <div className="bg-theme-surface border border-strong rounded-xl p-3.5">
            <p className="text-sm text-main leading-relaxed">
              Selecciona el motivo por el cual se cancela la gestación. Si se debe a no preñez o error de registro, el proceso se descartará; si ocurrió un aborto u otra complicación, quedará en el historial como fallido.
            </p>
          </div>

          <div className="space-y-4">
            <Select
              label="Razón de cancelación"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              options={[
                { value: 'no_preniada', label: 'No quedó preñada' },
                { value: 'error', label: 'Error de registro' },
                { value: 'aborto', label: 'Aborto' },
                { value: 'otro', label: 'Otro' },
              ]}
              placeholder="Seleccione una razón..."
            />

            {cancelReason === 'otro' && (
              <div>
                <label htmlFor="cancelReasonInput" className="block text-sm font-medium text-main mb-1">Especifique el problema</label>
                <input
                  id="cancelReasonInput"
                  type="text"
                  required
                  value={cancelReasonOther}
                  onChange={(e) => setCancelReasonOther(e.target.value)}
                  className="w-full px-3 py-2 border border-default bg-theme-surface dark:bg-slate-900 text-main rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  placeholder="Ej. Complicaciones de salud"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => {
              setToCancel(null);
              setCancelReason('');
              setCancelReasonOther('');
              if (lastDetailsReproduction.current) {
                setSelectedDetails(lastDetailsReproduction.current);
                lastDetailsReproduction.current = null;
              }
            }}>
              Cerrar
            </Button>
            <Button
              variant="danger"
              onClick={handleConfirmCancel}
              disabled={!cancelReason || (cancelReason === 'otro' && !cancelReasonOther.trim()) || canceling}
              loading={canceling}
            >
              Confirmar Cancelación
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={!!toRegisterBirth}
        onClose={() => {
          if (registeringBirth) return;
          setToRegisterBirth(null);
          setActualBirthDate('');
          setBirthBornKits('');
        }}
        title={(() => {
          const label = toRegisterBirth?.femaleName ? `${toRegisterBirth.femaleName} - ${toRegisterBirth.femaleCode}` : (toRegisterBirth?.femaleCode ?? '');
          return `Registrar Parto: ${label}`;
        })()}
      >
        <form onSubmit={handleRegisterBirth} className="space-y-4">
          <p className="text-sm text-muted">
            Ingresa la fecha real del parto y, si deseas, la cantidad de gazapos nacidos en el mismo paso.
          </p>

          <div>
            <Input
              label="Fecha de Parto"
              type="date"
              required
              value={actualBirthDate}
              onChange={(e) => setActualBirthDate(e.target.value)}
              max={new Date().toISOString().split('T')[0]}
            />
          </div>

          <div>
            <Input
              label="Gazapos nacidos"
              type="number"
              min={0}
              max={25}
              step={1}
              placeholder="Opcional - entre 0 y 25"
              value={birthBornKits}
              onChange={(e) => setBirthBornKits(e.target.value)}
              error={
                birthBornKits !== '' && (Number(birthBornKits) < 0 || Number(birthBornKits) > 25 || !Number.isInteger(Number(birthBornKits)))
                  ? 'Debe ser un entero entre 0 y 25.'
                  : undefined
              }
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={registeringBirth} onClick={() => { setToRegisterBirth(null); setActualBirthDate(''); setBirthBornKits(''); }}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!actualBirthDate || registeringBirth || (birthBornKits !== '' && (Number(birthBornKits) < 0 || Number(birthBornKits) > 25 || !Number.isInteger(Number(birthBornKits))))}
              loading={registeringBirth}
            >
              <span className="sm:hidden">Guardar</span>
              <span className="hidden sm:inline">Guardar y Pasar a Fase 3</span>
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={!!selectedDetails}
        onClose={() => setSelectedDetails(null)}
        title={(() => {
          const label = selectedDetails?.femaleName ? `${selectedDetails.femaleName} - ${selectedDetails.femaleCode}` : (selectedDetails?.femaleCode ?? '');
          return `Detalles de Gestación: ${label}`;
        })()}
        size="md"
      >
        {selectedDetails && (() => {
          const { daysLeft } = getDaysInGestation(selectedDetails.estimatedBirthDate);
          const canGiveBirth = isBirthDateReached(selectedDetails.estimatedBirthDate);
          const nearBirth = daysLeft >= 0 && daysLeft <= 3;

          return (
            <div className="space-y-4">
              <ReproductionPairSection reproduction={selectedDetails} />

              <div className="p-3.5 rounded-xl border border-default bg-theme-surface/50 space-y-2.5 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-default/50">
                  <span className="text-muted flex items-center gap-1.5 font-medium">
                    <Calendar size={14} className="text-primary-500" />
                    Fecha de Monta
                  </span>
                  <span className="font-bold text-main">{formatDateTime(selectedDetails.mountDate)}</span>
                </div>

                <div className="flex items-center justify-between pb-2 border-b border-default/50">
                  <span className="text-muted flex items-center gap-1.5 font-medium">
                    <Calendar size={14} className="text-amber-500" />
                    Parto Estimado
                  </span>
                  <span className={`font-bold ${canGiveBirth ? 'text-amber-600 dark:text-amber-400' : 'text-main'}`}>
                    {formatDateTime(selectedDetails.estimatedBirthDate)}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 pt-1">
                  <span className="text-muted font-medium text-xs">Estado del Parto</span>
                  <span className={`font-bold text-xs sm:text-sm ${nearBirth ? 'text-orange-600 dark:text-orange-400' : 'text-main'}`}>
                    {daysLeft === 0 && 'Día estimado cumplido hoy'}
                    {daysLeft > 0 && `Faltan ${daysLeft} día${daysLeft !== 1 ? 's' : ''} para el parto`}
                    {daysLeft < 0 && `Superó fecha estimada por ${Math.abs(daysLeft)} día${Math.abs(daysLeft) !== 1 ? 's' : ''}`}
                  </span>
                </div>
              </div>

              <div className="flex flex-row gap-3 pt-3 border-t border-default/50">
                {canDelete && (
                  <Button
                    type="button"
                    variant="danger"
                    className="flex-1 justify-center py-2.5 text-sm font-semibold"
                    onClick={() => {
                      const rep = selectedDetails;
                      lastDetailsReproduction.current = rep;
                      setSelectedDetails(null);
                      setToCancel(rep);
                    }}
                  >
                    Cancelar Parto
                  </Button>
                )}
                {canUpdate && (
                  <Button
                    type="button"
                    variant="primary"
                    className="flex-1 justify-center py-2.5 text-sm font-semibold"
                    onClick={() => {
                      setEditingReproduction(selectedDetails);
                      setShowEditModal(true);
                    }}
                  >
                    Editar Monta
                  </Button>
                )}
              </div>
            </div>
          );
        })()}
      </Dialog>

      <Dialog
        open={showEditModal}
        onClose={() => {
          setShowEditModal(false);
          setEditingReproduction(null);
        }}
        title={(() => {
          const label = editingReproduction?.femaleName ? `${editingReproduction.femaleName} - ${editingReproduction.femaleCode}` : (editingReproduction?.femaleCode ?? '');
          return `Editar monta de ${label}`;
        })()}
        size="md"
      >
        {editingReproduction && (
          <ReproductionForm
            editingReproduction={editingReproduction}
            onSuccess={() => {
              setShowEditModal(false);
              setEditingReproduction(null);
              setSelectedDetails(null);
              onSuccess?.();
            }}
            onCancel={() => {
              setShowEditModal(false);
              setEditingReproduction(null);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}
