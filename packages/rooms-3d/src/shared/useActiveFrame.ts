import { createContext, useContext, useEffect } from 'react';
import { useFrame, useThree, type RootState } from '@react-three/fiber';

/**
 * Whether room anchors may move: off while the scene is hidden or the viewer
 * asks for reduced motion. Read through context so flipping it re-renders the
 * anchors alone, never the thousands of meshes around them.
 */
export const RoomMotionContext = createContext(true);

/**
 * An anchor's animation frame. The room canvas renders on demand, so a moving
 * anchor asks for its next frame itself; a room with nothing moving stays idle.
 */
export function useActiveFrame(
  active: boolean,
  callback: (state: RootState, delta: number) => void,
): void {
  const motion = useContext(RoomMotionContext);
  const invalidate = useThree((state) => state.invalidate);
  const running = motion && active;
  useEffect(() => {
    if (running) invalidate();
  }, [running, invalidate]);
  useFrame((state, delta) => {
    if (!motion) return;
    callback(state, active ? delta : 0);
    if (active) state.invalidate();
  });
}
