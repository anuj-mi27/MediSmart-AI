import type { ReactNode } from 'react';
import { Card } from '../ui/Card';

interface AIChatLayoutProps {
  sidebar: ReactNode;
  mobileHistoryOpen: boolean;
  onCloseMobileHistory: () => void;
  children: ReactNode;
}

export function AIChatLayout({
  sidebar,
  mobileHistoryOpen,
  onCloseMobileHistory,
  children,
}: AIChatLayoutProps) {
  return (
    <Card padding="none" className="relative overflow-hidden">
      <div className="grid min-h-[600px] lg:grid-cols-12">
        {/* Desktop Sidebar */}
        <div className="hidden lg:col-span-4 lg:block xl:col-span-3">{sidebar}</div>

        {/* Mobile History Overlay */}
        {mobileHistoryOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-navy-950/40"
              onClick={onCloseMobileHistory}
              aria-hidden="true"
            />
            <div className="relative z-50 w-72 max-w-[85vw] bg-white shadow-xl">
              {sidebar}
            </div>
          </div>
        )}

        {/* Main Chat Panel */}
        <div className="flex flex-col lg:col-span-8 xl:col-span-9">{children}</div>
      </div>
    </Card>
  );
}
