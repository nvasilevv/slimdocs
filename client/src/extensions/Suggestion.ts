import { Mark, mergeAttributes } from '@tiptap/core';

export const SuggestionAdd = Mark.create({
  name: 'suggestionAdd',

  addAttributes() {
    return {
      authorId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-author-id'),
        renderHTML: (attributes) => ({ 'data-author-id': attributes.authorId }),
      },
      createdAt: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-created-at'),
        renderHTML: (attributes) => ({ 'data-created-at': attributes.createdAt }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span.suggestion-add' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { class: 'suggestion-add' }),
      0,
    ];
  },
});

export const SuggestionDelete = Mark.create({
  name: 'suggestionDelete',

  addAttributes() {
    return {
      authorId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-author-id'),
        renderHTML: (attributes) => ({ 'data-author-id': attributes.authorId }),
      },
      createdAt: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-created-at'),
        renderHTML: (attributes) => ({ 'data-created-at': attributes.createdAt }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span.suggestion-delete' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { class: 'suggestion-delete' }),
      0,
    ];
  },
});
