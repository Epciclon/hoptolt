'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Input, Button } from '@/shared/ui';
import { ImagePlaceholder } from '@/shared/ui/ImagePlaceholder';
import { raceService } from '../services/race.service';
import { useToast } from '@/shared/contexts/ToastContext';
import type { Race } from '../types/race.types';
import { useState, useRef, useEffect } from 'react';
import { useSupabase } from '../../../hooks/useSupabase';
import { X, Upload } from 'lucide-react';
import Image from 'next/image';
import { useQueryClient } from '@tanstack/react-query';

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres.')
    .max(100, 'Máximo 100 caracteres.')
    .regex(/^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+$/, 'Solo se permiten letras y espacios.'),
  description: z
    .string()
    .trim()
    .min(3, 'La descripción es obligatoria.')
    .max(150, 'Máximo 150 caracteres.')
    .regex(/^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+$/, 'Solo se permiten letras y espacios.'),
  imageUrl: z.string().nullable().optional(),
});

type FormValues = z.infer<typeof schema>;

interface RaceFormProps {
  mode: 'create' | 'edit';
  defaultValues?: Race;
  raceId?: number;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function RaceForm({ mode, defaultValues, raceId, onSuccess, onCancel }: Readonly<RaceFormProps>) {

  const { showToast } = useToast();
  const [imageUrl, setImageUrl] = useState<string | undefined>();
  const [originalImageUrl, setOriginalImageUrl] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { uploadRaceImage, deleteRaceImage } = useSupabase();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (mode === 'edit' && defaultValues) {
      setImageUrl(defaultValues.imageUrl);
      setOriginalImageUrl(defaultValues.imageUrl);
    }
  }, [mode, defaultValues]);

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    reValidateMode: 'onChange',
    defaultValues: defaultValues
      ? { name: defaultValues.name, description: defaultValues.description, imageUrl: defaultValues.imageUrl }
      : undefined,
  });

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const url = await uploadRaceImage(file);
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
      const dataToSend = { ...values, imageUrl };
      if (mode === 'create') {
        await raceService.create(dataToSend);
        showToast('Raza registrada exitosamente.', 'success');
        reset();
        setImageUrl(undefined);
      } else {
        const updateData: any = { name: values.name.trim(), description: values.description.trim() };
        if (imageUrl !== originalImageUrl) {
          updateData.imageUrl = imageUrl || null;
          if (originalImageUrl) {
            const encodedFileName = originalImageUrl.split('/').pop();
            if (encodedFileName) {
              const decodedFileName = decodeURIComponent(encodedFileName);
              await deleteRaceImage(decodedFileName).catch(console.error);
            }
          }
        }
        await raceService.update(raceId!, updateData);
        showToast('Raza actualizada exitosamente.', 'success');
      }
      queryClient.invalidateQueries({ queryKey: ['races'] });
      queryClient.invalidateQueries({ queryKey: ['rabbits'] });
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
      queryClient.invalidateQueries({ queryKey: ['assignedRabbits'] });
      queryClient.invalidateQueries({ queryKey: ['availableRabbits'] });
      onSuccess?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al guardar la raza.', 'error');
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <Input
        label="Nombre de la raza"
        required
        placeholder="Ej: Nueva Zelanda"
        error={errors.name?.message}
        {...register('name')}
      />
      {mode === 'edit' && (
        <p className="text-xs text-muted -mt-3">
          Al cambiar el nombre se actualizarán automáticamente los conejos y códigos asociados sin cruzarlos con otras razas.
        </p>
      )}

      <Input
        label="Descripción"
        required
        placeholder="Breve descripción de la raza"
        error={errors.description?.message}
        {...register('description')}
      />

      <div>
        <span className="block text-sm font-medium text-muted mb-2">Imagen de la raza</span>
        {imageUrl ? (
          <div className="mb-3 relative w-full h-64 border border-default rounded-lg overflow-hidden bg-theme-surface">
            <Image
              src={imageUrl}
              alt="Imagen de la raza"
              fill
              unoptimized
              priority={true}
              className="object-contain rounded-lg"
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            />

            <button
              type="button"
              onClick={handleRemoveImage}
              className="absolute top-2 right-2 bg-rose-600 hover:bg-rose-700 text-white p-1.5 rounded-full shadow-md transition-colors z-10"
              title="Quitar imagen"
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
          className="hidden" />

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-default bg-theme-surface hover:bg-slate-100 dark:hover:bg-slate-800 text-main text-sm font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
          >
            <Upload size={16} className="text-primary-500 shrink-0" />
            <span>{imageUrl ? 'Cambiar imagen' : 'Seleccionar imagen'}</span>
          </button>
          {uploading ? (
            <span className="text-xs text-primary-500 font-medium flex items-center gap-1.5">
              <div className="w-3.5 h-3.5 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
              Subiendo imagen...
            </span>
          ) : (
            <span className="text-xs text-muted truncate max-w-full">
              {imageUrl ? 'Fotografía lista' : 'Formatos JPG, PNG o WebP'}
            </span>
          )}
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" loading={isSubmitting} disabled={uploading}>
          {mode === 'create' ? 'Registrar Raza' : 'Guardar Cambios'}
        </Button>
      </div>
    </form>
  );
}
