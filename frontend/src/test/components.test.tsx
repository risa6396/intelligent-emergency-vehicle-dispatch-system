import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProtectedRoute from '../components/ProtectedRoute';
import { PriorityBadge, StatusBadge } from '../components/ui';
import RecommendationPanel from '../features/dispatch/RecommendationPanel';
import Login from '../pages/Login';
import { useAuthStore } from '../store/authStore';
import type { Recommendation } from '../types';

const post = vi.fn();
vi.mock('../services/api', async (orig) => ({ ...(await orig<typeof import('../services/api')>()), post: (...a: unknown[]) => post(...a) }));

const wrap = (ui: React.ReactNode, path = '/') => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter></QueryClientProvider>
);

const contributions = { distance: 0.3, eta: 0.35, capability: 0, traffic: 0, workload: 0 };
const ranked = (code: string, id: string, km: number, eta: number) => ({
  vehicleId: id, code, name: `Ambulance ${code}`, type: 'AMBULANCE' as const, status: 'AVAILABLE' as const, capabilities: ['ADVANCED_LIFE_SUPPORT'],
  rank: 1, score: 0.65, distanceKm: km, straightLineKm: km - 0.4, etaMinutes: eta, traffic: 'low', algorithm: 'A_STAR', nodesExpanded: 12,
  contributions, normalized: contributions, explanation: [`${km} km from the incident by road`, 'Has preferred capability: Advanced Life Support', 'Currently available'],
});
const rec: Recommendation = {
  incident: { id: 'inc1', code: 'INC-1024', type: 'CARDIAC', severity: 'CRITICAL', lat: 12.97, lon: 77.59, address: 'MG Road', status: 'REPORTED' },
  weights: {}, fulfilled: false,
  requirements: [{ service: 'AMBULANCE', count: 1, needed: 1, capabilities: ['ADVANCED_LIFE_SUPPORT'], preferred: [], recommendedIds: ['v104'],
    ranked: [ranked('A-104', 'v104', 2.8, 6), { ...ranked('A-107', 'v107', 3.6, 8), rank: 2, score: 0.8 }], rejected: [],
    trace: { kdSearchK: 15, kdCandidates: 9, afterCapabilityFilter: 4, routesCalculated: 4 } }],
};

describe('badges', () => {
  it('show a text label, not just colour', () => {
    render(<><PriorityBadge value="CRITICAL" /><StatusBadge value="EN_ROUTE" /></>);
    expect(screen.getByText('Critical')).toBeInTheDocument();
    expect(screen.getByText('En Route')).toBeInTheDocument();
  });
});

describe('RecommendationPanel', () => {
  beforeEach(() => post.mockReset());

  it('shows the recommended vehicle with a generated explanation and the KD-Tree trace', () => {
    render(wrap(<RecommendationPanel rec={rec} />));
    expect(screen.getByText('A-104')).toBeInTheDocument();
    expect(screen.getByText('Recommended')).toBeInTheDocument();
    expect(screen.getByText(/Has preferred capability: Advanced Life Support/)).toBeInTheDocument();
    expect(screen.getByText(/KD-Tree: 9 nearby · 4 capable · 4 routed/)).toBeInTheDocument();
  });

  it('confirms the recommended vehicle without an override reason', async () => {
    post.mockResolvedValue([]);
    render(wrap(<RecommendationPanel rec={rec} />));
    await userEvent.click(screen.getByRole('button', { name: /confirm dispatch/i }));
    expect(post).toHaveBeenCalledWith('/dispatch/confirm', { incidentId: 'inc1', assignments: [{ vehicleId: 'v104', overrideReason: undefined }] });
  });

  it('requires a reason before an alternative vehicle can be dispatched', async () => {
    render(wrap(<RecommendationPanel rec={rec} />));
    await userEvent.click(screen.getByLabelText('Select A-107'));
    expect(screen.getByRole('button', { name: /confirm dispatch/i })).toBeDisabled();
    await userEvent.type(screen.getByPlaceholderText(/crew already/i), 'Closer to hospital');
    expect(screen.getByRole('button', { name: /confirm dispatch/i })).toBeEnabled();
  });
});

describe('Login', () => {
  beforeEach(() => { post.mockReset(); useAuthStore.setState({ token: null, user: null }); });

  it('signs in and stores the session', async () => {
    post.mockResolvedValue({ token: 't', user: { id: '1', name: 'Rahul', email: 'r@x.io', role: 'DISPATCHER' } });
    render(wrap(<Routes><Route path="/login" element={<Login />} /><Route path="/dashboard" element={<p>Dashboard</p>} /></Routes>, '/login'));
    await userEvent.type(screen.getByLabelText('Email'), 'r@x.io');
    await userEvent.type(screen.getByLabelText('Password'), 'secret');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(post).toHaveBeenCalledWith('/auth/login', { email: 'r@x.io', password: 'secret' });
    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
    expect(useAuthStore.getState().token).toBe('t');
  });

  it('shows an error for bad credentials', async () => {
    post.mockRejectedValue({ response: { data: { error: { message: 'Incorrect email or password' } } } });
    render(wrap(<Login />, '/login'));
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.io');
    await userEvent.type(screen.getByLabelText('Password'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password');
  });
});

describe('role-based routing', () => {
  const tree = (
    <Routes>
      <Route path="/login" element={<p>Login page</p>} />
      <Route path="/dashboard" element={<p>Dashboard page</p>} />
      <Route path="/driver" element={<p>Driver page</p>} />
      <Route element={<ProtectedRoute roles={['ADMIN']} />}><Route path="/users" element={<p>Users page</p>} /></Route>
    </Routes>
  );
  it('sends anonymous users to login', () => {
    useAuthStore.setState({ token: null, user: null });
    render(wrap(tree, '/users'));
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });
  it('blocks dispatchers from admin pages', () => {
    useAuthStore.setState({ token: 't', user: { id: '1', name: 'D', email: 'd@x.io', role: 'DISPATCHER' } });
    render(wrap(tree, '/users'));
    expect(screen.getByText('Dashboard page')).toBeInTheDocument();
  });
  it('sends drivers to their portal and lets admins in', () => {
    useAuthStore.setState({ token: 't', user: { id: '1', name: 'D', email: 'd@x.io', role: 'DRIVER' } });
    const { unmount } = render(wrap(tree, '/users'));
    expect(screen.getByText('Driver page')).toBeInTheDocument();
    unmount();
    useAuthStore.setState({ token: 't', user: { id: '2', name: 'A', email: 'a@x.io', role: 'ADMIN' } });
    render(wrap(tree, '/users'));
    expect(screen.getByText('Users page')).toBeInTheDocument();
  });
});
