'use client';

import { useOnline } from '@/lib/hooks';
import { Icon } from '@/components/ui/Icon';

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="alert" className="sticky top-0 z-50 bg-warning text-on-warning px-md py-sm flex items-center justify-center gap-sm font-label text-label-lg">
      <Icon name="wifi_off" />
      Connection lost. Live booking details and updates need an active connection.
    </div>
  );
}
