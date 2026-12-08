import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import AppShell from './layouts/AppShell';
import Analytics from './pages/Analytics';
import AuditLogs from './pages/AuditLogs';
import Dashboard from './pages/Dashboard';
import DispatchPage from './pages/Dispatch';
import Driver from './pages/Driver';
import IncidentDetail from './pages/IncidentDetail';
import Incidents from './pages/Incidents';
import LiveMapPage from './pages/LiveMapPage';
import Login from './pages/Login';
import Notifications from './pages/Notifications';
import Profile from './pages/Profile';
import Roads from './pages/Roads';
import Settings from './pages/Settings';
import Stations from './pages/Stations';
import Users from './pages/Users';
import VehicleDetail from './pages/VehicleDetail';
import Vehicles from './pages/Vehicles';
import { useAuthStore } from './store/authStore';

const OPS = ['ADMIN', 'DISPATCHER', 'VIEWER'] as const;

export default function App() {
  const user = useAuthStore((s) => s.user);
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/profile" element={<Profile />} />
          <Route element={<ProtectedRoute roles={['DRIVER']} />}><Route path="/driver" element={<Driver />} /></Route>
          <Route element={<ProtectedRoute roles={[...OPS]} />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/live-map" element={<LiveMapPage />} />
            <Route path="/incidents" element={<Incidents />} />
            <Route path="/incidents/:id" element={<IncidentDetail />} />
            <Route path="/dispatch" element={<DispatchPage />} />
            <Route path="/vehicles" element={<Vehicles />} />
            <Route path="/vehicles/:id" element={<VehicleDetail />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/stations" element={<Stations />} />
            <Route path="/roads" element={<Roads />} />
          </Route>
          <Route element={<ProtectedRoute roles={['ADMIN', 'DISPATCHER']} />}><Route path="/settings" element={<Settings />} /></Route>
          <Route element={<ProtectedRoute roles={['ADMIN']} />}>
            <Route path="/users" element={<Users />} />
            <Route path="/audit-logs" element={<AuditLogs />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to={user ? (user.role === 'DRIVER' ? '/driver' : '/dashboard') : '/login'} replace />} />
    </Routes>
  );
}
