import { EditorLayout } from '../components/Layout/EditorLayout';
import { DocumentList } from '../components/Dashboard/DocumentList';

export function DashboardPage() {
  return (
    <EditorLayout>
      <div className="flex-1 overflow-auto bg-gray-50">
        <DocumentList />
      </div>
    </EditorLayout>
  );
}
