/** Job dates and times are entered as wall-clock time in the business's time zone. */
export const BUSINESS_TZ = "America/New_York";

/** How far the zone's wall clock is ahead of UTC at that instant (negative for New York). */
function zoneOffsetMs(utcMs: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const wall = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return wall - Math.floor(utcMs / 1000) * 1000;
}

/** The instant of a job's date + time in the business time zone (daylight saving included). Time defaults to 09:00. */
export function zonedDateTimeToUtcMs(date: string, time?: string | null, tz: string = BUSINESS_TZ): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})(?::(\d{2}))?/.exec(time || "09:00:00");
  if (!d || !t) return null;
  const wall = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]), Number(t[3] ?? 0));
  if (Number.isNaN(wall)) return null;
  // Second pass settles the hours right around a daylight-saving switch.
  const first = wall - zoneOffsetMs(wall, tz);
  return wall - zoneOffsetMs(first, tz);
}

/** The calendar date (YYYY-MM-DD) in the business time zone at that instant. */
export function dateInZone(utcMs: number, tz: string = BUSINESS_TZ): string {
  return new Date(utcMs + zoneOffsetMs(utcMs, tz)).toISOString().slice(0, 10);
}
