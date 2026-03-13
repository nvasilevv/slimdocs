import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import puppeteer from 'puppeteer';
import { authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

router.use(authMiddleware);

// Export to PDF
router.get('/:id/pdf', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
    });

    if (!document) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    const html = generateHtml(document.content, document.title);
    const browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });
    const pdf = await page.pdf({
      format: 'A4',
      margin: { top: '36px', right: '36px', bottom: '36px', left: '36px' },
      printBackground: true,
    });
    await browser.close();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeFilename(document.title)}.pdf"`);
    res.send(Buffer.from(pdf));
  } catch (err) {
    console.error('PDF export error:', err);
    res.status(500).json({ error: 'PDF export failed' });
  }
});

// Export to HTML
router.get('/:id/html', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
    });

    if (!document) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    const html = generateHtml(document.content, document.title);

    res.setHeader('Content-Type', 'text/html');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeFilename(document.title)}.html"`);
    res.send(html);
  } catch (err) {
    res.status(500).json({ error: 'Export failed' });
  }
});

// Export to DOCX
router.get('/:id/docx', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
    });

    if (!document) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    try {
      const { Document: DocxDocument, Packer, Paragraph, TextRun, HeadingLevel } = require('docx');

      const paragraphs = convertToDocxParagraphs(document.content);

      const doc = new DocxDocument({
        sections: [{
          properties: {},
          children: paragraphs,
        }],
      });

      const buffer = await Packer.toBuffer(doc);

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      res.setHeader('Content-Disposition', `attachment; filename="${encodeFilename(document.title)}.docx"`);
      res.send(buffer);
    } catch {
      res.status(500).json({ error: 'DOCX export not available. Install the docx package.' });
    }
  } catch (err) {
    res.status(500).json({ error: 'Export failed' });
  }
});

/**
 * Generate a full HTML page from document content.
 * Content can be either:
 * - TipTap JSON (from editor auto-save): { type: 'doc', content: [...] }
 * - Raw HTML string (from Google Doc import/merge)
 */
function generateHtml(content: any, title: string): string {
  const bodyHtml = contentToHtml(content);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(title)}</title>
  <style>
    body {
      font-family: Arial, sans-serif;
      font-size: 11pt;
      line-height: 1.5;
      color: #000;
      max-width: 100%;
      margin: 0;
      padding: 0;
    }
    h1 { font-size: 20pt; font-weight: normal; margin: 20pt 0 6pt 0; }
    h2 { font-size: 16pt; font-weight: normal; margin: 18pt 0 6pt 0; }
    h3 { font-size: 14pt; font-weight: normal; margin: 16pt 0 4pt 0; color: #434343; }
    h4 { font-size: 12pt; font-weight: normal; margin: 14pt 0 4pt 0; color: #666666; }
    p { margin: 0; }
    ul, ol { padding-left: 24px; margin: 4px 0; }
    blockquote { border-left: 3px solid #dadce0; margin: 8px 0; padding-left: 16px; color: #5f6368; }
    pre { background: #f8f9fa; border: 1px solid #dadce0; border-radius: 4px; padding: 12px 16px; font-family: monospace; font-size: 10pt; }
    table { border-collapse: collapse; width: 100%; margin: 8px 0; }
    th, td { border: 1px solid #dadce0; padding: 8px 12px; vertical-align: top; }
    th { background: #f1f3f4; font-weight: 600; }
    a { color: #1a73e8; text-decoration: underline; }
    hr { border: none; border-top: 1px solid #dadce0; margin: 16px 0; }
    img { max-width: 100%; height: auto; }
    /* For borderless Google Doc layout tables */
    table[style*="border-top-width:0pt"] td,
    table[style*="border-top-width:0pt"] th { border: none; }
  </style>
</head>
<body>
  ${bodyHtml}
</body>
</html>`;
}

/**
 * Convert content (either TipTap JSON or raw HTML string) to HTML body.
 */
function contentToHtml(content: any): string {
  if (!content) return '';

  // Raw HTML string (from import/merge)
  if (typeof content === 'string') {
    return content;
  }

  // TipTap JSON
  if (content.type === 'doc' && content.content) {
    return content.content.map((node: any) => nodeToHtml(node)).join('');
  }

  // Fallback — might be JSON stored as object with content array
  if (content.content && Array.isArray(content.content)) {
    return content.content.map((node: any) => nodeToHtml(node)).join('');
  }

  return '';
}

function nodeToHtml(node: any): string {
  if (!node) return '';

  switch (node.type) {
    case 'paragraph': {
      const styles: string[] = [];
      if (node.attrs?.textAlign) styles.push(`text-align: ${node.attrs.textAlign}`);
      if (node.attrs?.lineHeight) styles.push(`line-height: ${node.attrs.lineHeight}`);
      const style = styles.length ? ` style="${styles.join('; ')}"` : '';
      const inner = inlineContent(node);
      return `<p${style}>${inner || '<br>'}</p>`;
    }
    case 'heading': {
      const level = node.attrs?.level || 1;
      const styles: string[] = [];
      if (node.attrs?.textAlign) styles.push(`text-align: ${node.attrs.textAlign}`);
      const style = styles.length ? ` style="${styles.join('; ')}"` : '';
      return `<h${level}${style}>${inlineContent(node)}</h${level}>`;
    }
    case 'bulletList':
      return `<ul>${childrenToHtml(node)}</ul>`;
    case 'orderedList': {
      const start = node.attrs?.start && node.attrs.start !== 1 ? ` start="${node.attrs.start}"` : '';
      return `<ol${start}>${childrenToHtml(node)}</ol>`;
    }
    case 'listItem':
      return `<li>${childrenToHtml(node)}</li>`;
    case 'taskList':
      return `<ul style="list-style: none; padding-left: 0;">${childrenToHtml(node)}</ul>`;
    case 'taskItem': {
      const checked = node.attrs?.checked ? 'checked' : '';
      return `<li style="display: flex; align-items: flex-start; gap: 8px;"><input type="checkbox" ${checked} disabled style="margin-top: 3px;" /><div>${childrenToHtml(node)}</div></li>`;
    }
    case 'blockquote':
      return `<blockquote>${childrenToHtml(node)}</blockquote>`;
    case 'codeBlock':
      return `<pre><code>${inlineContent(node)}</code></pre>`;
    case 'horizontalRule':
      return '<hr />';
    case 'hardBreak':
      return '<br>';
    case 'pageBreak':
      return '<div style="page-break-after: always;"></div>';
    case 'image': {
      const src = node.attrs?.src || '';
      const alt = escapeHtml(node.attrs?.alt || '');
      const styles: string[] = [];
      if (node.attrs?.width) styles.push(`width: ${node.attrs.width}px`);
      const style = styles.length ? ` style="${styles.join('; ')}"` : '';
      return `<img src="${src}" alt="${alt}"${style} />`;
    }
    case 'table':
      return `<table>${childrenToHtml(node)}</table>`;
    case 'tableRow':
      return `<tr>${childrenToHtml(node)}</tr>`;
    case 'tableCell': {
      const attrs = cellAttrs(node, 'td');
      return `<td${attrs}>${childrenToHtml(node)}</td>`;
    }
    case 'tableHeader': {
      const attrs = cellAttrs(node, 'th');
      return `<th${attrs}>${childrenToHtml(node)}</th>`;
    }
    default:
      return childrenToHtml(node);
  }
}

function cellAttrs(node: any, _tag: string): string {
  const parts: string[] = [];
  const styles: string[] = [];
  if (node.attrs?.colspan && node.attrs.colspan > 1) parts.push(`colspan="${node.attrs.colspan}"`);
  if (node.attrs?.rowspan && node.attrs.rowspan > 1) parts.push(`rowspan="${node.attrs.rowspan}"`);
  if (node.attrs?.backgroundColor) styles.push(`background-color: ${node.attrs.backgroundColor}`);
  if (node.attrs?.borderColor) styles.push(`border-color: ${node.attrs.borderColor}`);
  if (styles.length) parts.push(`style="${styles.join('; ')}"`);
  return parts.length ? ' ' + parts.join(' ') : '';
}

function childrenToHtml(node: any): string {
  if (!node.content) return '';
  return node.content.map((n: any) => {
    if (n.type === 'text') return renderText(n);
    return nodeToHtml(n);
  }).join('');
}

function inlineContent(node: any): string {
  if (!node.content) return '';
  return node.content.map((child: any) => {
    if (child.type === 'text') return renderText(child);
    if (child.type === 'hardBreak') return '<br>';
    if (child.type === 'image') return nodeToHtml(child);
    return nodeToHtml(child);
  }).join('');
}

function renderText(child: any): string {
  let text = escapeHtml(child.text || '');
  if (!child.marks) return text;

  for (const mark of child.marks) {
    switch (mark.type) {
      case 'bold':
        text = `<strong>${text}</strong>`;
        break;
      case 'italic':
        text = `<em>${text}</em>`;
        break;
      case 'underline':
        text = `<u>${text}</u>`;
        break;
      case 'strike':
        text = `<s>${text}</s>`;
        break;
      case 'code':
        text = `<code>${text}</code>`;
        break;
      case 'link':
        text = `<a href="${escapeHtml(mark.attrs?.href || '')}">${text}</a>`;
        break;
      case 'textStyle': {
        const styles: string[] = [];
        if (mark.attrs?.color) styles.push(`color: ${mark.attrs.color}`);
        if (mark.attrs?.fontSize) styles.push(`font-size: ${mark.attrs.fontSize}`);
        if (mark.attrs?.fontFamily) styles.push(`font-family: ${mark.attrs.fontFamily}`);
        if (styles.length) text = `<span style="${styles.join('; ')}">${text}</span>`;
        break;
      }
      case 'highlight': {
        const color = mark.attrs?.color || '#ffff00';
        text = `<mark style="background-color: ${color}">${text}</mark>`;
        break;
      }
      case 'superscript':
        text = `<sup>${text}</sup>`;
        break;
      case 'subscript':
        text = `<sub>${text}</sub>`;
        break;
    }
  }
  return text;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function encodeFilename(name: string): string {
  return name.replace(/[^\w\s.-]/g, '_').replace(/\s+/g, '_');
}

function convertToDocxParagraphs(content: any): any[] {
  const { Paragraph, TextRun, HeadingLevel } = require('docx');

  if (!content?.content) return [new Paragraph({})];

  const paragraphs: any[] = [];

  for (const node of content.content) {
    switch (node.type) {
      case 'paragraph': {
        const runs = getTextRuns(node, TextRun);
        paragraphs.push(new Paragraph({ children: runs }));
        break;
      }
      case 'heading': {
        const headingMap: Record<number, any> = {
          1: HeadingLevel.HEADING_1,
          2: HeadingLevel.HEADING_2,
          3: HeadingLevel.HEADING_3,
          4: HeadingLevel.HEADING_4,
          5: HeadingLevel.HEADING_5,
          6: HeadingLevel.HEADING_6,
        };
        const runs = getTextRuns(node, TextRun);
        paragraphs.push(new Paragraph({
          heading: headingMap[node.attrs?.level || 1],
          children: runs,
        }));
        break;
      }
      case 'bulletList':
      case 'orderedList': {
        if (node.content) {
          for (const item of node.content) {
            if (item.content) {
              for (const p of item.content) {
                const runs = getTextRuns(p, TextRun);
                paragraphs.push(new Paragraph({
                  children: runs,
                  bullet: node.type === 'bulletList' ? { level: 0 } : undefined,
                  numbering: node.type === 'orderedList' ? { reference: 'default', level: 0 } : undefined,
                }));
              }
            }
          }
        }
        break;
      }
      default: {
        const runs = getTextRuns(node, TextRun);
        if (runs.length > 0) {
          paragraphs.push(new Paragraph({ children: runs }));
        }
        break;
      }
    }
  }

  return paragraphs.length > 0 ? paragraphs : [new Paragraph({})];
}

function getTextRuns(node: any, TextRun: any): any[] {
  if (!node.content) return [];

  return node.content.map((child: any) => {
    if (child.type === 'text') {
      const options: any = { text: child.text || '' };
      if (child.marks) {
        for (const mark of child.marks) {
          switch (mark.type) {
            case 'bold': options.bold = true; break;
            case 'italic': options.italics = true; break;
            case 'underline': options.underline = {}; break;
            case 'strike': options.strike = true; break;
          }
        }
      }
      return new TextRun(options);
    }
    if (child.type === 'hardBreak') {
      return new TextRun({ break: 1 });
    }
    return new TextRun({ text: '' });
  });
}

export { router as exportRouter };
