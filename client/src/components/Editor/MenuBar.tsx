import { Editor } from '@tiptap/react';
import { useCallback, useState, useRef, useEffect } from 'react';
import {
  FaBold, FaItalic, FaUnderline, FaStrikethrough,
  FaAlignLeft, FaAlignCenter, FaAlignRight, FaAlignJustify,
  FaListUl, FaListOl, FaQuoteRight, FaCode,
  FaUndo, FaRedo, FaLink, FaImage, FaTable,
  FaPrint, FaSearch, FaMinus, FaCheckSquare,
  FaHighlighter, FaPaintBrush, FaFileExport,
} from 'react-icons/fa';
import { useUIStore } from '../../store/uiStore';
import { useExport } from '../../hooks/useExport';
import { useDocumentStore } from '../../store/documentStore';
import { uploadApi } from '../../services/api';

const FONT_FAMILIES = [
  'Arial',
  'Courier New',
  'Georgia',
  'Times New Roman',
  'Trebuchet MS',
  'Verdana',
  'Comic Sans MS',
  'Impact',
];

const FONT_SIZES = [
  '8pt', '9pt', '10pt', '11pt', '12pt', '14pt', '16pt',
  '18pt', '20pt', '24pt', '28pt', '36pt', '48pt', '72pt',
];

const HEADING_LEVELS = [
  { label: 'Normal text', value: 0 },
  { label: 'Heading 1', value: 1 },
  { label: 'Heading 2', value: 2 },
  { label: 'Heading 3', value: 3 },
  { label: 'Heading 4', value: 4 },
  { label: 'Heading 5', value: 5 },
  { label: 'Heading 6', value: 6 },
];

const COLORS = [
  '#000000', '#434343', '#666666', '#999999', '#b7b7b7', '#cccccc', '#d9d9d9', '#efefef', '#f3f3f3', '#ffffff',
  '#980000', '#ff0000', '#ff9900', '#ffff00', '#00ff00', '#00ffff', '#4a86e8', '#0000ff', '#9900ff', '#ff00ff',
  '#e6b8af', '#f4cccc', '#fce5cd', '#fff2cc', '#d9ead3', '#d0e0e3', '#c9daf8', '#cfe2f3', '#d9d2e9', '#ead1dc',
  '#dd7e6b', '#ea9999', '#f9cb9c', '#ffe599', '#b6d7a8', '#a2c4c9', '#a4c2f4', '#9fc5e8', '#b4a7d6', '#d5a6bd',
  '#cc4125', '#e06666', '#f6b26b', '#ffd966', '#93c47d', '#76a5af', '#6d9eeb', '#6fa8dc', '#8e7cc3', '#c27ba0',
];

interface MenuBarProps {
  editor: Editor;
  documentId: string | null;
}

export function MenuBar({ editor, documentId }: MenuBarProps) {
  const { toggleFindReplace, toggleCommentSidebar, toggleVersionHistory, showCommentSidebar, showVersionHistory } = useUIStore();
  const { currentDocument, isSaving, lastSavedAt } = useDocumentStore();
  const { exportPdf, exportDocx, exportHtml } = useExport(
    documentId,
    currentDocument?.title || 'document'
  );
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showTextColor, setShowTextColor] = useState(false);
  const [showHighlightColor, setShowHighlightColor] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getCurrentHeading = () => {
    for (let i = 1; i <= 6; i++) {
      if (editor.isActive('heading', { level: i })) return i;
    }
    return 0;
  };

  const setHeading = (level: number) => {
    if (level === 0) {
      editor.chain().focus().setParagraph().run();
    } else {
      editor.chain().focus().toggleHeading({ level: level as 1|2|3|4|5|6 }).run();
    }
  };

  const getCurrentFontFamily = () => {
    return editor.getAttributes('textStyle').fontFamily || 'Arial';
  };

  const getCurrentFontSize = () => {
    return editor.getAttributes('textStyle').fontSize || '11pt';
  };

  const addLink = useCallback(() => {
    const previousUrl = editor.getAttributes('link').href;
    const url = window.prompt('URL', previousUrl || 'https://');
    if (url === null) return;
    if (url === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  }, [editor]);

  const addImage = useCallback(async () => {
    fileInputRef.current?.click();
  }, []);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { data } = await uploadApi.image(file);
      editor.chain().focus().setImage({ src: data.url }).run();
    } catch {
      // Fallback: use base64
      const reader = new FileReader();
      reader.onload = () => {
        editor.chain().focus().setImage({ src: reader.result as string }).run();
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const insertTable = () => {
    editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  };

  const btnClass = (active: boolean = false) =>
    `p-1.5 rounded hover:bg-gray-200 transition-colors ${active ? 'bg-gray-200 text-blue-600' : 'text-gray-700'}`;

  return (
    <div className="no-print border-b border-gray-200 bg-white sticky top-0 z-10">
      {/* Document title + save status */}
      <div className="flex items-center px-4 py-2 border-b border-gray-100">
        <div className="flex items-center gap-2 text-xs text-gray-500">
          {isSaving ? (
            <span>Saving...</span>
          ) : lastSavedAt ? (
            <span>Last saved {lastSavedAt.toLocaleTimeString()}</span>
          ) : null}
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-1">
          <button
            onClick={toggleCommentSidebar}
            className={`text-xs px-2 py-1 rounded ${showCommentSidebar ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100'}`}
          >
            Comments
          </button>
          <button
            onClick={toggleVersionHistory}
            className={`text-xs px-2 py-1 rounded ${showVersionHistory ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100'}`}
          >
            Version history
          </button>
          <div className="relative">
            <button
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="text-xs px-2 py-1 rounded hover:bg-gray-100 flex items-center gap-1"
            >
              <FaFileExport size={12} /> Export
            </button>
            {showExportMenu && (
              <div className="absolute right-0 top-full mt-1 bg-white border border-gray-200 rounded shadow-lg py-1 z-20">
                <button onClick={() => { exportPdf(); setShowExportMenu(false); }} className="block w-full text-left px-4 py-1.5 text-sm hover:bg-gray-100">PDF</button>
                <button onClick={() => { exportDocx(); setShowExportMenu(false); }} className="block w-full text-left px-4 py-1.5 text-sm hover:bg-gray-100">DOCX</button>
                <button onClick={() => { exportHtml(); setShowExportMenu(false); }} className="block w-full text-left px-4 py-1.5 text-sm hover:bg-gray-100">HTML</button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-0.5 px-3 py-1 flex-wrap">
        {/* Undo/Redo */}
        <button onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} className={btnClass()} title="Undo (Ctrl+Z)">
          <FaUndo size={13} />
        </button>
        <button onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} className={btnClass()} title="Redo (Ctrl+Y)">
          <FaRedo size={13} />
        </button>

        <button onClick={() => window.print()} className={btnClass()} title="Print">
          <FaPrint size={13} />
        </button>

        <div className="w-px h-5 bg-gray-300 mx-1" />

        {/* Heading dropdown */}
        <select
          value={getCurrentHeading()}
          onChange={(e) => setHeading(parseInt(e.target.value))}
          className="text-sm border border-gray-300 rounded px-1 py-0.5 bg-white h-7 min-w-[120px]"
        >
          {HEADING_LEVELS.map((h) => (
            <option key={h.value} value={h.value}>{h.label}</option>
          ))}
        </select>

        <div className="w-px h-5 bg-gray-300 mx-1" />

        {/* Font family */}
        <select
          value={getCurrentFontFamily()}
          onChange={(e) => editor.chain().focus().setFontFamily(e.target.value).run()}
          className="text-sm border border-gray-300 rounded px-1 py-0.5 bg-white h-7 min-w-[110px]"
        >
          {FONT_FAMILIES.map((f) => (
            <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>
          ))}
        </select>

        {/* Font size */}
        <select
          value={getCurrentFontSize()}
          onChange={(e) => editor.chain().focus().setFontSize(e.target.value).run()}
          className="text-sm border border-gray-300 rounded px-1 py-0.5 bg-white h-7 w-16"
        >
          {FONT_SIZES.map((s) => (
            <option key={s} value={s}>{parseInt(s)}</option>
          ))}
        </select>

        <div className="w-px h-5 bg-gray-300 mx-1" />

        {/* Text formatting */}
        <button onClick={() => editor.chain().focus().toggleBold().run()} className={btnClass(editor.isActive('bold'))} title="Bold (Ctrl+B)">
          <FaBold size={13} />
        </button>
        <button onClick={() => editor.chain().focus().toggleItalic().run()} className={btnClass(editor.isActive('italic'))} title="Italic (Ctrl+I)">
          <FaItalic size={13} />
        </button>
        <button onClick={() => editor.chain().focus().toggleUnderline().run()} className={btnClass(editor.isActive('underline'))} title="Underline (Ctrl+U)">
          <FaUnderline size={13} />
        </button>
        <button onClick={() => editor.chain().focus().toggleStrike().run()} className={btnClass(editor.isActive('strike'))} title="Strikethrough">
          <FaStrikethrough size={13} />
        </button>

        {/* Text color */}
        <div className="relative">
          <button onClick={() => { setShowTextColor(!showTextColor); setShowHighlightColor(false); }} className={btnClass()} title="Text color">
            <FaPaintBrush size={13} />
          </button>
          {showTextColor && (
            <ColorPicker
              onSelect={(color) => { editor.chain().focus().setColor(color).run(); setShowTextColor(false); }}
              onClose={() => setShowTextColor(false)}
            />
          )}
        </div>

        {/* Highlight color */}
        <div className="relative">
          <button onClick={() => { setShowHighlightColor(!showHighlightColor); setShowTextColor(false); }} className={btnClass(editor.isActive('highlight'))} title="Highlight">
            <FaHighlighter size={13} />
          </button>
          {showHighlightColor && (
            <ColorPicker
              onSelect={(color) => { editor.chain().focus().toggleHighlight({ color }).run(); setShowHighlightColor(false); }}
              onClose={() => setShowHighlightColor(false)}
            />
          )}
        </div>

        <div className="w-px h-5 bg-gray-300 mx-1" />

        {/* Links & media */}
        <button onClick={addLink} className={btnClass(editor.isActive('link'))} title="Insert link (Ctrl+K)">
          <FaLink size={13} />
        </button>
        <button onClick={addImage} className={btnClass()} title="Insert image">
          <FaImage size={13} />
        </button>
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />

        <div className="w-px h-5 bg-gray-300 mx-1" />

        {/* Alignment */}
        <button onClick={() => editor.chain().focus().setTextAlign('left').run()} className={btnClass(editor.isActive({ textAlign: 'left' }))} title="Align left">
          <FaAlignLeft size={13} />
        </button>
        <button onClick={() => editor.chain().focus().setTextAlign('center').run()} className={btnClass(editor.isActive({ textAlign: 'center' }))} title="Align center">
          <FaAlignCenter size={13} />
        </button>
        <button onClick={() => editor.chain().focus().setTextAlign('right').run()} className={btnClass(editor.isActive({ textAlign: 'right' }))} title="Align right">
          <FaAlignRight size={13} />
        </button>
        <button onClick={() => editor.chain().focus().setTextAlign('justify').run()} className={btnClass(editor.isActive({ textAlign: 'justify' }))} title="Justify">
          <FaAlignJustify size={13} />
        </button>

        <div className="w-px h-5 bg-gray-300 mx-1" />

        {/* Lists */}
        <button onClick={() => editor.chain().focus().toggleBulletList().run()} className={btnClass(editor.isActive('bulletList'))} title="Bullet list">
          <FaListUl size={13} />
        </button>
        <button onClick={() => editor.chain().focus().toggleOrderedList().run()} className={btnClass(editor.isActive('orderedList'))} title="Numbered list">
          <FaListOl size={13} />
        </button>
        <button onClick={() => editor.chain().focus().toggleTaskList().run()} className={btnClass(editor.isActive('taskList'))} title="Checklist">
          <FaCheckSquare size={13} />
        </button>

        <div className="w-px h-5 bg-gray-300 mx-1" />

        {/* Blocks */}
        <button onClick={() => editor.chain().focus().toggleBlockquote().run()} className={btnClass(editor.isActive('blockquote'))} title="Quote">
          <FaQuoteRight size={13} />
        </button>
        <button onClick={() => editor.chain().focus().toggleCodeBlock().run()} className={btnClass(editor.isActive('codeBlock'))} title="Code block">
          <FaCode size={13} />
        </button>
        <button onClick={() => editor.chain().focus().setHorizontalRule().run()} className={btnClass()} title="Horizontal rule">
          <FaMinus size={13} />
        </button>
        <button onClick={insertTable} className={btnClass()} title="Insert table">
          <FaTable size={13} />
        </button>

        <div className="w-px h-5 bg-gray-300 mx-1" />

        {/* Find & Replace */}
        <button onClick={toggleFindReplace} className={btnClass()} title="Find & Replace (Ctrl+H)">
          <FaSearch size={13} />
        </button>
      </div>
    </div>
  );
}

function ColorPicker({ onSelect, onClose }: { onSelect: (color: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  return (
    <div ref={ref} className="absolute top-full left-0 mt-1 bg-white border border-gray-200 rounded shadow-lg p-2 z-20" style={{ width: '220px' }}>
      <div className="grid grid-cols-10 gap-0.5">
        {COLORS.map((color) => (
          <button
            key={color}
            onClick={() => onSelect(color)}
            className="w-5 h-5 rounded-sm border border-gray-200 hover:scale-125 transition-transform"
            style={{ backgroundColor: color }}
            title={color}
          />
        ))}
      </div>
    </div>
  );
}
