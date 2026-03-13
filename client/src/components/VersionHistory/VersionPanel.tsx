import { useEffect, useState } from 'react';
import { useUIStore } from '../../store/uiStore';
import { useVersionHistory } from '../../hooks/useVersionHistory';
import { versionsApi } from '../../services/api';
import type { Version } from '../../store/documentStore';
import { FaTimes, FaHistory, FaPlus, FaUndo } from 'react-icons/fa';
import type { Editor } from '@tiptap/react';

interface VersionPanelProps {
  documentId: string | null;
  editor: Editor | null;
}

export function VersionPanel({ documentId, editor }: VersionPanelProps) {
  const { showVersionHistory, toggleVersionHistory } = useUIStore();
  const { versions, loading, fetchVersions, createVersion, restoreVersion } = useVersionHistory(documentId);
  const [selectedVersion, setSelectedVersion] = useState<Version | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [originalContent, setOriginalContent] = useState<any>(null);

  useEffect(() => {
    if (showVersionHistory) {
      fetchVersions();
      setSelectedVersion(null);
      setIsPreviewMode(false);
    } else {
      // Exiting: restore original content if in preview mode
      if (isPreviewMode && originalContent && editor) {
        editor.commands.setContent(originalContent);
        editor.setEditable(true);
        setIsPreviewMode(false);
      }
    }
  }, [showVersionHistory]);

  const handleSelectVersion = (version: Version) => {
    setSelectedVersion(version);
  };

  const handlePreviewVersion = async (version: Version) => {
    if (!editor || !documentId) return;

    // Save current content before previewing
    if (!isPreviewMode) {
      setOriginalContent(editor.getJSON());
    }

    // Load the version content into the editor (read-only)
    try {
      const { data } = await versionsApi.get(documentId, version.id);
      editor.commands.setContent(data.content);
      editor.setEditable(false);
      setIsPreviewMode(true);
    } catch (err) {
      console.error('Failed to load version:', err);
    }
  };

  const handleExitPreview = () => {
    if (editor && originalContent) {
      editor.commands.setContent(originalContent);
      editor.setEditable(true);
    }
    setIsPreviewMode(false);
    setOriginalContent(null);
  };

  const handleRestore = async (version: Version) => {
    if (!editor || !documentId) return;
    if (!confirm('Restore this version? Your current content will be saved as a version first.')) return;

    const result = await restoreVersion(version.id);
    if (result && editor) {
      editor.commands.setContent(result.content);
      editor.setEditable(true);
      setIsPreviewMode(false);
      setOriginalContent(null);
      await fetchVersions();
    }
  };

  const handleCreateVersion = () => {
    const title = prompt('Version name (optional):', '');
    if (title === null) return; // cancelled
    createVersion(title || undefined);
  };

  if (!showVersionHistory) return null;

  return (
    <div className="w-80 bg-white border-l border-gray-200 flex flex-col h-full overflow-hidden no-print">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-gray-200">
        <h3 className="text-sm font-medium flex items-center gap-2">
          <FaHistory size={12} /> Version history
        </h3>
        <button onClick={toggleVersionHistory} className="p-1 hover:bg-gray-100 rounded">
          <FaTimes size={12} />
        </button>
      </div>

      {/* Preview mode banner */}
      {isPreviewMode && (
        <div className="bg-amber-50 border-b border-amber-200 px-3 py-2 flex items-center justify-between">
          <span className="text-xs text-amber-700">Previewing version</span>
          <button
            onClick={handleExitPreview}
            className="text-xs text-amber-700 underline hover:text-amber-900"
          >
            Exit preview
          </button>
        </div>
      )}

      {/* Create version button */}
      <div className="p-3 border-b border-gray-200">
        <button
          onClick={handleCreateVersion}
          className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50 flex items-center justify-center gap-1.5"
        >
          <FaPlus size={10} /> Name current version
        </button>
      </div>

      {/* Version list */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="text-center py-8 text-gray-500 text-sm">Loading...</div>
        ) : versions.length === 0 ? (
          <div className="text-center py-8 px-4 text-gray-500 text-sm">
            <p>No versions yet.</p>
            <p className="text-xs mt-1 text-gray-400">
              Versions are auto-saved every 30 minutes. You can also name versions manually.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {/* Current version indicator */}
            {!isPreviewMode && (
              <div className="p-3 bg-green-50 border-l-2 border-green-500">
                <div className="text-sm font-medium text-green-700">Current version</div>
                <div className="text-xs text-green-600 mt-0.5">
                  {new Date().toLocaleString()}
                </div>
              </div>
            )}

            {versions.map((version) => (
              <div
                key={version.id}
                className={`p-3 hover:bg-gray-50 cursor-pointer transition-colors ${
                  selectedVersion?.id === version.id ? 'bg-blue-50 border-l-2 border-blue-500' : ''
                }`}
                onClick={() => handleSelectVersion(version)}
              >
                <div className="text-sm font-medium">
                  {version.title || formatVersionDate(version.createdAt)}
                </div>
                {version.title && (
                  <div className="text-xs text-gray-400 mt-0.5">
                    {formatVersionDate(version.createdAt)}
                  </div>
                )}

                {/* Action buttons when selected */}
                {selectedVersion?.id === version.id && (
                  <div className="flex gap-1.5 mt-2">
                    <button
                      onClick={(e) => { e.stopPropagation(); handlePreviewVersion(version); }}
                      className="px-2 py-1 text-xs border border-gray-300 rounded hover:bg-gray-100 flex items-center gap-1"
                    >
                      Preview
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleRestore(version); }}
                      className="px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 flex items-center gap-1"
                    >
                      <FaUndo size={9} /> Restore
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function formatVersionDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);

  const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `Today at ${timeStr}`;
  if (diffHours < 48) return `Yesterday at ${timeStr}`;
  return `${date.toLocaleDateString()} at ${timeStr}`;
}
