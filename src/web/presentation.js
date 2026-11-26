const sizes = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 1 });
const dateTime = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short' });

export function formatSize(bytes) {
  if (bytes < 1024) return `${sizes.format(bytes)} B`;
  if (bytes < 1024 ** 2) return `${sizes.format(bytes / 1024)} KiB`;
  return `${sizes.format(bytes / 1024 ** 2)} MiB`;
}

export function formatDateTime(value) {
  return dateTime.format(new Date(value));
}
