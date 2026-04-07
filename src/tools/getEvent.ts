import { withClient } from "../client.js";
import { getCached } from "../lib/calendarCache.js";
import { parseICS } from "../lib/icsParser.js";
import { formatEventVerbose } from "../lib/formatters.js";
import { formatError } from "../lib/errors.js";

export interface GetEventInput {
  calendar_id: string;
  uid: string;
}

export async function getEvent(input: GetEventInput): Promise<string> {
  const { calendar_id, uid } = input;

  const calInfo = getCached()?.find((c) => c.id === calendar_id);
  if (!calInfo) {
    return `not-found: Calendar "${calendar_id}" not found in cache. Call list_calendars first.`;
  }

  try {
    // Fetch all objects and find by UID (CalDAV doesn't offer a direct UID query on iCloud)
    const objects = await withClient(async (client) => {
      return await client.fetchCalendarObjects({ calendar: { url: calInfo.url } });
    });

    for (const obj of objects) {
      if (!obj.data) continue;
      if (!obj.data.includes(uid)) continue; // quick pre-filter
      const events = await parseICS(
        obj.data,
        calendar_id,
        obj.etag ?? "",
        obj.url,
        undefined,
        undefined,
        false // don't expand — return master event
      );
      const found = events.find((e) => e.uid === uid);
      if (found) return formatEventVerbose(found);
    }

    return `not-found: Event with uid "${uid}" not found in calendar "${calendar_id}".`;
  } catch (err) {
    return formatError(err, "get_event");
  }
}
