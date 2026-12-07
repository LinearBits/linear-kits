// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as toastBridge from './toast';
import { readFileAsDataUrl } from './local';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('readFileAsDataUrl', () => {
  it('reads a small file as a data URL', async () => {
    const url = await readFileAsDataUrl(new File(['hi'], 'a.txt', { type: 'text/plain' }));
    expect(url).toMatch(/^data:text\/plain;base64,/);
  });

  it('tells the learner when the browser cannot read the file', async () => {
    const toast = vi.spyOn(toastBridge, 'pushAppToast').mockImplementation(() => {});
    class FailingReader {
      error = new DOMException('denied', 'NotReadableError');
      result: string | null = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL() {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal('FileReader', FailingReader);

    await expect(readFileAsDataUrl(new File(['x'], 'a.png'))).rejects.toThrow('denied');
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('could not be read'), 'bad');
  });
});
