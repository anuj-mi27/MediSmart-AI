import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Code2, ExternalLink, RefreshCw } from 'lucide-react';
import { authApi, type DevOutboxResponse } from '../../services/authApi';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

export function DevOutboxPanel({ filterKind }: { filterKind?: 'emails' | 'sms' }) {
  const [outbox, setOutbox] = useState<DevOutboxResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!import.meta.env.DEV) {
    return null;
  }

  const loadOutbox = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await authApi.getDevOutbox();
      setOutbox(data);
    } catch {
      setError('Development outbox is only available when the backend runs in NODE_ENV=development.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Code2 className="h-4 w-4 text-amber-700" aria-hidden="true" />
          <span className="font-semibold">Development-Only Testing Outbox</span>
          <Badge variant="amber">Dev Only</Badge>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          isLoading={loading}
          onClick={loadOutbox}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          className="h-7 bg-white px-2.5 text-xs"
        >
          {outbox ? 'Refresh Outbox' : 'Inspect Dev Outbox'}
        </Button>
      </div>

      <p className="mt-1.5 text-amber-800">
        When SMTP/Twilio credentials are not set in development, generated verification links and
        mock OTPs appear here for testing. This endpoint is disabled in production.
      </p>

      {error && <p className="mt-2 font-medium text-rose-700">{error}</p>}

      {outbox && (
        <div className="mt-3 space-y-3 border-t border-amber-200/80 pt-3">
          {filterKind !== 'sms' && (
            <div>
              <p className="font-semibold text-amber-900">Recent Dev Emails ({outbox.emails.length})</p>
              {outbox.emails.length === 0 ? (
                <p className="mt-1 text-amber-700">No development emails queued yet.</p>
              ) : (
                <ul className="mt-1.5 space-y-2">
                  {outbox.emails.slice(0, 3).map((email) => {
                    const url = new URL(email.actionUrl);
                    const relativeTarget = `${url.pathname}${url.search}`;
                    return (
                      <li
                        key={email.id}
                        className="rounded-lg border border-amber-200 bg-white p-2.5 text-slate-700"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{email.subject}</span>
                          <span className="text-[11px] text-slate-400">{email.toMasked}</span>
                        </div>
                        <Link
                          to={relativeTarget}
                          className="mt-1.5 inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
                        >
                          <span>Open Verification / Reset Link</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {filterKind !== 'emails' && (
            <div>
              <p className="font-semibold text-amber-900">
                Recent Dev Mock SMS OTPs ({outbox.smsOtps.length})
              </p>
              {outbox.smsOtps.length === 0 ? (
                <p className="mt-1 text-amber-700">No mock SMS OTPs generated yet.</p>
              ) : (
                <ul className="mt-1.5 space-y-2">
                  {outbox.smsOtps.slice(0, 3).map((sms) => (
                    <li
                      key={sms.id}
                      className="flex items-center justify-between rounded-lg border border-amber-200 bg-white p-2.5 text-slate-700"
                    >
                      <span>To: {sms.phoneMasked}</span>
                      <span className="rounded bg-teal-50 px-2 py-0.5 font-mono text-sm font-bold text-teal-800">
                        {sms.otp}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
