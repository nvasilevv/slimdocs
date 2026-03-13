import { useCallback } from 'react';
import { exportApi } from '../services/api';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function useExport(documentId: string | null, title: string) {
  const exportPdf = useCallback(async () => {
    if (!documentId) return;
    try {
      const { data } = await exportApi.pdf(documentId);
      downloadBlob(data, `${title}.pdf`);
    } catch (err) {
      console.error('PDF export failed:', err);
    }
  }, [documentId, title]);

  const exportDocx = useCallback(async () => {
    if (!documentId) return;
    try {
      const { data } = await exportApi.docx(documentId);
      downloadBlob(data, `${title}.docx`);
    } catch (err) {
      console.error('DOCX export failed:', err);
    }
  }, [documentId, title]);

  const exportHtml = useCallback(async () => {
    if (!documentId) return;
    try {
      const { data } = await exportApi.html(documentId);
      downloadBlob(data, `${title}.html`);
    } catch (err) {
      console.error('HTML export failed:', err);
    }
  }, [documentId, title]);

  return { exportPdf, exportDocx, exportHtml };
}
