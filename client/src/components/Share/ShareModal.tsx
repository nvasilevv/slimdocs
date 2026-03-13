import { useState } from 'react';
import { useUIStore } from '../../store/uiStore';
import { useDocumentStore } from '../../store/documentStore';
import { documentsApi } from '../../services/api';
import { FaTimes, FaCopy, FaCheck } from 'react-icons/fa';

export function ShareModal() {
  const { showShareModal, toggleShareModal } = useUIStore();
  const { currentDocument, updateCurrentDocument } = useDocumentStore();
  const [copied, setCopied] = useState(false);

  if (!showShareModal || !currentDocument) return null;

  const shareUrl = currentDocument.shareLink
    ? `${window.location.origin}/shared/${currentDocument.shareLink}`
    : null;

  const handleShareModeChange = async (mode: string) => {
    try {
      const { data } = await documentsApi.updateShare(currentDocument.id, { shareMode: mode });
      updateCurrentDocument({ shareMode: mode, shareLink: data.shareLink });
    } catch (err) {
      console.error('Failed to update share settings:', err);
    }
  };

  const copyLink = () => {
    if (shareUrl) {
      navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 no-print">
      <div className="bg-white rounded-xl w-[480px] shadow-2xl">
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
          <h3 className="text-lg font-medium">Share "{currentDocument.title}"</h3>
          <button onClick={toggleShareModal} className="p-1.5 hover:bg-gray-100 rounded-full">
            <FaTimes size={14} />
          </button>
        </div>
        <div className="p-4 space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">Access</label>
            <select
              value={currentDocument.shareMode}
              onChange={(e) => handleShareModeChange(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            >
              <option value="private">Private — only you</option>
              <option value="link-view">Anyone with the link can view</option>
              <option value="link-edit">Anyone with the link can edit</option>
            </select>
          </div>

          {currentDocument.shareMode !== 'private' && shareUrl && (
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Share link</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={shareUrl}
                  readOnly
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm bg-gray-50"
                />
                <button
                  onClick={copyLink}
                  className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-1 text-sm"
                >
                  {copied ? <FaCheck size={12} /> : <FaCopy size={12} />}
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="p-4 border-t border-gray-200 flex justify-end">
          <button onClick={toggleShareModal} className="px-4 py-2 bg-gray-100 rounded-lg hover:bg-gray-200 text-sm">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
