import DOMPurify from 'dompurify';
import { pushAppToast } from './toast';

export function sanitizeHtml(html: string, relaxed = false): string {
  if (!html) return '';
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['strong', 'em', 'code', 'br', 'p', 'span', 'sup', 'sub'],
    ALLOWED_ATTR: relaxed ? ['class'] : [],
    FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover'],
  });
}

/** A typed link as an absolute http(s) or mailto: URL, or null; a bare host gets https. */
export function toLinkUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    return ['http:', 'https:', 'mailto:'].includes(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
}

/**
 * Uploads are inlined as data: URLs and saved with the note in localStorage,
 * which every store on the origin shares (~5 MB). One phone photo used to fill
 * it, and from then on no note, draft or progress write on the device landed.
 */
export const MAX_EMBED_FILE_BYTES = 1024 * 1024;

export function readFileAsDataUrl(file: File): Promise<string> {
  if (file.size > MAX_EMBED_FILE_BYTES) {
    pushAppToast('That file is over 1 MB, too large to keep in a note. Link to it instead.', 'bad');
    return Promise.reject(new Error('File too large to embed'));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const fail = (error: Error) => {
      pushAppToast('That file could not be read. Try choosing it again.', 'bad');
      reject(error);
    };
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else fail(new Error('Could not read file'));
    };
    reader.onerror = () => fail(reader.error ?? new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}
