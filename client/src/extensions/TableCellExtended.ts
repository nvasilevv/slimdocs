import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';

/**
 * Extended TableCell with background color support
 * This is critical for Google Docs paste compatibility —
 * Google Docs tables use cell background colors extensively.
 */
export const TableCellExtended = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      backgroundColor: {
        default: null,
        parseHTML: (element) => {
          return (
            element.style.backgroundColor ||
            element.getAttribute('data-background-color') ||
            null
          );
        },
        renderHTML: (attributes) => {
          if (!attributes.backgroundColor) return {};
          return {
            style: `background-color: ${attributes.backgroundColor}`,
            'data-background-color': attributes.backgroundColor,
          };
        },
      },
      borderColor: {
        default: null,
        parseHTML: (element) => {
          return element.style.borderColor || null;
        },
        renderHTML: (attributes) => {
          if (!attributes.borderColor) return {};
          return {
            style: `border-color: ${attributes.borderColor}`,
          };
        },
      },
      borderWidth: {
        default: null,
        parseHTML: (element) => {
          // Parse from individual border properties or shorthand
          return (
            element.style.borderWidth ||
            element.style.borderTopWidth ||
            null
          );
        },
        renderHTML: (attributes) => {
          if (!attributes.borderWidth) return {};
          return {
            style: `border-width: ${attributes.borderWidth}`,
          };
        },
      },
    };
  },
});

/**
 * Extended TableHeader with background color support
 */
export const TableHeaderExtended = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      backgroundColor: {
        default: null,
        parseHTML: (element) => {
          return (
            element.style.backgroundColor ||
            element.getAttribute('data-background-color') ||
            null
          );
        },
        renderHTML: (attributes) => {
          if (!attributes.backgroundColor) return {};
          return {
            style: `background-color: ${attributes.backgroundColor}`,
            'data-background-color': attributes.backgroundColor,
          };
        },
      },
    };
  },
});
