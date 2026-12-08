import { useMutation } from '@tanstack/react-query';
import { Siren } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Button, ErrorNote, Field, Input } from '../components/ui';
import { errorMessage, post } from '../services/api';
import { useAuthStore } from '../store/authStore';
import type { User } from '../types';

export default function Login() {
  const { user, login } = useAuthStore();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const m = useMutation({
    mutationFn: () => post<{ token: string; user: User }>('/auth/login', { email, password }),
    onSuccess: (d) => { login(d.token, d.user); nav(d.user.role === 'DRIVER' ? '/driver' : '/dashboard', { replace: true }); },
  });
  if (user) return <Navigate to={user.role === 'DRIVER' ? '/driver' : '/dashboard'} replace />;

  return (
    <div className="grid min-h-full place-items-center p-4">
      <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }} className="w-full max-w-sm space-y-4 rounded-lg border border-line bg-panel p-6" aria-label="Sign in">
        <div className="flex items-center gap-2"><Siren className="h-6 w-6 text-crit" aria-hidden /><div><h1 className="num text-xl font-semibold tracking-wide">IEVDS</h1><p className="text-xs text-mute">Emergency Operations Center</p></div></div>
        <Field label="Email"><Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {m.isError && <ErrorNote message={errorMessage(m.error)} />}
        <Button type="submit" variant="primary" busy={m.isPending} className="w-full">Sign in</Button>
      </form>
    </div>
  );
}
