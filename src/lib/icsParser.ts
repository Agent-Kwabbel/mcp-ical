import ical from "node-ical";
import { DateTime } from "luxon";
import type { NormalizedEvent, Attendee, Alarm } from "../types.js";
import { fromJSDate } from "./dateUtils.js";
import { config } from "../config.js";

type ICalEvent = ical.VEvent;
type ICalComponent = ical.CalendarComponent;

// ── Attendee parsing ──────────────────────────────────────────────────────────

function parsePartStat(s: string): Attendee["status"] {
  switch (s?.toUpperCase()) {
    case "ACCEPTED": return "accepted";
    case "DECLINED": return "declined";
    case "TENTATIVE": return "tentative";
    case "NEEDS-ACTION": return "needs-action";
    default: return "unknown";
  }
}

function parseAttendees(ev: ICalEvent): Attendee[] {
  const raw = ev.attendee;
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : [raw];
  return list.map((a) => {
    const val = typeof a === "string" ? a : (a as { val?: string }).val ?? "";
    const email = val.replace(/^mailto:/i, "").trim();
    const params = typeof a === "object" ? (a as unknown as Record<string, unknown>) : {};
    const cn = (params["CN"] as string | undefined) ?? undefined;
    const partStat = (params["PARTSTAT"] as string | undefined) ?? "";
    return { email, name: cn, status: parsePartStat(partStat) };
  });
}

// ── Alarm parsing ─────────────────────────────────────────────────────────────

function parseAlarms(ev: ICalEvent): Alarm[] {
  const alarms: Alarm[] = [];
  // node-ical exposes VALARM as ev.alarms (array) in some versions
  const rawAlarms = (ev as unknown as { alarms?: unknown[] }).alarms;
  if (!Array.isArray(rawAlarms)) return [];

  for (const a of rawAlarms) {
    const alarm = a as Record<string, unknown>;
    const action = ((alarm["action"] as string | undefined) ?? "display").toLowerCase();
    const trigger = alarm["trigger"];
    let minutes = 15; // sensible default
    if (typeof trigger === "number") {
      // node-ical sometimes gives seconds
      minutes = Math.abs(Math.round(trigger / 60));
    } else if (typeof trigger === "string") {
      // ISO duration e.g. "-PT15M"
      const match = trigger.match(/(?:PT)?(\d+)([HMS])/i);
      if (match) {
        const n = parseInt(match[1], 10);
        const unit = match[2].toUpperCase();
        minutes = unit === "H" ? n * 60 : unit === "S" ? Math.round(n / 60) : n;
      }
    }
    alarms.push({
      trigger: minutes,
      action: action === "email" ? "email" : action === "audio" ? "audio" : "display",
    });
  }
  return alarms;
}

// ── Status parsing ─────────────────────────────────────────────────────────────

function parseStatus(s: string | undefined): NormalizedEvent["status"] {
  switch (s?.toUpperCase()) {
    case "TENTATIVE": return "TENTATIVE";
    case "CANCELLED": return "CANCELLED";
    default: return "CONFIRMED";
  }
}

// ── Core normalizer ───────────────────────────────────────────────────────────

function normalizeEvent(
  ev: ICalEvent,
  calendarId: string,
  etag: string,
  calDavUrl: string,
  overrideStart?: Date,
  overrideEnd?: Date
): NormalizedEvent {
  const tz =
    (ev.start as unknown as { tz?: string })?.tz
    ?? (ev as unknown as { timezone?: string })?.timezone
    ?? config.CALDAV_DEFAULT_TIMEZONE;

  const rawStart = overrideStart ?? ev.start;
  const rawEnd = overrideEnd ?? ev.end ?? rawStart;

  const start = fromJSDate(rawStart, tz);
  const end = fromJSDate(rawEnd, tz);
  const allDay = ev.datetype === "date" || (ev.start as unknown as { dateOnly?: boolean })?.dateOnly === true;

  return {
    uid: ev.uid ?? "",
    summary: ev.summary ?? "(no title)",
    start,
    end,
    allDay,
    timezone: tz,
    description: ev.description || undefined,
    location: ev.location || undefined,
    url: (ev as unknown as { url?: string }).url || undefined,
    organizer: ev.organizer
      ? (typeof ev.organizer === "string"
          ? ev.organizer
          : (ev.organizer as { val?: string }).val ?? "")
          .replace(/^mailto:/i, "")
      : undefined,
    attendees: parseAttendees(ev),
    rrule: ev.rrule
      ? (typeof ev.rrule === "string" ? ev.rrule : (ev.rrule as { toString(): string }).toString())
      : undefined,
    alarms: parseAlarms(ev),
    status: parseStatus(ev.status),
    etag,
    calDavUrl,
    calendarId,
  };
}

// ── Public API ────────────────────────────────────────────────────────────────

export interface ParsedICS {
  events: NormalizedEvent[];
}

/**
 * Parse an ICS string and return normalized events.
 * When expandRecurrences=true, recurring events are expanded across [start, end].
 */
export async function parseICS(
  icsString: string,
  calendarId: string,
  etag: string,
  calDavUrl: string,
  rangeStart?: DateTime,
  rangeEnd?: DateTime,
  expandRecurrences = true
): Promise<NormalizedEvent[]> {
  const data = await ical.async.parseICS(icsString);
  const events: NormalizedEvent[] = [];

  for (const key of Object.keys(data)) {
    const comp: ICalComponent = data[key];
    if (comp.type !== "VEVENT") continue;
    const ev = comp as ICalEvent;

    // Recurring event expansion
    if (expandRecurrences && ev.rrule && rangeStart && rangeEnd) {
      try {
        const occurrences = ev.rrule.between(
          rangeStart.toJSDate(),
          rangeEnd.toJSDate(),
          true
        );
        for (const occ of occurrences) {
          const duration = ev.end && ev.start
            ? ev.end.getTime() - ev.start.getTime()
            : 0;
          const occEnd = new Date(occ.getTime() + duration);
          events.push(normalizeEvent(ev, calendarId, etag, calDavUrl, occ, occEnd));
        }
        continue;
      } catch {
        // rrule expansion failed — fall through to single event
      }
    }

    events.push(normalizeEvent(ev, calendarId, etag, calDavUrl));
  }

  return events;
}
