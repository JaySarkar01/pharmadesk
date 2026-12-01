export { cn } from "cn";

/** Returns today's date as YYYY-MM-DD in Asia/Kolkata (IST, UTC+5:30). */
export function todayIstIso(): string {
  const istMs = Date.now() + 330 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

/** Adds days to a YYYY-MM-DD date string without timezone drift. */
export function addDaysToIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
