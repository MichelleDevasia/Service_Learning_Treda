import type { Booking } from '../../types/booking';
import { formatBookingTime } from '../../types/booking';

const descriptions: Record<string, string> = {
  requested: 'Learner requested a consultation',
  admin_confirmed: 'Admin confirmed the time',
  admin_proposed: 'Admin proposed a time',
  admin_declined: 'Admin declined the request',
  admin_cancelled: 'Admin cancelled the consultation',
  learner_accepted: 'Learner accepted the proposed time',
  learner_declined_time: 'Learner declined the proposed time',
  learner_cancelled: 'Learner cancelled the consultation',
};

export function BookingHistory({ booking }: { booking: Booking }) {
  return (
    <details className="text-sm text-slate-300">
      <summary className="cursor-pointer font-semibold">Booking history</summary>
      <ol className="mt-2 space-y-2 border-l border-slate-700 pl-3">
        {booking.history.map((event, i) => (
          <li key={i}>
            <p>{descriptions[event.action] || 'Booking updated'} ? {formatBookingTime(event.at)}</p>
            {event.start && <p className="text-slate-400">{formatBookingTime(event.start)}{event.trainerName && ' ? ' + event.trainerName}</p>}
            {event.note && <p className="whitespace-pre-wrap break-words text-slate-400">{event.note}</p>}
          </li>
        ))}
      </ol>
    </details>
  );
}
