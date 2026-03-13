import { Mark, mergeAttributes } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';

export interface CommentOptions {
  HTMLAttributes: Record<string, any>;
  onCommentClick?: (commentId: string) => void;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    comment: {
      setComment: (commentId: string) => ReturnType;
      unsetComment: () => ReturnType;
      removeCommentMark: (commentId: string) => ReturnType;
    };
  }
}

export const CommentMark = Mark.create<CommentOptions>({
  name: 'comment',

  addOptions() {
    return {
      HTMLAttributes: {},
      onCommentClick: undefined,
    };
  },

  addAttributes() {
    return {
      commentId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-comment-id'),
        renderHTML: (attributes) => ({
          'data-comment-id': attributes.commentId,
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-comment-id]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        class: 'comment-mark',
      }),
      0,
    ];
  },

  addCommands() {
    return {
      setComment:
        (commentId: string) =>
        ({ chain }) => {
          return chain()
            .setMark(this.name, { commentId })
            .run();
        },
      unsetComment:
        () =>
        ({ chain }) => {
          return chain().unsetMark(this.name).run();
        },
      removeCommentMark:
        (commentId: string) =>
        ({ tr, state, dispatch }) => {
          // Remove all marks with the given commentId
          const { doc } = state;
          let found = false;
          doc.descendants((node, pos) => {
            if (!node.isText) return;
            const marks = node.marks.filter(
              (m) => m.type.name === 'comment' && m.attrs.commentId === commentId
            );
            if (marks.length > 0) {
              found = true;
              marks.forEach((mark) => {
                tr.removeMark(pos, pos + node.nodeSize, mark);
              });
            }
          });
          if (found && dispatch) dispatch(tr);
          return found;
        },
    };
  },

  addProseMirrorPlugins() {
    const extension = this;
    return [
      new Plugin({
        key: new PluginKey('commentClick'),
        props: {
          handleClick(view, pos) {
            const { state } = view;
            const $pos = state.doc.resolve(pos);
            const marks = $pos.marks();
            const commentMark = marks.find((m) => m.type.name === 'comment');

            if (commentMark && extension.options.onCommentClick) {
              extension.options.onCommentClick(commentMark.attrs.commentId);
              return true;
            }
            return false;
          },
        },
      }),
    ];
  },
});
