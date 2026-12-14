export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;

/** A duration in its largest unit, rounded, such as `14m`, `2h`, `3d` or `2w`. */
export function shortDuration(ms: number): string {
  const abs = Math.abs(ms);
  if (abs >= WEEK_MS) {
    return `${Math.round(abs / WEEK_MS)}w`;
  }
  if (abs >= DAY_MS) {
    return `${Math.round(abs / DAY_MS)}d`;
  }
  if (abs >= HOUR_MS) {
    return `${Math.round(abs / HOUR_MS)}h`;
  }
  return `${Math.max(1, Math.round(abs / MINUTE_MS))}m`;
}

/** How long ago an ISO time was, such as `2h ago`, or `just now` within the last minute. */
export function timeAgo(iso: string, now: number): string {
  const elapsed = now - Date.parse(iso);
  return elapsed < MINUTE_MS ? 'just now' : `${shortDuration(elapsed)} ago`;
}

/** How long until an ISO time, such as `in 2d`, or `now` once it is under a minute away. */
export function timeUntil(iso: string, now: number): string {
  const remaining = Date.parse(iso) - now;
  return remaining < MINUTE_MS ? 'now' : `in ${shortDuration(remaining)}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** An ISO time as the value of an `<input type="datetime-local">`, in local time. */
export function toDateTimeLocal(iso: string): string {
  const date = new Date(iso);
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** The value of an `<input type="datetime-local">` as an ISO time, or null when it is not one. */
export function fromDateTimeLocal(value: string): string | null {
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

/** An ISO time as a short local date and time, such as `Dec 12, 09:00`. */
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
}
