'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { usePermissions } from '@/modules/farmMember/hooks/usePermissions';

const routeToPermissionMap: Record<string, string> = {
  '/dashboard/cages': 'cages',
  '/dashboard/races': 'races',
  '/dashboard/rabbits': 'rabbits',
  '/dashboard/genealogy': 'genealogy',
  '/dashboard/assignments': 'assignments',
  '/dashboard/feeding': 'feeding',
  '/dashboard/vaccination': 'vaccination',
  '/dashboard/deworming': 'deworming',
  '/dashboard/cleaning': 'cleaning',
  '/dashboard/mortality': 'mortality',
  '/dashboard/reproduction': 'reproduction',
  '/dashboard/users': 'farmMembers',
  '/dashboard/reports': 'reports',
  '/dashboard/reportes': 'reports',
};

interface PermissionGuardProps {
  children: React.ReactNode;
  requiredPermission?: string;
}

export function PermissionGuard({ children, requiredPermission }: Readonly<PermissionGuardProps>) {
  const router = useRouter();
  const pathname = usePathname();
  const { hasPermission, role, loading } = usePermissions();

  useEffect(() => {
    if (loading) return;

    if (role === 'owner') return;

    const matchedRoute = Object.keys(routeToPermissionMap)
      .sort((a, b) => b.length - a.length)
      .find(route => pathname === route || pathname.startsWith(route + '/'));

    const permission = requiredPermission || (matchedRoute ? routeToPermissionMap[matchedRoute] : undefined);

    if (!permission) return;

    if (!hasPermission(permission)) {
      router.replace('/dashboard');
    }
  }, [hasPermission, role, loading, requiredPermission, pathname, router]);

  if (loading) return null;

  return <>{children}</>;
}
