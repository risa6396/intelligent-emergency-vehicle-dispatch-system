import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, BarChart3, Bell, Building2, ClipboardList, LayoutDashboard, LogOut, Map as MapIcon, Menu, Moon, PlayCircle, Radio, Route, Settings, Siren, Sun, Truck, User as UserIcon, Users } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import Toasts from '../components/Toasts';
import { Button, cx } from '../components/ui';
import DemoPanel from '../features/settings/DemoPanel';
import { useRealtime } from '../hooks/useRealtime';
import { get, post } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useLiveStore } from '../store/liveStore';
import { useThemeStore } from '../store/themeStore';
import type { AppNotification, Role } from '../types';

const NAV: { to: string; label: string; icon: typeof Activity; roles?: Role[] }[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['ADMIN', 'DISPATCHER', 'VIEWER'] },
  { to: '/live-map', label: 'Live map', icon: MapIcon, roles: ['ADMIN', 'DISPATCHER', 'VIEWER'] },
  { to: '/incidents', label: 'Incidents', icon: Siren, roles: ['ADMIN', 'DISPATCHER', 'VIEWER'] },
  { to: '/dispatch', label: 'Dispatch', icon: Radio, roles: ['ADMIN', 'DISPATCHER', 'VIEWER'] },
  { to: '/vehicles', label: 'Vehicles', icon: Truck, roles: ['ADMIN', 'DISPATCHER', 'VIEWER'] },
  { to: '/analytics', label: 'Analytics', icon: BarChart3, roles: ['ADMIN', 'DISPATCHER', 'VIEWER'] },
  { to: '/stations', label: 'Stations', icon: Building2, roles: ['ADMIN', 'DISPATCHER', 'VIEWER'] },
  { to: '/roads', label: 'Roads & traffic', icon: Route, roles: ['ADMIN', 'DISPATCHER', 'VIEWER'] },
  { to: '/users', label: 'Users', icon: Users, roles: ['ADMIN'] },
  { to: '/audit-logs', label: 'Audit log', icon: ClipboardList, roles: ['ADMIN'] },
  { to: '/settings', label: 'Settings', icon: Settings, roles: ['ADMIN', 'DISPATCHER'] },
  { to: '/driver', label: 'My assignment', icon: Truck, roles: ['DRIVER'] },
];

export default function AppShell() {
  useRealtime();
  const { user, logout } = useAuthStore();
  const { theme, toggle } = useThemeStore();
  const connected = useLiveStore((s) => s.connected);
  const demoOpen = useLiveStore((s) => s.demoOpen);
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const qc = useQueryClient();
  const notifications = useQuery({ queryKey: ['notifications'], queryFn: () => get<AppNotification[]>('/notifications'), refetchInterval: 60000 });
  const unread = notifications.data?.filter((n) => !n.read).length ?? 0;
  const staff = user?.role === 'ADMIN' || user?.role === 'DISPATCHER';

  const signOut = async () => {
    try { await post('/auth/logout'); } catch { /* token may already be invalid */ }
    qc.clear();
    logout();
    nav('/login');
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-panel px-3">
        <button className="rounded p-1.5 hover:bg-panel2 md:hidden" onClick={() => setOpen(!open)} aria-label="Toggle navigation"><Menu className="h-5 w-5" /></button>
        <div className="flex items-center gap-2 font-semibold"><Siren className="h-5 w-5 text-crit" aria-hidden /><span className="num text-lg tracking-wide">IEVDS</span><span className="hidden text-sm font-normal text-mute sm:inline">Emergency Operations Center</span></div>
        <div className="ml-auto flex items-center gap-1.5">
          <span className={cx('hidden items-center gap-1.5 text-xs sm:flex', connected ? 'text-ok' : 'text-high')} title="Real-time connection"><span className={cx('h-2 w-2 rounded-full', connected ? 'bg-ok' : 'bg-high')} />{connected ? 'Live' : 'Reconnecting'}</span>
          {staff && <Button variant="primary" onClick={() => useLiveStore.getState().setDemoOpen(true)}><PlayCircle className="h-4 w-4" aria-hidden />Demo</Button>}
          <button onClick={() => nav('/notifications')} className="relative rounded p-1.5 hover:bg-panel2" aria-label={`Notifications, ${unread} unread`}>
            <Bell className="h-5 w-5" />{unread > 0 && <span className="num absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-crit px-1 text-[10px] font-bold text-white">{unread > 99 ? '99+' : unread}</span>}
          </button>
          <button onClick={toggle} className="rounded p-1.5 hover:bg-panel2" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>{theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}</button>
          <button onClick={() => nav('/profile')} className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-panel2"><UserIcon className="h-4 w-4" /><span className="hidden sm:inline">{user?.name}</span></button>
          <button onClick={signOut} className="rounded p-1.5 hover:bg-panel2" aria-label="Sign out"><LogOut className="h-5 w-5" /></button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <nav aria-label="Main" className={cx('z-[1500] w-52 shrink-0 border-r border-line bg-panel p-2', open ? 'absolute inset-y-12 left-0 block' : 'hidden', 'md:static md:block')}>
          {NAV.filter((n) => !n.roles || (user && n.roles.includes(user.role))).map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} onClick={() => setOpen(false)} className={({ isActive }) => cx('mb-0.5 flex items-center gap-2.5 rounded-md px-3 py-2 text-sm', isActive ? 'bg-brand/15 font-semibold text-brand' : 'text-mute hover:bg-panel2 hover:text-ink')}>
              <Icon className="h-4 w-4" aria-hidden />{label}
            </NavLink>
          ))}
        </nav>
        <main className="min-w-0 flex-1 overflow-y-auto p-4"><Outlet /></main>
      </div>
      {demoOpen && <DemoPanel />}
      <Toasts />
    </div>
  );
}
