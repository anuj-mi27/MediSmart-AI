import type { AdminAuditLogRow } from '../../services/adminApi';
import { Badge } from '../ui/Badge';

interface AuditLogTableProps {
  logs: AdminAuditLogRow[];
}

const EVENT_TYPE_BADGE: Record<string, 'teal' | 'navy' | 'emerald' | 'amber' | 'neutral'> = {
  ADMIN: 'navy',
  VERIFICATION: 'teal',
  ACCOUNT: 'amber',
  SECURITY: 'neutral',
  AUTH: 'emerald',
};

export function AuditLogTable({ logs }: AuditLogTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
        <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-5 py-3.5">Event</th>
            <th className="px-5 py-3.5">Actor</th>
            <th className="px-5 py-3.5">Target</th>
            <th className="px-5 py-3.5">Date &amp; Time</th>
            <th className="px-5 py-3.5">Event Type</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {logs.map((log) => (
            <tr key={log.id} className="transition-colors hover:bg-slate-50/70">
              <td className="px-5 py-3.5">
                <p className="font-mono text-xs font-semibold text-slate-900">{log.action}</p>
                {log.metadata && Object.keys(log.metadata).length > 0 && (
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {Object.entries(log.metadata)
                      .map(([k, v]) => `${k}: ${String(v)}`)
                      .join(' · ')}
                  </p>
                )}
              </td>
              <td className="px-5 py-3.5 whitespace-nowrap">
                <p className="text-xs font-semibold text-slate-800">{log.actor.fullName}</p>
                {log.actor.role && (
                  <p className="text-[11px] text-slate-400">{log.actor.role}</p>
                )}
              </td>
              <td className="px-5 py-3.5 whitespace-nowrap">
                {log.target ? (
                  <div>
                    <p className="text-xs font-medium text-slate-800">{log.target.fullName}</p>
                    <p className="text-[11px] text-slate-400">{log.target.role}</p>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                )}
              </td>
              <td className="px-5 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                {new Date(log.timestamp).toLocaleString()}
              </td>
              <td className="px-5 py-3.5 whitespace-nowrap">
                <Badge variant={EVENT_TYPE_BADGE[log.eventType] ?? 'neutral'}>
                  {log.eventType}
                </Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
