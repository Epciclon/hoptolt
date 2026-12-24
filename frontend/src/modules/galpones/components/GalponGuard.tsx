'use client';

import { useActiveGalpon } from '../hooks/useActiveGalpon';
import { useAuthContext } from '@/modules/auth/contexts/AuthContext';
import { Alert, Card } from '@/shared/ui';
import { SelectActiveGalpon } from './SelectActiveGalpon';

interface GalponGuardProps {
  children: React.ReactNode;
  requireGalpon?: boolean;
  customMessage?: string;
  customDescription?: string;
}

export function GalponGuard({ children, requireGalpon = true, customMessage, customDescription }: Readonly<GalponGuardProps>) {
  const { user } = useAuthContext();
  const { activeGalpon, loading } = useActiveGalpon();

  if (!requireGalpon) {
    return <>{children}</>;
  }

  if (loading && !user?.activeGalponId) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500 mx-auto mb-4"></div>
          <p className="text-muted">Cargando...</p>
        </div>
      </div>
    );
  }

  if (!activeGalpon && !user?.activeGalponId) {
    return (
      <div className="p-4 max-w-4xl mx-auto">
        <Alert
          variant="error"
          message={customMessage || "No hay galpón seleccionado"}
        />
        <div className="mt-4 mb-6">
          <p className="text-muted text-sm mb-4">
            {customDescription || "Selecciona uno de los galpones disponibles para continuar."}
          </p>
        </div>
        <Card>
          <div className="p-4">
            <SelectActiveGalpon />
          </div>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
