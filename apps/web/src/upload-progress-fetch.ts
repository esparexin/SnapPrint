type TransferProgress = (percent: number) => void;

export function uploadProgressFetch(onProgress: TransferProgress): typeof fetch {
  return (input, init) =>
    new Promise<Response>((resolve, reject) => {
      const signal = init?.signal;
      if (signal?.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      const xhr = new XMLHttpRequest();
      const abort = () => xhr.abort();
      xhr.open(init?.method ?? 'POST', String(input));
      new Headers(init?.headers).forEach((value, name) => xhr.setRequestHeader(name, value));
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable)
          onProgress(Math.min(99, Math.floor((event.loaded / event.total) * 100)));
      });
      xhr.upload.addEventListener('load', () => onProgress(100));
      xhr.addEventListener('loadend', () => signal?.removeEventListener('abort', abort));
      xhr.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      xhr.addEventListener('error', () => reject(new TypeError('Network request failed')));
      xhr.addEventListener('load', () => {
        const status = xhr.status;
        if (status === 0) {
          reject(new TypeError('Network request failed'));
          return;
        }
        resolve(
          new Response(
            status === 204 || status === 205 || status === 304 ? null : xhr.responseText,
            { status, statusText: xhr.statusText }
          )
        );
      });
      signal?.addEventListener('abort', abort, { once: true });
      xhr.send(init?.body as XMLHttpRequestBodyInit);
    });
}
