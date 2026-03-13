import type { ReactNode } from 'react';

interface PageViewProps {
  children: ReactNode;
}

export function PageView({ children }: PageViewProps) {
  return (
    <div className="flex justify-center py-8 min-h-full">
      <div
        className="page-container bg-white shadow-md"
        style={{
          width: '816px', // 8.5" at 96dpi
          minHeight: '1056px', // 11" at 96dpi
        }}
      >
        {children}
      </div>
    </div>
  );
}
