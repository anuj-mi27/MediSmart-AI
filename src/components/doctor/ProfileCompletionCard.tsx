import { CheckCircle2, Circle } from 'lucide-react';
import type { DoctorProfileCompletion } from '../../services/doctorApi';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

interface ProfileCompletionCardProps {
  completion: DoctorProfileCompletion;
  showAction?: boolean;
}

export function ProfileCompletionCard({
  completion,
  showAction = true,
}: ProfileCompletionCardProps) {
  return (
    <Card padding="md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Profile Completion
          </p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900">
            {completion.percentage}% Complete
          </p>
          <p className="text-xs text-slate-500">
            {completion.completedCount} of {completion.totalCount} professional profile items
            completed
          </p>
        </div>
        {showAction && (
          <Button variant="outline" size="sm" to="/doctor/profile">
            Update Profile
          </Button>
        )}
      </div>

      <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-teal-600 transition-all duration-300"
          style={{ width: `${completion.percentage}%` }}
        />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold text-slate-700">Completed Items</p>
          {completion.completedItems.length === 0 ? (
            <p className="mt-1.5 text-xs text-slate-400">No items completed yet.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {completion.completedItems.map((item) => (
                <li key={item} className="flex items-center gap-2 text-xs text-slate-700">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-700">Missing Items</p>
          {completion.missingItems.length === 0 ? (
            <p className="mt-1.5 text-xs font-medium text-emerald-700">
              All recommended items completed.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {completion.missingItems.map((item) => (
                <li key={item} className="flex items-center gap-2 text-xs text-slate-500">
                  <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}
