import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button, DataTable, ErrorNote, Field, Input, Modal, Panel, Select, StatusBadge } from '../components/ui';
import { del, errorMessage, get, patch, post } from '../services/api';
import { useAuthStore } from '../store/authStore';
import type { Role, User } from '../types';
import { humanize } from '../utils/format';

const ROLES: Role[] = ['ADMIN', 'DISPATCHER', 'DRIVER', 'VIEWER'];

function UserForm({ user, onDone }: { user?: User; onDone: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ name: user?.name ?? '', email: user?.email ?? '', role: (user?.role ?? 'VIEWER') as Role, password: '' });
  const save = useMutation({
    mutationFn: () => user ? patch(`/users/${user.id}`, { name: f.name, role: f.role, ...(f.password ? { password: f.password } : {}) }) : post('/users', f),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); onDone(); },
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-3">
      <Field label="Name"><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Email"><Input required type="email" disabled={!!user} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field label="Role"><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{humanize(r)}</option>)}</Select></Field>
      <Field label={user ? 'New password (leave blank to keep)' : 'Password'} hint="At least 8 characters."><Input type="password" autoComplete="new-password" required={!user} minLength={f.password ? 8 : undefined} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
      {save.isError && <ErrorNote message={errorMessage(save.error)} />}
      <div className="flex justify-end gap-2"><Button type="button" onClick={onDone}>Cancel</Button><Button type="submit" variant="primary" busy={save.isPending}>{user ? 'Save changes' : 'Create user'}</Button></div>
    </form>
  );
}

export default function Users() {
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user!);
  const q = useQuery({ queryKey: ['users'], queryFn: () => get<User[]>('/users') });
  const [editing, setEditing] = useState<User | 'new' | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['users'] });
  const deactivate = useMutation({ mutationFn: (id: string) => del(`/users/${id}`), onSuccess: refresh });
  const activate = useMutation({ mutationFn: (id: string) => patch(`/users/${id}`, { active: true }), onSuccess: refresh });
  return (
    <div className="space-y-4">
      <div className="flex items-center"><h1 className="mr-auto text-xl font-semibold">Users</h1><Button variant="primary" onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden />Add user</Button></div>
      {(deactivate.isError || activate.isError) && <ErrorNote message={errorMessage(deactivate.error ?? activate.error)} />}
      <Panel bodyClass="p-0">
        <DataTable rowKey={(u) => u.id} rows={q.data ?? []} columns={[
          { header: 'Name', cell: (u) => <span className="font-semibold">{u.name}</span> },
          { header: 'Email', cell: (u) => u.email },
          { header: 'Role', cell: (u) => humanize(u.role) },
          { header: 'Vehicle', cell: (u) => u.vehicle?.code ?? '—' },
          { header: 'Status', cell: (u) => <StatusBadge value={u.active ? 'AVAILABLE' : 'OFFLINE'} /> },
          { header: '', cell: (u) => <span className="flex gap-1"><Button variant="quiet" onClick={() => setEditing(u)}>Edit</Button>{u.id !== me.id && (u.active ? <Button variant="danger" onClick={() => deactivate.mutate(u.id)}>Deactivate</Button> : <Button onClick={() => activate.mutate(u.id)}>Reactivate</Button>)}</span> },
        ]} />
      </Panel>
      {editing && <Modal title={editing === 'new' ? 'Add user' : `Edit ${editing.name}`} onClose={() => setEditing(null)}><UserForm user={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} /></Modal>}
    </div>
  );
}
