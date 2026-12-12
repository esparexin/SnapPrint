export async function readCloudinaryDownload(
  fetchResponse: () => Promise<Response>,
  fallbackMime: string
) {
  const response = await fetchResponse();
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    return null;
  }
  return {
    data: new Uint8Array(await response.arrayBuffer()),
    mimeType: response.headers.get('content-type') || fallbackMime,
  };
}
