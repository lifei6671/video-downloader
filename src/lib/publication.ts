const publicationTimeFormat = new Intl.DateTimeFormat('zh-CN', {
  dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23',
});
const publicationFactFormat = new Intl.DateTimeFormat('zh-CN', {
  dateStyle: 'long', timeStyle: 'medium', hourCycle: 'h23',
});

function publicationInstant(timestamp?: number | null) {
  const instant = typeof timestamp === 'number' && timestamp > 0 ? new Date(timestamp * 1000) : null;
  return instant && Number.isFinite(instant.getTime()) ? instant : null;
}

function publicationDate(date?: string | null) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const instant = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === date ? date : null;
}

export function publicationValue(timestamp?: number | null, date?: string | null, longDate = false) {
  const instant = publicationInstant(timestamp);
  const dateTime = instant?.toISOString() ?? publicationDate(date);
  if (!dateTime) return null;
  const [year, month, day] = dateTime.slice(0, 10).split('-').map(Number);
  return {dateTime, text: instant ? (longDate ? publicationFactFormat : publicationTimeFormat).format(instant)
    : longDate ? `${year}年${month}月${day}日` : dateTime};
}

export function publicationOrder(video?: {published_at?: number | null; published_date?: string | null} | null) {
  const instant = publicationInstant(video?.published_at);
  if (instant) return instant.getTime();
  const date = publicationDate(video?.published_date);
  return date ? Date.parse(`${date}T00:00:00`) : -Infinity;
}
