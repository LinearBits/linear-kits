import { describe, expect, it } from 'vitest';
import { ContentState, EditorState, SelectionState } from 'draft-js';
import {
  continueChecklistOnReturn,
  selectionIsChecklist,
  toggleChecklist,
} from './checklistCommands';

function stateFor(text: string, caret?: number): EditorState {
  const state = EditorState.createWithContent(ContentState.createFromText(text));
  const key = state.getCurrentContent().getFirstBlock().getKey();
  const offset = caret ?? text.split('\n')[0]!.length;
  return EditorState.forceSelection(
    state,
    SelectionState.createEmpty(key).merge({ anchorOffset: offset, focusOffset: offset }),
  );
}

const text = (state: EditorState) => state.getCurrentContent().getPlainText('\n');

describe('checklist commands', () => {
  it('adds and strips the marker on the caret block', () => {
    const on = toggleChecklist(stateFor('buy milk'));
    expect(text(on)).toBe('- [ ] buy milk');
    expect(selectionIsChecklist(on)).toBe(true);
    expect(text(toggleChecklist(on))).toBe('buy milk');
  });

  it('continues a checklist on Enter and leaves it from an empty line', () => {
    const next = continueChecklistOnReturn(stateFor('- [x] done'));
    expect(next && text(next)).toBe('- [x] done\n- [ ] ');
    const left = continueChecklistOnReturn(stateFor('- [ ] '));
    expect(left && text(left)).toBe('');
    expect(continueChecklistOnReturn(stateFor('plain'))).toBeNull();
  });
});
