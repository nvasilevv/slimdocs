export interface TocItem {
  level: number;
  text: string;
  id: string;
}

export function extractTocItems(doc: any): TocItem[] {
  const items: TocItem[] = [];
  if (!doc?.content) return items;

  const walk = (nodes: any[]) => {
    for (const node of nodes) {
      if (node.type === 'heading' && node.content) {
        const text = node.content
          .map((c: any) => c.text || '')
          .join('');
        if (text.trim()) {
          items.push({
            level: node.attrs?.level || 1,
            text,
            id: `heading-${items.length}`,
          });
        }
      }
      if (node.content) walk(node.content);
    }
  };
  walk(doc.content);
  return items;
}
