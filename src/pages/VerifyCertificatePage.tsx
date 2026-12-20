import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { Certificate } from '../components/user/CoursesPortal/CourseFinals';
import { authService } from '../services/authService';

export function VerifyCertificatePage() {
  const { code } = useParams();
  const [certificate, setCertificate] = useState<Omit<Certificate, "learnerName"> | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    if (code) {
      authService.request<Omit<Certificate, "learnerName">>('/api/v1/certificates/' + encodeURIComponent(code) + '/verify', { signal: controller.signal })
        .then(setCertificate).catch(() => { if (!controller.signal.aborted) setError('This certificate could not be verified. Check the link and try again.'); });
    }
    return () => controller.abort();
  }, [code]);
  return (
    <main className="min-h-screen bg-slate-950 p-6 text-slate-100">
      <section className="mx-auto max-w-xl space-y-4 rounded-2xl border border-slate-800 p-6">
        <h1 className="text-2xl font-bold">TREDA Certificate Verification</h1>
        {error ? <p role="alert">{error}</p> : certificate ? (
          <div className="space-y-2">
            <p className="font-semibold text-emerald-300">Verified TREDA certificate</p>
            <p>{certificate.courseTitle}</p>
            <p>Issued {new Date(certificate.issuedAt).toLocaleDateString()}</p>
            <p className="break-all text-sm">Certificate ID {certificate.id}</p>
          </div>
        ) : <p role="status">Verifying certificate?</p>}
      </section>
    </main>
  );
}
