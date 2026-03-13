import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { DocumentEditor } from '../components/Editor/Editor';
import { CommentSidebar } from '../components/Comments/CommentSidebar';
import { VersionPanel } from '../components/VersionHistory/VersionPanel';
import { FindReplace } from '../components/Editor/FindReplace';
import { ShareModal } from '../components/Share/ShareModal';
import { EditorLayout } from '../components/Layout/EditorLayout';
import { documentsApi, commentsApi } from '../services/api';
import { useDocumentStore } from '../store/documentStore';
import { useUIStore } from '../store/uiStore';

export function EditorPage() {
  const { id } = useParams<{ id: string }>();
  const { setCurrentDocument, setComments } = useDocumentStore();
  const { showFindReplace, showVersionHistory, showCommentSidebar } = useUIStore();
  const [content, setContent] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editorInstance, setEditorInstance] = useState<any>(null);

  useEffect(() => {
    if (!id) return;

    const loadDocument = async () => {
      setLoading(true);
      try {
        const { data } = await documentsApi.get(id);
        setCurrentDocument(data);
        setContent(data.content);

        // Load comments
        try {
          const commentsRes = await commentsApi.list(id);
          setComments(commentsRes.data);
        } catch {
          // Comments may not exist yet
        }
      } catch (err: any) {
        setError(err.response?.data?.error || 'Failed to load document');
      } finally {
        setLoading(false);
      }
    };

    loadDocument();

    return () => {
      setCurrentDocument(null);
      setComments([]);
    };
  }, [id]);

  if (loading) {
    return (
      <EditorLayout>
        <div className="flex-1 flex items-center justify-center text-gray-500">
          Loading document...
        </div>
      </EditorLayout>
    );
  }

  if (error) {
    return (
      <EditorLayout>
        <div className="flex-1 flex items-center justify-center text-red-500">
          {error}
        </div>
      </EditorLayout>
    );
  }

  return (
    <EditorLayout>
      <div className="flex-1 flex overflow-hidden">
        {/* Main editor area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <DocumentEditor
            documentId={id || null}
            initialContent={content}
            onEditorReady={setEditorInstance}
          />
          {showFindReplace && editorInstance && <FindReplace editor={editorInstance} />}
        </div>

        {/* Right sidebars — only one shown at a time */}
        {showCommentSidebar && <CommentSidebar editor={editorInstance} />}
        {showVersionHistory && !showCommentSidebar && (
          <VersionPanel documentId={id || null} editor={editorInstance} />
        )}
      </div>
      <ShareModal />
    </EditorLayout>
  );
}
