import { DateTime } from "luxon";
import { config } from "../config.js";

/**
 * Parse an ISO 8601 date or datetime string into a luxon DateTime.
 * Returns an all-day flag alongside the result.
 */
export function parseInputDate(
  input: string,
  fallbackTz?: string
): { dt: DateTime; allDay: boolean } {
  const tz = fallbackTz ?? config.CALDAV_DEFAULT_TIMEZONE;

  // All-day: bare date "YYYY-MM-DD"
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const dt = DateTime.fromISO(input, { zone: tz });
    if (!dt.isValid) throw new Error(`invalid-input: Cannot parse date "${input}". Use ISO 8601 format, e.g. "2026-04-02".`);
    return { dt, allDay: true };
  }

  // datetime with explicit tz offset or Z
  const dt = DateTime.fromISO(input, { setZone: true });
  if (dt.isValid) return { dt, allDay: false };

  // datetime without tz — use fallback
  const dtLocal = DateTime.fromISO(input, { zone: tz });
  if (dtLocal.isValid) return { dt: dtLocal, allDay: false };

  throw new Error(
    `invalid-input: Cannot parse datetime "${input}". ` +
      'Use ISO 8601 format, e.g. "2026-04-02T09:00:00" or "2026-04-02T09:00:00+01:00".'
  );
}

/**
 * Convert a JS Date (possibly produced by node-ical) to a luxon DateTime.
 * node-ical can return dates that are "floating" (tz not specified) — in that
 * case we attach the fallback timezone.
 */
export function fromJSDate(date: Date, fallbackTz?: string): DateTime {
  const tz = fallbackTz ?? config.CALDAV_DEFAULT_TIMEZONE;
  // node-ical sometimes sets the date's timezone via a non-standard property
  const tzid = (date as unknown as { tz?: string }).tz;
  if (tzid) {
    try {
      const dt = DateTime.fromJSDate(date, { zone: tzid });
      if (dt.isValid) return dt;
    } catch {
      // fall through
    }
  }
  return DateTime.fromJSDate(date, { zone: tz });
}

/** Format a luxon DateTime as a compact ISO string, keeping tz info. */
export function toCompactISO(dt: DateTime): string {
  return dt.toISO({ suppressMilliseconds: true, includeOffset: true }) ?? dt.toISO() ?? "";
}

/** IANA timezone string → UTC offset label, e.g. "America/New_York" → "-05:00" */
export function tzLabel(dt: DateTime): string {
  // Show IANA name if non-UTC, else "UTC"
  const zone = dt.zoneName ?? "UTC";
  if (zone === "UTC" || zone === "utc") return "UTC";
  return zone;
}

/** Parse iCalendar DTSTART/DTEND string (e.g. "20260402T090000Z") to DateTime */
export function fromICalString(value: string, tzid?: string): { dt: DateTime; allDay: boolean } {
  // All-day: "20260402"
  if (/^\d{8}$/.test(value)) {
    const tz = tzid ?? config.CALDAV_DEFAULT_TIMEZONE;
    const dt = DateTime.fromFormat(value, "yyyyMMdd", { zone: tz });
    return { dt, allDay: true };
  }
  // UTC: "20260402T090000Z"
  if (value.endsWith("Z")) {
    const dt = DateTime.fromFormat(value.slice(0, -1), "yyyyMMdd'T'HHmmss", { zone: "UTC" });
    return { dt, allDay: false };
  }
  // With TZID param: "20260402T090000"
  const tz = tzid ?? config.CALDAV_DEFAULT_TIMEZONE;
  const dt = DateTime.fromFormat(value, "yyyyMMdd'T'HHmmss", { zone: tz });
  return { dt, allDay: false };
}
