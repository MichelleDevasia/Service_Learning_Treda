export type BookingStatus = 'pending' | 'proposed' | 'confirmed' | 'declined' | 'cancelled';

export interface Booking {
  id: string;
  courseId: string;
  courseTitle: string;
  learnerName?: string;
  topic: string;
  details: string;
  status: BookingStatus;
  requestedStart: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  trainerName: string | null;
  trainerEmail?: string | null;
  meetingUrl: string | null;
  history: Array<{ status: BookingStatus; action: string; at: string; note: string; start: string | null; trainerName: string | null }>;
}

export interface BookingPage { items: Booking[]; nextOffset: number | null; totalCount?: number }

export const bookingStatusLabels: Record<BookingStatus, string> = {
  pending: 'Pending review', proposed: 'Time proposed', confirmed: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled',
};

export const formatBookingTime = (value: string) =>
  new Intl.DateTimeFormat(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
  }).format(new Date(value));

export const bookingZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

export function bookingInputTime(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
