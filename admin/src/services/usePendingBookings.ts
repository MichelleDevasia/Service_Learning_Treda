import { useEffect, useState } from 'react';
import type { BookingPage } from '../../../src/types/booking';
import { adminAuthService } from './adminAuthService';

export const BOOKINGS_UPDATED = 'treda:bookings-updated';

export function usePendingBookings() {
  const [page, setPage] = useState<BookingPage | null>(null);
  useEffect(() => {
    if (!adminAuthService.isBackendConfigured()) return;
    const controller = new AbortController();
    let sequence = 0;
    const refresh = () => {
      const request = ++sequence;
      adminAuthService.request<BookingPage>('/api/v1/admin/bookings?status=pending', { signal: controller.signal })
        .then(result => { if (!controller.signal.aborted && request === sequence) setPage(result); })
        .catch(() => { if (!controller.signal.aborted && request === sequence) setPage(null); });
    };
    refresh();
    window.addEventListener(BOOKINGS_UPDATED, refresh);
    window.addEventListener('focus', refresh);
    return () => {
      controller.abort();
      window.removeEventListener(BOOKINGS_UPDATED, refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return page;
}
