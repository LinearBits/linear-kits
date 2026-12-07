import { useLayoutEffect, type RefObject } from 'react';

/** Below this, code stops being readable and the column scrolls instead. */
export const PUZZLE_FIT_MIN = 0.36;

const FIT_PORTS = [
  '.assemble-block-board',
  '.assemble-order-list',
  '.assemble-blanks-skeleton',
  '.assemble-blanks-tray',
  '.reassemble-col .assembled',
  '.reassemble-col .tray',
] as const;

/**
 * Sets `--puzzle-fit` so the piece box zooms down until it fits the scrollport.
 * The largest scale that fits wins; the floor keeps a long solution readable
 * and lets that column scroll.
 */
export function fitPuzzlePorts(root: ParentNode) {
  const ports = FIT_PORTS.flatMap((sel) => [...root.querySelectorAll<HTMLElement>(sel)]);
  for (const el of ports) fitPort(el);
}

function overflows(el: HTMLElement) {
  // Width is not part of the fit. A zoomed piece reports a layout width wider
  // than the column even when it paints inside it.
  return el.scrollHeight > el.clientHeight + 1;
}

function fitPort(el: HTMLElement) {
  if (el.clientHeight < 8 || el.clientWidth < 8) {
    el.style.removeProperty('--puzzle-fit');
    return;
  }
  el.style.setProperty('--puzzle-fit', '1');
  if (!overflows(el)) {
    el.style.removeProperty('--puzzle-fit');
    return;
  }
  el.style.setProperty('--puzzle-fit', PUZZLE_FIT_MIN.toFixed(3));
  if (overflows(el)) return;
  let best = PUZZLE_FIT_MIN;
  let hi = 1;
  for (let i = 0; i < 7; i += 1) {
    const mid = (best + hi) / 2;
    el.style.setProperty('--puzzle-fit', mid.toFixed(3));
    if (overflows(el)) hi = mid;
    else best = mid;
  }
  el.style.setProperty('--puzzle-fit', best.toFixed(3));
}

/** Keep the open drill's pieces inside the pane as the column or the pieces change. */
export function usePuzzleFit(rootRef: RefObject<HTMLElement | null>, key: unknown) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let frame = 0;
    const run = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => fitPuzzlePorts(root));
    };
    fitPuzzlePorts(root);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(run);
    ro?.observe(root);
    const mo = new MutationObserver(run);
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(frame);
      ro?.disconnect();
      mo.disconnect();
    };
  }, [rootRef, key]);
}
