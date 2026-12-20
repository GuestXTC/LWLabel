// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act } from '@testing-library/react';
import type { LabelObject, Page } from '@lwlabel/core/types/Group';
import { editDelta, type EditDelta } from './historyCoalesce';
import { useLabelStore } from './labelStore';

const text = (id: string, x: number, y = 0, content = 'A'): LabelObject =>
  ({ id, type: 'text', x, y, rotation: 0, content, props: {} }) as unknown as LabelObject;

const page = (objects: LabelObject[]): Page[] => [{ objects }];
const snap = (objects: LabelObject[]) => ({ pages: page(objects) });

const keyOf = (a: Parameters<typeof editDelta>[0], b: Parameters<typeof editDelta>[1]): string | null => {
  const d: EditDelta = editDelta(a, b);
  return d.kind === 'single' ? d.key : null;
};

describe('editDelta', () => {
  it('names the object when one scalar changed', () => {
    expect(keyOf(snap([text('a', 0)]), snap([text('a', 12)]))).toBe('pages/0/a');
  });

  it('groups the frames of one drag, where x and y move together', () => {
    expect(keyOf(snap([text('a', 0, 0)]), snap([text('a', 5, 5)]))).toBe('pages/0/a');
  });

  it('reports nothing when the snapshot is unchanged', () => {
    const p = page([text('a', 0)]);
    expect(editDelta({ pages: p }, { pages: p })).toEqual({ kind: 'none' });
  });

  it('is complex when two objects moved', () => {
    expect(keyOf(snap([text('a', 0), text('b', 0)]), snap([text('a', 1), text('b', 1)]))).toBeNull();
  });

  it('is complex for an inserted or removed object', () => {
    expect(keyOf(snap([text('a', 0)]), snap([text('a', 0), text('b', 0)]))).toBeNull();
  });

  it('does not fold a replaced point list', () => {
    const path1 = { id: 'p', type: 'path', x: 0, y: 0, rotation: 0, props: { points: [0, 0, 10, 10] } } as unknown as LabelObject;
    const path2 = { id: 'p', type: 'path', x: 0, y: 0, rotation: 0, props: { points: [0, 0, 20, 10] } } as unknown as LabelObject;
    expect(keyOf(snap([path1]), snap([path2]))).toBeNull();
  });

  it('names the props record a typed number lives in', () => {
    const a = { id: 't', type: 'text', x: 0, y: 0, rotation: 0, content: 'A', props: { fontSize: 10 } } as unknown as LabelObject;
    const b = { id: 't', type: 'text', x: 0, y: 0, rotation: 0, content: 'A', props: { fontSize: 12 } } as unknown as LabelObject;
    expect(keyOf(snap([a]), snap([b]))).toBe('pages/0/t/props');
  });

  it('names a group child that moved', () => {
    const group = (childX: number): LabelObject =>
      ({ id: 'g', type: 'group', x: 0, y: 0, rotation: 0, props: {}, children: [text('c', childX)] }) as unknown as LabelObject;
    expect(keyOf(snap([group(0)]), snap([group(3)]))).toBe('pages/0/g/children/c');
  });

  it('names the label when only its geometry moved', () => {
    expect(editDelta({ pages: page([]), label: { widthMm: 50, heightMm: 30 } }, { pages: page([]), label: { widthMm: 60, heightMm: 30 } }))
      .toEqual({ kind: 'single', key: 'label' });
  });
});

describe('undo history coalescing', () => {
  beforeEach(() => {
    act(() => useLabelStore.setState({ pages: page([]) }));
    useLabelStore.temporal.getState().clear();
  });
  afterEach(() => {
    useLabelStore.temporal.getState().clear();
    act(() => useLabelStore.setState({ pages: page([]) }));
  });

  /** Put one object on the canvas without leaving that insertion in history. */
  const seed = (obj: LabelObject) => {
    act(() => useLabelStore.setState({ pages: page([obj]) }));
    useLabelStore.temporal.getState().clear();
  };

  it('folds a run of keystrokes on one field into a single step', () => {
    seed(text('k1', 0));
    act(() => useLabelStore.setState({ pages: page([text('k1', 1)]) }));
    act(() => useLabelStore.setState({ pages: page([text('k1', 12)]) }));
    act(() => useLabelStore.setState({ pages: page([text('k1', 123)]) }));
    expect(useLabelStore.temporal.getState().pastStates).toHaveLength(1);
    act(() => useLabelStore.temporal.getState().undo());
    expect(useLabelStore.getState().pages[0]?.objects[0]).toMatchObject({ x: 0 });
  });

  it('folds the frames of a drag', () => {
    seed(text('k4', 0, 0));
    for (const step of [2, 4, 6, 8]) {
      act(() => useLabelStore.setState({ pages: page([text('k4', step, step)]) }));
    }
    expect(useLabelStore.temporal.getState().pastStates).toHaveLength(1);
  });

  it('still records a step when a different object follows', () => {
    seed(text('k2', 0, 0));
    act(() => useLabelStore.setState({ pages: page([text('k2', 5, 0)]) }));
    act(() => useLabelStore.setState({ pages: page([text('k2', 5, 0), text('k9', 0)]) }));
    expect(useLabelStore.temporal.getState().pastStates).toHaveLength(2);
  });

  it('starts a fresh step after an undo', () => {
    seed(text('k3', 0));
    act(() => useLabelStore.setState({ pages: page([text('k3', 9)]) }));
    act(() => useLabelStore.temporal.getState().undo());
    act(() => useLabelStore.setState({ pages: page([text('k3', 4)]) }));
    expect(useLabelStore.temporal.getState().pastStates).toHaveLength(1);
  });

  it('does not spend a step on a set that only swapped references', () => {
    seed(text('k5', 0));
    act(() => useLabelStore.setState({ pages: page([text('k5', 0)]) }));
    expect(useLabelStore.temporal.getState().pastStates).toHaveLength(0);
  });
});
