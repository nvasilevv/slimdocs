import { create } from 'zustand';

export interface Document {
  id: string;
  title: string;
  content: any;
  ownerId: string;
  shareMode: string;
  shareLink: string | null;
  trashedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Version {
  id: string;
  documentId: string;
  content: any;
  title: string;
  createdAt: string;
}

export interface Comment {
  id: string;
  documentId: string;
  authorId: string;
  author?: { name: string; email: string };
  text: string;
  from: number;
  to: number;
  parentId: string | null;
  replies?: Comment[];
  resolved: boolean;
  createdAt: string;
}

interface DocumentState {
  currentDocument: Document | null;
  documents: Document[];
  versions: Version[];
  comments: Comment[];
  isSaving: boolean;
  lastSavedAt: Date | null;

  setCurrentDocument: (doc: Document | null) => void;
  setDocuments: (docs: Document[]) => void;
  updateCurrentDocument: (updates: Partial<Document>) => void;
  setVersions: (versions: Version[]) => void;
  setComments: (comments: Comment[]) => void;
  addComment: (comment: Comment) => void;
  updateComment: (id: string, updates: Partial<Comment>) => void;
  removeComment: (id: string) => void;
  setIsSaving: (saving: boolean) => void;
  setLastSavedAt: (date: Date | null) => void;
}

export const useDocumentStore = create<DocumentState>((set) => ({
  currentDocument: null,
  documents: [],
  versions: [],
  comments: [],
  isSaving: false,
  lastSavedAt: null,

  setCurrentDocument: (doc) => set({ currentDocument: doc }),
  setDocuments: (documents) => set({ documents }),
  updateCurrentDocument: (updates) =>
    set((state) => ({
      currentDocument: state.currentDocument
        ? { ...state.currentDocument, ...updates }
        : null,
    })),
  setVersions: (versions) => set({ versions }),
  setComments: (comments) => set({ comments }),
  addComment: (comment) =>
    set((state) => ({ comments: [...state.comments, comment] })),
  updateComment: (id, updates) =>
    set((state) => ({
      comments: state.comments.map((c) =>
        c.id === id ? { ...c, ...updates } : c
      ),
    })),
  removeComment: (id) =>
    set((state) => ({
      comments: state.comments.filter((c) => c.id !== id),
    })),
  setIsSaving: (isSaving) => set({ isSaving }),
  setLastSavedAt: (lastSavedAt) => set({ lastSavedAt }),
}));
