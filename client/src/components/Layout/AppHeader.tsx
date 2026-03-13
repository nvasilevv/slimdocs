import { useNavigate, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { FaFileAlt, FaSignOutAlt, FaShareAlt, FaMoon, FaSun } from 'react-icons/fa';
import { useDocumentStore } from '../../store/documentStore';
import { useUIStore } from '../../store/uiStore';
import { documentsApi } from '../../services/api';

export function AppHeader() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentDocument, updateCurrentDocument } = useDocumentStore();
  const { darkMode, toggleDarkMode, toggleShareModal } = useUIStore();
  const [editingTitle, setEditingTitle] = useState(false);
  const [title, setTitle] = useState('');
  const isEditorPage = location.pathname.startsWith('/doc/');

  useEffect(() => {
    if (currentDocument) setTitle(currentDocument.title);
  }, [currentDocument?.title]);

  const handleTitleSave = async () => {
    setEditingTitle(false);
    if (!currentDocument || title === currentDocument.title) return;
    try {
      await documentsApi.update(currentDocument.id, { title });
      updateCurrentDocument({ title });
    } catch (err) {
      console.error('Failed to update title:', err);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    navigate('/login');
  };

  return (
    <header className="bg-white border-b border-gray-200 px-4 py-2 flex items-center gap-3 no-print h-12">
      <button
        onClick={() => navigate('/')}
        className="flex items-center gap-2 text-blue-600 hover:text-blue-700"
      >
        <FaFileAlt size={20} />
        {!isEditorPage && <span className="font-medium text-lg">Docs</span>}
      </button>

      {isEditorPage && currentDocument && (
        <div className="flex-1 min-w-0">
          {editingTitle ? (
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={handleTitleSave}
              onKeyDown={(e) => { if (e.key === 'Enter') handleTitleSave(); }}
              className="text-lg font-medium border-b-2 border-blue-500 outline-none bg-transparent w-full max-w-md"
              autoFocus
            />
          ) : (
            <button
              onClick={() => setEditingTitle(true)}
              className="text-lg font-medium hover:border-b border-gray-300 truncate max-w-md block text-left"
            >
              {currentDocument.title}
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-1 ml-auto">
        {isEditorPage && (
          <button onClick={toggleShareModal} className="px-3 py-1.5 bg-blue-600 text-white rounded-full text-sm hover:bg-blue-700 flex items-center gap-1">
            <FaShareAlt size={11} /> Share
          </button>
        )}
        <button onClick={toggleDarkMode} className="p-2 hover:bg-gray-100 rounded-full" title="Toggle dark mode">
          {darkMode ? <FaSun size={14} /> : <FaMoon size={14} />}
        </button>
        <button onClick={handleLogout} className="p-2 hover:bg-gray-100 rounded-full" title="Logout">
          <FaSignOutAlt size={14} />
        </button>
      </div>
    </header>
  );
}
