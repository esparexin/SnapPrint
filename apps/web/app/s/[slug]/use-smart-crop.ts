'use client';

import { useEffect, useRef, useState } from 'react';
import type { SmartPaperCrop } from '@snapprint/contracts';
import type { SmartCropResult, SmartCropSource } from './smart-crop.worker';

type Status = 'idle' | 'detecting' | SmartCropResult['kind'];

const MESSAGES: Record<Exclude<Status, 'idle'>, string> = {
  detecting: 'Finding document edges…',
  suggestion: 'Review the suggested crop, then apply it or adjust the handles.',
  'no-boundary': "Couldn't detect the document edges. Adjust the crop manually.",
  unavailable: 'Smart Crop is unavailable for this image. Adjust the crop manually.',
};

export function useSmartCrop(onSuggestion: (crop: SmartPaperCrop) => void) {
  const [status, setStatus] = useState<Status>('idle');
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => () => stopRef.current?.(), []);

  const cancel = () => {
    stopRef.current?.();
    setStatus('idle');
  };
  const detect = (source: SmartCropSource) => {
    if (stopRef.current) return;
    try {
      const worker = new Worker(new URL('./smart-crop.worker.ts', import.meta.url), {
        type: 'module',
      });
      const finish = (result: SmartCropResult) => {
        if (stopRef.current !== stop) return;
        stop();
        if (result.kind === 'suggestion') onSuggestion(result.crop);
        setStatus(result.kind);
      };
      const timeout = window.setTimeout(() => finish({ kind: 'unavailable' }), 8000);
      const stop = () => {
        window.clearTimeout(timeout);
        worker.terminate();
        stopRef.current = null;
      };
      stopRef.current = stop;
      worker.onmessage = ({ data }: MessageEvent<SmartCropResult>) => finish(data);
      worker.onerror = (event) => {
        event.preventDefault();
        finish({ kind: 'unavailable' });
      };
      worker.onmessageerror = () => finish({ kind: 'unavailable' });
      setStatus('detecting');
      worker.postMessage(source);
    } catch {
      stopRef.current?.();
      setStatus('unavailable');
    }
  };

  return {
    detect,
    cancel,
    detecting: status === 'detecting',
    message: status === 'idle' ? '' : MESSAGES[status],
  };
}
