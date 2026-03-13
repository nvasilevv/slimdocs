import { useState, useCallback } from 'react';
import { Editor } from '@tiptap/react';
import { FaTimes, FaChevronUp, FaChevronDown } from 'react-icons/fa';
import { useUIStore } from '../../store/uiStore';

interface FindReplaceProps {
  editor: Editor;
}

export function FindReplace({ editor }: FindReplaceProps) {
  const { showFindReplace, toggleFindReplace } = useUIStore();
  const [searchTerm, setSearchTerm] = useState('');
  const [replaceTerm, setReplaceTerm] = useState('');
  const [results, setResults] = useState<{ from: number; to: number }[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);

  const search = useCallback(() => {
    if (!searchTerm) {
      setResults([]);
      setCurrentIndex(-1);
      return;
    }

    const doc = editor.state.doc;
    const matches: { from: number; to: number }[] = [];

    doc.descendants((node, pos) => {
      if (node.isText && node.text) {
        const text = node.text;
        let index = text.toLowerCase().indexOf(searchTerm.toLowerCase());
        while (index !== -1) {
          matches.push({ from: pos + index, to: pos + index + searchTerm.length });
          index = text.toLowerCase().indexOf(searchTerm.toLowerCase(), index + 1);
        }
      }
    });

    setResults(matches);
    if (matches.length > 0) {
      setCurrentIndex(0);
      editor.commands.setTextSelection(matches[0]);
      scrollToSelection();
    } else {
      setCurrentIndex(-1);
    }
  }, [searchTerm, editor]);

  const scrollToSelection = () => {
    const { view } = editor;
    const { from } = view.state.selection;
    const coords = view.coordsAtPos(from);
    const editorRect = view.dom.getBoundingClientRect();
    if (coords.top < editorRect.top || coords.bottom > editorRect.bottom) {
      view.dom.closest('.overflow-auto')?.scrollTo({
        top: coords.top - editorRect.top - 200,
        behavior: 'smooth',
      });
    }
  };

  const goToNext = () => {
    if (results.length === 0) return;
    const next = (currentIndex + 1) % results.length;
    setCurrentIndex(next);
    editor.commands.setTextSelection(results[next]);
    scrollToSelection();
  };

  const goToPrev = () => {
    if (results.length === 0) return;
    const prev = (currentIndex - 1 + results.length) % results.length;
    setCurrentIndex(prev);
    editor.commands.setTextSelection(results[prev]);
    scrollToSelection();
  };

  const replaceCurrent = () => {
    if (currentIndex < 0 || currentIndex >= results.length) return;
    const { from, to } = results[currentIndex];
    editor.chain().focus().setTextSelection({ from, to }).insertContent(replaceTerm).run();
    search();
  };

  const replaceAll = () => {
    if (results.length === 0) return;
    // Replace from end to start to preserve positions
    const sorted = [...results].sort((a, b) => b.from - a.from);
    const chain = editor.chain();
    for (const { from, to } of sorted) {
      chain.setTextSelection({ from, to }).insertContent(replaceTerm);
    }
    chain.run();
    setResults([]);
    setCurrentIndex(-1);
  };

  if (!showFindReplace) return null;

  return (
    <div className="fixed top-14 right-4 bg-white border border-gray-200 rounded-lg shadow-xl p-3 z-50 w-80 no-print">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium">Find and replace</span>
        <button onClick={toggleFindReplace} className="p-1 hover:bg-gray-100 rounded">
          <FaTimes size={12} />
        </button>
      </div>
      <div className="space-y-2">
        <div className="flex items-center gap-1">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') search(); }}
            placeholder="Find"
            className="flex-1 px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:border-blue-500"
            autoFocus
          />
          <button onClick={goToPrev} className="p-1.5 hover:bg-gray-100 rounded" disabled={results.length === 0}>
            <FaChevronUp size={10} />
          </button>
          <button onClick={goToNext} className="p-1.5 hover:bg-gray-100 rounded" disabled={results.length === 0}>
            <FaChevronDown size={10} />
          </button>
        </div>
        {results.length > 0 && (
          <div className="text-xs text-gray-500">
            {currentIndex + 1} of {results.length}
          </div>
        )}
        <div className="flex items-center gap-1">
          <input
            type="text"
            value={replaceTerm}
            onChange={(e) => setReplaceTerm(e.target.value)}
            placeholder="Replace with"
            className="flex-1 px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="flex gap-1">
          <button onClick={search} className="px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700">
            Find
          </button>
          <button onClick={replaceCurrent} className="px-2 py-1 text-xs border border-gray-300 rounded hover:bg-gray-100" disabled={currentIndex < 0}>
            Replace
          </button>
          <button onClick={replaceAll} className="px-2 py-1 text-xs border border-gray-300 rounded hover:bg-gray-100" disabled={results.length === 0}>
            Replace all
          </button>
        </div>
      </div>
    </div>
  );
}
