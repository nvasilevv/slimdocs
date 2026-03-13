import { useEditor, EditorContent } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import { Underline } from '@tiptap/extension-underline';
import { TextAlign } from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import { Color } from '@tiptap/extension-color';
import { Highlight } from '@tiptap/extension-highlight';
import { FontFamily } from '@tiptap/extension-font-family';
import { Link } from '@tiptap/extension-link';
import { Image } from '@tiptap/extension-image';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TaskList } from '@tiptap/extension-task-list';
import { TaskItem } from '@tiptap/extension-task-item';
import { Placeholder } from '@tiptap/extension-placeholder';
import { CharacterCount } from '@tiptap/extension-character-count';
import { FontSize } from '../../extensions/FontSize';
import { PageBreak } from '../../extensions/PageBreak';
import { CommentMark } from '../../extensions/Comment';
import { SuggestionAdd, SuggestionDelete } from '../../extensions/Suggestion';
import { GoogleDocsPaste } from '../../extensions/GoogleDocsPaste';
import { TableCellExtended, TableHeaderExtended } from '../../extensions/TableCellExtended';
import { LineHeight } from '../../extensions/LineHeight';
import { MenuBar } from './MenuBar';
import { BubbleMenuBar } from './BubbleMenu';
import { PageView } from './PageView';
import { useAutoSave } from '../../hooks/useAutoSave';
import { useAutoVersion } from '../../hooks/useAutoVersion';
import { useUIStore } from '../../store/uiStore';
import { useEffect } from 'react';

interface EditorProps {
  documentId: string | null;
  initialContent?: any;
  editable?: boolean;
  onEditorReady?: (editor: any) => void;
}

export function DocumentEditor({ documentId, initialContent, editable = true, onEditorReady }: EditorProps) {
  const { setActiveCommentId, toggleCommentSidebar, showCommentSidebar } = useUIStore();

  const handleCommentClick = (commentId: string) => {
    setActiveCommentId(commentId);
    if (!showCommentSidebar) toggleCommentSidebar();
  };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4, 5, 6] },
      }),
      Underline,
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      FontFamily,
      FontSize,
      LineHeight,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      }),
      Image.configure({ inline: false, allowBase64: true }),
      Table.configure({ resizable: true }),
      TableRow,
      TableCellExtended,
      TableHeaderExtended,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: 'Start typing...' }),
      CharacterCount,
      PageBreak,
      CommentMark.configure({
        onCommentClick: handleCommentClick,
      }),
      SuggestionAdd,
      SuggestionDelete,
      GoogleDocsPaste,
    ],
    content: initialContent || '',
    editable,
    editorProps: {
      attributes: {
        spellcheck: 'true',
      },
      transformPastedHTML(html: string): string {
        let processed = html.replace(/<br class="[^"]*">/g, '<br>');
        processed = processed.replace(
          /<span[^>]*style="[^"]*overflow:\s*hidden[^"]*"[^>]*>\s*(<img[^>]*>)\s*<\/span>/gi,
          '$1'
        );
        return processed;
      },
    },
  });

  // Notify parent when editor is ready
  useEffect(() => {
    if (editor && onEditorReady) {
      onEditorReady(editor);
    }
  }, [editor]);

  useEffect(() => {
    if (editor && initialContent) {
      editor.commands.setContent(initialContent);
    }
  }, [initialContent]);

  useAutoSave(editor, documentId);
  useAutoVersion(editor, documentId);

  if (!editor) return null;

  return (
    <div className="flex flex-col h-full relative">
      {editable && <MenuBar editor={editor} documentId={documentId} />}
      {editable && <BubbleMenuBar editor={editor} documentId={documentId} />}
      <div className="flex-1 overflow-auto bg-[#f0f0f0]">
        <PageView>
          <EditorContent editor={editor} />
        </PageView>
      </div>
      <StatusBar editor={editor} />
    </div>
  );
}

function StatusBar({ editor }: { editor: any }) {
  const chars = editor.storage.characterCount.characters();
  const words = editor.storage.characterCount.words();

  return (
    <div className="flex items-center justify-between px-4 py-1 bg-white border-t border-gray-200 text-xs text-gray-500 no-print">
      <div>
        {words} words &middot; {chars} characters
      </div>
    </div>
  );
}
