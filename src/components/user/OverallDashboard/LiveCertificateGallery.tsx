import { CertificatePreview } from '../../common/CertificatePreview';
import { useEffect, useState } from 'react';
import { authService } from '../../../services/authService';
import { downloadCourseCertificate } from '../../../services/certificateService';
import type { Certificate } from '../CoursesPortal/CourseFinals';

type EarnedCertificate = Certificate & { courseId: string; hasOriginal?: boolean };

export function LiveCertificateGallery() {
  const [certificates, setCertificates] = useState<EarnedCertificate[] | null>(null);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    authService.request<EarnedCertificate[]>('/api/v1/certificates', { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setCertificates(data); })
      .catch(err => { if (!controller.signal.aborted) setError(String(err.message || err)); });
    return () => controller.abort();
  }, []);

  async function download(cert: EarnedCertificate, original = false) {
    setDownloading(true);
    setError('');
    try { await downloadCourseCertificate(cert.courseId, cert.id, original); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to download the certificate.'); }
    finally { setDownloading(false); }
  }

  return (
    <section className="space-y-3">
      <h3 className="border-b border-slate-800 pb-2 font-bold text-white">Earned Certificates</h3>
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      {!certificates && !error && <p role="status">Loading certificates?</p>}
      {certificates?.length === 0 && <p className="text-slate-400">No certificates earned yet.</p>}
      {certificates?.map(cert => (
        <article key={cert.id} className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-4 text-slate-200">
          <h4 className="font-semibold">{cert.courseTitle}</h4>
          <p className="text-sm">Issued {new Date(cert.issuedAt).toLocaleDateString()}</p>
          <div className="flex flex-wrap gap-3 text-sm">
            <button type="button" className="rounded-lg bg-teal-800 px-3 py-2 disabled:opacity-50" disabled={downloading}
              onClick={() => void download(cert)}>Download PDF</button>
            {cert.hasOriginal && <button type="button" className="rounded-lg border border-slate-700 px-3 py-2" disabled={downloading}
              onClick={() => void download(cert, true)}>Download original PDF</button>}
            <CertificatePreview courseId={cert.courseId} />
            <a className="rounded-lg border border-slate-700 px-3 py-2" href={'/certificates/verify/' + cert.id}>Verify certificate</a>
          </div>
        </article>
      ))}
    </section>
  );
}
