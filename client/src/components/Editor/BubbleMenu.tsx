import { useEffect, useState, useRef } from 'react';
import { Editor } from '@tiptap/react';
import { FaBold, FaItalic, FaUnderline, FaLink, FaComment } from 'react-icons/fa';
import { useUIStore } from '../../store/uiStore';
import { useDocumentStore } from '../../store/documentStore';
import { commentsApi } from '../../services/api';

interface BubbleMenuBarProps {
  editor: Editor;
  documentId: string | null;
}

export function BubbleMenuBar({ editor, documentId }: BubbleMenuBarProps) {
  const { setActiveCommentId } = useUIStore();
  const { addComment } = useDocumentStore();
  const [show, setShow] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const [showCommentInput, setShowCommentInput] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentSelection, setCommentSelection] = useState<{ from: number; to: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const commentInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const updateMenu = () => {
      if (showCommentInput) return; // Don't hide while typing a comment

      const { from, to, empty } = editor.state.selection;
      if (empty) {
        setShow(false);
        return;
      }

      const { view } = editor;
      const start = view.coordsAtPos(from);
      const end = view.coordsAtPos(to);
      const editorEl = view.dom.closest('.overflow-auto') || view.dom.parentElement;
      if (!editorEl) return;

      const editorRect = editorEl.getBoundingClientRect();
      const top = start.top - editorRect.top - 45;
      const left = (start.left + end.left) / 2 - editorRect.left;

      setPosition({ top, left });
      setShow(true);
    };

    editor.on('selectionUpdate', updateMenu);
    editor.on('blur', () => {
      // Delay hiding so click on bubble menu registers
      setTimeout(() => {
        if (!showCommentInput) setShow(false);
      }, 200);
    });

    return () => {
      editor.off('selectionUpdate', updateMenu);
    };
  }, [editor, showCommentInput]);

  const startComment = () => {
    const { from, to } = editor.state.selection;
    setCommentSelection({ from, to });
    setShowCommentInput(true);
    setCommentText('');
    setTimeout(() => commentInputRef.current?.focus(), 50);
  };

  const submitComment = async () => {
    if (!commentText.trim() || !commentSelection || !documentId) return;

    try {
      // Create the comment in the database
      const { data } = await commentsApi.create(documentId, {
        text: commentText.trim(),
        from: commentSelection.from,
        to: commentSelection.to,
      });

      // Apply the comment mark to the selected text
      editor
        .chain()
        .focus()
        .setTextSelection(commentSelection)
        .setComment(data.id)
        .run();

      // Add to local store
      addComment(data);
      setActiveCommentId(data.id);

      // Open the sidebar
      const { showCommentSidebar, toggleCommentSidebar } = useUIStore.getState();
      if (!showCommentSidebar) toggleCommentSidebar();

      // Reset
      setShowCommentInput(false);
      setCommentText('');
      setCommentSelection(null);
      setShow(false);
    } catch (err) {
      console.error('Failed to create comment:', err);
    }
  };

  const cancelComment = () => {
    setShowCommentInput(false);
    setCommentText('');
    setCommentSelection(null);
  };

  const addLink = () => {
    const previousUrl = editor.getAttributes('link').href;
    const url = window.prompt('URL', previousUrl || 'https://');
    if (url === null) return;
    if (url === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  };

  if (!show && !showCommentInput) return null;

  return (
    <div
      ref={menuRef}
      className="absolute z-50"
      style={{ top: position.top, left: position.left, transform: 'translateX(-50%)' }}
      onMouseDown={(e) => e.preventDefault()}
    >
      {showCommentInput ? (
        /* Comment input popover */
        <div className="bg-white rounded-lg shadow-lg border border-gray-200 p-3 w-72">
          <div className="text-xs font-medium text-gray-500 mb-2">Add a comment</div>
          <input
            ref={commentInputRef}
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && commentText.trim()) submitComment();
              if (e.key === 'Escape') cancelComment();
            }}
            placeholder="Write a comment..."
            className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:border-blue-500"
            autoFocus
          />
          <div className="flex justify-end gap-1.5 mt-2">
            <button
              onClick={cancelComment}
              className="px-2.5 py-1 text-xs text-gray-500 hover:bg-gray-100 rounded"
            >
              Cancel
            </button>
            <button
              onClick={submitComment}
              disabled={!commentText.trim()}
              className="px-2.5 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-40"
            >
              Comment
            </button>
          </div>
        </div>
      ) : (
        /* Formatting toolbar */
        <div className="bg-white rounded-lg shadow-lg border border-gray-200 flex items-center gap-0.5 p-1">
          <button
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={`p-1.5 rounded hover:bg-gray-100 ${editor.isActive('bold') ? 'bg-gray-200 text-blue-600' : ''}`}
          >
            <FaBold size={12} />
          </button>
          <button
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={`p-1.5 rounded hover:bg-gray-100 ${editor.isActive('italic') ? 'bg-gray-200 text-blue-600' : ''}`}
          >
            <FaItalic size={12} />
          </button>
          <button
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={`p-1.5 rounded hover:bg-gray-100 ${editor.isActive('underline') ? 'bg-gray-200 text-blue-600' : ''}`}
          >
            <FaUnderline size={12} />
          </button>
          <div className="w-px h-4 bg-gray-300 mx-0.5" />
          <button
            onClick={addLink}
            className={`p-1.5 rounded hover:bg-gray-100 ${editor.isActive('link') ? 'bg-gray-200 text-blue-600' : ''}`}
          >
            <FaLink size={12} />
          </button>
          <button
            onClick={startComment}
            className="p-1.5 rounded hover:bg-gray-100"
            title="Add comment"
          >
            <FaComment size={12} />
          </button>
        </div>
      )}
    </div>
  );
}
