import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SmartPaperCrop } from '@snapprint/contracts';
import type { SmartCropResult } from '../app/s/[slug]/smart-crop.worker';

const hooks = vi.hoisted(() => ({ values: [] as unknown[], index: 0 }));
vi.mock('react', async (load) => {
  const react = await load<typeof React>();
  function slot(initial: unknown) {
    const index = hooks.index++;
    if (!(index in hooks.values)) {
      hooks.values[index] = typeof initial === 'function' ? initial() : initial;
    }
    return index;
  }
  return {
    ...react,
    useState(initial: unknown) {
      const index = slot(initial);
      return [
        hooks.values[index],
        (next: unknown) => {
          hooks.values[index] = next;
        },
      ];
    },
    useRef(initial: unknown) {
      return hooks.values[slot({ current: initial })];
    },
    useEffect() {},
  };
});

import { SmartPaperCropOverlay } from '../app/s/[slug]/smart-paper-crop-overlay';

class TestWorker {
  static instances: TestWorker[] = [];
  postMessage = vi.fn();
  terminate = vi.fn();
  onmessage?: (event: { data: SmartCropResult }) => void;

  constructor() {
    TestWorker.instances.push(this);
  }

  respond(data: SmartCropResult) {
    this.onmessage?.({ data });
  }
}

const saved: SmartPaperCrop = { xRatio: 0.18, yRatio: 0.16, widthRatio: 0.55, heightRatio: 0.7 };
const suggestion: SmartPaperCrop = {
  xRatio: 0.2,
  yRatio: 0.15,
  widthRatio: 0.6,
  heightRatio: 0.65,
};

type NodeProps = {
  children?: React.ReactNode;
  'aria-label'?: string;
  style?: React.CSSProperties;
  onClick?: () => void;
  onLoad?: (e: { currentTarget: { naturalWidth: number; naturalHeight: number } }) => void;
  onKeyDown?: (e: { key: string; shiftKey: boolean; preventDefault: () => void }) => void;
};

function find(element: React.ReactNode, match: (el: React.ReactElement<NodeProps>) => boolean) {
  const visit = (tree: React.ReactNode): React.ReactElement<NodeProps> | undefined => {
    for (const child of React.Children.toArray(tree)) {
      if (!React.isValidElement<NodeProps>(child)) continue;
      if (match(child)) return child;
      const matchBelow = visit(child.props.children);
      if (matchBelow) return matchBelow;
    }
    return undefined;
  };
  const node = visit(element);
  if (!node) throw new Error('Missing crop editor control');
  return node.props;
}

function mountCrop() {
  const onApply = vi.fn();
  const onCancel = vi.fn();
  const render = () => {
    hooks.index = 0;
    return SmartPaperCropOverlay({
      filename: 'photo.jpg',
      previewUrl: 'blob:fixture',
      fallbackAspectRatio: 1,
      initialCrop: saved,
      onApply,
      onCancel,
    });
  };
  find(render(), (el) => el.type === 'img').onLoad!({
    currentTarget: { naturalWidth: 128, naturalHeight: 192 },
  });
  return {
    onApply,
    onCancel,
    click(label: string) {
      find(render(), (el) => el.props.children === label).onClick!();
    },
    correct() {
      find(render(), (el) => el.props['aria-label'] === 'Top-left crop handle').onKeyDown!({
        key: 'ArrowRight',
        shiftKey: true,
        preventDefault: vi.fn(),
      });
    },
    selection() {
      return find(render(), (el) => el.props['aria-label'] === 'Crop selection area').style;
    },
  };
}

describe('Smart Crop editor interactions', () => {
  beforeEach(() => {
    hooks.values = [];
    TestWorker.instances = [];
    vi.stubGlobal('Worker', TestWorker);
    vi.stubGlobal('window', { setTimeout, clearTimeout });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('starts lazily and applies a suggestion only after manual correction and confirmation', () => {
    const crop = mountCrop();
    expect(TestWorker.instances).toHaveLength(0);
    crop.click('Smart Crop');
    const worker = TestWorker.instances[0]!;
    expect(worker.postMessage).toHaveBeenCalledWith({
      previewUrl: 'blob:fixture',
      width: 128,
      height: 192,
    });
    worker.respond({ kind: 'suggestion', crop: suggestion });
    expect(crop.selection()?.left).toBe('20%');
    expect(crop.onApply).not.toHaveBeenCalled();
    crop.correct();
    crop.click('Apply Crop');
    expect(crop.onApply).toHaveBeenCalledWith(
      {
        ...suggestion,
        xRatio: 0.25,
        widthRatio: 0.55,
      },
      128 / 192
    );
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('ignores a late worker response after Reset and discards a suggestion on Cancel', () => {
    const crop = mountCrop();
    crop.click('Smart Crop');
    const first = TestWorker.instances[0]!;
    crop.click('Reset Crop');
    first.respond({ kind: 'suggestion', crop: suggestion });
    expect(crop.selection()?.width).toBe('100%');

    crop.click('Smart Crop');
    TestWorker.instances[1]!.respond({ kind: 'suggestion', crop: suggestion });
    expect(crop.selection()?.width).toBe('60%');
    crop.click('Cancel');
    expect(crop.onCancel).toHaveBeenCalledOnce();
    expect(crop.onApply).not.toHaveBeenCalled();
    hooks.values = [];
    expect(mountCrop().selection()?.left).toBe('18%');
  });

  it('preserves an explicit sub-percent trim and clears it only when reset to the full image', () => {
    const crop = mountCrop();
    const trim = { xRatio: 0.002, yRatio: 0.001, widthRatio: 0.996, heightRatio: 0.999 };
    crop.click('Smart Crop');
    TestWorker.instances[0]!.respond({ kind: 'suggestion', crop: trim });
    crop.click('Apply Crop');
    expect(crop.onApply).toHaveBeenLastCalledWith(trim, 128 / 192);
    crop.click('Reset Crop');
    crop.click('Apply Crop');
    expect(crop.onApply).toHaveBeenLastCalledWith(undefined, 128 / 192);
  });

  it('terminates detection at the timeout and ignores a late suggestion', () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    const crop = mountCrop();
    crop.click('Smart Crop');
    const worker = TestWorker.instances[0]!;
    vi.advanceTimersByTime(8000);
    expect(worker.terminate).toHaveBeenCalledOnce();
    worker.respond({ kind: 'suggestion', crop: suggestion });
    expect(crop.selection()?.left).toBe('18%');
    expect(crop.onApply).not.toHaveBeenCalled();
  });

  it('keeps the existing crop after failed detection or missing Worker support', () => {
    const crop = mountCrop();
    crop.click('Smart Crop');
    TestWorker.instances[0]!.respond({ kind: 'no-boundary' });
    expect(crop.selection()?.left).toBe('18%');

    vi.stubGlobal('Worker', undefined);
    crop.click('Smart Crop');
    expect(crop.selection()?.left).toBe('18%');
    crop.click('Apply Crop');
    expect(crop.onApply).toHaveBeenCalledWith(saved, 128 / 192);
  });
});
