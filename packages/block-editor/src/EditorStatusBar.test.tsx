/**
 * @vitest-environment happy-dom
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import EditorStatusBar from './EditorStatusBar';

describe('EditorStatusBar', () => {
  afterEach(cleanup);

  it('counts the characters a block shows, not its HTML escapes', () => {
    const { container } = render(
      <EditorStatusBar blocks={[{ id: 'p', type: 'paragraph', content: 'a &amp;&amp; b' }]} />,
    );
    expect(container.textContent).toContain('6 chars');
    expect(container.textContent).toContain('3 words');
  });

  it('shows no reading time for an empty note', () => {
    const { container } = render(
      <EditorStatusBar blocks={[{ id: 'p', type: 'paragraph', content: '' }]} />,
    );
    expect(container.textContent).toContain('0 min read');
  });
});
