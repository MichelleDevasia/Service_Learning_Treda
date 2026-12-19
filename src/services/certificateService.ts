import { authService } from './authService';

export const CERTIFICATES_UPDATED = 'treda:certificates-updated';

export async function downloadCourseCertificate(courseId: string, certificateId: string, original = false) {
  const blob = await authService.download('/api/v1/courses/' + courseId + '/certificate/download' + (original ? '?original=true' : ''));
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'TREDA-' + certificateId + (original ? '-original.pdf' : '.pdf');
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
