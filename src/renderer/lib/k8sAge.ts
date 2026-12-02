/**
 * The AGE column of the Kubernetes view (SPEC-0085), close to kubectl's: `42s`, `66m` (minutes up
 * to two hours), `5h` (up to two days), `3d`. Missing or invalid times give ''.
 */
export function formatK8sAge(created: string, now: number = Date.now()): string {
  const at = created ? Date.parse(created) : NaN;
  if (Number.isNaN(at)) return '';
  const seconds = Math.floor(Math.max(0, now - at) / 1000);
  if (seconds < 120) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 120) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}
