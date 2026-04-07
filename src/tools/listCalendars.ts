import { withClient } from "../client.js";
import { getCached, setCache } from "../lib/calendarCache.js";
import { formatCalendarLine } from "../lib/formatters.js";
import { formatError } from "../lib/errors.js";
import type { CalendarInfo } from "../types.js";

function calendarIdFromUrl(url: string): string {
  // Strip trailing slash, take last path segment
  const clean = url.replace(/\/$/, "");
  return decodeURIComponent(clean.split("/").pop() ?? clean);
}

function parseColor(props: Record<string, unknown>): string {
  // iCloud stores color as {http://apple.com/ns/ical/}calendar-color
  const appleColor =
    (props["apple"] as Record<string, unknown> | undefined)?.["calendar-color"]
    ?? (props["{http://apple.com/ns/ical/}calendar-color"] as string | undefined);
  if (typeof appleColor === "string") return appleColor.slice(0, 7); // strip alpha
  return "#888888";
}

export async function listCalendars(): Promise<string> {
  const cached = getCached();
  if (cached) return cached.map(formatCalendarLine).join("\n");

  try {
    const calendars = await withClient(async (client) => {
      return await client.fetchCalendars();
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const infos: CalendarInfo[] = (calendars as any[])
      .filter((c: any) => c.components?.includes("VEVENT"))
      .map((c: any) => {
        const props = (c as unknown as { props?: Record<string, unknown> }).props ?? {};
        const privileges = (c as unknown as { currentUserPrivilegeSet?: string[] }).currentUserPrivilegeSet;
        // If privileges are not returned (common with iCloud), default to writable.
        // Only mark read-only if privileges are explicitly present and contain no write access.
        const writable = !privileges || privileges.length === 0 || privileges.some((p) =>
          ["write", "write-content", "write-properties", "all"].some((w) => p.toLowerCase().includes(w))
        );
        return {
          id: calendarIdFromUrl(c.url),
          displayName: (typeof c.displayName === "string" ? c.displayName : String(c.displayName ?? "Untitled")),
          color: parseColor(props),
          writable,
          url: c.url,
        };
      });

    setCache(infos);
    return infos.length > 0
      ? infos.map(formatCalendarLine).join("\n")
      : "no-calendars: No VEVENT calendars found on this account.";
  } catch (err) {
    return formatError(err, "list_calendars");
  }
}
