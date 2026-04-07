import { withClient } from "../client.js";
import { getCached } from "../lib/calendarCache.js";
import { parseICS } from "../lib/icsParser.js";
import { buildICS } from "../lib/icsBuilder.js";
import { formatError } from "../lib/errors.js";
import { parseInputDate } from "../lib/dateUtils.js";
import { config } from "../config.js";
import type { EventBuildInput, Attendee } from "../types.js";

export interface UpdateEventInput {
  calendar_id: string;
  uid: string;
  etag: string;
  summary?: string;
  start?: string;
  end?: string;
  timezone?: string;
  description?: string;
  location?: string;
  url?: string;
  attendees?: string[];
  rrule?: string;
  alarm_minutes?: number;
}

export async function updateEvent(input: UpdateEventInput): Promise<string> {
  const {
    calendar_id, uid, etag,
    summary, start, end, timezone,
    description, location, url, attendees, rrule, alarm_minutes,
  } = input;

  const calInfo = getCached()?.find((c) => c.id === calendar_id);
  if (!calInfo) {
    return `not-found: Calendar "${calendar_id}" not found in cache. Call list_calendars first.`;
  }
  if (!calInfo.writable) {
    return `forbidden: Calendar "${calendar_id}" is read-only.`;
  }

  // 1. Fetch current event
  let currentICS: string | null = null;
  let objectUrl: string | null = null;

  try {
    const objects = await withClient(async (client) => {
      return await client.fetchCalendarObjects({ calendar: { url: calInfo.url } });
    });
    for (const obj of objects) {
      if (obj.data?.includes(uid)) {
        currentICS = obj.data;
        objectUrl = obj.url;
        break;
      }
    }
  } catch (err) {
    return formatError(err, "update_event (fetch)");
  }

  if (!currentICS || !objectUrl) {
    return `not-found: Event with uid "${uid}" not found in calendar "${calendar_id}".`;
  }

  // 2. Parse current event to get existing field values
  const existing = await parseICS(currentICS, calendar_id, etag, objectUrl, undefined, undefined, false);
  const current = existing.find((e) => e.uid === uid) ?? existing[0];
  if (!current) return `parse-error: Could not parse existing event ICS.`;

  // 3. Merge: use provided values, fall back to existing
  const tz = timezone ?? current.timezone ?? config.CALDAV_DEFAULT_TIMEZONE;

  let startDt = current.start;
  let endDt = current.end;
  let allDay = current.allDay;

  if (start) {
    try {
      const s = parseInputDate(start, tz);
      startDt = s.dt;
      allDay = s.allDay;
    } catch (err) { return (err as Error).message; }
  }
  if (end) {
    try {
      const e = parseInputDate(end, tz);
      endDt = e.dt;
    } catch (err) { return (err as Error).message; }
  }

  const mergedAttendees: Attendee[] | undefined = attendees
    ? attendees.map((email): Attendee => ({ email, status: "needs-action" }))
    : current.attendees.length > 0 ? current.attendees : undefined;

  const eventInput: EventBuildInput = {
    uid: current.uid,
    summary: summary ?? current.summary,
    start: startDt,
    end: endDt,
    allDay,
    timezone: tz,
    description: description !== undefined ? description : current.description,
    location: location !== undefined ? location : current.location,
    url: url !== undefined ? url : current.url,
    attendees: mergedAttendees,
    rrule: rrule !== undefined ? rrule : current.rrule,
    alarm_minutes: alarm_minutes !== undefined ? alarm_minutes : current.alarms[0]?.trigger,
    status: current.status,
  };

  let icsString: string;
  try {
    icsString = buildICS(eventInput, calInfo.displayName);
  } catch (err) {
    return `ics-build-error: ${(err as Error).message}`;
  }

  // 4. PUT with If-Match
  try {
    await withClient(async (client) => {
      await client.updateCalendarObject({
        calendarObject: {
          url: objectUrl!,
          data: icsString,
          etag,
        },
      });
    });
    return `updated | uid:${uid}`;
  } catch (err) {
    return formatError(err, "update_event");
  }
}
