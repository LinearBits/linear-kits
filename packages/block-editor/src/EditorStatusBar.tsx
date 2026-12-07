// @ts-nocheck
import React, { useMemo } from 'react';
import { FileText, Hash, AlignLeft, Clock } from 'lucide-react';
import type { Block } from './types';
import { stripHtml } from './serialize';

interface EditorStatusBarProps {
  blocks?: Block[];
  isDark?: boolean;
}

export default function EditorStatusBar({ blocks = [], isDark }: EditorStatusBarProps) {
  const stats = useMemo(() => {
    const textContent = blocks
      .map((b) => (typeof b.content === 'string' ? stripHtml(b.content) : ''))
      .join(' ')
      .trim();
    const words = textContent ? textContent.split(/\s+/).length : 0;
    const chars = textContent.length;
    const readTime = words ? Math.max(1, Math.ceil(words / 200)) : 0;
    return { words, chars, blocks: blocks.length, readTime };
  }, [blocks]);

  const items = [
    { icon: FileText, label: `${stats.blocks} blocks` },
    { icon: AlignLeft, label: `${stats.words} words` },
    { icon: Hash, label: `${stats.chars} chars` },
    { icon: Clock, label: `${stats.readTime} min read` },
  ];

  return (
    <div
      className={`block-editor-status-bar flex items-center gap-4 px-6 py-1.5 border-t select-none ${
        isDark ? 'border-slate-800/60 bg-slate-900/40' : 'border-slate-100 bg-slate-50/50'
      }`}
    >
      {items.map(({ icon: Icon, label }) => (
        <div
          key={label}
          className={`flex items-center gap-1.5 text-[10px] font-medium ${
            isDark ? 'text-slate-500' : 'text-slate-400'
          }`}
        >
          <Icon className="w-3 h-3" />
          {label}
        </div>
      ))}
    </div>
  );
}
