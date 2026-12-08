import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import type { Role } from '../types';

/** Redirects anonymous users to /login and users without one of `roles` to their home page. */
export default function ProtectedRoute({ roles }: { roles?: Role[] }) {
  const user = useAuthStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={user.role === 'DRIVER' ? '/driver' : '/dashboard'} replace />;
  return <Outlet />;
}
