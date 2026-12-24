'use client';

import { useState, useEffect, useRef } from 'react';
import { Dialog } from '@/shared/ui/Dialog';
import { Button, Input, DropdownPortal } from '@/shared/ui';
import { Sprout, Sparkles, ShieldCheck, Pencil, ShieldAlert, Layers, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { assignmentService } from '@/modules/assignments/services/assignment.service';
import { farmMemberService } from '../services/farmMember.service';
import type { FarmMember } from '../types/farmMember.types';

interface EditWorkerModalProps {
  open: boolean;
  onClose: () => void;
  worker: FarmMember | null;
  onSave: (data: any) => Promise<void>;
}

interface ModulePermissions {
  [key: string]: {
    canCreate: boolean;
    canRead: boolean;
    canUpdate: boolean;
    canDelete: boolean;
  };
}

type PresetKey =
  | 'crianza'
  | 'crianza_avanzada'
  | 'gestion_control'
  | 'edicion_registros'
  | 'eliminacion_registros'
  | 'acceso_total';

interface PresetDefinition {
  key: PresetKey;
  name: string;
  items: string[];
  icon: any;
  permissions: ModulePermissions;
}

const PRESET_TEMPLATES: Record<PresetKey, PresetDefinition> = {
  crianza: {
    key: 'crianza',
    name: 'Crianza',
    items: ['Alimentación', 'Vacunación', 'Desparasitación', 'Limpieza', 'Mortalidad', 'Reproducción'],
    icon: Sprout,
    permissions: {
      alimentacion: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      vacunacion: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      desparasitacion: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      limpieza: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      mortalidad: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      reproduccionyparto: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
    },
  },
  crianza_avanzada: {
    key: 'crianza_avanzada',
    name: 'Crianza Avanzada',
    items: ['Reproducción editable', 'Reportes'],
    icon: Sparkles,
    permissions: {
      reproduccionyparto: { canCreate: true, canRead: true, canUpdate: true, canDelete: false },
      reportes: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
    },
  },
  gestion_control: {
    key: 'gestion_control',
    name: 'Gestión y Control',
    items: ['Jaulas', 'Razas', 'Conejos', 'Asignar', 'Genealogía', 'Reportes'],
    icon: ShieldCheck,
    permissions: {
      reportes: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      jaulas: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      razas: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      conejos: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      asignar: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      genealogia: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
    },
  },
  edicion_registros: {
    key: 'edicion_registros',
    name: 'Edición de Registros',
    items: ['Editar: Jaulas', 'Razas', 'Conejos', 'Genealogía', 'Reproducción'],
    icon: Pencil,
    permissions: {
      jaulas: { canCreate: true, canRead: true, canUpdate: true, canDelete: false },
      razas: { canCreate: true, canRead: true, canUpdate: true, canDelete: false },
      conejos: { canCreate: true, canRead: true, canUpdate: true, canDelete: false },
      genealogia: { canCreate: true, canRead: true, canUpdate: true, canDelete: false },
      reproduccionyparto: { canCreate: true, canRead: true, canUpdate: true, canDelete: false },
    },
  },
  eliminacion_registros: {
    key: 'eliminacion_registros',
    name: 'Eliminación de Registros',
    items: ['Eliminar: Jaulas', 'Razas', 'Conejos', 'Asignar', 'Reproducción'],
    icon: ShieldAlert,
    permissions: {
      jaulas: { canCreate: true, canRead: true, canUpdate: false, canDelete: true },
      razas: { canCreate: true, canRead: true, canUpdate: false, canDelete: true },
      conejos: { canCreate: true, canRead: true, canUpdate: false, canDelete: true },
      reproduccionyparto: { canCreate: true, canRead: true, canUpdate: false, canDelete: true },
      asignar: { canCreate: true, canRead: true, canUpdate: false, canDelete: true },
    },
  },
  acceso_total: {
    key: 'acceso_total',
    name: 'Acceso Total',
    items: ['Todos los módulos', 'Crear, ver y editar', 'Sin eliminar'],
    icon: Layers,
    permissions: {
      alimentacion: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      vacunacion: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      desparasitacion: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      limpieza: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      mortalidad: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      reproduccionyparto: { canCreate: true, canRead: true, canUpdate: true, canDelete: false },
      reportes: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      jaulas: { canCreate: true, canRead: true, canUpdate: true, canDelete: false },
      razas: { canCreate: true, canRead: true, canUpdate: true, canDelete: false },
      conejos: { canCreate: true, canRead: true, canUpdate: true, canDelete: false },
      asignar: { canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      genealogia: { canCreate: true, canRead: true, canUpdate: true, canDelete: false },
    },
  },
};

const arePermissionsEqual = (a: ModulePermissions, b: ModulePermissions): boolean => {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    const permA = a[key];
    const permB = b[key];
    if (!permB) return false;
    if (
      Boolean(permA.canCreate) !== Boolean(permB.canCreate) ||
      Boolean(permA.canRead) !== Boolean(permB.canRead) ||
      Boolean(permA.canUpdate) !== Boolean(permB.canUpdate) ||
      Boolean(permA.canDelete) !== Boolean(permB.canDelete)
    ) {
      return false;
    }
  }
  return true;
};

const normalizeModuleName = (name: string) => {
  return name.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s/g, '');
};

const mapSpanishToEnglish = (spanishName: string): string => {
  const mapping: { [key: string]: string } = {
    'alimentacion': 'feeding',
    'vacunacion': 'vaccination',
    'desparasitacion': 'deworming',
    'limpieza': 'cleaning',
    'mortalidad': 'mortality',
    'reproduccionyparto': 'reproduction',
    'reportes': 'reports',
    'jaulas': 'cages',
    'razas': 'races',
    'conejos': 'rabbits',
    'asignar': 'assignments',
    'genealogia': 'genealogy',
    'usuarios': 'farmMembers',
    'galpones': 'galpones'
  };

  const normalized = normalizeModuleName(spanishName);
  return mapping[normalized] || normalized;
};

const mapEnglishToSpanish = (englishName: string): string => {
  const mapping: { [key: string]: string } = {
    'feeding': 'alimentacion',
    'vaccination': 'vacunacion',
    'deworming': 'desparasitacion',
    'cleaning': 'limpieza',
    'mortality': 'mortalidad',
    'reproduction': 'reproduccionyparto',
    'reports': 'reportes',
    'cages': 'jaulas',
    'races': 'razas',
    'rabbits': 'conejos',
    'assignments': 'asignar',
    'genealogy': 'genealogia'
  };

  return mapping[englishName] || englishName;
};

function mergePermissions(presetKeys: PresetKey[], baseline: ModulePermissions): ModulePermissions {
  if (presetKeys.length === 0) {
    return { ...baseline };
  }

  const result: ModulePermissions = {};

  presetKeys.forEach((key) => {
    const templatePerms = PRESET_TEMPLATES[key].permissions;
    Object.keys(templatePerms).forEach((moduleKey) => {
      const perm = templatePerms[moduleKey];
      if (!result[moduleKey]) {
        result[moduleKey] = { ...perm };
      } else {
        result[moduleKey] = {
          canCreate: result[moduleKey].canCreate || perm.canCreate,
          canRead: result[moduleKey].canRead || perm.canRead,
          canUpdate: result[moduleKey].canUpdate || perm.canUpdate,
          canDelete: result[moduleKey].canDelete || perm.canDelete,
        };
      }
    });
  });

  return result;
}

function parseWorkerPermissions(permissions: any[]): ModulePermissions {
  const perms: ModulePermissions = {};
  permissions.forEach((perm: any) => {
    const spanishModuleName = mapEnglishToSpanish(perm.moduleName);
    perms[spanishModuleName] = {
      canCreate: perm.canCreate,
      canRead: perm.canRead,
      canUpdate: perm.canUpdate,
      canDelete: perm.canDelete,
    };
  });
  return perms;
}

function matchesPresetCandidate(perms: ModulePermissions, cand: PresetKey): boolean {
  const candPerms = PRESET_TEMPLATES[cand].permissions;
  return Object.keys(candPerms).every((mod) => {
    const target = perms[mod];
    const source = candPerms[mod];
    if (!target) return false;
    return (
      (!source.canCreate || target.canCreate) &&
      (!source.canRead || target.canRead) &&
      (!source.canUpdate || target.canUpdate) &&
      (!source.canDelete || target.canDelete)
    );
  });
}

function detectMatchingPresets(perms: ModulePermissions): PresetKey[] {
  if (arePermissionsEqual(perms, PRESET_TEMPLATES.acceso_total.permissions)) {
    return ['acceso_total'];
  }
  const totalWithDelete = mergePermissions(['acceso_total', 'eliminacion_registros'], {});
  if (arePermissionsEqual(perms, totalWithDelete)) {
    return ['acceso_total', 'eliminacion_registros'];
  }

  const candidates: PresetKey[] = [
    'crianza',
    'crianza_avanzada',
    'gestion_control',
    'edicion_registros',
    'eliminacion_registros',
  ];
  const matching = candidates.filter((cand) => matchesPresetCandidate(perms, cand));

  if (matching.length > 0) {
    const merged = mergePermissions(matching, {});
    if (arePermissionsEqual(perms, merged)) {
      return matching;
    }
  }
  return [];
}

export function EditWorkerModal({ open, onClose, worker, onSave }: Readonly<EditWorkerModalProps>) {
  const [permissions, setPermissions] = useState<ModulePermissions>({});
  const [selectedCages, setSelectedCages] = useState<number[]>([]);
  const [occupiedCages, setOccupiedCages] = useState<any[]>([]);
  const [loadingCages, setLoadingCages] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cageSearch, setCageSearch] = useState('');
  const [showCageDropdown, setShowCageDropdown] = useState(false);

  const cageDropdownRef = useRef<HTMLDivElement>(null);
  const cageMenuRef = useRef<HTMLDivElement>(null);
  const baselinePermissionsRef = useRef<ModulePermissions>({});
  const [selectedPresets, setSelectedPresets] = useState<PresetKey[]>([]);

  const handleTogglePreset = (presetKey: PresetKey) => {
    let nextSelected: PresetKey[] = [];

    if (presetKey === 'acceso_total') {
      const hasDeletePreset = selectedPresets.includes('eliminacion_registros');
      if (selectedPresets.includes('acceso_total')) {
        nextSelected = hasDeletePreset ? ['eliminacion_registros'] : [];
      } else {
        nextSelected = hasDeletePreset ? ['acceso_total', 'eliminacion_registros'] : ['acceso_total'];
      }
    } else if (presetKey === 'eliminacion_registros') {
      nextSelected = selectedPresets.includes('eliminacion_registros')
        ? selectedPresets.filter((k) => k !== 'eliminacion_registros')
        : [...selectedPresets, 'eliminacion_registros'];
    } else {
      const withoutTotal = selectedPresets.filter((k) => k !== 'acceso_total');
      nextSelected = withoutTotal.includes(presetKey)
        ? withoutTotal.filter((k) => k !== presetKey)
        : [...withoutTotal, presetKey];
    }

    setSelectedPresets(nextSelected);

    if (nextSelected.length === 0) {
      setPermissions({ ...baselinePermissionsRef.current });
    } else {
      const newPerms = mergePermissions(nextSelected, baselinePermissionsRef.current);
      setPermissions(newPerms);
    }
  };

  useEffect(() => {
    const loadWorkerData = async () => {
      if (open && worker) {
        try {
          const workerData = await farmMemberService.getWorkerById(worker.id);

          if (workerData.permissions && workerData.permissions.length > 0) {
            const perms = parseWorkerPermissions(workerData.permissions);
            setPermissions(perms);
            baselinePermissionsRef.current = perms;
            setSelectedPresets(detectMatchingPresets(perms));
          } else {
            const defaultPerms: ModulePermissions = {
              alimentacion: {
                canCreate: true,
                canRead: true,
                canUpdate: false,
                canDelete: false,
              },
            };
            setPermissions(defaultPerms);
            baselinePermissionsRef.current = defaultPerms;
            setSelectedPresets([]);
          }

          if (workerData.assignedCages && workerData.assignedCages.length > 0) {
            setSelectedCages(workerData.assignedCages.map((wc: any) => wc.cageId));
          }

          await loadOccupiedCages();
        } catch (error) {
          console.error('Error al cargar datos del trabajador:', error);
        }
      }
    };

    void loadWorkerData();
  }, [open, worker]);

  const loadOccupiedCages = async () => {
    setLoadingCages(true);
    try {
      const assignedRabbits = await assignmentService.getAssignedRabbits();
      const cagesMap = new Map();
      assignedRabbits.forEach((rabbit: any) => {
        if (rabbit.cageId && !cagesMap.has(rabbit.cageId)) {
          cagesMap.set(rabbit.cageId, {
            id: rabbit.cageId,
            number: rabbit.cageNumber,
            type: rabbit.cageType
          });
        }
      });
      setOccupiedCages(Array.from(cagesMap.values()));
    } catch (error) {
      console.error('Error loading occupied cages:', error);
    } finally {
      setLoadingCages(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const permissionsArray = Object.keys(permissions).map(moduleName => ({
        moduleName: mapSpanishToEnglish(moduleName),
        canCreate: permissions[moduleName].canCreate,
        canRead: permissions[moduleName].canRead,
        canUpdate: permissions[moduleName].canUpdate,
        canDelete: permissions[moduleName].canDelete,
      }));

      await onSave({
        permissions: permissionsArray,
        cageIds: selectedCages,
      });
      onClose();
    } catch (error) {
      console.error('Error saving worker:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleCageSelect = (cage: any) => {
    if (!selectedCages.includes(cage.id)) {
      setSelectedCages([...selectedCages, cage.id]);
    }
    setCageSearch('');
    setShowCageDropdown(false);
  };

  const handleCageRemove = (cageId: number) => {
    setSelectedCages(selectedCages.filter(id => id !== cageId));
  };

  const handleClearAllPermissions = () => {
    setPermissions({});
    setSelectedPresets([]);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!cageDropdownRef.current?.contains(target) && !cageMenuRef.current?.contains(target)) {
        setShowCageDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredCages = occupiedCages.filter(c => {
    const clean = cageSearch.trim().toLowerCase().replace(/^jaula\s*/i, '');
    const matchesSearch = clean === '' || c.number.toString() === clean || c.number.toString().includes(clean) || c.type.toLowerCase().includes(clean);
    const notSelected = !selectedCages.includes(c.id);
    return matchesSearch && notSelected;
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Editar Trabajador: ${worker?.profile?.fullName}`}
      size="xl"
    >
      <div className="space-y-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h3 className="font-semibold text-main">Jaulas Asignadas</h3>
            {occupiedCages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (selectedCages.length === occupiedCages.length) {
                    setSelectedCages([]);
                  } else {
                    setSelectedCages(occupiedCages.map(c => c.id));
                  }
                }}
                className="text-xs font-semibold text-primary-600 dark:text-primary-400 hover:underline cursor-pointer"
              >
                {selectedCages.length === occupiedCages.length ? 'Quitar todas' : 'Seleccionar todas'}
              </button>
            )}
          </div>
          <div className="relative" ref={cageDropdownRef}>
            <Input
              placeholder="Busca por número o tipo de jaula"
              autoComplete="off"
              value={cageSearch}
              onChange={(e) => {
                setCageSearch(e.target.value);
                setShowCageDropdown(true);
              }}
              onFocus={() => setShowCageDropdown(true)}
              disabled={loadingCages}
            />
            <DropdownPortal
              anchorRef={cageDropdownRef}
              open={showCageDropdown}
              menuRef={cageMenuRef}
              maxHeight={240}
              className="border border-default rounded-lg bg-card shadow-lg divide-y divide-default"
            >
              {(() => {
                if (loadingCages) return <p className="text-muted text-sm p-3">Cargando jaulas...</p>;
                if (filteredCages.length === 0) return <p className="text-muted text-sm p-3">No hay jaulas disponibles</p>;
                return filteredCages.map(cage => (
                  <button
                    key={cage.id}
                    type="button"
                    onClick={() => handleCageSelect(cage)}
                    className="w-full text-left px-3.5 py-2.5 text-main hover:bg-theme-surface dark:hover:bg-slate-800/80 focus:bg-theme-surface dark:focus:bg-slate-800/80 outline-none text-sm transition-colors cursor-pointer block bg-transparent"
                  >
                    {cage.number} - {cage.type.charAt(0).toUpperCase() + cage.type.slice(1)}
                  </button>
                ));
              })()}
            </DropdownPortal>
          </div>
          {selectedCages.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {selectedCages.map(id => {
                const cage = occupiedCages.find(c => c.id === id);
                if (!cage) return null;
                return (
                  <div key={`cage-${id}`} className="flex items-center gap-1 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-400 px-2.5 py-1 rounded text-sm font-medium">
                    <span>{cage.number}</span>
                    <button
                      type="button"
                      onClick={() => handleCageRemove(id)}
                      className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-200 font-bold ml-0.5"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {occupiedCages.length === 0 && !loadingCages && (
            <p className="text-sm text-muted text-center py-4">
              No hay jaulas con conejos asignados en este galpón.
            </p>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="font-semibold text-main">Perfiles de Permisos</h3>
            {selectedPresets.length > 0 && (
              <button
                type="button"
                onClick={handleClearAllPermissions}
                className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                Quitar selección
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {(Object.keys(PRESET_TEMPLATES) as PresetKey[]).map((key) => {
              const preset = PRESET_TEMPLATES[key];
              const Icon = preset.icon;
              const isSelected = selectedPresets.includes(key);

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleTogglePreset(key)}
                  aria-pressed={isSelected}
                  className={cn(
                    'group relative p-3.5 rounded-xl border text-left transition-all duration-200 outline-none cursor-pointer flex flex-col gap-2.5',
                    isSelected
                      ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-500/80 shadow-sm ring-1 ring-emerald-500/40'
                      : 'border-default bg-card hover:bg-theme-surface hover:border-strong dark:hover:border-slate-700'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={cn(
                          'w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                          isSelected
                            ? 'bg-emerald-500 text-white dark:bg-emerald-600'
                            : 'bg-theme-surface text-muted group-hover:text-main dark:bg-slate-800'
                        )}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <h4
                        className={cn(
                          'text-sm font-semibold leading-snug truncate',
                          isSelected ? 'text-emerald-900 dark:text-emerald-200' : 'text-main'
                        )}
                      >
                        {preset.name}
                      </h4>
                    </div>

                    <div
                      className={cn(
                        'w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors',
                        isSelected
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-strong bg-transparent'
                      )}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {preset.items.map((item) => (
                      <span
                        key={item}
                        className={cn(
                          'text-[11px] font-medium px-2 py-0.5 rounded-md border',
                          isSelected
                            ? 'bg-emerald-100/80 border-emerald-300/70 text-emerald-900 dark:bg-emerald-900/40 dark:border-emerald-700/60 dark:text-emerald-200'
                            : 'bg-theme-surface border-default text-muted dark:bg-slate-800/80'
                        )}
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-4 border-t border-strong">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? 'Guardando...' : 'Guardar Cambios'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
