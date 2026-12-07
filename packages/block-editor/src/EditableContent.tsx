import React, { useRef, useLayoutEffect, useEffect } from 'react';
import DOMPurify from 'dompurify';
import { INLINE_TAGS } from './inlineTags';

interface EditableContentProps {
  id: string;
  className: string;
  content: string;
  placeholder: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
  onInput?: React.FormEventHandler<HTMLDivElement>;
  onFocus?: React.FocusEventHandler<HTMLDivElement>;
  onBlur?: React.FocusEventHandler<HTMLDivElement>;
  dir?: string;
  tagName?: 'div' | 'code';
}

/**
 * Only `href` survives: a peer writes this HTML straight into a shared board, and a
 * kept `class` or `data-*` hook (`fixed inset-0 z-50`, `[data-slash-menu]`) drew over the app.
 */
export const INLINE_PURIFY = {
  ALLOWED_TAGS: [...INLINE_TAGS],
  ALLOWED_ATTR: ['href'],
  ALLOW_DATA_ATTR: false,
};

/** A block's markup cut down to what it keeps and draws. */
export function sanitizeInlineHtml(html: string): string {
  return DOMPurify.sanitize(html, INLINE_PURIFY);
}

/** Characters of text before the caret in `root`, or null when the caret is elsewhere. */
function caretTextOffset(root: HTMLElement): number | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const caret = selection.getRangeAt(0);
  if (!root.contains(caret.endContainer)) return null;
  const before = document.createRange();
  before.selectNodeContents(root);
  before.setEnd(caret.endContainer, caret.endOffset);
  return before.toString().length;
}

export function placeCaretAtTextOffset(root: HTMLElement, offset: number): void {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let remaining = offset;
  let node = walker.nextNode();
  while (node) {
    const length = node.textContent?.length ?? 0;
    if (remaining <= length) {
      range.setStart(node, remaining);
      break;
    }
    remaining -= length;
    node = walker.nextNode();
  }
  if (!node) range.selectNodeContents(root);
  range.collapse(!!node);
  selection.removeAllRanges();
  selection.addRange(range);
}

export const EditableContent = ({
  id,
  className,
  content,
  placeholder,
  onKeyDown,
  onInput,
  onFocus,
  onBlur,
  dir = 'auto',
  tagName = 'div',
}: EditableContentProps) => {
  const ref = useRef<HTMLDivElement>(null);
  // Track mounted state to guard against updating unmounted elements
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useLayoutEffect(() => {
    if (!mountedRef.current) return;
    if (ref.current) {
      const sanitized = sanitizeInlineHtml(content || '');
      if (ref.current.innerHTML !== sanitized) {
        // Markup the block can't keep (a pasted <font> or <img>) is dropped by
        // rewriting the block; put the caret back where it was in the text
        // instead of leaving it at the start.
        const caret = caretTextOffset(ref.current);
        ref.current.innerHTML = sanitized;
        if (caret !== null) placeCaretAtTextOffset(ref.current, caret);
      }
    }
  }, [content]);

  // Use 'div' element for most blocks, 'code' for code blocks.
  // We keep the ref typed to HTMLDivElement as a common base; the cast is
  // necessary because React doesn't expose a polymorphic ref type here.
  const Tag = tagName as 'div';

  return (
    <Tag
      ref={ref as React.RefObject<HTMLDivElement | null>}
      id={id}
      className={className}
      contentEditable={true}
      suppressContentEditableWarning={true}
      // Accessibility: screen readers require role + aria-multiline on
      // contentEditable elements that aren't a native <input> or <textarea>.
      role="textbox"
      aria-multiline="true"
      onKeyDown={onKeyDown}
      onInput={onInput}
      onFocus={onFocus}
      onBlur={onBlur}
      data-placeholder={placeholder}
      dir={dir}
    />
  );
};
