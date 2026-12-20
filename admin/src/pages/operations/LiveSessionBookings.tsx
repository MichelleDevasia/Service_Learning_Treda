import { BOOKINGS_UPDATED } from '../../services/usePendingBookings';
import { useEffect, useState } from 'react';
import { BookingHistory } from '../../../../src/components/common/BookingHistory';
import { bookingInputTime, bookingStatusLabels, bookingZone, formatBookingTime } from '../../../../src/types/booking';
import type { Booking, BookingPage, BookingStatus } from '../../../../src/types/booking';
import { adminAuthService } from '../../services/adminAuthService';

const path = '/api/v1/admin/bookings';
const button = 'rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const field = 'mt-1 block w-full rounded-lg border border-slate-600 bg-slate-950 p-2 text-white';
const canReschedule = (booking: Booking) => booking.status === 'confirmed' &&
  Boolean(booking.scheduledStart && Date.parse(booking.scheduledStart) > Date.now());

type Action = 'confirm' | 'propose' | 'decline' | 'cancel';
const labels: Record<Action, string> = {
  confirm: 'Confirm requested time', propose: 'Propose a time', decline: 'Decline request', cancel: 'Cancel consultation',
};

interface Decision {
  booking: Booking;
  action: Action;
  start: string;
  trainerName: string;
  trainerEmail: string;
  meetingUrl: string;
  note: string;
}

export function LiveSessionBookings() {
  const [status, setStatus] = useState<BookingStatus | ''>('');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<BookingPage | null>(null);
  const [revision, setRevision] = useState(0);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const params = new URLSearchParams({ offset: String(offset), search });
    if (status) params.set('status', status);
    let active = true;
    adminAuthService.request<BookingPage>(path + '?' + params)
      .then(result => { if (active) setPage(result); })
      .catch(err => { if (active) { setPage(null); setError(err instanceof Error ? err.message : 'Unable to load consultations.'); } });
    return () => { active = false; };
  }, [offset, revision, search, status]);

  function open(booking: Booking, action: Action) {
    setError('');
    setNotice('');
    const start = action === 'confirm' ? booking.requestedStart : booking.scheduledStart || booking.requestedStart;
    setDecision({
      booking, action, start: bookingInputTime(start), trainerName: booking.trainerName || '',
      trainerEmail: booking.trainerEmail || '', meetingUrl: booking.meetingUrl || '', note: '',
    });
  }

  async function save() {
    if (!decision || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    const { booking, action, start, trainerName, trainerEmail, meetingUrl, note } = decision;
    const schedule = action === 'confirm' || action === 'propose';
    try {
      const payload = schedule ? {
        action, start: action === 'confirm' ? booking.requestedStart : new Date(start).toISOString(),
        trainerName, trainerEmail, meetingUrl, note,
      } : { action, note };
      const updated = await adminAuthService.request<Booking>(path + '/' + booking.id + (schedule ? '/schedule' : '/decision'),
        { method: 'POST', body: JSON.stringify(payload) });
      setDecision(null);
      window.dispatchEvent(new Event(BOOKINGS_UPDATED));
      setNotice('Consultation updated. ' + bookingStatusLabels[updated.status] + '.');
      setPage(null);
      setOffset(0);
      setRevision(value => value + 1);
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to update this consultation.'); }
    finally { setBusy(false); }
  }

  const scheduling = decision?.action === 'confirm' || decision?.action === 'propose';
  return (
    <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 text-slate-200" aria-label="Consultation booking manager">
      <h1 className="text-xl font-bold text-white">Doubt-Clearing & Trainer Bookings</h1>
      <p className="text-sm text-slate-400">Review 30-minute course consultations. Times are shown in {bookingZone}.</p>
      <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault();
        setError('');
        setSearch(query.trim());
        setOffset(0);
        setRevision(value => value + 1);
      }}>
        <label className="text-sm">Find a booking<input className={field} value={query} maxLength={160}
          placeholder="Learner, course, or topic" onChange={event => setQuery(event.target.value)} /></label>
        <button className={button} disabled={busy}>Search</button>
        <label className="text-sm">Status
          <select className={field} value={status} onChange={event => {
            setError('');
            setOffset(0);
            setPage(null);
            setStatus(event.target.value as BookingStatus | '');
          }}>
            <option value="">All statuses</option>
            {Object.entries(bookingStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button type="button" className={button} disabled={busy} onClick={() => {
          setError('');
          setRevision(value => value + 1);
        }}>Refresh bookings</button>
      </form>
      {notice && <p role="status" className="text-emerald-300">{notice}</p>}
      {error && !decision && <p role="alert" className="text-rose-300">{error}</p>}
      {!page && !error && <p role="status">Loading bookings?</p>}
      {page?.items.length === 0 && <p className="text-slate-400">No matching consultations.</p>}
      {page?.items.map(booking => (
        <article key={booking.id} className="space-y-2 rounded-xl border border-slate-700 bg-slate-950 p-4">
          <div className="flex flex-wrap justify-between gap-2">
            <h2 className="break-words font-bold">{booking.topic}</h2>
            <p className="text-sm text-teal-300">{bookingStatusLabels[booking.status]}</p>
          </div>
          <p className="text-sm">{booking.learnerName} ? {booking.courseTitle}</p>
          <p className="text-sm">Requested {formatBookingTime(booking.requestedStart)}</p>
          {booking.scheduledStart && <p className="text-sm">{booking.status === 'proposed' ? 'Proposed' : 'Scheduled'} {formatBookingTime(booking.scheduledStart)} ? {booking.trainerName}</p>}
          {booking.details && <p className="whitespace-pre-wrap break-words text-sm text-slate-400">{booking.details}</p>}
          <div className="flex flex-wrap gap-2">
            {booking.status === 'pending' && <button className={button} type="button" disabled={busy}
              onClick={() => open(booking, 'confirm')}>Confirm requested time</button>}
            {(booking.status === 'pending' || booking.status === 'proposed' || canReschedule(booking)) &&
              <button className={button} type="button" disabled={busy} onClick={() => open(booking, 'propose')}>
                {booking.status === 'confirmed' ? 'Propose reschedule' : 'Propose a time'}
              </button>}
            {(booking.status === 'pending' || booking.status === 'proposed') &&
              <button className={button} type="button" disabled={busy} onClick={() => open(booking, 'decline')}>Decline request</button>}
            {canReschedule(booking) && <button className={button} type="button" disabled={busy}
              onClick={() => open(booking, 'cancel')}>Cancel consultation</button>}
          </div>
          {booking.meetingUrl && (booking.status === 'confirmed' || booking.status === 'proposed') &&
            <a className="inline-block text-sm text-teal-300 underline" href={booking.meetingUrl} target="_blank" rel="noreferrer">Open meeting link</a>}
          <BookingHistory booking={booking} />
          {decision?.booking.id === booking.id && (
            <form className="space-y-3 rounded-xl border border-teal-700 p-4" onSubmit={event => { event.preventDefault(); void save(); }}>
              <h3 className="font-semibold text-white">{labels[decision.action]}</h3>
              {decision.booking.status === 'confirmed' && decision.action === 'propose' &&
                <p className="text-sm text-amber-300">Sending this proposal releases the original booking time. The learner must accept the replacement.</p>}
              {scheduling && <>
                {decision.action === 'propose' && <label className="block text-sm">Proposed date and time
                  <input className={field} type="datetime-local" required value={decision.start}
                    onChange={event => setDecision({ ...decision, start: event.target.value })} />
                </label>}
                <label className="block text-sm">Trainer name<input className={field} required maxLength={160} value={decision.trainerName}
                  onChange={event => setDecision({ ...decision, trainerName: event.target.value })} /></label>
                <label className="block text-sm">Trainer email<input className={field} required type="email" maxLength={254} value={decision.trainerEmail}
                  onChange={event => setDecision({ ...decision, trainerEmail: event.target.value })} /></label>
                <p className="text-xs text-slate-400">Use the same trainer email across courses so overlapping bookings are detected.</p>
                <label className="block text-sm">Google Meet or Zoom link<input className={field} required type="url" value={decision.meetingUrl}
                  onChange={event => setDecision({ ...decision, meetingUrl: event.target.value })} /></label>
              </>}
              <label className="block text-sm">Note to learner (optional)<textarea className={field} rows={2} maxLength={2000} value={decision.note}
                onChange={event => setDecision({ ...decision, note: event.target.value })} /></label>
              {error && <p role="alert" className="text-rose-300">{error}</p>}
              <div className="flex flex-wrap gap-2">
                <button className={button} disabled={busy}>Save booking decision</button>
                <button type="button" className={button} disabled={busy} onClick={() => { setDecision(null); setError(''); }}>Close form</button>
              </div>
            </form>
          )}
        </article>
      ))}
      {(offset > 0 || page?.nextOffset != null) && (
        <nav className="flex gap-2" aria-label="Consultation pages">
          <button type="button" className={button} disabled={offset === 0 || busy} onClick={() => { setPage(null); setOffset(offset - 20); }}>Previous page</button>
          <button type="button" className={button} disabled={busy || page?.nextOffset == null} onClick={() => {
            if (page?.nextOffset != null) { setPage(null); setOffset(page.nextOffset); }
          }}>Next page</button>
        </nav>
      )}
    </section>
  );
}
