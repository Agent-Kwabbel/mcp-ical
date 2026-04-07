import ICalCalendar, {
  ICalEventStatus,
  ICalAlarmType,
  ICalEventRepeatingFreq,
  type ICalRepeatingOptions,
} from "ical-generator";
import type { EventBuildInput } from "../types.js";

function parseFreq(s: string): ICalEventRepeatingFreq | undefined {
  switch (s.toUpperCase()) {
    case "SECONDLY": return ICalEventRepeatingFreq.SECONDLY;
    case "MINUTELY": return ICalEventRepeatingFreq.MINUTELY;
    case "HOURLY":   return ICalEventRepeatingFreq.HOURLY;
    case "DAILY":    return ICalEventRepeatingFreq.DAILY;
    case "WEEKLY":   return ICalEventRepeatingFreq.WEEKLY;
    case "MONTHLY":  return ICalEventRepeatingFreq.MONTHLY;
    case "YEARLY":   return ICalEventRepeatingFreq.YEARLY;
    default:         return undefined;
  }
}

/**
 * Build a valid ICS string from a normalized event input.
 * Used for create and update operations.
 */
export function buildICS(event: EventBuildInput, calendarName = "mcp-ical"): string {
  const cal = ICalCalendar({ name: calendarName, prodId: "-//mcp-ical//mcp-ical//EN" });

  const icalEvent = cal.createEvent({
    id: event.uid,
    summary: event.summary,
    start: event.start.toJSDate(),
    end: event.end.toJSDate(),
    allDay: event.allDay,
    timezone: event.allDay ? undefined : event.timezone,
  });

  if (event.description) icalEvent.description(event.description);
  if (event.location) icalEvent.location(event.location);
  if (event.url) icalEvent.url(event.url);

  if (event.status) {
    const statusMap: Record<string, ICalEventStatus> = {
      CONFIRMED: ICalEventStatus.CONFIRMED,
      TENTATIVE: ICalEventStatus.TENTATIVE,
      CANCELLED: ICalEventStatus.CANCELLED,
    };
    icalEvent.status(statusMap[event.status] ?? ICalEventStatus.CONFIRMED);
  }

  if (event.attendees && event.attendees.length > 0) {
    for (const a of event.attendees) {
      icalEvent.createAttendee({ email: a.email, name: a.name });
    }
  }

  // RRULE — parse into typed ICalRepeatingOptions
  if (event.rrule) {
    const rawFreq = event.rrule.match(/FREQ=([A-Z]+)/)?.[1] ?? "";
    const freq = parseFreq(rawFreq);
    if (freq) {
      const opts: ICalRepeatingOptions = { freq };

      const until = event.rrule.match(/UNTIL=(\d{8}T\d{6}Z?|\d{8})/)?.[1];
      const count = event.rrule.match(/COUNT=(\d+)/)?.[1];
      const interval = event.rrule.match(/INTERVAL=(\d+)/)?.[1];

      if (until) {
        const y = until.slice(0, 4), mo = until.slice(4, 6), d = until.slice(6, 8);
        opts.until = new Date(`${y}-${mo}-${d}T00:00:00Z`);
      }
      if (count) opts.count = parseInt(count, 10);
      if (interval) opts.interval = parseInt(interval, 10);

      icalEvent.repeating(opts);
    }
  }

  // Alarm
  if (event.alarm_minutes !== undefined && event.alarm_minutes > 0) {
    icalEvent.createAlarm({
      type: ICalAlarmType.display,
      trigger: event.alarm_minutes * 60,
    });
  }

  return cal.toString();
}
