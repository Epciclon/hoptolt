'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home, Box, Dna, Rabbit, Network, ArrowLeftRight,
  Utensils, Syringe, Pill, Sparkles, Skull,
  Heart, Users, FileText, Building2, ChevronDown,
  User, Menu,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePermissions } from '@/modules/farmMember/hooks/usePermissions';

interface NavChild {
  name: string;
  href: string;
}

interface NavItem {
  name: string;
  href?: string;
  icon: React.ElementType;
  children?: NavChild[];
}

const navigation: NavItem[] = [
  { name: 'Inicio', href: '/dashboard', icon: Home },
  {
    name: 'Gestionar Crianza',
    icon: Rabbit,
    children: [
      { name: 'Jaulas', href: '/dashboard/cages' },
      { name: 'Razas', href: '/dashboard/races' },
      { name: 'Conejos', href: '/dashboard/rabbits' },
      { name: 'Árbol Genealógico', href: '/dashboard/genealogy' },
      { name: 'Asignar Jaula', href: '/dashboard/assignments' },
      { name: 'Alimentación', href: '/dashboard/feeding' },
      { name: 'Vacunación', href: '/dashboard/vaccination' },
      { name: 'Desparasitación', href: '/dashboard/deworming' },
      { name: 'Limpieza', href: '/dashboard/cleaning' },
      { name: 'Mortalidad', href: '/dashboard/mortality' },
      { name: 'Reproducción y Parto', href: '/dashboard/reproduction' },
    ],
  },
  { name: 'Equipo de Trabajo', href: '/dashboard/users', icon: Users },
  { name: 'Reportes', href: '/dashboard/reportes', icon: FileText },
  { name: 'Galpones', href: '/dashboard/galpones', icon: Building2 },
];

const childIcons: Record<string, React.ElementType> = {
  Jaulas: Box, Razas: Dna, Conejos: Rabbit,
  'Árbol Genealógico': Network, 'Asignar Jaula': ArrowLeftRight,
  Alimentación: Utensils, Vacunación: Syringe, Desparasitación: Pill,
  Limpieza: Sparkles, Mortalidad: Skull,
  'Reproducción y Parto': Heart, 'Gestionar Usuarios': User,
};

const menuToPermissionMap: Record<string, string> = {
  'Jaulas': 'cages',
  'Razas': 'races',
  'Conejos': 'rabbits',
  'Árbol Genealógico': 'genealogy',
  'Asignar Jaula': 'assignments',
  'Alimentación': 'feeding',
  'Vacunación': 'vaccination',
  'Desparasitación': 'deworming',
  'Limpieza': 'cleaning',
  'Mortalidad': 'mortality',
  'Reproducción y Parto': 'reproduction',
  'Equipo de Trabajo': 'farmMembers',
};

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

export function Sidebar({ collapsed, onToggle }: Readonly<SidebarProps>) {
  const pathname = usePathname();
  const [openGroups, setOpenGroups] = useState<string[]>(['Gestionar Crianza']);
  const { hasPermission, role, loading } = usePermissions();

  const toggleGroup = (name: string) => {
    setOpenGroups((prev) =>
      prev.includes(name) ? prev.filter((g) => g !== name) : [...prev, name],
    );
  };

  const isActive = (href: string) => {
    if (href === '/dashboard') return pathname === '/dashboard';
    return pathname === href || pathname.startsWith(href + '/');
  };

  const filterNavigation = (items: NavItem[]): NavItem[] => {
    return items.filter(item => {
      if (role === 'owner') return true;

      if (item.name === 'Equipo de Trabajo' || item.name === 'Usuarios') {
        return false;
      }

      if (item.name === 'Reportes') {
        return hasPermission('reports');
      }

      if (item.name === 'Inicio' || item.name === 'Galpones') {
        return true;
      }

      if (item.children) {
        const filteredChildren = item.children.filter(child => {
          const permissionModule = menuToPermissionMap[child.name];
          if (!permissionModule) return true;
          return hasPermission(permissionModule);
        });

        return filteredChildren.length > 0;
      }

      const permissionModule = menuToPermissionMap[item.name];
      if (!permissionModule) return true;
      return hasPermission(permissionModule);
    }).map(item => {
      if (item.children) {
        return {
          ...item,
          children: item.children.filter(child => {
            const permissionModule = menuToPermissionMap[child.name];
            if (!permissionModule) return true;
            return hasPermission(permissionModule);
          })
        };
      }
      return item;
    });
  };

  const filteredNavigation = loading ? navigation : filterNavigation(navigation);

  return (
    <aside className={cn(
      "fixed left-0 top-0 h-full w-56 sm:w-60 max-w-[80vw] bg-sidebar flex flex-col z-50 overflow-hidden transition-all duration-300 shadow-2xl",
      collapsed ? "-translate-x-full" : "translate-x-0"
    )}>
      <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-white/10 flex items-center justify-between">
        <div>
          <h1 className="text-primary-400 font-bold text-sm sm:text-base tracking-widest uppercase">
            Hoptolt
          </h1>
          <p className="text-theme-faint text-[11px] sm:text-xs mt-0.5">Sistema de gestión de crianza</p>
        </div>
        <button type="button"
          onClick={onToggle}
          className="p-1.5 rounded-lg hover:bg-card/10 text-theme-faint hover:text-white transition-colors flex items-center justify-center"
          title="Ocultar menú"
        >
          <Menu size={18} />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto sidebar-scrollbar py-3 px-2 sm:px-3">
        {filteredNavigation.map((item) => {
          const Icon = item.icon;

          if (!item.children) {
            return (
              <Link
                key={item.name}
                href={item.href!}
                className={cn(
                  'flex items-center gap-2.5 sm:gap-3 px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-lg text-xs sm:text-sm font-medium mb-1 transition-all',
                  isActive(item.href!)
                    ? 'bg-primary-500 text-white shadow-sm hover:bg-primary-600'
                    : 'text-slate-300 hover:bg-card/10 hover:text-white',
                )}
              >
                <Icon size={16} className="shrink-0 sm:w-[18px] sm:h-[18px]" />
                {item.name}
              </Link>
            );
          }

          const isOpen = openGroups.includes(item.name);
          const hasActiveChild = item.children.some((c) => isActive(c.href));
          const getGroupButtonStateClass = () => {
            if (hasActiveChild && !isOpen) {
              return 'bg-primary-500 text-white shadow-sm hover:bg-primary-600';
            }
            if (hasActiveChild && isOpen) {
              return 'bg-primary-500/20 text-primary-300 font-semibold border border-primary-500/30';
            }
            return 'text-slate-300 hover:bg-card/10 hover:text-white';
          };

          return (
            <div key={item.name} className="mb-1">
              <button type="button"
                onClick={() => toggleGroup(item.name)}
                className={cn(
                  'w-full flex items-center gap-2.5 sm:gap-3 px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-all',
                  getGroupButtonStateClass(),
                )}
              >
                <Icon size={16} className="shrink-0 sm:w-[18px] sm:h-[18px]" />
                <span className="flex-1 text-left">{item.name}</span>
                <ChevronDown
                  size={14}
                  className={cn('transition-transform duration-200', isOpen && 'rotate-180')}
                />
              </button>

              {isOpen && (
                <div className="ml-3 sm:ml-4 pl-2 border-l border-white/10 mt-1 flex flex-col gap-1">
                  {item.children.map((child) => {
                    const ChildIcon = childIcons[child.name];
                    const active = isActive(child.href);
                    const isFirstCatalog = child.name === 'Jaulas';
                    const isFirstOperation = child.name === 'Alimentación';
                    return (
                      <div key={child.name}>
                        {isFirstCatalog && (
                          <p className="px-2.5 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Estructura
                          </p>
                        )}
                        {isFirstOperation && (
                          <p className="px-2.5 pt-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Operación diaria
                          </p>
                        )}
                        <Link
                          href={child.href}
                          className={cn(
                            'flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-all',
                            active
                              ? 'bg-primary-500 text-white shadow-sm font-semibold hover:bg-primary-600'
                              : 'text-slate-300 hover:bg-card/10 hover:text-white',
                          )}
                        >
                          {ChildIcon && <ChildIcon size={15} className="shrink-0" />}
                          {child.name}
                        </Link>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
