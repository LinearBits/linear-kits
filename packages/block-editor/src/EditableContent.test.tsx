/** @vitest-environment happy-dom */
import { cleanup, render } from '@testing-library/react';
import DOMPurify from 'dompurify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditableContent } from './EditableContent';

afterEach(cleanup);

describe('EditableContent', () => {
  // happy-dom's parser does not let DOMPurify strip attributes the way a browser
  // does, so this pins the allowlist the browser applies.
  it('keeps only href on peer-written markup, so no class or data-* hook can draw an overlay', () => {
    const sanitize = vi.spyOn(DOMPurify, 'sanitize');
    const content =
      '<a href="https://example.com/login" class="fixed inset-0 z-50" target="_blank" ' +
      'data-slash-menu="">Session expired, sign in</a>';
    render(<EditableContent id="b1" className="" placeholder="" content={content} />);

    expect(sanitize).toHaveBeenCalledWith(content, expect.any(Object));
    const config = sanitize.mock.calls[0]![1]!;
    expect(config.ALLOWED_ATTR).toEqual(['href']);
    expect(config.ALLOW_DATA_ATTR).toBe(false);
  });
});
