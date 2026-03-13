import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { importApi } from '../../services/api';
import { FaTimes, FaGoogle, FaSpinner, FaExternalLinkAlt } from 'react-icons/fa';

interface ImportGoogleDocModalProps {
  open: boolean;
  onClose: () => void;
}

type ImportStep = 'input' | 'loading' | 'preview' | 'error';

export function ImportGoogleDocModal({ open, onClose }: ImportGoogleDocModalProps) {
  const navigate = useNavigate();
  const [step, setStep] = useState<ImportStep>('input');
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{ title: string; html: string; docId: string } | null>(null);
  const [importing, setImporting] = useState(false);

  if (!open) return null;

  const extractDocId = (value: string): string | null => {
    const trimmed = value.trim();

    // Full URL
    const urlMatch = trimmed.match(/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/);
    if (urlMatch) return urlMatch[1];

    // Just a doc ID
    if (/^[a-zA-Z0-9_-]{20,}$/.test(trimmed)) return trimmed;

    return null;
  };

  const handlePreview = async () => {
    const docId = extractDocId(input);
    if (!docId) {
      setError('Please enter a valid Google Docs URL or document ID.');
      return;
    }

    setError('');
    setStep('loading');

    try {
      const { data } = await importApi.googleDocPreview({ docId });
      setPreview(data);
      setStep('preview');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load Google Doc. Make sure it is publicly accessible.');
      setStep('error');
    }
  };

  const handleImport = async () => {
    if (!preview) return;

    setImporting(true);
    try {
      const { data } = await importApi.googleDoc({ docId: preview.docId });
      onClose();
      navigate(`/doc/${data.id}`);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to import document.');
      setImporting(false);
    }
  };

  const handleReset = () => {
    setStep('input');
    setError('');
    setPreview(null);
  };

  const handleClose = () => {
    setInput('');
    setStep('input');
    setError('');
    setPreview(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl w-[640px] max-h-[85vh] shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 flex-shrink-0">
          <h3 className="text-lg font-medium flex items-center gap-2">
            <FaGoogle className="text-blue-500" size={18} />
            Open Google Doc
          </h3>
          <button onClick={handleClose} className="p-1.5 hover:bg-gray-100 rounded-full">
            <FaTimes size={14} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 flex-1 overflow-auto">
          {/* Input step */}
          {(step === 'input' || step === 'error') && (
            <div className="space-y-4">
              <p className="text-sm text-gray-600">
                Enter a Google Docs URL or document ID to import. The document must be publicly accessible
                (sharing set to "Anyone with the link").
              </p>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Google Doc URL or ID
                </label>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => { setInput(e.target.value); setError(''); }}
                  onKeyDown={(e) => { if (e.key === 'Enter' && input.trim()) handlePreview(); }}
                  placeholder="https://docs.google.com/document/d/... or document ID"
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  autoFocus
                />
              </div>

              {error && (
                <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
                  {error}
                </div>
              )}

              <div className="bg-gray-50 rounded-lg p-3 text-xs text-gray-500 space-y-1">
                <p className="font-medium text-gray-600">Supported formats:</p>
                <p className="font-mono break-all">https://docs.google.com/document/d/1OuPTE.../edit</p>
                <p className="font-mono">1OuPTEYtUUtojIuEz2rvH9crU0DVkgiT-S761GSBfq6Y</p>
              </div>
            </div>
          )}

          {/* Loading step */}
          {step === 'loading' && (
            <div className="flex flex-col items-center justify-center py-12">
              <FaSpinner className="animate-spin text-blue-500 mb-3" size={24} />
              <p className="text-sm text-gray-600">Fetching document from Google Docs...</p>
            </div>
          )}

          {/* Preview step */}
          {step === 'preview' && preview && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-medium">{preview.title}</h4>
                  <p className="text-xs text-gray-400 mt-0.5">
                    ID: {preview.docId}
                  </p>
                </div>
                <a
                  href={`https://docs.google.com/document/d/${preview.docId}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-blue-600 hover:text-blue-700 flex items-center gap-1"
                >
                  Open in Google Docs <FaExternalLinkAlt size={9} />
                </a>
              </div>

              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="bg-gray-50 px-3 py-1.5 text-xs text-gray-500 border-b border-gray-200">
                  Preview
                </div>
                <div
                  className="p-4 max-h-[400px] overflow-auto bg-white"
                  style={{ fontSize: '9pt' }}
                >
                  <div
                    className="gdoc-preview"
                    dangerouslySetInnerHTML={{ __html: preview.html }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-200 flex justify-end gap-2 flex-shrink-0">
          {step === 'preview' && (
            <button
              onClick={handleReset}
              className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg"
            >
              Back
            </button>
          )}
          <button
            onClick={handleClose}
            className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg"
          >
            Cancel
          </button>
          {(step === 'input' || step === 'error') && (
            <button
              onClick={handlePreview}
              disabled={!input.trim()}
              className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Preview
            </button>
          )}
          {step === 'preview' && (
            <button
              onClick={handleImport}
              disabled={importing}
              className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60 flex items-center gap-2"
            >
              {importing && <FaSpinner className="animate-spin" size={12} />}
              {importing ? 'Importing...' : 'Import to Editor'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
