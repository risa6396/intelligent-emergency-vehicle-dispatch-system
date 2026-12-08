import { Button, Panel } from '../components/ui';
import { useAuthStore } from '../store/authStore';
import { useThemeStore } from '../store/themeStore';
import { humanize } from '../utils/format';

export default function Profile() {
  const user = useAuthStore((s) => s.user)!;
  const { theme, toggle } = useThemeStore();
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="text-xl font-semibold">Profile</h1>
      <Panel>
        <dl className="space-y-2 text-sm">
          <div><dt className="text-xs text-mute">Name</dt><dd>{user.name}</dd></div>
          <div><dt className="text-xs text-mute">Email</dt><dd>{user.email}</dd></div>
          <div><dt className="text-xs text-mute">Role</dt><dd>{humanize(user.role)}</dd></div>
        </dl>
      </Panel>
      <Panel title="Appearance"><Button onClick={toggle}>Switch to {theme === 'dark' ? 'light' : 'dark'} mode</Button><p className="mt-2 text-xs text-mute">Your choice is saved on this device.</p></Panel>
    </div>
  );
}
