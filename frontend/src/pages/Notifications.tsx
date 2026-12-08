import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Button, Empty, Panel, PriorityBadge, cx } from '../components/ui';
import { get, patch, post } from '../services/api';
import type { AppNotification } from '../types';
import { timeAgo } from '../utils/format';

export default function Notifications() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => get<AppNotification[]>('/notifications') });
  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] });
  const read = useMutation({ mutationFn: (id: string) => patch(`/notifications/${id}/read`), onSuccess: refresh });
  const all = useMutation({ mutationFn: () => post('/notifications/read-all'), onSuccess: refresh });
  const unread = q.data?.filter((n) => !n.read).length ?? 0;
  return (
    <div className="space-y-4">
      <div className="flex items-center"><h1 className="mr-auto text-xl font-semibold">Notifications</h1><Button onClick={() => all.mutate()} disabled={!unread}>Mark all read ({unread})</Button></div>
      <Panel bodyClass="p-0">
        {!q.data?.length && <Empty title="No notifications" hint="Critical incidents, dispatches, reroutes and arrivals show up here." />}
        {q.data?.map((n) => (
          <div key={n.id} className={cx('flex items-start gap-3 border-b border-line/60 px-4 py-3 last:border-0', !n.read && 'bg-brand/5')}>
            <PriorityBadge value={n.severity} />
            <div className="min-w-0 flex-1">
              <div className={cx('text-sm', !n.read && 'font-semibold')}>{n.title}</div>
              <div className="text-sm text-mute">{n.message}</div>
              <div className="mt-0.5 text-xs text-mute">{timeAgo(n.createdAt)}{n.incidentId && <> · <Link className="text-brand underline" to={`/incidents/${n.incidentId}`}>Open incident</Link></>}</div>
            </div>
            {!n.read && <Button variant="quiet" onClick={() => read.mutate(n.id)}>Mark read</Button>}
          </div>
        ))}
      </Panel>
    </div>
  );
}
