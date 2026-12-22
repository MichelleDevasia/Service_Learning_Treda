import { useStudentText } from '../../../i18n/useStudentText';
import { useEffect, useState } from 'react';
import { BookingHistory } from '../../common/BookingHistory';
import { authService } from '../../../services/authService';
import { bookingStatusLabels, bookingZone, formatBookingTime } from '../../../types/booking';
import type { Booking, BookingPage } from '../../../types/booking';

const control = 'rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const isFuture = (value: string | null) => Boolean(value && Date.parse(value) > Date.now());
const field = 'mt-1 w-full rounded-lg border border-slate-600 bg-slate-950 p-2 text-sm text-white';

export function CourseBookings({ courseId, accessExpired }: { courseId: string; accessExpired?: boolean }) {
  const ui = useStudentText();
  const path = '/api/v1/courses/' + courseId + '/bookings';
  const [page, setPage] = useState<BookingPage | null>(null);
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [topic, setTopic] = useState('');
  const [details, setDetails] = useState('');
  const [requestedStart, setRequestedStart] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    authService.request<BookingPage>(path + '?offset=' + offset)
      .then(result => { if (active) setPage(result); })
      .catch(err => { if (active) { setPage(null); setError(err instanceof Error ? err.message : 'Unable to load bookings.'); } });
    return () => { active = false; };
  }, [offset, path, revision]);

  function refresh() {
    setError('');
    setRevision(value => value + 1);
  }

  async function send(endpoint: string, payload: object, message: string, created = false) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await authService.request<Booking>(endpoint, { method: 'POST', body: JSON.stringify(payload) });
      if (created) {
        setTopic('');
        setDetails('');
        setRequestedStart('');
        setOffset(0);
      }
      setNotice(message);
      refresh();
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to update the booking.'); }
    finally { setBusy(false); }
  }

  function respond(booking: Booking, action: 'accept' | 'decline_time' | 'cancel') {
    if (action === 'cancel' && !window.confirm('Cancel this consultation request or scheduled session?')) return;
    const message = action === 'accept' ? 'Consultation confirmed.' :
      action === 'decline_time' ? 'Proposed time declined. The administrator can suggest another time.' : 'Consultation cancelled.';
    void send(path + '/' + booking.id + '/decision', {
      action, expectedProposal: action === 'cancel' ? undefined : booking.history.at(-1)?.at,
    }, message);
  }

  return (
    <section className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900 p-5 text-slate-200" aria-label={ui("Course consultations")}>
      <h2 className="text-lg font-bold text-white">{ui("Book a Session with TREDA")}</h2>
      <p className="text-sm text-slate-400">{ui("Request a 30-minute consultation. An administrator will confirm your time or propose another one. Times are shown in")} {bookingZone}.</p>
      {error && <p role="alert" className="text-rose-300">{ui(error)}</p>}
      {notice && <p role="status" className="text-emerald-300">{ui(notice)}</p>}
      {accessExpired ? <p className="text-sm text-amber-300">{ui("Course access has ended. You can still manage existing consultations.")}</p> : (
      <form className="space-y-3 rounded-xl border border-slate-700 p-4" onSubmit={event => {
        event.preventDefault();
        const time = new Date(requestedStart);
        if (!Number.isFinite(time.getTime())) { setError('Choose a preferred date and time.'); return; }
        void send(path, { topic, details, requestedStart: time.toISOString() }, 'Request sent for review.', true);
      }}>
        <label className="block text-sm">{ui("Consultation topic")}<input className={field} value={topic} onChange={event => setTopic(event.target.value)} maxLength={160} required /></label>
        <label className="block text-sm">{ui("Preferred date and time")}<input type="datetime-local" className={field} value={requestedStart}
          onChange={event => setRequestedStart(event.target.value)} required /></label>
        <label className="block text-sm">{ui("What would you like help with? (optional)")}<textarea className={field} rows={3}
          maxLength={2000} value={details} onChange={event => setDetails(event.target.value)} /></label>
        <button type="submit" className={control} disabled={busy || !topic.trim()}>{ui("Request consultation")}</button>
      </form>)}
      <div className="flex flex-wrap justify-between gap-2">
        <h3 className="font-semibold text-white">{ui("Your consultations")}</h3>
        <button type="button" className={control} disabled={busy} onClick={refresh}>{ui("Refresh bookings")}</button>
      </div>
      {!page && !error && <p role="status" className="text-sm">{ui("Loading bookings?")}</p>}
      {page?.items.length === 0 && <p className="text-sm text-slate-400">{ui("No consultations requested for this course.")}</p>}
      {page?.items.map(booking => {
        const future = isFuture(booking.scheduledStart);
        return (
          <article key={booking.id} className="space-y-2 rounded-xl border border-slate-700 bg-slate-950 p-4">
            <div className="flex flex-wrap justify-between gap-2">
              <h4 className="break-words font-bold">{booking.topic}</h4>
              <span className="text-sm text-teal-300">{bookingStatusLabels[booking.status]}</span>
            </div>
            <p className="text-sm">{ui("Requested")} {formatBookingTime(booking.requestedStart)}</p>
            {booking.scheduledStart && <p className="text-sm">{booking.status === 'proposed' ? 'Proposed' : ui('Scheduled')} {formatBookingTime(booking.scheduledStart)}</p>}
            {booking.trainerName && <p className="text-sm">{ui("Trainer")} {booking.trainerName}</p>}
            {booking.details && <p className="whitespace-pre-wrap break-words text-sm text-slate-400">{booking.details}</p>}
            {booking.meetingUrl && <a className="inline-block text-sm font-semibold text-teal-300 underline"
              href={booking.meetingUrl} target="_blank" rel="noreferrer">{ui("Open meeting link")}</a>}
            <div className="flex flex-wrap gap-2">
              {booking.status === 'proposed' && <>
                <button type="button" className={control} disabled={busy || !future} onClick={() => respond(booking, 'accept')}>{ui("Accept proposed time")}</button>
                <button type="button" className={control} disabled={busy} onClick={() => respond(booking, 'decline_time')}>{ui("Decline proposed time")}</button>
              </>}
              {(booking.status === 'pending' || booking.status === 'proposed' || (booking.status === 'confirmed' && future)) &&
                <button type="button" className={control} disabled={busy} onClick={() => respond(booking, 'cancel')}>{ui("Cancel consultation")}</button>}
            </div>
            <BookingHistory booking={booking} />
          </article>
        );
      })}
      {(offset > 0 || page?.nextOffset != null) && <nav aria-label={ui("Booking history pages")} className="flex gap-2">
        <button type="button" className={control} disabled={offset === 0 || busy} onClick={() => { setPage(null); setOffset(offset - 20); }}>{ui("Previous page")}</button>
        <button type="button" className={control} disabled={page?.nextOffset == null || busy} onClick={() => {
          if (page?.nextOffset != null) { setPage(null); setOffset(page.nextOffset); }
        }}>{ui("Next page")}</button>
      </nav>}
    </section>
  );
}
