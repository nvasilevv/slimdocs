import { useState } from 'react';
import type { Comment } from '../../store/documentStore';
import { useDocumentStore } from '../../store/documentStore';
import { commentsApi } from '../../services/api';
import { FaCheck, FaReply, FaTrash, FaEllipsisV } from 'react-icons/fa';
import type { Editor } from '@tiptap/react';

interface CommentThreadProps {
  comment: Comment;
  isActive: boolean;
  onClick: () => void;
  editor: Editor | null;
}

export function CommentThread({ comment, isActive, onClick, editor }: CommentThreadProps) {
  const [replyText, setReplyText] = useState('');
  const [showReply, setShowReply] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const { comments, updateComment, addComment: addCommentToStore, removeComment } = useDocumentStore();

  const replies = comments.filter((c) => c.parentId === comment.id);

  const handleResolve = async () => {
    try {
      await commentsApi.update(comment.documentId, comment.id, { resolved: !comment.resolved });
      updateComment(comment.id, { resolved: !comment.resolved });
    } catch (err) {
      console.error('Failed to resolve comment:', err);
    }
  };

  const handleDelete = async () => {
    try {
      // Remove the mark from the editor
      if (editor) {
        (editor.commands as any).removeCommentMark(comment.id);
      }

      // Delete replies first
      for (const reply of replies) {
        await commentsApi.delete(comment.documentId, reply.id);
        removeComment(reply.id);
      }

      // Delete the comment
      await commentsApi.delete(comment.documentId, comment.id);
      removeComment(comment.id);
    } catch (err) {
      console.error('Failed to delete comment:', err);
    }
    setShowMenu(false);
  };

  const handleReply = async () => {
    if (!replyText.trim()) return;
    try {
      const { data } = await commentsApi.create(comment.documentId, {
        text: replyText.trim(),
        from: comment.from,
        to: comment.to,
        parentId: comment.id,
      });
      addCommentToStore(data);
      setReplyText('');
      setShowReply(false);
    } catch (err) {
      console.error('Failed to reply:', err);
    }
  };

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  return (
    <div
      onClick={onClick}
      className={`border rounded-lg p-3 cursor-pointer transition-all ${
        isActive
          ? 'border-blue-400 bg-blue-50 shadow-sm'
          : comment.resolved
            ? 'border-gray-100 bg-gray-50 opacity-70'
            : 'border-gray-200 bg-white hover:border-gray-300'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-1">
        <div className="flex items-center gap-1.5">
          <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-xs font-medium">
            {(comment.author?.name || 'U')[0].toUpperCase()}
          </div>
          <div>
            <span className="text-xs font-medium">{comment.author?.name || 'You'}</span>
            <span className="text-[10px] text-gray-400 ml-1.5">{formatTime(comment.createdAt)}</span>
          </div>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            onClick={(e) => { e.stopPropagation(); handleResolve(); }}
            className="p-1 hover:bg-gray-200 rounded transition-colors"
            title={comment.resolved ? 'Reopen' : 'Resolve'}
          >
            <FaCheck size={10} className={comment.resolved ? 'text-green-600' : 'text-gray-400'} />
          </button>
          <div className="relative">
            <button
              onClick={(e) => { e.stopPropagation(); setShowMenu(!showMenu); }}
              className="p-1 hover:bg-gray-200 rounded transition-colors"
            >
              <FaEllipsisV size={10} className="text-gray-400" />
            </button>
            {showMenu && (
              <div className="absolute right-0 top-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg py-1 z-10 w-32">
                <button
                  onClick={(e) => { e.stopPropagation(); handleDelete(); }}
                  className="w-full text-left px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 flex items-center gap-2"
                >
                  <FaTrash size={9} /> Delete thread
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Comment text */}
      <p className="text-sm text-gray-700 ml-8 mb-1">{comment.text}</p>

      {/* Replies */}
      {replies.length > 0 && (
        <div className="ml-8 mt-2 space-y-2">
          {replies.map((reply) => (
            <div key={reply.id} className="pl-3 border-l-2 border-gray-200">
              <div className="flex items-center gap-1.5 mb-0.5">
                <div className="w-5 h-5 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center text-[10px] font-medium">
                  {(reply.author?.name || 'U')[0].toUpperCase()}
                </div>
                <span className="text-xs font-medium">{reply.author?.name || 'You'}</span>
                <span className="text-[10px] text-gray-400">{formatTime(reply.createdAt)}</span>
              </div>
              <p className="text-sm text-gray-700 ml-6">{reply.text}</p>
            </div>
          ))}
        </div>
      )}

      {/* Reply input */}
      {!comment.resolved && (
        <div className="ml-8 mt-2">
          {showReply ? (
            <div onClick={(e) => e.stopPropagation()}>
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && replyText.trim()) handleReply();
                  if (e.key === 'Escape') setShowReply(false);
                }}
                placeholder="Reply..."
                className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:border-blue-500"
                autoFocus
              />
              <div className="flex gap-1 mt-1">
                <button
                  onClick={handleReply}
                  disabled={!replyText.trim()}
                  className="text-xs px-2 py-1 bg-blue-600 text-white rounded disabled:opacity-40"
                >
                  Reply
                </button>
                <button
                  onClick={() => { setShowReply(false); setReplyText(''); }}
                  className="text-xs px-2 py-1 text-gray-500 hover:bg-gray-100 rounded"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={(e) => { e.stopPropagation(); setShowReply(true); }}
              className="text-xs text-blue-600 hover:text-blue-700 flex items-center gap-1"
            >
              <FaReply size={10} /> Reply
            </button>
          )}
        </div>
      )}
    </div>
  );
}
