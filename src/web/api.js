export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function requestJson(path, options = {}, timeout = 12_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(path, { ...options, signal: controller.signal });
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new ApiError(response.status, data?.error ?? `サーバー応答エラー（${response.status}）`);
    }
    if (data === null) throw new ApiError(502, 'サーバーの応答を読み取れませんでした');
    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(0, 'サーバーに接続できませんでした');
  } finally {
    clearTimeout(timer);
  }
}

export function configureDownload(form, file) {
  form.method = 'post';
  form.action = `/api/files/${file.session}/download`;
  form.querySelector('button').setAttribute('aria-label', `${file.name} をダウンロード`);
}
