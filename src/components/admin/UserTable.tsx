import { Eye, ShieldAlert, ShieldCheck, UserX } from 'lucide-react';
import type { AdminUserRow } from '../../services/adminApi';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { AccountStatusBadge } from './StatusBadges';

interface UserTableProps {
  users: AdminUserRow[];
  currentAdminId: string;
  onViewProfile: (user: AdminUserRow) => void;
  onSuspend: (user: AdminUserRow) => void;
  onReactivate: (user: AdminUserRow) => void;
}

export function UserTable({
  users,
  currentAdminId,
  onViewProfile,
  onSuspend,
  onReactivate,
}: UserTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full divide-y divide-slate-200 text-left text-sm">
        <thead className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-3.5 py-3">Name</th>
            <th className="px-3.5 py-3">Email</th>
            <th className="px-3.5 py-3">Role</th>
            <th className="px-3.5 py-3">Registered</th>
            <th className="px-3.5 py-3">Account</th>
            <th className="px-3.5 py-3">Verification</th>
            <th className="px-3.5 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {users.map((u) => {
            const isSelf = u.id === currentAdminId;
            const isAdmin = u.role === 'ADMIN';
            const isSuspended = u.accountStatus === 'SUSPENDED';

            return (
              <tr key={u.id} className="transition-colors hover:bg-slate-50/70">
                <td className="px-3.5 py-3 font-medium text-slate-900">
                  <span className="break-words">{u.fullName}</span>
                  {isSelf && (
                    <span className="ml-1.5 text-[11px] font-medium text-teal-700">(You)</span>
                  )}
                </td>
                <td className="px-3.5 py-3 text-xs text-slate-600 break-all max-w-[200px]">
                  {u.email}
                </td>
                <td className="px-3.5 py-3 whitespace-nowrap">
                  <Badge variant={u.role === 'ADMIN' ? 'navy' : u.role === 'DOCTOR' ? 'teal' : 'neutral'}>
                    {u.role}
                  </Badge>
                </td>
                <td className="px-3.5 py-3 text-xs text-slate-500 whitespace-nowrap">
                  {new Date(u.createdAt).toLocaleDateString()}
                </td>
                <td className="px-3.5 py-3 whitespace-nowrap">
                  <AccountStatusBadge status={u.accountStatus} />
                </td>
                <td className="px-3.5 py-3">
                  <div className="flex flex-wrap gap-1">
                    <Badge variant={u.emailVerified ? 'emerald' : 'amber'}>
                      Email {u.emailVerified ? '✓' : 'Pending'}
                    </Badge>
                    <Badge variant={u.phoneVerified ? 'emerald' : 'amber'}>
                      Phone {u.phoneVerified ? '✓' : 'Pending'}
                    </Badge>
                  </div>
                </td>
                <td className="px-3.5 py-3 text-right whitespace-nowrap">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onViewProfile(u)}
                      leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                      className="h-7 px-2 text-xs"
                    >
                      View Profile
                    </Button>

                    {!isSelf && !isAdmin && (
                      isSuspended ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onReactivate(u)}
                          leftIcon={<ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                          className="h-7 px-2 text-xs"
                        >
                          Reactivate
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onSuspend(u)}
                          leftIcon={<UserX className="h-3.5 w-3.5" aria-hidden="true" />}
                          className="h-7 border-rose-200 px-2 text-xs text-rose-700 hover:border-rose-300 hover:bg-rose-50"
                        >
                          Suspend
                        </Button>
                      )
                    )}

                    {isAdmin && (
                      <span
                        title="Administrator privileges cannot be changed here"
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-500"
                      >
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        Protected
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
