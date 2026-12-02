/**
 * How the Docker view words when an image was built (SPEC-0084): "built 5 min ago", "built 3 h ago",
 * "built 2 d ago". Missing or invalid dates give ''; a date slightly in the future (clock skew)
 * reads as just built.
 */
export function formatImageAge(created: string | undefined, now: number = Date.now()): string {
  const at = created ? Date.parse(created) : NaN;
  if (Number.isNaN(at)) return '';
  const minutes = Math.floor(Math.max(0, now - at) / 60_000);
  if (minutes < 60) return `built ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `built ${hours} h ago`;
  return `built ${Math.floor(hours / 24)} d ago`;
}

/** `2026-11-29T15:54:40.66Z` → `2026-11-29 15:54 UTC`; '' when the date is invalid. */
export function formatUtc(iso: string | undefined): string {
  const at = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(at)) return '';
  return `${new Date(at).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}
