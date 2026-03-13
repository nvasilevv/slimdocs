import { useEffect, useRef } from 'react';
import { Editor } from '@tiptap/react';
import { versionsApi } from '../services/api';

const AUTO_VERSION_INTERVAL = 30 * 60 * 1000; // 30 minutes

/**
 * Automatically creates version snapshots every 30 minutes of active editing.
 * Only creates a version if the content has changed since the last snapshot.
 */
export function useAutoVersion(editor: Editor | null, documentId: string | null) {
  const lastSnapshotRef = useRef<string>('');
  const hasEditedRef = useRef(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!editor || !documentId) return;

    // Track edits
    const onUpdate = () => {
      hasEditedRef.current = true;
    };
    editor.on('update', onUpdate);

    // Set initial snapshot reference
    lastSnapshotRef.current = JSON.stringify(editor.getJSON());

    // Create version snapshots every 30 minutes
    intervalRef.current = setInterval(async () => {
      if (!hasEditedRef.current) return;

      const currentContent = JSON.stringify(editor.getJSON());
      if (currentContent === lastSnapshotRef.current) return;

      try {
        await versionsApi.create(documentId);
        lastSnapshotRef.current = currentContent;
        hasEditedRef.current = false;
        console.log('Auto-version created');
      } catch (err) {
        console.error('Auto-version failed:', err);
      }
    }, AUTO_VERSION_INTERVAL);

    return () => {
      editor.off('update', onUpdate);
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [editor, documentId]);
}
