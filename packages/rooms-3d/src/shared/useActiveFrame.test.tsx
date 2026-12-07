/** @vitest-environment happy-dom */
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const r3f = vi.hoisted(() => ({
  frame: null as null | ((state: unknown, delta: number) => void),
  invalidate: vi.fn(),
}));

vi.mock('@react-three/fiber', () => ({
  useFrame: (callback: (state: unknown, delta: number) => void) => {
    r3f.frame = callback;
  },
  useThree: (select: (state: { invalidate: () => void }) => unknown) =>
    select({ invalidate: r3f.invalidate }),
}));

import { RoomMotionContext, useActiveFrame } from './useActiveFrame';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  r3f.frame = null;
});

function Anchor({ onFrame }: { onFrame: (delta: number) => void }) {
  useActiveFrame(true, (_state, delta) => onFrame(delta));
  return null;
}

function mount(motion: boolean, onFrame: (delta: number) => void) {
  return render(
    <RoomMotionContext.Provider value={motion}>
      <Anchor onFrame={onFrame} />
    </RoomMotionContext.Provider>,
  );
}

it('keeps an on-demand canvas rendering while a moving anchor is on screen', () => {
  const onFrame = vi.fn();
  mount(true, onFrame);
  expect(r3f.invalidate).toHaveBeenCalledOnce();

  const state = { invalidate: vi.fn() };
  r3f.frame!(state, 0.016);
  expect(onFrame).toHaveBeenCalledWith(0.016);
  expect(state.invalidate).toHaveBeenCalledOnce();
});

it('holds the anchor still, asking for no frames, when motion is off', () => {
  const onFrame = vi.fn();
  mount(false, onFrame);
  expect(r3f.invalidate).not.toHaveBeenCalled();

  const state = { invalidate: vi.fn() };
  r3f.frame!(state, 0.016);
  expect(onFrame).not.toHaveBeenCalled();
  expect(state.invalidate).not.toHaveBeenCalled();
});
