import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { mergeApi } from '../../services/api';
import { FaTimes, FaPlus, FaTrash, FaMagic, FaEye, FaFileAlt, FaGoogle, FaUpload } from 'react-icons/fa';

interface MergeDocModalProps {
  open: boolean;
  onClose: () => void;
}

interface Template {
  id: string;
  title: string;
  placeholders: string[];
  updatedAt: string;
}

type Step = 'select' | 'placeholders' | 'preview';
type Source = { type: 'local'; templateId: string } | { type: 'google'; url: string };

interface ReplacementRow {
  key: string;
  value: string;
  isImage: boolean;
  fileName?: string;
}

const IMAGE_PLACEHOLDER_PATTERNS = [/sign/i, /logo/i, /stamp/i, /image/i, /photo/i, /picture/i, /png/i, /img/i];

function isImagePlaceholder(key: string): boolean {
  return IMAGE_PLACEHOLDER_PATTERNS.some((p) => p.test(key));
}

export function MergeDocModal({ open, onClose }: MergeDocModalProps) {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('select');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [templates, setTemplates] = useState<Template[]>([]);
  const [source, setSource] = useState<Source | null>(null);
  const [googleDocUrl, setGoogleDocUrl] = useState('');
  const [docTitle, setDocTitle] = useState('');

  const [replacements, setReplacements] = useState<ReplacementRow[]>([]);
  const [detectedPlaceholders, setDetectedPlaceholders] = useState<string[]>([]);

  const [previewHtml, setPreviewHtml] = useState('');
  const [mergeResult, setMergeResult] = useState<{ id: string; title: string; url: string } | null>(null);

  useEffect(() => {
    if (open) loadTemplates();
  }, [open]);

  const loadTemplates = async () => {
    setLoading(true);
    try {
      const { data } = await mergeApi.templates();
      setTemplates(data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load templates');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setStep('select');
    setLoading(false);
    setError('');
    setSource(null);
    setGoogleDocUrl('');
    setDocTitle('');
    setReplacements([]);
    setDetectedPlaceholders([]);
    setPreviewHtml('');
    setMergeResult(null);
  };

  const handleClose = () => { reset(); onClose(); };

  const buildRows = (placeholders: string[]): ReplacementRow[] => {
    const rows = placeholders.map((key) => ({
      key,
      value: '',
      isImage: isImagePlaceholder(key),
    }));
    if (rows.length === 0) rows.push({ key: '', value: '', isImage: false });
    return rows;
  };

  const handleSelectTemplate = (template: Template) => {
    setSource({ type: 'local', templateId: template.id });
    setDocTitle(template.title);
    setDetectedPlaceholders(template.placeholders);
    setReplacements(buildRows(template.placeholders));
    setStep('placeholders');
  };

  const handleFetchGoogleDoc = async () => {
    if (!googleDocUrl.trim()) return;
    setLoading(true);
    setError('');
    try {
      const { data } = await mergeApi.preview({ googleDocUrl: googleDocUrl.trim() });
      setSource({ type: 'google', url: googleDocUrl.trim() });
      setDocTitle(data.title);
      setDetectedPlaceholders(data.placeholders || []);
      setReplacements(buildRows(data.placeholders || []));
      setStep('placeholders');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to fetch Google Doc');
    } finally {
      setLoading(false);
    }
  };

  const buildApiData = () => {
    const textReplacements: Record<string, string> = {};
    const signatures: Record<string, string> = {};
    for (const r of replacements) {
      if (!r.key.trim()) continue;
      if (r.isImage && r.value) {
        signatures[r.key.trim()] = r.value;
      } else if (r.value) {
        textReplacements[r.key.trim()] = r.value;
      }
    }
    const base = source?.type === 'local'
      ? { templateId: source.templateId }
      : { googleDocUrl: source?.url };
    return {
      ...base,
      replacements: Object.keys(textReplacements).length > 0 ? textReplacements : undefined,
      signatures: Object.keys(signatures).length > 0 ? signatures : undefined,
    };
  };

  const handlePreview = async () => {
    if (!source) return;
    setLoading(true);
    setError('');
    try {
      const { data } = await mergeApi.preview(buildApiData());
      setPreviewHtml(data.html);
      setStep('preview');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to generate preview');
    } finally {
      setLoading(false);
    }
  };

  const handleMerge = async () => {
    if (!source) return;
    setLoading(true);
    setError('');
    try {
      const { data } = await mergeApi.merge(buildApiData());
      setMergeResult(data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to merge document');
    } finally {
      setLoading(false);
    }
  };

  const addRow = () => setReplacements([...replacements, { key: '', value: '', isImage: false }]);
  const removeRow = (i: number) => setReplacements(replacements.filter((_, idx) => idx !== i));

  const updateRow = (i: number, field: 'key' | 'value', val: string) => {
    const updated = [...replacements];
    if (field === 'key') {
      updated[i] = { ...updated[i], key: val, isImage: isImagePlaceholder(val) };
    } else {
      updated[i] = { ...updated[i], value: val };
    }
    setReplacements(updated);
  };

  const handleFileUpload = (i: number, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const updated = [...replacements];
      updated[i] = { ...updated[i], value: reader.result as string, fileName: file.name };
      setReplacements(updated);
    };
    reader.readAsDataURL(file);
  };

  const clearFile = (i: number) => {
    const updated = [...replacements];
    updated[i] = { ...updated[i], value: '', fileName: undefined };
    setReplacements(updated);
  };

  const hasValidData = replacements.some((r) => r.key.trim() && r.value.trim());

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
          <h2 className="text-lg font-medium flex items-center gap-2">
            <FaMagic size={16} className="text-purple-600" />
            Merge Document
          </h2>
          <button onClick={handleClose} className="p-1 hover:bg-gray-100 rounded">
            <FaTimes size={14} />
          </button>
        </div>

        {/* Steps indicator */}
        <div className="flex items-center gap-2 px-4 pt-3 text-xs text-gray-500">
          <span className={step === 'select' ? 'text-purple-600 font-medium' : ''}>1. Select Template</span>
          <span>&rarr;</span>
          <span className={step === 'placeholders' ? 'text-purple-600 font-medium' : ''}>2. Fill Placeholders</span>
          <span>&rarr;</span>
          <span className={step === 'preview' ? 'text-purple-600 font-medium' : ''}>3. Preview & Create</span>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {error && (
            <div className="mb-3 p-2 bg-red-50 text-red-600 text-sm rounded border border-red-200">
              {error}
            </div>
          )}

          {mergeResult && (
            <div className="text-center py-6">
              <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <FaFileAlt size={20} className="text-green-600" />
              </div>
              <h3 className="text-lg font-medium mb-1">Document Created</h3>
              <p className="text-sm text-gray-500 mb-4">{mergeResult.title}</p>
              <button
                onClick={() => { handleClose(); navigate(mergeResult.url); }}
                className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm"
              >
                Open Document
              </button>
            </div>
          )}

          {/* Step 1: Select template */}
          {step === 'select' && !mergeResult && (
            <div>
              <div className="mb-4 p-3 bg-gray-50 rounded-lg border border-gray-200">
                <p className="text-xs font-medium text-gray-500 mb-2 flex items-center gap-1.5">
                  <FaGoogle size={10} /> Or use a Google Doc
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={googleDocUrl}
                    onChange={(e) => setGoogleDocUrl(e.target.value)}
                    placeholder="https://docs.google.com/document/d/.../edit"
                    className="flex-1 px-3 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-purple-500"
                    onKeyDown={(e) => { if (e.key === 'Enter') handleFetchGoogleDoc(); }}
                  />
                  <button
                    onClick={handleFetchGoogleDoc}
                    disabled={loading || !googleDocUrl.trim()}
                    className="px-3 py-1.5 text-sm bg-purple-600 text-white rounded hover:bg-purple-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    {loading ? 'Fetching...' : 'Fetch'}
                  </button>
                </div>
              </div>

              <p className="text-sm text-gray-600 mb-3">
                Select a template document with <code className="bg-gray-100 px-1.5 py-0.5 rounded text-purple-700">{'{{placeholders}}'}</code>:
              </p>
              {loading && templates.length === 0 ? (
                <p className="text-sm text-gray-400 py-4 text-center">Loading templates...</p>
              ) : templates.length === 0 ? (
                <div className="text-center py-4 text-gray-500">
                  <p className="text-sm">No local templates found.</p>
                  <p className="text-xs mt-1">
                    Create a document with {'{{placeholders}}'} or use a Google Doc link above.
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  {templates.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => handleSelectTemplate(t)}
                      className="w-full text-left p-3 rounded-lg border border-gray-200 hover:border-purple-300 hover:bg-purple-50 transition-colors"
                    >
                      <div className="font-medium text-sm">{t.title}</div>
                      <div className="text-xs text-gray-500 mt-0.5">
                        {t.placeholders.length} placeholder{t.placeholders.length !== 1 ? 's' : ''}:
                        {' '}{t.placeholders.map(p => `{{${p}}}`).join(', ')}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Step 2: Fill placeholder values */}
          {step === 'placeholders' && !mergeResult && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-sm font-medium">{docTitle}</p>
                  {detectedPlaceholders.length > 0 ? (
                    <p className="text-xs text-gray-500 mt-0.5">
                      {detectedPlaceholders.length} placeholder{detectedPlaceholders.length !== 1 ? 's' : ''} detected
                    </p>
                  ) : (
                    <p className="text-xs text-amber-600 mt-0.5">
                      No placeholders auto-detected. Add them manually below.
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-[140px_1fr_32px] gap-2 text-xs font-medium text-gray-500 px-1">
                  <span>Placeholder</span>
                  <span>Value</span>
                  <span></span>
                </div>
                {replacements.map((r, i) => (
                  <div key={i} className="grid grid-cols-[140px_1fr_32px] gap-2 items-start">
                    <input
                      type="text"
                      value={r.key}
                      onChange={(e) => updateRow(i, 'key', e.target.value)}
                      placeholder="placeholder_name"
                      className="px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-purple-500 mt-0.5"
                    />
                    {r.isImage ? (
                      <ImageUploadField
                        value={r.value}
                        fileName={r.fileName}
                        onUpload={(file) => handleFileUpload(i, file)}
                        onClear={() => clearFile(i)}
                      />
                    ) : (
                      <textarea
                        value={r.value}
                        onChange={(e) => updateRow(i, 'value', e.target.value)}
                        placeholder="replacement value (supports multiple lines)"
                        rows={r.value.includes('\n') ? Math.min(r.value.split('\n').length + 1, 6) : 1}
                        className="px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-purple-500 resize-y min-h-[34px]"
                      />
                    )}
                    <button
                      onClick={() => removeRow(i)}
                      className="p-1 text-gray-400 hover:text-red-500 mt-1"
                      title="Remove"
                    >
                      <FaTrash size={11} />
                    </button>
                  </div>
                ))}
              </div>

              <button
                onClick={addRow}
                className="mt-2 text-xs text-purple-600 hover:text-purple-700 flex items-center gap-1"
              >
                <FaPlus size={9} /> Add placeholder
              </button>
            </div>
          )}

          {/* Step 3: Preview */}
          {step === 'preview' && !mergeResult && (
            <div>
              <p className="text-sm text-gray-600 mb-2">Preview with replacements applied:</p>
              <div
                className="gdoc-preview border border-gray-200 rounded p-4 max-h-80 overflow-y-auto text-sm"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        {!mergeResult && (
          <div className="flex items-center justify-between p-4 border-t border-gray-200">
            <div>
              {step !== 'select' && (
                <button
                  onClick={() => setStep(step === 'preview' ? 'placeholders' : 'select')}
                  className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded"
                  disabled={loading}
                >
                  Back
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleClose}
                className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded"
                disabled={loading}
              >
                Cancel
              </button>

              {step === 'placeholders' && (
                <>
                  <button
                    onClick={handlePreview}
                    disabled={loading || !hasValidData}
                    className="px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50 flex items-center gap-1"
                  >
                    <FaEye size={11} /> Preview
                  </button>
                  <button
                    onClick={handleMerge}
                    disabled={loading || !hasValidData}
                    className="px-4 py-1.5 text-sm bg-purple-600 text-white rounded hover:bg-purple-700 disabled:opacity-50 flex items-center gap-1"
                  >
                    <FaMagic size={11} /> {loading ? 'Merging...' : 'Merge & Create'}
                  </button>
                </>
              )}

              {step === 'preview' && (
                <button
                  onClick={handleMerge}
                  disabled={loading}
                  className="px-4 py-1.5 text-sm bg-purple-600 text-white rounded hover:bg-purple-700 disabled:opacity-50 flex items-center gap-1"
                >
                  <FaMagic size={11} /> {loading ? 'Creating...' : 'Create Document'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ImageUploadField({
  value,
  fileName,
  onUpload,
  onClear,
}: {
  value: string;
  fileName?: string;
  onUpload: (file: File) => void;
  onClear: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  if (value) {
    return (
      <div className="flex items-center gap-2 px-2 py-1.5 border border-gray-300 rounded bg-gray-50 min-h-[34px]">
        <img src={value} alt="preview" className="h-8 object-contain" />
        <span className="text-xs text-gray-500 truncate flex-1">{fileName || 'Uploaded'}</span>
        <button onClick={onClear} className="text-gray-400 hover:text-red-500">
          <FaTimes size={10} />
        </button>
      </div>
    );
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onUpload(file);
        }}
      />
      <button
        onClick={() => inputRef.current?.click()}
        className="flex items-center gap-1.5 px-2 py-1.5 border border-dashed border-gray-300 rounded text-sm text-gray-500 hover:border-purple-400 hover:text-purple-600 w-full min-h-[34px]"
      >
        <FaUpload size={11} /> Upload image (PNG, JPG)
      </button>
    </div>
  );
}
