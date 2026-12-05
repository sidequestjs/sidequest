const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const relativeFormatter = new Intl.RelativeTimeFormat("en-US", {
  numeric: "always",
});

const absoluteFormatter = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

/**
 * Formats a job timestamp as a relative time or an absolute date.
 *
 * @param date - The job timestamp to format.
 * @param now - The reference time used for relative formatting.
 * @returns A human-readable timestamp or "-" if unavailable.
 */
export function formatDate(date: Date | null | undefined, now: Date = new Date()): string {
  if (!date || !Number.isFinite(date.getTime())) {
    return "-";
  }

  const difference = date.getTime() - now.getTime();
  const elapsed = Math.abs(difference);
  const direction = difference < 0 ? -1 : 1;

  if (elapsed < MINUTE) {
    return difference > 0 ? "In less than a minute" : "Just now";
  }

  if (elapsed < HOUR) {
    return relativeFormatter.format(direction * Math.floor(elapsed / MINUTE), "minute");
  }

  if (elapsed < DAY) {
    return relativeFormatter.format(direction * Math.floor(elapsed / HOUR), "hour");
  }

  return absoluteFormatter.format(date);
}
