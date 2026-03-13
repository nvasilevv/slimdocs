import type { ReactNode } from 'react';
import { AppHeader } from './AppHeader';

interface EditorLayoutProps {
  children: ReactNode;
}

export function EditorLayout({ children }: EditorLayoutProps) {
  return (
    <div className="h-screen flex flex-col">
      <AppHeader />
      <main className="flex-1 overflow-hidden flex">
        {children}
      </main>
    </div>
  );
}
