import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';

/**
 * Google Docs Paste Handler
 *
 * When you copy from Google Docs in a browser, the clipboard HTML looks like:
 *   <meta charset='utf-8'>
 *   <b id="docs-internal-guid-xxxxx" style="font-weight:normal;...">
 *     <span style="font-size:11pt;font-family:Arial;color:#000000;font-weight:700;...">text</span>
 *     <p dir="ltr" style="line-height:1.15;text-align:center;...">...</p>
 *   </b>
 *
 * When pasting from the exported HTML (File > Download as HTML), it uses CSS classes:
 *   <span class="c16">text</span> where .c16 { color:#000; font-weight:700; ... }
 *
 * This extension handles both formats by:
 * 1. Stripping the wrapper <b style="font-weight:normal"> (Google's quirk)
 * 2. Converting Google's font-weight:700 spans to <strong> tags
 * 3. Converting font-style:italic spans to <em> tags
 * 4. Inlining CSS class-based styles from export HTML
 * 5. Preserving table cell backgrounds, text colors, font sizes
 * 6. Cleaning up empty paragraphs
 */
export const GoogleDocsPaste = Extension.create({
  name: 'googleDocsPaste',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('googleDocsPaste'),
        props: {
          transformPastedHTML(html: string): string {
            const isGoogleDocs =
              html.includes('docs-internal-guid') ||
              html.includes('google-sheets-html-origin') ||
              html.includes('id="docs-internal-guid') ||
              html.includes('data-sheets-') ||
              html.includes('doc-content');

            if (!isGoogleDocs) {
              return html;
            }

            let processed = html;

            // Step 1: If this is export HTML with <style> classes, inline them
            const styleMatch = processed.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
            if (styleMatch) {
              const cssText = styleMatch[1];
              const classStyles = parseCssClasses(cssText);

              // For elements that have both class and existing style, merge them
              processed = processed.replace(
                /<([a-z]+)([^>]*?)class="([^"]*)"([^>]*?)>/gi,
                (match, tag, before, classes, after) => {
                  const classList = classes.split(/\s+/).filter(Boolean);
                  const inlinedStyles: string[] = [];

                  for (const cls of classList) {
                    const style = classStyles[`.${cls}`];
                    if (style) {
                      inlinedStyles.push(style);
                    }
                  }

                  if (inlinedStyles.length === 0) return match;

                  // Check if there's already a style attribute
                  const existingStyleMatch = (before + after).match(/style="([^"]*)"/);
                  const existingStyle = existingStyleMatch ? existingStyleMatch[1] : '';
                  const combinedStyle = [existingStyle, ...inlinedStyles]
                    .filter(Boolean)
                    .join(';')
                    .replace(/;;+/g, ';');

                  // Remove old style attr if present
                  const cleanBefore = before.replace(/\s*style="[^"]*"/, '');
                  const cleanAfter = after.replace(/\s*style="[^"]*"/, '');

                  return `<${tag}${cleanBefore} style="${combinedStyle}"${cleanAfter}>`;
                }
              );
            }

            // Step 2: Remove the wrapper <b> with font-weight:normal
            // Google Docs clipboard wraps everything in:
            // <b id="docs-internal-guid-..." style="font-weight:normal;...">...</b>
            processed = processed.replace(
              /<b\s[^>]*id="docs-internal-guid[^"]*"[^>]*>([\s\S]*?)<\/b>/gi,
              '$1'
            );
            // Also catch without id but with font-weight:normal as outer wrapper
            processed = processed.replace(
              /^(\s*(?:<meta[^>]*>\s*)*)<b[^>]*style="[^"]*font-weight:\s*normal[^"]*"[^>]*>([\s\S]*)<\/b>\s*$/i,
              '$1$2'
            );

            // Step 3: Convert Google's inline-style formatting to semantic HTML
            // Google Docs uses <span style="font-weight:700"> instead of <b> or <strong>
            processed = processed.replace(
              /<span([^>]*?)style="([^"]*?font-weight:\s*700[^"]*?)"([^>]*?)>([\s\S]*?)<\/span>/gi,
              (_match, before, style, after, content) => {
                // Remove font-weight from style, wrap content in <strong>
                const cleanStyle = style
                  .replace(/font-weight:\s*700\s*;?/g, '')
                  .replace(/;\s*$/, '')
                  .trim();
                const styleAttr = cleanStyle ? ` style="${cleanStyle}"` : '';
                const spanAttrs = `${before}${styleAttr}${after}`.trim();
                const hasOtherStyles = cleanStyle.length > 0;

                if (hasOtherStyles) {
                  return `<strong><span ${spanAttrs}>${content}</span></strong>`;
                }
                return `<strong>${content}</strong>`;
              }
            );

            // Convert font-style:italic
            processed = processed.replace(
              /<span([^>]*?)style="([^"]*?font-style:\s*italic[^"]*?)"([^>]*?)>([\s\S]*?)<\/span>/gi,
              (_match, before, style, after, content) => {
                const cleanStyle = style
                  .replace(/font-style:\s*italic\s*;?/g, '')
                  .replace(/;\s*$/, '')
                  .trim();
                const styleAttr = cleanStyle ? ` style="${cleanStyle}"` : '';
                const hasOtherStyles = cleanStyle.length > 0;

                if (hasOtherStyles) {
                  return `<em><span${before}${styleAttr}${after}>${content}</span></em>`;
                }
                return `<em>${content}</em>`;
              }
            );

            // Step 4: Convert text-decoration:underline and line-through
            processed = processed.replace(
              /<span([^>]*?)style="([^"]*?text-decoration:\s*underline[^"]*?)"([^>]*?)>([\s\S]*?)<\/span>/gi,
              (_match, before, style, after, content) => {
                const cleanStyle = style
                  .replace(/text-decoration:\s*underline\s*;?/g, '')
                  .replace(/;\s*$/, '')
                  .trim();
                const styleAttr = cleanStyle ? ` style="${cleanStyle}"` : '';
                const hasOtherStyles = cleanStyle.length > 0;

                if (hasOtherStyles) {
                  return `<u><span${before}${styleAttr}${after}>${content}</span></u>`;
                }
                return `<u>${content}</u>`;
              }
            );

            processed = processed.replace(
              /<span([^>]*?)style="([^"]*?text-decoration:\s*line-through[^"]*?)"([^>]*?)>([\s\S]*?)<\/span>/gi,
              (_match, before, style, after, content) => {
                const cleanStyle = style
                  .replace(/text-decoration:\s*line-through\s*;?/g, '')
                  .replace(/;\s*$/, '')
                  .trim();
                const styleAttr = cleanStyle ? ` style="${cleanStyle}"` : '';
                const hasOtherStyles = cleanStyle.length > 0;

                if (hasOtherStyles) {
                  return `<s><span${before}${styleAttr}${after}>${content}</span></s>`;
                }
                return `<s>${content}</s>`;
              }
            );

            // Step 5: Convert Google Docs <ul>/<ol> lists to <p> with bullet chars.
            // Google uses ::before pseudo-elements for bullets which don't survive.
            processed = processed.replace(
              /<ul\b[^>]*>([\s\S]*?)<\/ul>/gi,
              (_m2: string, inner: string) => {
                return inner.replace(
                  /<li\b[^>]*>([\s\S]*?)<\/li>/gi,
                  (_liM: string, liContent: string) => {
                    let content = liContent.trim();
                    if (content.match(/^<p\b[^>]*>/i) && content.match(/<\/p>$/i)) {
                      content = content.replace(/^<p\b[^>]*>/i, '').replace(/<\/p>$/i, '');
                    }
                    return `<p>\u2022 ${content}</p>`;
                  }
                );
              }
            );

            // Step 6: Clean up empty paragraphs
            processed = processed.replace(
              /<p[^>]*><span[^>]*>\s*<\/span><\/p>/g,
              '<p><br></p>'
            );

            // Step 7: Fix Google Docs' <br> with classes
            processed = processed.replace(/<br\s+class="[^"]*"\s*\/?>/g, '<br>');

            // Step 8: Remove Google's tracking params from links
            processed = processed.replace(
              /href="https:\/\/www\.google\.com\/url\?q=([^&"]+)[^"]*"/g,
              (_match, url) => {
                return `href="${decodeURIComponent(url)}"`;
              }
            );

            return processed;
          },
        },
      }),
    ];
  },
});

/**
 * Parse CSS class definitions from a <style> block.
 * Returns a map of ".className" -> "property: value; property: value"
 */
function parseCssClasses(css: string): Record<string, string> {
  const classStyles: Record<string, string> = {};
  const regex = /(\.[a-zA-Z_][\w-]*)\s*\{([^}]*)\}/g;
  let match;

  while ((match = regex.exec(css)) !== null) {
    classStyles[match[1]] = match[2].trim();
  }

  return classStyles;
}
