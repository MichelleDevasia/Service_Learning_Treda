import { useEffect, useRef, useState } from 'react';
import { authService } from '../../services/authService';

export function CertificatePreview({courseId}:{courseId:string}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  async function show() {
    dialog.current?.showModal();
    setError('');
    try {
      const file = await authService.download('/api/v1/courses/' + courseId + '/certificate/download');
      if (dialog.current?.open) setUrl(URL.createObjectURL(file));
    } catch { setError('Unable to open the certificate. Please retry.'); }
  }
  return <>
    <button type="button" className="rounded-lg border border-slate-700 px-3 py-2 text-teal-300" onClick={show}>Preview PDF</button>
    <dialog className="m-auto w-[94vw] rounded-xl bg-slate-900 p-4 text-white backdrop:bg-black/70" ref={dialog}
      aria-label="Certificate preview" onClose={() => setUrl('')}>
      <button type="button" className="mb-3 underline" onClick={() => dialog.current?.close()}>Close preview</button>
      {url ? <iframe className="h-[75vh] w-full" title="Issued certificate" src={url}/> : <p role="status">{error || 'Loading certificate…'}</p>}
    </dialog>
  </>;
}
