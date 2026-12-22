import { useStudentText } from '../../i18n/useStudentText';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

interface Post {
  id: string;
  title: string | null;
  tag: string | null;
  body: string;
  authorName: string;
  createdAt: string;
  hidden: boolean;
  replyCount: number;
  upvotes: number;
  upvoted: boolean;
}

interface Page {
  items: Post[];
  nextOffset: number | null;
}

type Props = ({ courseId: string; endpoint?: never } | { endpoint: string; courseId?: never }) & {
  heading?: string;
  request: <T>(path: string, options?: RequestInit) => Promise<T>;
  moderator?: boolean;
}

const button = 'rounded-lg border border-slate-600 px-3 py-2 text-sm text-slate-100 hover:bg-slate-800 disabled:opacity-50';
const field = 'w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white';
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Unable to update the discussion. Try again.';

export function CourseDiscussionForum({ courseId, endpoint, heading, request, moderator = false }: Props) {
  const ui = useStudentText();
  const path = endpoint ?? ('/api/v1' + (moderator ? '/admin' : '') + '/courses/' + courseId + '/discussions');
  const forumHeading = heading ?? (moderator ? 'Discussion moderation' : 'Course Discussion Forum');
  const [thread, setThread] = useState<Post | null>(null);
  const [offset, setOffset] = useState(0);
  const [previousOffsets, setPreviousOffsets] = useState<number[]>([]);
  const [page, setPage] = useState<Page | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [composer, setComposer] = useState(false);
  const [title, setTitle] = useState('');
  const [tag, setTag] = useState('');
  const [body, setBody] = useState('');
  const listing = path + '?offset=' + offset + (thread ? '&parentId=' + thread.id : '');

  useEffect(() => {
    let active = true;
    request<Page>(listing)
      .then(data => { if (active) setPage(data); })
      .catch(err => { if (active) setError(errorMessage(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [listing, request, revision]);

  function refresh() {
    setLoading(true);
    setError('');
    setRevision(value => value + 1);
  }

  function navigate(post: Post | null) {
    setThread(post);
    setPage(null);
    setOffset(0);
    setPreviousOffsets([]);
    setComposer(false);
    setBody('');
    refresh();
  }

  async function mutate(url: string, method: string, data: object, onSuccess?: () => void) {
    setBusy(true);
    setError('');
    try {
      await request(url, { method, body: JSON.stringify(data) });
      onSuccess?.();
      refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !body.trim() || (!thread && !title.trim())) return;
    const endpoint = thread ? path + '/' + thread.id + '/replies' : path;
    void mutate(endpoint, 'POST', thread ? { body } : { title, tag, body }, () => {
      setTitle('');
      setTag('');
      setBody('');
      setComposer(false);
      setOffset(0);
      setPreviousOffsets([]);
    });
  }

  return (
    <section aria-label={forumHeading} className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-4 text-slate-200 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-white">{forumHeading}</h2>
        <div className="flex flex-wrap gap-2">
          {thread && <button type="button" className={button} disabled={busy} onClick={() => navigate(null)}>{ui("All threads")}</button>}
          <button type="button" className={button} onClick={refresh} disabled={busy || loading}>{ui("Refresh")}</button>
          {!moderator && !thread && (
            <button type="button" className={button} disabled={busy} onClick={() => setComposer(value => !value)}>
              {composer ? ui('Close form') : ui('New discussion')}
            </button>
          )}
        </div>
      </div>
      {thread && (
        <article className="space-y-2 rounded-xl bg-slate-950 p-4">
          <h3 className="break-words font-bold text-white">{thread.title}</h3>
          <p className="text-xs text-slate-400">{thread.authorName}{thread.hidden && ' ? Hidden'}</p>
          <p className="whitespace-pre-wrap break-words text-sm">{thread.body}</p>
        </article>
      )}
      {error && <p role="alert" className="text-sm text-rose-300">{ui(error)}</p>}
      {!moderator && (thread || composer) && (
        <form onSubmit={submit} className="space-y-3">
          {!thread && (
            <>
              <label className="block space-y-1 text-sm">{ui("Title")}
                <input className={field} value={title} onChange={e => setTitle(e.target.value)} required maxLength={160} disabled={busy} />
              </label>
              <label className="block space-y-1 text-sm">{ui("Tag (optional)")}
                <input className={field} value={tag} onChange={e => setTag(e.target.value)} maxLength={40} disabled={busy} />
              </label>
            </>
          )}
          <label className="block space-y-1 text-sm">{thread ? ui('Your reply') : ui('Discussion message')}
            <textarea className={field} rows={3} value={body} onChange={e => setBody(e.target.value)} required maxLength={5000} disabled={busy} />
          </label>
          <button type="submit" className={button} disabled={busy || !body.trim() || (!thread && !title.trim())}>
            {thread ? ui('Post reply') : ui('Post discussion')}
          </button>
        </form>
      )}
      {loading && <p role="status" className="text-sm text-slate-400">{ui("Loading discussions?")}</p>}
      {!loading && !error && page?.items.length === 0 && <p className="text-sm text-slate-400">{thread ? ui('No replies yet.') : ui('No discussions yet.')}</p>}
      {page?.items.map(post => (
        <article key={post.id} className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-4">
          {post.title && <h3 className="break-words font-semibold text-white">{post.title}</h3>}
          <p className="text-xs text-slate-400">
            {post.authorName} ? {new Date(post.createdAt).toLocaleString()}
            {post.tag && ' ? ' + post.tag}{post.hidden && ' ? Hidden'}
          </p>
          <p className="max-h-72 overflow-auto whitespace-pre-wrap break-words text-sm">{post.body}</p>
          <div className="flex flex-wrap gap-2">
            {!thread && <button type="button" className={button} disabled={busy || loading} onClick={() => navigate(post)}>{ui("Replies (")}{post.replyCount})</button>}
            {!thread && !moderator && (
              <button type="button" className={button} aria-pressed={post.upvoted} disabled={busy || loading}
                onClick={() => void mutate(path + '/' + post.id + '/vote', 'PUT', { upvoted: !post.upvoted })}>
                {ui("Upvote (")}{post.upvotes})
              </button>
            )}
            {moderator && (
              <button type="button" className={button} disabled={busy || loading}
                onClick={() => void mutate(path + '/' + post.id, 'PATCH', { hidden: !post.hidden })}>
                {post.hidden ? 'Restore post' : 'Hide post'}
              </button>
            )}
          </div>
        </article>
      ))}
      {(previousOffsets.length > 0 || (page && page.nextOffset !== null)) && (
        <nav aria-label={ui("Discussion pages")} className="flex gap-2">
          <button type="button" className={button} disabled={busy || loading || previousOffsets.length === 0} onClick={() => {
            setOffset(previousOffsets[previousOffsets.length - 1]);
            setPreviousOffsets(previousOffsets.slice(0, -1));
            refresh();
          }}>{ui("Previous")}</button>
          <button type="button" className={button} disabled={busy || loading || page?.nextOffset == null} onClick={() => {
            if (page?.nextOffset == null) return;
            setPreviousOffsets([...previousOffsets, offset]);
            setOffset(page.nextOffset);
            refresh();
          }}>{ui("Next")}</button>
        </nav>
      )}
    </section>
  );
}
