import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import puppeteer from 'puppeteer';
import { authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

router.use(authMiddleware);

/**
 * POST /api/merge
 *
 * "Mail merge" endpoint: takes a template document stored in the service,
 * replaces {{placeholders}} with provided values, and creates a new document
 * or returns a PDF.
 *
 * Body:
 * {
 *   "templateId": "uuid-of-template-document",
 *   "replacements": { "name": "John", "date": "2026-03-12", ... },
 *   "signatures": {
 *     "signature": "data:image/png;base64,iVBOR..."   // or raw base64
 *   },
 *   "title": "Optional document title",
 *   "format": "json"  // "json" (default) returns doc link, "pdf" returns PDF binary
 * }
 *
 * Signatures: Use {{signature}} as a placeholder in the template.
 * The merge replaces it with an inline <img> of the provided PNG.
 * Accepts data URIs or raw base64 strings.
 *
 * Returns (format=json):
 * {
 *   "id": "...",
 *   "title": "...",
 *   "url": "/doc/...",
 *   "createdAt": "..."
 * }
 *
 * Returns (format=pdf): Binary PDF file
 *
 * Example curl:
 *   curl -X POST http://localhost:3001/api/merge \
 *     -H "Authorization: Bearer YOUR_TOKEN" \
 *     -H "Content-Type: application/json" \
 *     -d '{
 *       "templateId": "abc-123-def",
 *       "replacements": { "name": "John Doe", "company": "Acme Inc" },
 *       "signatures": { "signature": "data:image/png;base64,..." }
 *     }'
 *
 * Example curl (get PDF directly):
 *   curl -X POST http://localhost:3001/api/merge \
 *     -H "Authorization: Bearer YOUR_TOKEN" \
 *     -H "Content-Type: application/json" \
 *     -d '{
 *       "templateId": "abc-123-def",
 *       "replacements": { "name": "John" },
 *       "format": "pdf"
 *     }' --output merged.pdf
 */
router.post('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { templateId, googleDocUrl, googleDocId, replacements, signatures, title, format } = req.body;

    if (!templateId && !googleDocUrl && !googleDocId) {
      res.status(400).json({ error: 'Provide a "templateId" or "googleDocUrl"/"googleDocId"' });
      return;
    }

    const hasReplacements = replacements && typeof replacements === 'object' && Object.keys(replacements).length > 0;
    const hasSignatures = signatures && typeof signatures === 'object' && Object.keys(signatures).length > 0;

    if (!hasReplacements && !hasSignatures) {
      res.status(400).json({ error: 'Provide "replacements" and/or "signatures"' });
      return;
    }

    // Resolve template HTML from either local doc or Google Doc
    let templateHtml: string;
    let templateTitle: string;

    if (templateId) {
      const template = await prisma.document.findUnique({
        where: { id: templateId },
      });
      if (!template) {
        res.status(404).json({ error: 'Template document not found' });
        return;
      }
      templateHtml = contentToHtml(template.content);
      templateTitle = template.title;
    } else {
      const result = await fetchGoogleDoc(googleDocId || googleDocUrl);
      if (result.error) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      templateHtml = result.html!;
      templateTitle = result.title!;
    }

    if (!templateHtml) {
      res.status(400).json({ error: 'Template has no content' });
      return;
    }

    const report: Record<string, { found: boolean; count: number }> = {};

    // Apply text replacements
    if (hasReplacements) {
      const { html: mergedHtml, report: repReport } = applyReplacementsToHtml(templateHtml, replacements);
      templateHtml = mergedHtml;
      Object.assign(report, repReport);
    }

    // Apply signature replacements: {{key}} → <img src="data:image/png;base64,..." />
    if (hasSignatures) {
      for (const [key, imgData] of Object.entries(signatures as Record<string, string>)) {
        const dataUri = imgData.startsWith('data:')
          ? imgData
          : `data:image/png;base64,${imgData}`;
        const imgTag = `<img src="${dataUri}" style="max-height:80px;display:inline-block;" />`;
        const escapedKey = escapeRegex(key);
        const sigPatterns = [
          new RegExp(`\\{\\{\\s*${escapedKey}\\s*\\}\\}`, 'g'),
          new RegExp(`&#123;&#123;\\s*${escapedKey}\\s*&#125;&#125;`, 'g'),
          new RegExp(`(\\{\\{|&#123;&#123;)(\\s*(?:<[^>]*>\\s*)*)${escapedKey}(\\s*(?:<[^>]*>\\s*)*)(\\}\\}|&#125;&#125;)`, 'g'),
        ];
        let sigCount = 0;
        for (const pattern of sigPatterns) {
          const matches = templateHtml.match(pattern);
          if (matches) {
            sigCount += matches.length;
            templateHtml = templateHtml.replace(pattern, imgTag);
          }
        }
        report[key] = { found: sigCount > 0, count: sigCount };
      }
    }

    // Detect any remaining unreplaced placeholders
    const remainingPlaceholders: string[] = [];
    const unreplacedPattern = /\{\{\s*([^}]+?)\s*\}\}/g;
    let match;
    while ((match = unreplacedPattern.exec(templateHtml)) !== null) {
      const placeholder = match[1].replace(/<[^>]*>/g, '').trim();
      if (placeholder && !remainingPlaceholders.includes(placeholder)) {
        remainingPlaceholders.push(placeholder);
      }
    }

    // Determine document title
    const finalTitle = title
      || (hasReplacements ? applyReplacements(templateTitle, replacements) : templateTitle)
      || 'Merged Document';

    // If format=pdf, render to PDF and return binary
    if (format === 'pdf') {
      const fullHtml = generateFullHtml(templateHtml, finalTitle);
      const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
      const page = await browser.newPage();
      await page.setContent(fullHtml, { waitUntil: 'networkidle0' });
      const pdf = await page.pdf({
        format: 'A4',
        margin: { top: '36px', right: '36px', bottom: '36px', left: '36px' },
        printBackground: true,
      });
      await browser.close();

      const filename = encodeFilename(finalTitle);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.pdf"`);
      res.send(Buffer.from(pdf));
      return;
    }

    // Default: create document and return link
    const document = await prisma.document.create({
      data: {
        title: finalTitle,
        content: templateHtml,
        ownerId: req.userId!,
      },
    });

    const baseUrl = `${req.protocol}://${req.get('host')}`;

    res.status(201).json({
      id: document.id,
      title: document.title,
      url: `/doc/${document.id}`,
      fullUrl: `${baseUrl}/doc/${document.id}`,
      createdAt: document.createdAt,
      replacements: report,
      unreplacedPlaceholders: remainingPlaceholders.length > 0 ? remainingPlaceholders : undefined,
    });
  } catch (err) {
    console.error('Merge error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/merge/preview
 *
 * Preview the merge result without creating a document.
 * Returns the template's HTML with detected placeholders.
 *
 * Body: { "templateId": "...", "replacements"?: {...} }
 */
router.post('/preview', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { templateId, googleDocUrl, googleDocId, replacements } = req.body;

    if (!templateId && !googleDocUrl && !googleDocId) {
      res.status(400).json({ error: 'Provide a "templateId" or "googleDocUrl"/"googleDocId"' });
      return;
    }

    let html: string;
    let docTitle: string;

    if (templateId) {
      const template = await prisma.document.findUnique({
        where: { id: templateId },
      });
      if (!template) {
        res.status(404).json({ error: 'Template document not found' });
        return;
      }
      html = contentToHtml(template.content);
      docTitle = template.title;
    } else {
      const result = await fetchGoogleDoc(googleDocId || googleDocUrl);
      if (result.error) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      html = result.html!;
      docTitle = result.title!;
    }

    const placeholders = detectPlaceholders(html);

    let previewHtml = html;
    if (replacements && typeof replacements === 'object' && Object.keys(replacements).length > 0) {
      previewHtml = applyReplacementsToHtml(html, replacements).html;
    }

    res.json({
      title: docTitle,
      placeholders,
      html: previewHtml,
      templateId: templateId || undefined,
    });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/merge/templates
 *
 * List all documents owned by the user that contain {{placeholders}},
 * so they can be used as merge templates.
 */
router.get('/templates', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const documents = await prisma.document.findMany({
      where: {
        ownerId: req.userId!,
        trashedAt: null,
      },
      select: {
        id: true,
        title: true,
        content: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: 'desc' },
    });

    // Filter to only those with placeholders
    const templates = documents
      .map((doc) => {
        const html = contentToHtml(doc.content);
        const placeholders = detectPlaceholders(html);
        return placeholders.length > 0
          ? { id: doc.id, title: doc.title, placeholders, updatedAt: doc.updatedAt }
          : null;
      })
      .filter(Boolean);

    res.json(templates);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// --- Helpers ---

/**
 * Fetch a Google Doc by URL or ID and return cleaned HTML + title.
 */
async function fetchGoogleDoc(input: string): Promise<
  { html: string; title: string; error?: undefined; status?: undefined } |
  { html?: undefined; title?: undefined; error: string; status: number }
> {
  const docId = extractGoogleDocId(input);
  if (!docId) {
    return { error: 'Invalid Google Doc URL or ID', status: 400 };
  }

  const exportUrl = `https://docs.google.com/document/d/${docId}/export?format=html`;

  try {
    const response = await fetch(exportUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DocsClone/1.0)' },
    });

    if (!response.ok) {
      if (response.status === 404) return { error: 'Google Doc not found', status: 404 };
      if (response.status === 401 || response.status === 403) {
        return { error: 'Google Doc is not publicly accessible', status: 403 };
      }
      return { error: `Failed to fetch Google Doc (HTTP ${response.status})`, status: 502 };
    }

    const rawHtml = await response.text();
    const { title, cleanHtml } = convertGoogleDocHtml(rawHtml);
    return { html: cleanHtml, title };
  } catch {
    return { error: 'Failed to connect to Google Docs', status: 502 };
  }
}

function extractGoogleDocId(input: string): string | null {
  if (!input) return null;
  const urlMatch = input.match(/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9_-]{20,}$/.test(input.trim())) return input.trim();
  return null;
}

function convertGoogleDocHtml(rawHtml: string): { title: string; cleanHtml: string } {
  let title = '';
  const titleMatch = rawHtml.match(/<title>([^<]*)<\/title>/i);
  if (titleMatch && titleMatch[1].trim()) {
    title = decodeHtmlEntities(titleMatch[1].trim());
  }

  const styleMatch = rawHtml.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
  const classStyles: Record<string, Record<string, string>> = {};
  if (styleMatch) {
    const cssText = styleMatch[1];
    const classRegex = /\.([a-zA-Z_][\w-]*)\s*\{([^}]*)\}/g;
    let match;
    while ((match = classRegex.exec(cssText)) !== null) {
      const props: Record<string, string> = {};
      match[2].split(';').forEach((decl) => {
        const [prop, ...valParts] = decl.split(':');
        if (prop && valParts.length) props[prop.trim()] = valParts.join(':').trim();
      });
      classStyles[match[1]] = props;
    }
  }

  const bodyMatch = rawHtml.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  const bodyHtml = bodyMatch ? bodyMatch[1] : rawHtml;

  let cleanHtml = resolveClassesToInlineStyles(bodyHtml, classStyles);
  cleanHtml = convertGoogleListsToText(cleanHtml);
  cleanHtml = cleanHtml.replace(
    /href="https:\/\/www\.google\.com\/url\?q=([^&"]+)[^"]*"/g,
    (_match, url) => `href="${decodeURIComponent(url)}"`
  );
  cleanHtml = cleanHtml.replace(/<span>\s*<\/span>/g, '');
  cleanHtml = cleanHtml.replace(/^<div>\s*/, '').replace(/\s*<\/div>$/, '');

  if (!title) {
    const firstTextMatch = cleanHtml.match(/<p[^>]*text-align:\s*center[^>]*>.*?<(?:strong|b|span[^>]*font-weight:\s*700)[^>]*>([^<]+)/i);
    if (firstTextMatch) {
      title = decodeHtmlEntities(firstTextMatch[1].trim());
      if (title.length > 80) title = title.substring(0, 80) + '...';
    }
  }

  return { title: title || 'Imported Google Doc', cleanHtml };
}

function convertGoogleListsToText(html: string): string {
  let result = html.replace(
    /<ul\b[^>]*>([\s\S]*?)<\/ul>/gi,
    (_match, inner) => {
      return inner.replace(
        /<li\b[^>]*>([\s\S]*?)<\/li>/gi,
        (_liMatch: string, liContent: string) => {
          let content = liContent.trim();
          if (content.match(/^<p\b[^>]*>/i) && content.match(/<\/p>$/i)) {
            content = content.replace(/^<p\b[^>]*>/i, '').replace(/<\/p>$/i, '');
          }
          return `<p>\u2022 ${content}</p>`;
        }
      );
    }
  );
  let olCounter = 0;
  result = result.replace(
    /<ol\b[^>]*>([\s\S]*?)<\/ol>/gi,
    (_match, inner) => {
      olCounter = 0;
      return inner.replace(
        /<li\b[^>]*>([\s\S]*?)<\/li>/gi,
        (_liMatch: string, liContent: string) => {
          olCounter++;
          let content = liContent.trim();
          if (content.match(/^<p\b[^>]*>/i) && content.match(/<\/p>$/i)) {
            content = content.replace(/^<p\b[^>]*>/i, '').replace(/<\/p>$/i, '');
          }
          return `<p>${olCounter}. ${content}</p>`;
        }
      );
    }
  );
  return result;
}

function resolveClassesToInlineStyles(
  html: string,
  classStyles: Record<string, Record<string, string>>
): string {
  return html.replace(
    /<([a-z]+)([^>]*?)class="([^"]*)"([^>]*?)>/gi,
    (match, tag, before, classes, after) => {
      const classList = classes.split(/\s+/).filter(Boolean);
      const mergedStyles: Record<string, string> = {};
      for (const cls of classList) {
        const props = classStyles[cls];
        if (props) Object.assign(mergedStyles, props);
      }
      if (Object.keys(mergedStyles).length === 0) return match;
      const existingStyleMatch = (before + after).match(/style="([^"]*)"/);
      if (existingStyleMatch) {
        existingStyleMatch[1].split(';').forEach((decl: string) => {
          const [prop, ...valParts] = decl.split(':');
          if (prop && valParts.length) mergedStyles[prop.trim()] = valParts.join(':').trim();
        });
      }
      const styleStr = Object.entries(mergedStyles)
        .map(([prop, val]) => `${prop}:${val.replace(/"/g, "'")}`)
        .join(';');
      const cleanBefore = before.replace(/\s*style="[^"]*"/, '');
      const cleanAfter = after.replace(/\s*style="[^"]*"/, '');
      return `<${tag}${cleanBefore} style="${styleStr}"${cleanAfter}>`;
    }
  );
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(parseInt(code)));
}

/**
 * Convert document content (TipTap JSON or raw HTML string) to HTML.
 */
function contentToHtml(content: any): string {
  if (!content) return '';

  // Raw HTML string (from Google Doc import)
  if (typeof content === 'string') return content;

  // TipTap JSON
  if (content.type === 'doc' && content.content) {
    return content.content.map((node: any) => nodeToHtml(node)).join('');
  }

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
      const imgStyles: string[] = [];
      if (node.attrs?.width) imgStyles.push(`width: ${node.attrs.width}px`);
      const style = imgStyles.length ? ` style="${imgStyles.join('; ')}"` : '';
      return `<img src="${src}" alt="${alt}"${style} />`;
    }
    case 'table':
      return `<table>${childrenToHtml(node)}</table>`;
    case 'tableRow':
      return `<tr>${childrenToHtml(node)}</tr>`;
    case 'tableCell': {
      const attrs = cellAttrs(node);
      return `<td${attrs}>${childrenToHtml(node)}</td>`;
    }
    case 'tableHeader': {
      const attrs = cellAttrs(node);
      return `<th${attrs}>${childrenToHtml(node)}</th>`;
    }
    default:
      return childrenToHtml(node);
  }
}

function cellAttrs(node: any): string {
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

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function applyReplacements(text: string, replacements: Record<string, any>): string {
  let result = text;
  for (const [key, value] of Object.entries(replacements)) {
    const pattern = new RegExp(`\\{\\{\\s*${escapeRegex(key)}\\s*\\}\\}`, 'g');
    result = result.replace(pattern, String(value));
  }
  return result;
}

/**
 * Convert newlines in a replacement value to <br> tags for HTML injection.
 */
function valueToHtml(value: string): string {
  const escaped = value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  return escaped.replace(/\n/g, '<br>');
}

/**
 * Apply placeholder replacements to HTML content.
 * Handles:
 * - Plain {{key}} and {{ key }} (with whitespace)
 * - HTML-entity encoded &#123;&#123;key&#125;&#125;
 * - Cross-span placeholders where the editor splits across tags
 * - Newlines in values → <br> tags
 */
function applyReplacementsToHtml(
  html: string,
  replacements: Record<string, any>
): { html: string; report: Record<string, { found: boolean; count: number }> } {
  let result = html;
  const report: Record<string, { found: boolean; count: number }> = {};

  for (const [key, value] of Object.entries(replacements)) {
    const htmlValue = valueToHtml(String(value));
    const escapedKey = escapeRegex(key);

    const plainPattern = new RegExp(`\\{\\{\\s*${escapedKey}\\s*\\}\\}`, 'g');
    const entityPattern = new RegExp(`&#123;&#123;\\s*${escapedKey}\\s*&#125;&#125;`, 'g');

    let totalCount = 0;

    for (const pattern of [plainPattern, entityPattern]) {
      const matches = result.match(pattern);
      if (matches) {
        totalCount += matches.length;
        result = result.replace(pattern, htmlValue);
      }
    }

    // Cross-span: editor may split {{key}} across multiple elements
    const crossSpanPattern = new RegExp(
      `(\\{\\{|&#123;&#123;)(\\s*(?:<[^>]*>\\s*)*)${escapedKey}(\\s*(?:<[^>]*>\\s*)*)(\\}\\}|&#125;&#125;)`,
      'g'
    );
    const crossMatches = result.match(crossSpanPattern);
    if (crossMatches) {
      totalCount += crossMatches.length;
      result = result.replace(crossSpanPattern, htmlValue);
    }

    report[key] = { found: totalCount > 0, count: totalCount };
  }

  return { html: result, report };
}

/**
 * Detect all {{placeholder}} patterns in HTML, including cross-span ones.
 */
function detectPlaceholders(html: string): string[] {
  const placeholders: string[] = [];

  const standardPattern = /\{\{\s*([^}]+?)\s*\}\}/g;
  let match;
  while ((match = standardPattern.exec(html)) !== null) {
    const key = match[1].replace(/<[^>]*>/g, '').trim();
    if (key && !placeholders.includes(key)) {
      placeholders.push(key);
    }
  }

  const entityPattern = /&#123;&#123;\s*([^&]+?)\s*&#125;&#125;/g;
  while ((match = entityPattern.exec(html)) !== null) {
    const key = match[1].replace(/<[^>]*>/g, '').trim();
    if (key && !placeholders.includes(key)) {
      placeholders.push(key);
    }
  }

  const crossSpanPattern = /(\{\{|&#123;&#123;)(\s*(?:<[^>]*>\s*)*)([a-zA-Z_]\w*)(\s*(?:<[^>]*>\s*)*)(\}\}|&#125;&#125;)/g;
  while ((match = crossSpanPattern.exec(html)) !== null) {
    const key = match[3].trim();
    if (key && !placeholders.includes(key)) {
      placeholders.push(key);
    }
  }

  return placeholders;
}

function generateFullHtml(content: string, title: string): string {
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
    p { margin: 0; }
    ul, ol { padding-left: 24px; margin: 4px 0; }
    blockquote { border-left: 3px solid #dadce0; margin: 8px 0; padding-left: 16px; color: #5f6368; }
    table { border-collapse: collapse; width: 100%; margin: 8px 0; }
    th, td { border: 1px solid #dadce0; padding: 8px 12px; vertical-align: top; }
    th { background: #f1f3f4; font-weight: 600; }
    a { color: #1a73e8; text-decoration: underline; }
    hr { border: none; border-top: 1px solid #dadce0; margin: 16px 0; }
    img { max-width: 100%; height: auto; }
    table[style*="border-top-width:0pt"] td,
    table[style*="border-top-width:0pt"] th { border: none; }
  </style>
</head>
<body>
  ${content}
</body>
</html>`;
}

function encodeFilename(name: string): string {
  return name.replace(/[^\w\s.-]/g, '_').replace(/\s+/g, '_');
}

export { router as mergeRouter };
