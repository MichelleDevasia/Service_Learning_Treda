import { useStudentText } from '../../i18n/useStudentText';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';

type Message = { id: string; message: string; read: boolean; created: string };
type Client = { request<T>(path: string, options?: RequestInit): Promise<T> };

export function NotificationInbox({ api }: { api: Client }) {
  const ui = useStudentText();
  const dialog = useRef<HTMLDialogElement>(null);
  const revision = useRef(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const unread = messages.filter(m => !m.read);

  const sync = useCallback(async () => {
    if (document.hidden || document.fullscreenElement) return;
    const request = ++revision.current;
    setBusy(true);
    try {
      const rows = await api.request<Message[]>('/api/v1/notifications/sync', { method: 'POST' });
      if (request === revision.current) {
        setMessages(rows);
        setError('');
      }
    } catch {
      if (request === revision.current) {
        setMessages([]);
        setError('Could not refresh notifications. Please retry.');
      }
    } finally {
      if (request === revision.current) setBusy(false);
    }
  }, [api]);

  useEffect(() => {
    void sync();
    const timer = window.setInterval(sync, 120000);
    window.addEventListener('focus', sync);
    window.addEventListener('treda-inbox', sync);
    return () => {
      revision.current++;
      window.clearInterval(timer);
      window.removeEventListener('focus', sync);
      window.removeEventListener('treda-inbox', sync);
    };
  }, [sync]);

  async function mark(ids: string[]) {
    setBusy(true);
    try {
      await api.request('/api/v1/notifications/read', { method: 'POST', body: JSON.stringify(ids) });
      await sync();
    } catch {
      setBusy(false);
      setError('Unable to save read status. Try again.');
    }
  }

  const shown = unreadOnly ? unread : messages;
  return <>
    <button type="button" className="relative rounded-lg p-2 text-teal-300" title={ui("Notifications")}
      aria-label={ui('Notifications') + ', ' + unread.length + ui(' unread')} onClick={() => { dialog.current?.showModal(); void sync(); }}>
      <Bell size={19} />
      {(error || unread.length > 0) && <span className="absolute -right-1 -top-1 rounded-full bg-amber-400 px-1 text-xs text-slate-950">{error ? '!' : unread.length}</span>}
    </button>
    <dialog ref={dialog} aria-label={ui("Notifications and reminders")}
      className="m-auto max-h-[80vh] w-[min(94vw,32rem)] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-950 p-5 text-left text-sm text-slate-100 shadow-xl backdrop:bg-black/60">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">{ui("Notifications and reminders")}</h2>
        <button type="button" className="text-teal-300" onClick={() => dialog.current?.close()}>{ui("Close")}</button>
      </div>
      <div className="my-4 flex flex-wrap gap-4 text-xs text-teal-300">
        <button type="button" onClick={() => setUnreadOnly(!unreadOnly)}>{unreadOnly ? ui('Show all') : ui('Unread only (') + unread.length + ')'}</button>
        <button type="button" disabled={busy} onClick={sync}>{ui("Refresh")}</button>
        {!!unread.length && <button type="button" disabled={busy} onClick={() => mark(unread.map(m => m.id))}>{ui("Mark all as read")}</button>}
      </div>
      {error && <p role="alert" className="text-rose-300">{ui(error)}</p>}
      {busy && <p role="status">{ui("Updating…")}</p>}
      {!error && !busy && !shown.length && <p>{unreadOnly ? ui('All caught up.') : ui('No current notifications.')}</p>}
      {shown.map(m => <article key={m.id} className="break-words border-t border-slate-800 py-3">
        <p className={m.read ? 'text-slate-400' : 'font-semibold text-white'}>{m.message}</p>
        <div className="mt-1 flex justify-between gap-2 text-xs text-slate-400">
          <span>{ui("Added")} {new Date(m.created).toLocaleString()}</span>
          {!m.read && <button type="button" disabled={busy} className="text-teal-300" onClick={() => mark([m.id])}>{ui("Mark as read")}</button>}
        </div>
      </article>)}
    </dialog>
  </>;
}
