import { DateTime } from "luxon";
import type { NormalizedEvent, CalendarInfo, Attendee } from "../types.js";

// ── Date/time display ────────────────────────────────────────────────────────

function fmtTime(dt: DateTime): string {
  return dt.toFormat("HH:mm");
}

function fmtDate(dt: DateTime): string {
  return dt.toFormat("yyyy-MM-dd EEE");
}

function fmtTz(dt: DateTime): string {
  const zone = dt.zoneName ?? "UTC";
  return zone === "UTC" ? "UTC" : zone;
}

/** "[2026-04-02 Thu 09:00-10:00 America/New_York]" or "[2026-04-02 Thu all-day]" */
function fmtSpan(ev: NormalizedEvent): string {
  if (ev.allDay) {
    const startStr = fmtDate(ev.start);
    // multi-day all-day: end is exclusive in iCal, so subtract 1 day for display
    const endDisplay = ev.end.minus({ days: 1 });
    if (endDisplay.hasSame(ev.start, "day")) {
      return `[${startStr} all-day]`;
    }
    return `[${fmtDate(ev.start)}..${fmtDate(endDisplay)} all-day]`;
  }
  const tz = fmtTz(ev.start);
  if (ev.start.hasSame(ev.end, "day")) {
    return `[${fmtDate(ev.start)} ${fmtTime(ev.start)}-${fmtTime(ev.end)} ${tz}]`;
  }
  return `[${fmtDate(ev.start)} ${fmtTime(ev.start)} → ${fmtDate(ev.end)} ${fmtTime(ev.end)} ${tz}]`;
}

// ── RRULE summary ─────────────────────────────────────────────────────────────

function rruleSummary(rrule: string): string {
  const freq = rrule.match(/FREQ=([A-Z]+)/)?.[1];
  const until = rrule.match(/UNTIL=(\d{8})/)?.[1];
  const count = rrule.match(/COUNT=(\d+)/)?.[1];
  const interval = rrule.match(/INTERVAL=(\d+)/)?.[1];
  const byday = rrule.match(/BYDAY=([^;]+)/)?.[1];

  let label = freq ?? "RECURRENCE";
  if (interval && interval !== "1") label = `every-${interval}-${freq}`;
  if (byday) label += `:${byday}`;
  if (until) {
    const y = until.slice(0, 4), m = until.slice(4, 6), d = until.slice(6, 8);
    label += ` until ${y}-${m}-${d}`;
  } else if (count) {
    label += ` ×${count}`;
  }
  return label;
}

// ── Attendee display ──────────────────────────────────────────────────────────

function fmtAttendeeShort(a: Attendee): string {
  return `${a.email} (${a.status})`;
}

// ── Public formatters ─────────────────────────────────────────────────────────

/**
 * Compact one-liner for list views.
 * "[date/time] Summary | uid:xxx | optional-extras"
 */
export function formatEventLine(ev: NormalizedEvent, showCal = false): string {
  const parts: string[] = [];
  parts.push(`${fmtSpan(ev)} ${ev.summary}`);
  parts.push(`uid:${ev.uid}`);
  if (showCal) parts.push(`cal:${ev.calendarId}`);
  if (ev.location) parts.push(`loc:${ev.location}`);
  if (ev.attendees.length > 1) parts.push(`attendees:${ev.attendees.length}`);
  if (ev.rrule) parts.push(`recurring:${rruleSummary(ev.rrule)}`);
  if (ev.status !== "CONFIRMED") parts.push(`status:${ev.status}`);
  return parts.join(" | ");
}

/**
 * Verbose block for get_event — includes all fields.
 */
export function formatEventVerbose(ev: NormalizedEvent): string {
  const lines: string[] = [];
  const push = (k: string, v: string | undefined) => { if (v !== undefined && v !== "") lines.push(`${k}: ${v}`); };

  push("UID", ev.uid);
  push("SUMMARY", ev.summary);
  push("CALENDAR", ev.calendarId);

  if (ev.allDay) {
    const endDisplay = ev.end.minus({ days: 1 });
    if (endDisplay.hasSame(ev.start, "day")) {
      push("DATE", ev.start.toISODate() ?? undefined);
    } else {
      push("DATE", `${ev.start.toISODate()}..${endDisplay.toISODate()}`);
    }
    push("ALL-DAY", "true");
  } else {
    push("START", `${ev.start.toISO({ suppressMilliseconds: true })} ${fmtTz(ev.start)}`);
    push("END", `${ev.end.toISO({ suppressMilliseconds: true })} ${fmtTz(ev.end)}`);
    push("TIMEZONE", ev.timezone);
  }

  push("STATUS", ev.status !== "CONFIRMED" ? ev.status : undefined);
  push("LOCATION", ev.location);
  push("URL", ev.url);
  push("DESCRIPTION", ev.description);
  push("ORGANIZER", ev.organizer);

  if (ev.attendees.length > 0) {
    push("ATTENDEES", ev.attendees.map(fmtAttendeeShort).join(", "));
  }

  if (ev.rrule) push("RRULE", ev.rrule);
  if (ev.recurrenceId) push("RECURRENCE-ID", ev.recurrenceId.toISO({ suppressMilliseconds: true }) ?? undefined);

  if (ev.alarms.length > 0) {
    push(
      "ALARMS",
      ev.alarms.map((a) => `${a.trigger}min-before(${a.action})`).join(", ")
    );
  }

  push("ETAG", ev.etag);

  return lines.join("\n");
}

/**
 * One-liner per calendar for list_calendars.
 */
export function formatCalendarLine(cal: CalendarInfo): string {
  const access = cal.writable ? "writable" : "read-only";
  return `id:${cal.id} | ${cal.displayName} | ${cal.color} | ${access}`;
}
