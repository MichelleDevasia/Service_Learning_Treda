import { useEffect, useRef, useState } from 'react';
import type { RetryPolicy } from '../../types/assessment';

type Props = {
  policy?: RetryPolicy;
  title: string;
  disabled?: boolean;
  className: string;
  label: string;
  onStart: () => void;
};

export function RetestButton({ policy, title, disabled, className, label, onStart }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [, update] = useState(0);
  const deadline = policy?.deadline ? Date.parse(policy.deadline) : null;
  useEffect(() => {
    if (!deadline || deadline <= Date.now() || deadline - Date.now() > 2147483646) return;
    const timer = window.setTimeout(() => update(n => n + 1), deadline - Date.now() + 1);
    return () => window.clearTimeout(timer);
  }, [deadline]);
  const reason = policy?.reason || (deadline && Date.now() >= deadline ? 'The assessment window has expired.' : '');
  if (reason) return <p role="status" className="text-xs text-amber-300">{reason}</p>;
  if (!policy?.used || policy.resume || !policy.limit) {
    return <button type="button" disabled={disabled} className={className} onClick={onStart}>{label}</button>;
  }
  const remaining = policy.limit - policy.used;
  return <>
    <button type="button" disabled={disabled} className={className} onClick={() => dialog.current?.showModal()}>
      Retest ({remaining} left)
    </button>
    <dialog ref={dialog} aria-label="Confirm retest"
      className="m-auto w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 backdrop:bg-black/75">
      <h3 className="font-bold">Retest · {title}</h3>
      <p className="my-3 text-sm">Starting uses attempt {policy.used + 1} of {policy.limit}.
        {deadline && ' Finish by ' + new Date(deadline).toLocaleString() + '.'}</p>
      <div className="flex justify-end gap-3">
        <button type="button" onClick={() => dialog.current?.close()} className="text-sm text-slate-300">Cancel</button>
        <button type="button" disabled={disabled} className={className}
          onClick={() => { dialog.current?.close(); onStart(); }}>Start retest</button>
      </div>
    </dialog>
  </>;
}
