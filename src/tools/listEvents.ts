import { withClient } from "../client.js";
import { getCached } from "../lib/calendarCache.js";
import { parseICS } from "../lib/icsParser.js";
import { formatEventLine } from "../lib/formatters.js";
import { formatError } from "../lib/errors.js";
import { parseInputDate } from "../lib/dateUtils.js";
import type { NormalizedEvent } from "../types.js";

export interface ListEventsInput {
  calendar_id: string;
  start: string;
  end: string;
  expand_recurrences?: boolean;
}

export async function listEvents(input: ListEventsInput): Promise<string> {
  const { calendar_id, start, end, expand_recurrences = true } = input;

  let startDt, endDt;
  try {
    startDt = parseInputDate(start).dt;
    endDt = parseInputDate(end).dt;
  } catch (err) {
    return (err as Error).message;
  }

  const calInfo = getCached()?.find((c) => c.id === calendar_id);
  if (!calInfo) {
    return `not-found: Calendar "${calendar_id}" not found in cache. Call list_calendars first.`;
  }

  try {
    const objects = await withClient(async (client) => {
      return await client.fetchCalendarObjects({
        calendar: { url: calInfo.url },
        timeRange: {
          start: startDt.toUTC().toISO()!,
          end: endDt.toUTC().toISO()!,
        },
      });
    });

    const allEvents: NormalizedEvent[] = [];
    for (const obj of objects) {
      if (!obj.data) continue;
      const parsed = await parseICS(
        obj.data,
        calendar_id,
        obj.etag ?? "",
        obj.url,
        startDt,
        endDt,
        expand_recurrences
      );
      allEvents.push(...parsed);
    }

    // Sort by start time
    allEvents.sort((a, b) => a.start.toMillis() - b.start.toMillis());

    if (allEvents.length === 0) return "no-events: No events found in the specified range.";
    return allEvents.map((e) => formatEventLine(e)).join("\n");
  } catch (err) {
    return formatError(err, "list_events");
  }
}
