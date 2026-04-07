import { randomUUID } from "crypto";
import { withClient } from "../client.js";
import { getCached } from "../lib/calendarCache.js";
import { buildICS } from "../lib/icsBuilder.js";
import { formatError } from "../lib/errors.js";
import { parseInputDate } from "../lib/dateUtils.js";
import { config } from "../config.js";
import type { EventBuildInput, Attendee } from "../types.js";

export interface CreateEventInput {
  calendar_id: string;
  summary: string;
  start: string;
  end: string;
  timezone?: string;
  description?: string;
  location?: string;
  url?: string;
  attendees?: string[];
  rrule?: string;
  alarm_minutes?: number;
}

export async function createEvent(input: CreateEventInput): Promise<string> {
  const {
    calendar_id, summary, start, end,
    timezone, description, location, url,
    attendees, rrule, alarm_minutes,
  } = input;

  const tz = timezone ?? config.CALDAV_DEFAULT_TIMEZONE;
  let startDt, endDt, allDay;
  try {
    const s = parseInputDate(start, tz);
    const e = parseInputDate(end, tz);
    startDt = s.dt;
    endDt = e.dt;
    allDay = s.allDay;
  } catch (err) {
    return (err as Error).message;
  }

  const calInfo = getCached()?.find((c) => c.id === calendar_id);
  if (!calInfo) {
    return `not-found: Calendar "${calendar_id}" not found in cache. Call list_calendars first.`;
  }
  if (!calInfo.writable) {
    return `forbidden: Calendar "${calendar_id}" is read-only.`;
  }

  const uid = randomUUID();
  const eventInput: EventBuildInput = {
    uid,
    summary,
    start: startDt,
    end: endDt,
    allDay,
    timezone: tz,
    description,
    location,
    url,
    attendees: attendees?.map((email): Attendee => ({ email, status: "needs-action" })),
    rrule,
    alarm_minutes,
    status: "CONFIRMED",
  };

  let icsString: string;
  try {
    icsString = buildICS(eventInput, calInfo.displayName);
  } catch (err) {
    return `ics-build-error: ${(err as Error).message}`;
  }

  const objectUrl = `${calInfo.url.replace(/\/$/, "")}/${uid}.ics`;

  try {
    await withClient(async (client) => {
      await client.createCalendarObject({
        calendar: { url: calInfo.url },
        filename: `${uid}.ics`,
        iCalString: icsString,
      });
    });
    return `created | uid:${uid} | url:${objectUrl}`;
  } catch (err) {
    return formatError(err, "create_event");
  }
}
