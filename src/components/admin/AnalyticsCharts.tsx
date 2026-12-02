import { BarChart3 } from 'lucide-react';
import type { AdminAnalyticsResponse } from '../../services/adminApi';
import { Card } from '../ui/Card';
import { EmptyState } from '../ui/StateFeedback';

interface AnalyticsChartsProps {
  analytics: AdminAnalyticsResponse;
}

function HorizontalDistributionChart({
  title,
  subtitle,
  items,
  colors,
}: {
  title: string;
  subtitle: string;
  items: Array<{ label: string; count: number }>;
  colors: string[];
}) {
  const total = items.reduce((sum, item) => sum + item.count, 0);

  return (
    <Card padding="lg">
      <h3 className="font-display text-base font-bold text-slate-900">{title}</h3>
      <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>

      {total === 0 ? (
        <div className="mt-4">
          <EmptyState
            title="No data recorded yet"
            description="Distribution metrics will render automatically once matching records exist."
            icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
            className="py-8"
          />
        </div>
      ) : (
        <div className="mt-5 space-y-3.5">
          {/* Stacked bar */}
          <div
            className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100"
            role="img"
            aria-label={`${title}: ${items.map((i) => `${i.label} ${i.count}`).join(', ')}`}
          >
            {items.map((item, idx) => {
              const pct = (item.count / total) * 100;
              if (pct === 0) return null;
              return (
                <div
                  key={item.label}
                  style={{ width: `${pct}%`, backgroundColor: colors[idx % colors.length] }}
                  title={`${item.label}: ${item.count} (${Math.round(pct)}%)`}
                />
              );
            })}
          </div>

          <div className="space-y-2 pt-1">
            {items.map((item, idx) => {
              const pct = Math.round((item.count / total) * 100);
              return (
                <div key={item.label} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: colors[idx % colors.length] }}
                      aria-hidden="true"
                    />
                    <span className="font-medium text-slate-700">{item.label}</span>
                  </div>
                  <span className="font-semibold text-slate-900">
                    {item.count} <span className="font-normal text-slate-400">({pct}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}

export function AnalyticsCharts({ analytics }: AnalyticsChartsProps) {
  const maxTrend = Math.max(
    1,
    ...analytics.registrationTrends.map((d) => d.patients + d.doctors)
  );
  const maxApptTrend = Math.max(1, ...analytics.appointmentTrends.map((d) => d.count));

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* User Registration Trends */}
      <Card padding="lg">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              User Registration Trends
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Daily registrations segmented by patients and doctors
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" /> Patients
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-navy-900" /> Doctors
            </span>
          </div>
        </div>

        {analytics.registrationTrends.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No registration history yet"
              description="Registration trends appear as patients and doctors register."
              className="py-8"
            />
          </div>
        ) : (
          <div className="mt-6">
            <div className="flex h-44 items-end gap-3 border-b border-slate-200 px-2 pb-2 overflow-x-auto">
              {analytics.registrationTrends.map((point) => {
                const patHeight = Math.round((point.patients / maxTrend) * 128);
                const docHeight = Math.round((point.doctors / maxTrend) * 128);
                return (
                  <div
                    key={point.date}
                    className="flex min-w-[44px] flex-1 flex-col items-center justify-end gap-1.5"
                  >
                    <span className="text-[11px] font-semibold text-slate-700">
                      {point.patients + point.doctors}
                    </span>
                    <div className="flex items-end gap-1">
                      <div
                        className="w-3.5 rounded-t bg-teal-600"
                        style={{ height: `${Math.max(point.patients > 0 ? 6 : 0, patHeight)}px` }}
                        title={`${point.date}: ${point.patients} patient(s)`}
                      />
                      <div
                        className="w-3.5 rounded-t bg-navy-900"
                        style={{ height: `${Math.max(point.doctors > 0 ? 6 : 0, docHeight)}px` }}
                        title={`${point.date}: ${point.doctors} doctor(s)`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex gap-3 overflow-x-auto px-2">
              {analytics.registrationTrends.map((point) => (
                <div
                  key={point.date}
                  className="min-w-[44px] flex-1 text-center text-[10px] text-slate-400"
                >
                  {point.date.slice(5)}
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Patient vs Doctor Distribution */}
      <HorizontalDistributionChart
        title="Patient vs Doctor Distribution"
        subtitle="Share of registered clinical and patient accounts"
        items={analytics.userRoleDistribution}
        colors={['#0D9488', '#0B1B32']}
      />

      {/* Doctor Verification Status Distribution */}
      <HorizontalDistributionChart
        title="Doctor Verification Status Distribution"
        subtitle="Current review state across all registered clinicians"
        items={analytics.doctorVerificationDistribution}
        colors={['#D97706', '#059669', '#64748B', '#F59E0B']}
      />

      {/* Appointment Trends */}
      <Card padding="lg">
        <h3 className="font-display text-base font-bold text-slate-900">Appointment Trends</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Scheduled appointments tracked in the platform database
        </p>

        {analytics.appointmentTrends.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No appointment data recorded yet"
              description="Appointment trends and status distributions will populate once Phase 6 booking records exist."
              icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
              className="py-8"
            />
          </div>
        ) : (
          <div className="mt-6">
            <div className="flex h-44 items-end gap-3 border-b border-slate-200 px-2 pb-2 overflow-x-auto">
              {analytics.appointmentTrends.map((point) => {
                const height = Math.round((point.count / maxApptTrend) * 128);
                return (
                  <div
                    key={point.date}
                    className="flex min-w-[44px] flex-1 flex-col items-center justify-end gap-1.5"
                  >
                    <span className="text-[11px] font-semibold text-slate-700">{point.count}</span>
                    <div
                      className="w-5 rounded-t bg-emerald-600"
                      style={{ height: `${Math.max(8, height)}px` }}
                      title={`${point.date}: ${point.count} appointment(s)`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex gap-3 overflow-x-auto px-2">
              {analytics.appointmentTrends.map((point) => (
                <div
                  key={point.date}
                  className="min-w-[44px] flex-1 text-center text-[10px] text-slate-400"
                >
                  {point.date.slice(5)}
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
