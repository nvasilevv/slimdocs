import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

router.use(authMiddleware);

/**
 * POST /api/import/google-doc
 * Body: { url: string } or { docId: string }
 *
 * Fetches a publicly available Google Doc, converts its HTML to
 * clean HTML that TipTap can parse, and creates a new document.
 */
router.post('/google-doc', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { url, docId } = req.body;

    const googleDocId = docId || extractDocId(url);
    if (!googleDocId) {
      res.status(400).json({ error: 'Invalid Google Doc URL or ID' });
      return;
    }

    // Fetch the exported HTML
    const exportUrl = `https://docs.google.com/document/d/${googleDocId}/export?format=html`;
    let html: string;

    try {
      const response = await fetch(exportUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; DocsClone/1.0)',
        },
      });

      if (!response.ok) {
        if (response.status === 404) {
          res.status(404).json({ error: 'Google Doc not found. Make sure the document exists.' });
          return;
        }
        if (response.status === 401 || response.status === 403) {
          res.status(403).json({
            error: 'This Google Doc is not publicly accessible. Make sure sharing is set to "Anyone with the link".',
          });
          return;
        }
        res.status(502).json({ error: `Failed to fetch Google Doc (HTTP ${response.status})` });
        return;
      }

      html = await response.text();
    } catch (fetchErr) {
      console.error('Failed to fetch Google Doc:', fetchErr);
      res.status(502).json({ error: 'Failed to connect to Google Docs. Please try again.' });
      return;
    }

    // Parse and convert
    const { title, content } = convertGoogleDocHtml(html);

    // Create a new document with the imported content
    const document = await prisma.document.create({
      data: {
        title: title || 'Imported Google Doc',
        content: content,
        ownerId: req.userId!,
      },
    });

    res.status(201).json(document);
  } catch (err) {
    console.error('Import Google Doc error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/import/google-doc/preview
 * Query: ?url=... or ?docId=...
 *
 * Returns the cleaned HTML for preview without creating a document.
 */
router.get('/google-doc/preview', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const url = req.query.url as string | undefined;
    const docId = req.query.docId as string | undefined;

    const googleDocId = docId || (url ? extractDocId(url) : null);
    if (!googleDocId) {
      res.status(400).json({ error: 'Invalid Google Doc URL or ID' });
      return;
    }

    const exportUrl = `https://docs.google.com/document/d/${googleDocId}/export?format=html`;

    try {
      const response = await fetch(exportUrl);
      if (!response.ok) {
        res.status(response.status === 404 ? 404 : 502).json({
          error: response.status === 404
            ? 'Google Doc not found'
            : `Failed to fetch (HTTP ${response.status})`,
        });
        return;
      }

      const html = await response.text();
      const { title, cleanHtml } = convertGoogleDocHtml(html);

      res.json({ title, html: cleanHtml, docId: googleDocId });
    } catch {
      res.status(502).json({ error: 'Failed to connect to Google Docs' });
    }
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * Extract the Google Doc ID from various URL formats:
 * - https://docs.google.com/document/d/DOC_ID/edit
 * - https://docs.google.com/document/d/DOC_ID/edit?tab=t.0
 * - https://docs.google.com/document/d/DOC_ID/
 * - https://docs.google.com/document/d/DOC_ID
 * - Just the raw DOC_ID
 */
function extractDocId(input: string): string | null {
  if (!input) return null;

  // Try to extract from URL
  const urlMatch = input.match(
    /docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/
  );
  if (urlMatch) return urlMatch[1];

  // Check if the input itself looks like a doc ID (alphanumeric + hyphens/underscores)
  if (/^[a-zA-Z0-9_-]{20,}$/.test(input.trim())) {
    return input.trim();
  }

  return null;
}

/**
 * Convert Google Docs exported HTML into:
 * 1. A TipTap-compatible JSON content structure
 * 2. Clean HTML for preview/direct insertion
 *
 * Google Docs export HTML uses CSS classes like .c10, .c16 etc.
 * We inline all styles and convert to semantic HTML that TipTap understands.
 */
function convertGoogleDocHtml(rawHtml: string): {
  title: string;
  content: any;
  cleanHtml: string;
} {
  // Extract title from the <title> tag or first heading
  let title = '';
  const titleMatch = rawHtml.match(/<title>([^<]*)<\/title>/i);
  if (titleMatch && titleMatch[1].trim()) {
    title = decodeHtmlEntities(titleMatch[1].trim());
  }

  // Parse the CSS classes from <style>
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
        if (prop && valParts.length) {
          props[prop.trim()] = valParts.join(':').trim();
        }
      });
      classStyles[match[1]] = props;
    }
  }

  // Extract body content
  const bodyMatch = rawHtml.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  const bodyHtml = bodyMatch ? bodyMatch[1] : rawHtml;

  // Resolve CSS classes to inline styles
  let cleanHtml = resolveClassesToInlineStyles(bodyHtml, classStyles);

  // Fix Google Docs lists: convert <ul>/<ol> to <p> with bullet/number characters
  // since ::before pseudo-elements don't survive inlining
  cleanHtml = convertGoogleListsToText(cleanHtml);

  // Clean up Google's URL redirects
  cleanHtml = cleanHtml.replace(
    /href="https:\/\/www\.google\.com\/url\?q=([^&"]+)[^"]*"/g,
    (_match, url) => `href="${decodeURIComponent(url)}"`
  );

  // Clean up empty span wrappers
  cleanHtml = cleanHtml.replace(/<span>\s*<\/span>/g, '');

  // Remove the outer div wrapper Google adds
  cleanHtml = cleanHtml.replace(/^<div>\s*/, '').replace(/\s*<\/div>$/, '');

  // Build TipTap JSON from the clean HTML
  // We return the HTML as the content — TipTap can parse HTML directly
  // via editor.commands.setContent(html)
  const content = cleanHtml;

  // If no title found, try to extract from first bold/centered text
  if (!title) {
    const firstTextMatch = cleanHtml.match(/<p[^>]*text-align:\s*center[^>]*>.*?<(?:strong|b|span[^>]*font-weight:\s*700)[^>]*>([^<]+)/i);
    if (firstTextMatch) {
      title = decodeHtmlEntities(firstTextMatch[1].trim());
      if (title.length > 80) title = title.substring(0, 80) + '...';
    }
  }

  return { title: title || 'Imported Google Doc', content, cleanHtml };
}

/**
 * Resolve Google Docs CSS classes to inline styles.
 * Handles compound classes (e.g., class="c6 c29") and merges styles.
 */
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
        if (props) {
          Object.assign(mergedStyles, props);
        }
      }

      if (Object.keys(mergedStyles).length === 0) return match;

      // Parse any existing inline style
      const existingStyleMatch = (before + after).match(/style="([^"]*)"/);
      if (existingStyleMatch) {
        existingStyleMatch[1].split(';').forEach((decl: string) => {
          const [prop, ...valParts] = decl.split(':');
          if (prop && valParts.length) {
            mergedStyles[prop.trim()] = valParts.join(':').trim();
          }
        });
      }

      // Build the inline style string — replace double quotes in CSS values
      // with single quotes so they don't break the HTML style="..." attribute.
      const styleStr = Object.entries(mergedStyles)
        .map(([prop, val]) => `${prop}:${val.replace(/"/g, "'")}`)
        .join(';');

      // Remove old style attr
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

export { router as importRouter };
