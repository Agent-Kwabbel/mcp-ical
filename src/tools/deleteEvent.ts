import { withClient } from "../client.js";
import { getCached } from "../lib/calendarCache.js";
import { formatError } from "../lib/errors.js";

export interface DeleteEventInput {
  calendar_id: string;
  uid: string;
  etag?: string;
}

export async function deleteEvent(input: DeleteEventInput): Promise<string> {
  const { calendar_id, uid, etag } = input;

  const calInfo = getCached()?.find((c) => c.id === calendar_id);
  if (!calInfo) {
    return `not-found: Calendar "${calendar_id}" not found in cache. Call list_calendars first.`;
  }
  if (!calInfo.writable) {
    return `forbidden: Calendar "${calendar_id}" is read-only.`;
  }

  // Find the object URL by UID
  let objectUrl: string | null = null;
  try {
    const objects = await withClient(async (client) => {
      return await client.fetchCalendarObjects({ calendar: { url: calInfo.url } });
    });
    for (const obj of objects) {
      if (obj.data?.includes(uid)) {
        objectUrl = obj.url;
        break;
      }
    }
  } catch (err) {
    return formatError(err, "delete_event (fetch)");
  }

  if (!objectUrl) {
    return `not-found: Event with uid "${uid}" not found in calendar "${calendar_id}".`;
  }

  try {
    await withClient(async (client) => {
      await client.deleteCalendarObject({
        calendarObject: {
          url: objectUrl!,
          etag: etag ?? "",
        },
      });
    });
    return `deleted | uid:${uid}`;
  } catch (err) {
    return formatError(err, "delete_event");
  }
}
