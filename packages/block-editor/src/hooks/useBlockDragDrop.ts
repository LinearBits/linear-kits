// @ts-nocheck
import { useCallback } from 'react';
import type { DropResult } from '@hello-pangea/dnd';
import type { Block as BlockType } from '../types';

export function useBlockDragDrop(setBlocks: React.Dispatch<React.SetStateAction<BlockType[]>>) {
  const handleDragEnd = useCallback(
    (result: DropResult) => {
      if (!result.destination) return;
      setBlocks((prev) => {
        const items = Array.from(prev);
        const [reorderedItem] = items.splice(result.source.index, 1);
        items.splice(result.destination!.index, 0, reorderedItem);
        return items;
      });
    },
    [setBlocks],
  );

  return {
    handleDragEnd,
  };
}
