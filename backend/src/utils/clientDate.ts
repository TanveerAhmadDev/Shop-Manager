// Read a date sent by the web or mobile app. Returns null when it is missing
// or unreadable, so the caller can fall back to the current time.
export function parseClientDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}
