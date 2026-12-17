import { authService } from './authService';

export async function downloadAuthenticatedFile(path: string, filename: string) {
  const objectUrl = URL.createObjectURL(await authService.download(path));
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
