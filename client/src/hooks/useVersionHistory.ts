import { useCallback, useState } from 'react';
import { versionsApi } from '../services/api';
import { useDocumentStore } from '../store/documentStore';

export function useVersionHistory(documentId: string | null) {
  const { setVersions, versions } = useDocumentStore();
  const [loading, setLoading] = useState(false);

  const fetchVersions = useCallback(async () => {
    if (!documentId) return;
    setLoading(true);
    try {
      const { data } = await versionsApi.list(documentId);
      setVersions(data);
    } catch (err) {
      console.error('Failed to fetch versions:', err);
    } finally {
      setLoading(false);
    }
  }, [documentId, setVersions]);

  const createVersion = useCallback(
    async (title?: string) => {
      if (!documentId) return;
      try {
        await versionsApi.create(documentId, { title });
        await fetchVersions();
      } catch (err) {
        console.error('Failed to create version:', err);
      }
    },
    [documentId, fetchVersions]
  );

  const restoreVersion = useCallback(
    async (versionId: string) => {
      if (!documentId) return;
      try {
        const { data } = await versionsApi.restore(documentId, versionId);
        return data;
      } catch (err) {
        console.error('Failed to restore version:', err);
      }
    },
    [documentId]
  );

  return { versions, loading, fetchVersions, createVersion, restoreVersion };
}
