'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { Card, CardHeader } from '@/shared/ui';
import { Rabbit, Activity, Heart, Baby } from 'lucide-react';
import { useActiveGalpon, useGalponStats } from '@/modules/galpones/hooks/useActiveGalpon';
import type { GalponStats } from '@/modules/galpones/types/galpon.types';
import { DashboardCalendar } from '@/modules/reproduction/components/DashboardCalendar';
import { InvitationBanner } from '@/modules/invitation/components/InvitationBanner';
import { useAuthContext } from '@/modules/auth/contexts/AuthContext';
import { usePermissions } from '@/modules/farmMember/hooks/usePermissions';

const statsMeta = [
  { key: 'maleRabbits' as keyof GalponStats, label: 'Conejos Machos', href: '/dashboard/rabbits', icon: Rabbit, color: 'text-indigo-500 dark:text-indigo-400', bg: 'bg-indigo-50 dark:bg-indigo-900/40' },
  { key: 'femaleRabbits' as keyof GalponStats, label: 'Conejas Hembras', href: '/dashboard/rabbits', icon: Rabbit, color: 'text-emerald-500 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-900/40' },
  { key: 'plannedBirths' as keyof GalponStats, label: 'Partos Planeados', href: '/dashboard/reproduction', icon: Baby, color: 'text-blue-500 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-900/40' },
  { key: 'lactatingFemales' as keyof GalponStats, label: 'Conejas en Lactancia', href: '/dashboard/reproduction', icon: Activity, color: 'text-pink-500 dark:text-pink-400', bg: 'bg-pink-50 dark:bg-pink-900/40' },
  { key: 'matingFemales' as keyof GalponStats, label: 'Conejas en Monta', href: '/dashboard/reproduction', icon: Heart, color: 'text-amber-500 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-900/40' },
];

function DashboardHomeContent() {
  const { user } = useAuthContext();
  const { hasPermission, loading: permissionsLoading } = usePermissions();
  const { activeGalpon, loading: galponLoading } = useActiveGalpon();
  const effectiveGalponId = activeGalpon?.id ?? user?.activeGalponId ?? undefined;
  const { stats, loading: loadingStats } = useGalponStats(effectiveGalponId);
  const canViewReproduction = !permissionsLoading && hasPermission('reproduction');

  const isLoading = (galponLoading && !effectiveGalponId) || loadingStats;

  return (
    <div>
      <InvitationBanner />
      <div className="mb-5 sm:mb-6 px-1.5 sm:px-0">
        <h2 className="text-xl sm:text-2xl font-bold text-main">
          ¡Hola {user?.fullName?.split(' ')[0] || 'Criador'}, bienvenido a Hoptolt!
        </h2>
        <p className="text-sm sm:text-base text-muted mt-1">
          {activeGalpon
            ? `Panel de control y estado de tu galpón activo: ${activeGalpon.name}`
            : 'Selecciona un galpón para empezar'}
        </p>
      </div>

      <Card>
        <CardHeader
          title={canViewReproduction ? "Calendario de Eventos" : "Calendario General"}
          subtitle={canViewReproduction ? "Alterna entre las vistas para ver los partos, destetes o conejas en celo." : undefined}
          tutorialUrl="https://youtu.be/x7AUSHSb-3A"
        />
        <div className="px-1 pb-1">
          <Suspense fallback={
            <div className="flex items-center justify-center py-20">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-500" />
            </div>
          }>
            <DashboardCalendar />
          </Suspense>
        </div>
      </Card>

      <div className="mt-8 mb-4">
        <h3 className="text-xl font-bold text-main">Estado de Población</h3>
        <p className="text-sm text-muted">Resumen actual de los animales registrados en tu galpón.</p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4 mb-6">
        {statsMeta.map((stat, idx) => {
          const Icon = stat.icon;
          const value = stats ? stats[stat.key] : null;
          const isLastOdd = idx === statsMeta.length - 1;
          return (
            <Link key={stat.label} href={stat.href} className={`block group ${isLastOdd ? 'col-span-2 sm:col-span-1' : ''}`}>
              <Card padding="sm" className="h-full transition-all group-hover:border-primary-400 group-hover:shadow-md">
                <div className="flex items-center justify-between gap-2">
                  <div className={`p-2 sm:p-2.5 rounded-xl ${stat.bg} shrink-0`}>
                    <Icon size={20} className={stat.color} />
                  </div>
                  {isLoading ? (
                    <div className="h-7 w-10 bg-slate-200 dark:bg-slate-700 rounded animate-pulse shrink-0" />
                  ) : (
                    <p className="text-xl sm:text-2xl font-bold text-main shrink-0 leading-none">
                      {value ?? '-'}
                    </p>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-muted mt-2 font-medium leading-tight group-hover:text-main transition-colors">
                  {stat.label}
                </p>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export default function DashboardHome() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500" />
      </div>
    }>
      <DashboardHomeContent />
    </Suspense>
  );
}
