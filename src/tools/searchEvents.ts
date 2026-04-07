import { DateTime } from "luxon";
import { withClient } from "../client.js";
import { getCached } from "../lib/calendarCache.js";
import { parseICS } from "../lib/icsParser.js";
import { formatEventLine } from "../lib/formatters.js";
import { formatError } from "../lib/errors.js";
import type { NormalizedEvent } from "../types.js";

export interface SearchEventsInput {
  calendar_id?: string;
  query: string;
  start?: string;
  end?: string;
  max_results?: number;
}

function matchesQuery(ev: NormalizedEvent, query: string): { matched: boolean; field: string } {
  const q = query.toLowerCase();
  if (ev.summary.toLowerCase().includes(q)) return { matched: true, field: "summary" };
  if (ev.description?.toLowerCase().includes(q)) return { matched: true, field: "description" };
  if (ev.location?.toLowerCase().includes(q)) return { matched: true, field: "location" };
  return { matched: false, field: "" };
}

export async function searchEvents(input: SearchEventsInput): Promise<string> {
  const {
    calendar_id,
    query,
    start,
    end,
    max_results = 20,
  } = input;

  const now = DateTime.now();
  const startDt = start
    ? DateTime.fromISO(start, { setZone: true }).isValid
      ? DateTime.fromISO(start, { setZone: true })
      : now.minus({ days: 30 })
    : now.minus({ days: 30 });
  const endDt = end
    ? DateTime.fromISO(end, { setZone: true }).isValid
      ? DateTime.fromISO(end, { setZone: true })
      : now.plus({ days: 180 })
    : now.plus({ days: 180 });

  const calendars = getCached();
  if (!calendars) {
    return "not-ready: Call list_calendars first to load calendar metadata.";
  }

  const targetCals = calendar_id
    ? calendars.filter((c) => c.id === calendar_id)
    : calendars;

  if (targetCals.length === 0) {
    return `not-found: Calendar "${calendar_id}" not found. Call list_calendars to see available IDs.`;
  }

  const results: Array<{ ev: NormalizedEvent; field: string }> = [];

  for (const cal of targetCals) {
    try {
      const objects = await withClient(async (client) => {
        return await client.fetchCalendarObjects({
          calendar: { url: cal.url },
          timeRange: {
            start: startDt.toUTC().toISO()!,
            end: endDt.toUTC().toISO()!,
          },
        });
      });

      for (const obj of objects) {
        if (!obj.data) continue;
        const events = await parseICS(
          obj.data,
          cal.id,
          obj.etag ?? "",
          obj.url,
          startDt,
          endDt,
          true
        );
        for (const ev of events) {
          const { matched, field } = matchesQuery(ev, query);
          if (matched) results.push({ ev, field });
        }
      }
    } catch (err) {
      return formatError(err, `search_events (calendar: ${cal.id})`);
    }
  }

  if (results.length === 0) return `no-results: No events matching "${query}" found.`;

  results.sort((a, b) => a.ev.start.toMillis() - b.ev.start.toMillis());
  const limited = results.slice(0, max_results);
  const showCal = targetCals.length > 1;

  return limited
    .map(({ ev, field }) => `${formatEventLine(ev, showCal)} — matched:${field}`)
    .join("\n");
}
