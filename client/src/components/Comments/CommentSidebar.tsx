import { useState } from 'react';
import { useDocumentStore } from '../../store/documentStore';
import { useUIStore } from '../../store/uiStore';
import { CommentThread } from './CommentThread';
import { FaTimes } from 'react-icons/fa';
import type { Editor } from '@tiptap/react';

interface CommentSidebarProps {
  editor: Editor | null;
}

export function CommentSidebar({ editor }: CommentSidebarProps) {
  const { showCommentSidebar, toggleCommentSidebar, activeCommentId, setActiveCommentId } = useUIStore();
  const { comments } = useDocumentStore();
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('all');

  if (!showCommentSidebar) return null;

  const topLevelComments = comments.filter((c) => !c.parentId);
  const openComments = topLevelComments.filter((c) => !c.resolved);
  const resolvedComments = topLevelComments.filter((c) => c.resolved);

  const filteredComments =
    filter === 'open'
      ? openComments
      : filter === 'resolved'
        ? resolvedComments
        : topLevelComments;

  const handleCommentClick = (commentId: string) => {
    setActiveCommentId(commentId);

    // Scroll to the comment mark in the editor
    if (editor) {
      const { doc } = editor.state;
      let targetPos: number | null = null;

      doc.descendants((node, pos) => {
        if (targetPos !== null) return false;
        if (!node.isText) return;
        const mark = node.marks.find(
          (m) => m.type.name === 'comment' && m.attrs.commentId === commentId
        );
        if (mark) {
          targetPos = pos;
          return false;
        }
      });

      if (targetPos !== null) {
        editor.commands.setTextSelection(targetPos);
        // Scroll the editor view to show the comment
        const { view } = editor;
        const coords = view.coordsAtPos(targetPos);
        const scrollContainer = view.dom.closest('.overflow-auto');
        if (scrollContainer) {
          const containerRect = scrollContainer.getBoundingClientRect();
          const scrollTop = scrollContainer.scrollTop + (coords.top - containerRect.top) - 200;
          scrollContainer.scrollTo({ top: Math.max(0, scrollTop), behavior: 'smooth' });
        }
      }
    }
  };

  return (
    <div className="w-80 bg-white border-l border-gray-200 flex flex-col h-full overflow-hidden no-print">
      <div className="flex items-center justify-between p-3 border-b border-gray-200">
        <h3 className="text-sm font-medium">
          Comments
          {openComments.length > 0 && (
            <span className="ml-1.5 text-xs text-gray-400">({openComments.length} open)</span>
          )}
        </h3>
        <button onClick={toggleCommentSidebar} className="p-1 hover:bg-gray-100 rounded">
          <FaTimes size={12} />
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex border-b border-gray-200 px-3">
        {(['all', 'open', 'resolved'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-2 text-xs capitalize border-b-2 transition-colors ${
              filter === f
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {filteredComments.length === 0 && (
          <p className="text-sm text-gray-500 text-center py-8">
            {filter === 'all'
              ? 'No comments yet. Select text and click the comment button to add one.'
              : filter === 'open'
                ? 'No open comments.'
                : 'No resolved comments.'}
          </p>
        )}
        {filteredComments.map((comment) => (
          <CommentThread
            key={comment.id}
            comment={comment}
            isActive={activeCommentId === comment.id}
            onClick={() => handleCommentClick(comment.id)}
            editor={editor}
          />
        ))}
      </div>
    </div>
  );
}
