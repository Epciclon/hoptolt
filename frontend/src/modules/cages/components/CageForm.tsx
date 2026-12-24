'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useEffect } from 'react';
import { Input, Select, Button } from '@/shared/ui';
import { cageService } from '../services/cage.service';
import { useActiveGalpon } from '@/modules/galpones/hooks/useActiveGalpon';
import { useToast } from '@/shared/contexts/ToastContext';
import type { Cage } from '../types/cage.types';
import { useQueryClient } from '@tanstack/react-query';

const schema = z.object({
  quantity: z.coerce.number({
    invalid_type_error: 'La cantidad es obligatoria'
  }).int('La cantidad debe ser un entero').min(1, 'La cantidad debe ser mayor o igual a 1').max(900, 'Máximo 900 jaulas por lote'),
  type: z.enum(['engorde', 'reproducción'], {
    errorMap: () => ({ message: 'El tipo de jaula debe ser engorde o reproducción' })
  }),
  capacity: z.coerce.number({
    invalid_type_error: 'La capacidad es obligatoria'
  }).int('La capacidad debe ser un entero').min(1, 'La capacidad debe ser mayor o igual a 1').max(12, 'La capacidad debe ser menor o igual a 12'),
  status: z.enum(['operativa', 'mantenimiento'], {
    errorMap: () => ({ message: 'El estado debe ser operativa o mantenimiento' })
  }),
}).refine(
  (data) => !(data.type === 'reproducción' && data.capacity !== 1),
  { message: 'La capacidad para reproducción debe ser 1.', path: ['capacity'] },
).refine(
  (data) => !(data.type === 'engorde' && (data.capacity < 1 || data.capacity > 12)),
  { message: 'La capacidad para engorde debe ser entre 1 y 12.', path: ['capacity'] },
);

type FormValues = z.infer<typeof schema>;

interface CageFormProps {
  defaultValues?: Partial<Cage>;
  cageId?: number;
  mode: 'create' | 'edit';
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function CageForm({ defaultValues, cageId, mode, onSuccess, onCancel }: Readonly<CageFormProps>) {
  const { activeGalpon } = useActiveGalpon();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const { register, handleSubmit, formState: { errors, isSubmitting }, watch, setValue } = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    reValidateMode: 'onChange',
    defaultValues: {
      quantity: 1,
      type: defaultValues?.type ?? 'reproducción',
      capacity: defaultValues?.capacity ?? 1,
      status: (defaultValues?.status as 'operativa' | 'mantenimiento') ?? 'operativa',
    },
  });

  const selectedType = watch('type');
  const selectedStatus = watch('status');

  useEffect(() => {
    if (selectedType === 'reproducción') {
      setValue('capacity', 1, { shouldValidate: true });
    }
  }, [selectedType, setValue]);

  const onSubmit = async (values: FormValues) => {
    try {
      if (mode === 'create') {
        if (!activeGalpon) {
          showToast('Debes seleccionar un galpón activo antes de crear una jaula.', 'error');
          return;
        }
        await cageService.create({ ...values, galponId: activeGalpon.id });
        showToast(values.quantity > 1 ? `${values.quantity} jaulas registradas exitosamente.` : 'Jaula registrada exitosamente.', 'success');
      } else {
        if (!activeGalpon) {
          showToast('Debes seleccionar un galpón activo antes de editar una jaula.', 'error');
          return;
        }
        await cageService.update(cageId!, { type: values.type, capacity: values.capacity, status: values.status, galponId: activeGalpon.id });
        showToast('Jaula actualizada exitosamente.', 'success');
      }
      queryClient.invalidateQueries({ queryKey: ['cages'] });
      queryClient.invalidateQueries({ queryKey: ['operativeCages'] });
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
      queryClient.invalidateQueries({ queryKey: ['assignedRabbits'] });
      onSuccess?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error inesperado.', 'error');
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      {mode === 'edit' ? (
        <div>
          <span className="block text-sm font-medium text-muted mb-1">Número de Jaula</span>
          <div className="px-3 py-2.5 bg-theme-surface border border-strong rounded-lg text-main font-semibold text-base">
            {defaultValues?.number}
          </div>
        </div>
      ) : (
        <Input
          label="Cantidad de Jaulas a crear"
          type="number"
          min={1}
          max={900}
          step={1}
          required
          placeholder="Entre 1 y 900"
          error={errors.quantity?.message}
          onKeyDown={(e) => {
            if (e.key === '-' || e.key === 'e' || e.key === 'E' || e.key === '+' || e.key === '.') {
              e.preventDefault();
            }
          }}
          {...register('quantity')}
        />
      )}

      <Select
        label={mode === 'create' ? 'Tipo de Jaulas' : 'Tipo de Jaula'}
        required
        options={[
          { value: 'reproducción', label: 'Reproducción' },
          { value: 'engorde', label: 'Engorde' },
        ]}
        value={selectedType}
        onChange={(e) => setValue('type', e.target.value as 'engorde' | 'reproducción', { shouldValidate: true })}
        error={errors.type?.message}
      />

      <Input
        label={mode === 'create' ? 'Capacidad por jaula' : 'Capacidad'}
        type="number"
        min={1}
        max={selectedType === 'reproducción' ? 1 : 12}
        step={1}
        required
        placeholder="Entre 1 y 12 para engorde"
        error={errors.capacity?.message}
        disabled={selectedType === 'reproducción'}
        onKeyDown={(e) => {
          if (e.key === '-' || e.key === 'e' || e.key === 'E' || e.key === '+' || e.key === '.') {
            e.preventDefault();
          }
        }}
        {...register('capacity')}
      />

      <Select
        label={mode === 'create' ? 'Estado de las Jaulas' : 'Estado de la Jaula'}
        required
        options={[
          { value: 'operativa', label: 'Operativa' },
          { value: 'mantenimiento', label: 'Mantenimiento' },
        ]}
        value={selectedStatus}
        onChange={(e) => setValue('status', e.target.value as 'operativa' | 'mantenimiento', { shouldValidate: true })}
        error={errors.status?.message}
      />

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {mode === 'create' ? 'Registrar Jaulas' : 'Guardar Cambios'}
        </Button>
      </div>
    </form>
  );
}
