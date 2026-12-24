'use client';

import { useEffect, useState, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Input, Select, Button } from '@/shared/ui';
import { Dices, X, Upload } from 'lucide-react';
import { useToast } from '@/shared/contexts/ToastContext';
import { rabbitService } from '../services/rabbit.service';
import { raceService } from '@/modules/races/services/race.service';
import { assignmentService } from '@/modules/assignments/services/assignment.service';
import type { Rabbit } from '../types/rabbit.types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthContext } from '@/modules/auth/contexts/AuthContext';
import { useSupabase } from '@/hooks/useSupabase';
import { ImagePlaceholder } from '@/shared/ui/ImagePlaceholder';
import Image from 'next/image';
import { calculateEstimatedWeight, calculateAgeMonths } from '@/modules/growth/utils/growthEstimations';

const schema = z.object({
  race: z.string().min(1, 'Selecciona una raza.'),
  code: z.string().optional(),
  name: z.string().min(1, 'El nombre es obligatorio.').max(50, 'Máximo 50 caracteres.'),
  sex: z.enum(['macho', 'hembra'], { required_error: 'Selecciona el género.' }),
  birthDate: z.string().min(1, 'La fecha de nacimiento es obligatoria.'),
  weight: z.coerce.number().min(0.01, 'Mínimo 0.01 kg.').max(5.5, 'Máximo 5.5 kg.'),
  purpose: z.enum(['Reproducción', 'Engorde'], { required_error: 'Selecciona el propósito.' }),
});

type FormValues = z.infer<typeof schema>;

interface RabbitFormProps {
  mode: 'create' | 'edit';
  defaultValues?: Partial<Rabbit>;
  rabbitId?: number;
  onSuccess?: (rabbit?: Rabbit) => void | Promise<void>;
  onCancel?: () => void;
  hideCancel?: boolean;
  readOnlyRace?: boolean;
  suppressSuccessToast?: boolean;
  resetOnSuccess?: boolean;
}

export function RabbitForm({
  mode,
  defaultValues,
  rabbitId,
  onSuccess,
  onCancel,
  hideCancel,
  readOnlyRace,
  suppressSuccessToast = false,
  resetOnSuccess = true,
}: Readonly<RabbitFormProps>) {
  const { user } = useAuthContext();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [imageUrl, setImageUrl] = useState<string | undefined>();
  const [originalImageUrl, setOriginalImageUrl] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const [selectedCageId, setSelectedCageId] = useState<string>('');
  const createAnotherRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { uploadRabbitImage, deleteRabbitImage } = useSupabase();
  const [suggestingName, setSuggestingName] = useState(false);

  const { data: racesData } = useQuery({
    queryKey: ['races', 'all'],
    queryFn: () => raceService.getAll({ page: 1, limit: 1000 }),
    staleTime: 1000 * 60 * 5,
  });
  const races = racesData?.races || [];

  const { data: operativeCages = [] } = useQuery({
    queryKey: ['operativeCages', user?.activeGalponId],
    queryFn: () => assignmentService.getOperativeCages(),
    enabled: mode === 'create' && !readOnlyRace && Boolean(user?.activeGalponId),
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    if (mode === 'edit' && defaultValues) {
      setImageUrl(defaultValues.imageUrl);
      setOriginalImageUrl(defaultValues.imageUrl);
    }
  }, [mode, defaultValues]);

  const { register, handleSubmit, reset, setValue, watch, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    reValidateMode: 'onChange',
    defaultValues: defaultValues ? {
      ...defaultValues,
      birthDate: defaultValues.birthDate ? new Date(defaultValues.birthDate).toISOString().split('T')[0] : '',
    } : undefined,
  });

  const selectedSex = watch('sex');
  const selectedRace = watch('race');
  const selectedPurpose = watch('purpose');
  const selectedBirthDate = watch('birthDate');

  useEffect(() => {
    if (mode === 'create' && !readOnlyRace && !selectedRace && races.length === 1) {
      setValue('race', races[0].name, { shouldValidate: true });
    }
  }, [mode, readOnlyRace, selectedRace, races, setValue]);

  const isInitialMountRef = useRef(true);
  const prevDateRef = useRef(defaultValues?.birthDate ? new Date(defaultValues.birthDate).toISOString().split('T')[0] : '');
  const prevPurposeRef = useRef(defaultValues?.purpose || '');

  useEffect(() => {
    if (!selectedPurpose || !selectedBirthDate) return;

    if (mode === 'create') {
      const age = calculateAgeMonths(selectedBirthDate);
      const estWeight = calculateEstimatedWeight(selectedPurpose, age);
      setValue('weight', estWeight, { shouldValidate: true });
    } else if (mode === 'edit') {
      if (isInitialMountRef.current) {
        isInitialMountRef.current = false;
        return;
      }
      if (selectedBirthDate !== prevDateRef.current || selectedPurpose !== prevPurposeRef.current) {
        prevDateRef.current = selectedBirthDate;
        prevPurposeRef.current = selectedPurpose;
        const age = calculateAgeMonths(selectedBirthDate);
        const estWeight = calculateEstimatedWeight(selectedPurpose, age);
        setValue('weight', estWeight, { shouldValidate: true });
      }
    }
  }, [selectedPurpose, selectedBirthDate, mode, setValue]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const url = await uploadRabbitImage(file);
      setImageUrl(url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al subir la imagen.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveImage = () => {
    setImageUrl(undefined);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const onSubmit = async (values: FormValues) => {
    try {
      if (mode === 'create') {
        const payload = {
          race: values.race,
          name: values.name,
          sex: values.sex,
          birthDate: values.birthDate,
          weight: Number.parseFloat(String(values.weight)),
          purpose: values.purpose,
          imageUrl: imageUrl || undefined,
        };
        const createdRabbit = await rabbitService.create(payload);

        let assignedOk = false;
        if (selectedCageId && createdRabbit?.id) {
          try {
            await assignmentService.assign({
              cageId: Number(selectedCageId),
              rabbitIds: [createdRabbit.id],
            });
            assignedOk = true;
          } catch (assignErr) {
            showToast(
              assignErr instanceof Error
                ? `Conejo creado, pero no se pudo asignar a la jaula: ${assignErr.message}`
                : 'Conejo creado, pero no se pudo asignar a la jaula.',
              'warning'
            );
          }
        }

        if (!suppressSuccessToast) {
          showToast(
            assignedOk ? 'Conejo registrado y asignado a la jaula.' : 'Conejo registrado exitosamente.',
            'success'
          );
        }

        queryClient.invalidateQueries({ queryKey: ['rabbits'] });
        queryClient.invalidateQueries({ queryKey: ['dashboardCalendar'] });
        queryClient.invalidateQueries({ queryKey: ['assignments'] });
        queryClient.invalidateQueries({ queryKey: ['assignedRabbits'] });
        queryClient.invalidateQueries({ queryKey: ['availableRabbits'] });
        queryClient.invalidateQueries({ queryKey: ['operativeCages'] });
        queryClient.invalidateQueries({ queryKey: ['cages'] });

        const keepCreating = createAnotherRef.current;
        createAnotherRef.current = false;

        if (keepCreating) {
          reset({
            race: values.race,
            birthDate: values.birthDate,
            purpose: values.purpose,
            sex: values.sex,
            weight: values.weight,
            name: '',
          });
          setImageUrl(undefined);
          setSelectedCageId('');
          return;
        }

        await onSuccess?.(createdRabbit);
        if (resetOnSuccess) {
          reset();
          setImageUrl(undefined);
          setSelectedCageId('');
        }
      } else {
        const updateData: any = {
          name: values.name,
          sex: values.sex,
          birthDate: values.birthDate,
          weight: values.weight,
          purpose: values.purpose,
        };
        if (imageUrl !== originalImageUrl) {
          if (originalImageUrl) {
            const encodedFileName = originalImageUrl.split('/').pop();
            if (encodedFileName) {
              const decodedFileName = decodeURIComponent(encodedFileName);
              await deleteRabbitImage(decodedFileName).catch(console.error);
            }
          }
          updateData.imageUrl = imageUrl || null;
        }
        await rabbitService.update(rabbitId!, updateData);
        showToast('Conejo actualizado exitosamente.', 'success');
        queryClient.invalidateQueries({ queryKey: ['rabbits'] });
        queryClient.invalidateQueries({ queryKey: ['dashboardCalendar'] });
        queryClient.invalidateQueries({ queryKey: ['rabbitGrowth', rabbitId] });
        queryClient.invalidateQueries({ queryKey: ['assignments'] });
        queryClient.invalidateQueries({ queryKey: ['assignedRabbits'] });
        queryClient.invalidateQueries({ queryKey: ['availableRabbits'] });
        await onSuccess?.();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al guardar el conejo.', 'error');
    }
  };

  const suggestName = async () => {
    if (!selectedSex) return;
    setSuggestingName(true);
    try {
      const name = await rabbitService.suggestName(selectedSex);
      setValue('name', name, { shouldValidate: true });
    } catch (err) {
      console.error(err);
      showToast('No se pudo generar el nombre.', 'error');
    } finally {
      setSuggestingName(false);
    }
  };

  const getSubmitLabel = () => {
    if (isSubmitting) return 'Guardando...';
    return mode === 'create' ? 'Registrar Conejo' : 'Guardar Cambios';
  };

  const raceOptions = races.map((r) => ({ value: r.name, label: r.name }));
  const sexOptions = [
    { value: 'macho', label: 'Macho' },
    { value: 'hembra', label: 'Hembra' },
  ];
  const purposeOptions = [
    { value: 'Reproducción', label: 'Reproducción' },
    { value: 'Engorde', label: 'Engorde' },
  ];

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      {mode === 'edit' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <span className="block text-sm font-medium text-muted mb-1">Código</span>
            <div className="px-3 py-2.5 bg-theme-surface border border-strong rounded-lg text-main font-semibold">
              {defaultValues?.code}
            </div>
          </div>
          <div>
            <span className="block text-sm font-medium text-muted mb-1">Raza</span>
            <div className="px-3 py-2.5 bg-theme-surface border border-strong rounded-lg text-main">
              {defaultValues?.race}
            </div>
          </div>
        </div>
      ) : (
        <Select
          label="Raza"
          required
          options={raceOptions}
          placeholder="Selecciona una raza"
          error={errors.race?.message}
          value={selectedRace || ''}
          onChange={(e) => setValue('race', e.target.value, { shouldValidate: true })}
          disabled={readOnlyRace}
        />
      )}

      <Select
        label="Género"
        required
        options={sexOptions}
        placeholder="Selecciona el género"
        error={errors.sex?.message}
        value={selectedSex || ''}
        onChange={(e) => setValue('sex', e.target.value as 'macho' | 'hembra', { shouldValidate: true })}
      />

      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Input
            label="Nombre del conejo"
            required
            placeholder="Ej: Pipo, Luna"
            error={errors.name?.message}
            {...register('name')}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          icon={<Dices size={16} />}
          onClick={suggestName}
          disabled={!selectedSex || suggestingName}
          loading={suggestingName}
          title="Sugerir nombre según el género"
          className="mb-[1px]"
        >
          Sugerir
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="Fecha de nacimiento"
          type="date"
          required
          error={errors.birthDate?.message}
          {...register('birthDate')}
        />
        <Select
          label="Propósito"
          required
          options={purposeOptions}
          placeholder="Selecciona el propósito"
          error={errors.purpose?.message}
          value={selectedPurpose || ''}
          onChange={(e) => setValue('purpose', e.target.value as 'Reproducción' | 'Engorde', { shouldValidate: true })}
        />
      </div>

      <Input
        label="Peso en kg"
        type="number"
        step="0.01"
        required
        min={0.01}
        max={5.5}
        error={errors.weight?.message}
        {...register('weight')}
      />

      {mode === 'create' && !readOnlyRace && operativeCages.length > 0 && (
        <Select
          label="Asignar a jaula ahora"
          options={operativeCages.map((c: any) => ({
            value: String(c.id),
            label: `Jaula ${c.number} - ${c.type} - ${c.assignedCount || 0}/${c.capacity}`,
          }))}
          placeholder="Sin asignar por ahora"
          value={selectedCageId}
          onChange={(e) => setSelectedCageId(e.target.value)}
        />
      )}

      <div className="border-t border-default pt-3 mt-1">
        <span className="block text-sm font-medium text-muted mb-2">Fotografía del conejo</span>
        {imageUrl ? (
          <div className="mb-3 relative w-full h-64 border border-default rounded-lg overflow-hidden bg-theme-surface">
            <Image
              src={imageUrl}
              alt="Foto del conejo"
              fill
              unoptimized
              loading="lazy"
              className="object-contain rounded-lg"
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            />
            <button
              type="button"
              onClick={handleRemoveImage}
              className="absolute top-2 right-2 bg-rose-600 hover:bg-rose-700 text-white p-1.5 rounded-full shadow-md transition-colors z-10"
              title="Quitar fotografía"
            >
              <X size={16} />
            </button>
          </div>
        ) : (
          <div className="mb-3">
            <ImagePlaceholder size="lg" />
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageUpload}
          disabled={uploading}
          className="hidden"
        />
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-default bg-theme-surface hover:bg-slate-100 dark:hover:bg-slate-800 text-main text-sm font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
          >
            <Upload size={16} className="text-primary-500 shrink-0" />
            <span>{imageUrl ? 'Cambiar fotografía' : 'Seleccionar fotografía'}</span>
          </button>
          {uploading ? (
            <span className="text-xs text-primary-500 font-medium flex items-center gap-1.5">
              <div className="w-3.5 h-3.5 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
              Subiendo fotografía...
            </span>
          ) : (
            <span className="text-xs text-muted truncate max-w-full">
              {imageUrl ? 'Fotografía lista' : 'Formatos JPG, PNG o WebP'}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-3 justify-end pt-4 border-t border-default">
        {!hideCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isSubmitting || uploading}
          >
            Cancelar
          </Button>
        )}
        {mode === 'create' && !readOnlyRace && (
          <Button
            type="submit"
            variant="outline"
            disabled={isSubmitting || uploading}
            onClick={() => {
              createAnotherRef.current = true;
            }}
          >
            Guardar y crear otro
          </Button>
        )}
        <Button
          type="submit"
          variant="primary"
          disabled={isSubmitting || uploading}
          onClick={() => {
            createAnotherRef.current = false;
          }}
        >
          {getSubmitLabel()}
        </Button>
      </div>
    </form>
  );
}
