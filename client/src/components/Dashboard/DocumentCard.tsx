import { useNavigate } from 'react-router-dom';
import type { Document } from '../../store/documentStore';
import { FaFile, FaTrash, FaUndo, FaTrashAlt } from 'react-icons/fa';

interface DocumentCardProps {
  document: Document;
  onDelete?: () => void;
  onRestore?: () => void;
  onPermanentDelete?: () => void;
  isTrashed?: boolean;
}

export function DocumentCard({ document, onDelete, onRestore, onPermanentDelete, isTrashed }: DocumentCardProps) {
  const navigate = useNavigate();

  const handleClick = () => {
    if (!isTrashed) {
      navigate(`/doc/${document.id}`);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString();
  };

  return (
    <div
      onClick={handleClick}
      className={`border border-gray-200 rounded-lg p-4 hover:border-blue-300 hover:shadow-md transition-all ${
        isTrashed ? 'opacity-70' : 'cursor-pointer'
      }`}
    >
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <FaFile className="text-blue-500 flex-shrink-0" size={16} />
          <h3 className="text-sm font-medium truncate">{document.title}</h3>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0 ml-2">
          {isTrashed ? (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); onRestore?.(); }}
                className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-green-600"
                title="Restore"
              >
                <FaUndo size={11} />
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); onPermanentDelete?.(); }}
                className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-red-600"
                title="Delete permanently"
              >
                <FaTrashAlt size={11} />
              </button>
            </>
          ) : (
            <button
              onClick={(e) => { e.stopPropagation(); onDelete?.(); }}
              className="p-1.5 hover:bg-gray-100 rounded text-gray-400 hover:text-red-500"
              title="Move to trash"
            >
              <FaTrash size={11} />
            </button>
          )}
        </div>
      </div>
      <p className="text-xs text-gray-400 mt-2">
        {isTrashed ? 'Deleted' : 'Edited'} {formatDate(document.updatedAt)}
      </p>
    </div>
  );
}
