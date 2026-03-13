import { useCallback, useEffect, useRef } from 'react';
import { Editor } from '@tiptap/react';
import { documentsApi } from '../services/api';
import { useDocumentStore } from '../store/documentStore';

export function useAutoSave(editor: Editor | null, documentId: string | null) {
  const { setIsSaving, setLastSavedAt, updateCurrentDocument } = useDocumentStore();
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastContentRef = useRef<string>('');

  const save = useCallback(async () => {
    if (!editor || !documentId) return;

    const content = editor.getJSON();
    const contentStr = JSON.stringify(content);

    if (contentStr === lastContentRef.current) return;
    lastContentRef.current = contentStr;

    try {
      setIsSaving(true);
      await documentsApi.update(documentId, { content });
      setLastSavedAt(new Date());
      updateCurrentDocument({ content });
    } catch (err) {
      console.error('Auto-save failed:', err);
    } finally {
      setIsSaving(false);
    }
  }, [editor, documentId, setIsSaving, setLastSavedAt, updateCurrentDocument]);

  useEffect(() => {
    if (!editor) return;

    const handleUpdate = () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(save, 2000);
    };

    editor.on('update', handleUpdate);

    return () => {
      editor.off('update', handleUpdate);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [editor, save]);

  return { saveNow: save };
}
