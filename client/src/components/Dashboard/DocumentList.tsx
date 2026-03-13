import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { documentsApi } from '../../services/api';
import type { Document } from '../../store/documentStore';
import { useDocumentStore } from '../../store/documentStore';
import { DocumentCard } from './DocumentCard';
import { SearchBar } from './SearchBar';
import { ImportGoogleDocModal } from '../Import/ImportGoogleDocModal';
import { MergeDocModal } from '../Merge/MergeDocModal';
import { FaPlus, FaTrash, FaGoogle, FaMagic } from 'react-icons/fa';

export function DocumentList() {
  const navigate = useNavigate();
  const { documents, setDocuments } = useDocumentStore();
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showTrash, setShowTrash] = useState(false);
  const [trashedDocs, setTrashedDocs] = useState<Document[]>([]);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showMergeModal, setShowMergeModal] = useState(false);

  useEffect(() => {
    fetchDocuments();
  }, []);

  const fetchDocuments = async () => {
    setLoading(true);
    try {
      const { data } = await documentsApi.list();
      setDocuments(data);
    } catch (err) {
      console.error('Failed to fetch documents:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchTrashed = async () => {
    try {
      const { data } = await documentsApi.listTrashed();
      setTrashedDocs(data);
    } catch (err) {
      console.error('Failed to fetch trashed:', err);
    }
  };

  const createDocument = async () => {
    try {
      const { data } = await documentsApi.create();
      navigate(`/doc/${data.id}`);
    } catch (err) {
      console.error('Failed to create document:', err);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await documentsApi.delete(id);
      setDocuments(documents.filter((d) => d.id !== id));
    } catch (err) {
      console.error('Failed to delete:', err);
    }
  };

  const handleRestore = async (id: string) => {
    try {
      await documentsApi.restore(id);
      setTrashedDocs(trashedDocs.filter((d) => d.id !== id));
      fetchDocuments();
    } catch (err) {
      console.error('Failed to restore:', err);
    }
  };

  const handlePermanentDelete = async (id: string) => {
    if (!confirm('Permanently delete this document? This cannot be undone.')) return;
    try {
      await documentsApi.permanentDelete(id);
      setTrashedDocs(trashedDocs.filter((d) => d.id !== id));
    } catch (err) {
      console.error('Failed to permanently delete:', err);
    }
  };

  const filteredDocs = documents.filter((d) =>
    d.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-medium">My Documents</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setShowTrash(!showTrash); if (!showTrash) fetchTrashed(); }}
            className={`px-3 py-2 rounded-lg text-sm flex items-center gap-2 ${showTrash ? 'bg-red-50 text-red-600' : 'hover:bg-gray-100'}`}
          >
            <FaTrash size={12} /> Trash
          </button>
          <button
            onClick={() => setShowMergeModal(true)}
            className="px-4 py-2 border border-purple-300 rounded-lg hover:bg-purple-50 flex items-center gap-2 text-sm text-purple-700"
          >
            <FaMagic size={12} /> Merge Doc
          </button>
          <button
            onClick={() => setShowImportModal(true)}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2 text-sm"
          >
            <FaGoogle size={12} className="text-blue-500" /> Open Google Doc
          </button>
          <button
            onClick={createDocument}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2 text-sm"
          >
            <FaPlus size={12} /> New Document
          </button>
        </div>
      </div>

      <SearchBar value={searchQuery} onChange={setSearchQuery} />

      {showTrash ? (
        <div className="mt-6">
          <h2 className="text-lg font-medium mb-4 text-red-600">Trash</h2>
          {trashedDocs.length === 0 ? (
            <p className="text-gray-500 text-center py-8">Trash is empty</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {trashedDocs.map((doc) => (
                <DocumentCard
                  key={doc.id}
                  document={doc}
                  onRestore={() => handleRestore(doc.id)}
                  onPermanentDelete={() => handlePermanentDelete(doc.id)}
                  isTrashed
                />
              ))}
            </div>
          )}
        </div>
      ) : loading ? (
        <div className="text-center py-12 text-gray-500">Loading...</div>
      ) : filteredDocs.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-gray-500 mb-4">
            {searchQuery ? 'No documents match your search.' : 'No documents yet.'}
          </p>
          {!searchQuery && (
            <div className="flex items-center justify-center gap-3">
              <button onClick={createDocument} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm">
                Create your first document
              </button>
              <span className="text-gray-400">or</span>
              <button
                onClick={() => setShowImportModal(true)}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2 text-sm"
              >
                <FaGoogle size={12} className="text-blue-500" /> Open a Google Doc
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
          {filteredDocs.map((doc) => (
            <DocumentCard key={doc.id} document={doc} onDelete={() => handleDelete(doc.id)} />
          ))}
        </div>
      )}

      <ImportGoogleDocModal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
      />
      <MergeDocModal
        open={showMergeModal}
        onClose={() => setShowMergeModal(false)}
      />
    </div>
  );
}
