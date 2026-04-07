import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// Trigger config validation at startup
import "./config.js";

import { getCurrentDatetime } from "./tools/getCurrentDatetime.js";
import { listCalendars } from "./tools/listCalendars.js";
import { listEvents } from "./tools/listEvents.js";
import { getEvent } from "./tools/getEvent.js";
import { createEvent } from "./tools/createEvent.js";
import { updateEvent } from "./tools/updateEvent.js";
import { deleteEvent } from "./tools/deleteEvent.js";
import { searchEvents } from "./tools/searchEvents.js";

const server = new McpServer({
  name: "mcp-ical",
  version: "0.1.0",
});

// ── Tools ────────────────────────────────────────────────────────────────────

server.tool(
  "get_current_datetime",
  "Get the current date, time, and timezone. Call this before any date-relative operations to avoid using stale dates.",
  {},
  async () => ({
    content: [{ type: "text", text: getCurrentDatetime() }],
  })
);

server.tool(
  "list_calendars",
  "List all available calendars. Returns: id, name, color, and write access. Call this first to get calendar IDs for other tools.",
  {},
  async () => {
    const result = await listCalendars();
    return { content: [{ type: "text", text: result }] };
  }
);

server.tool(
  "list_events",
  "List events in a calendar within a date range. Recurring events are expanded into individual occurrences by default. Returns compact one-liner per event with uid for further operations.",
  {
    calendar_id: z.string().describe("Calendar ID from list_calendars"),
    start: z.string().describe("Range start — ISO 8601 date or datetime, e.g. \"2026-04-01\" or \"2026-04-01T00:00:00\""),
    end: z.string().describe("Range end — ISO 8601 date or datetime"),
    expand_recurrences: z.boolean().optional().default(true).describe("Expand recurring events into individual occurrences (default: true)"),
  },
  async (args) => {
    const result = await listEvents(args);
    return { content: [{ type: "text", text: result }] };
  }
);

server.tool(
  "get_event",
  "Get full details of a specific event by UID. Returns all fields including etag (required for update/delete).",
  {
    calendar_id: z.string().describe("Calendar ID from list_calendars"),
    uid: z.string().describe("Event UID from list_events"),
  },
  async (args) => {
    const result = await getEvent(args);
    return { content: [{ type: "text", text: result }] };
  }
);

server.tool(
  "create_event",
  "Create a new calendar event. Use ISO 8601 dates for all-day events (\"2026-04-02\") or datetimes for timed events (\"2026-04-02T09:00:00\").",
  {
    calendar_id: z.string().describe("Calendar ID from list_calendars"),
    summary: z.string().describe("Event title"),
    start: z.string().describe("Start date or datetime in ISO 8601"),
    end: z.string().describe("End date or datetime in ISO 8601"),
    timezone: z.string().optional().describe("IANA timezone name, e.g. \"America/New_York\". Defaults to server default timezone."),
    description: z.string().optional().describe("Event body/notes"),
    location: z.string().optional().describe("Location string or URL"),
    url: z.string().optional().describe("Associated URL"),
    attendees: z.array(z.string()).optional().describe("Attendee email addresses"),
    rrule: z.string().optional().describe("Recurrence rule, e.g. \"FREQ=WEEKLY;BYDAY=MO,WE,FR\" or \"FREQ=DAILY;COUNT=5\""),
    alarm_minutes: z.number().optional().describe("Minutes before event to trigger a display alert"),
  },
  async (args) => {
    const result = await createEvent(args);
    return { content: [{ type: "text", text: result }] };
  }
);

server.tool(
  "update_event",
  "Update an existing event. Fetch etag from get_event first. Only provide fields you want to change — all others are preserved from the existing event.",
  {
    calendar_id: z.string().describe("Calendar ID from list_calendars"),
    uid: z.string().describe("Event UID from list_events or get_event"),
    etag: z.string().describe("Current ETag from get_event — prevents lost-update conflicts"),
    summary: z.string().optional().describe("New event title"),
    start: z.string().optional().describe("New start date or datetime in ISO 8601"),
    end: z.string().optional().describe("New end date or datetime in ISO 8601"),
    timezone: z.string().optional().describe("IANA timezone name"),
    description: z.string().optional().describe("New description (replaces existing)"),
    location: z.string().optional().describe("New location (replaces existing)"),
    url: z.string().optional().describe("New URL (replaces existing)"),
    attendees: z.array(z.string()).optional().describe("New attendee list (replaces existing)"),
    rrule: z.string().optional().describe("New recurrence rule (replaces existing, or \"\" to remove)"),
    alarm_minutes: z.number().optional().describe("New alarm trigger in minutes before event"),
  },
  async (args) => {
    const result = await updateEvent(args);
    return { content: [{ type: "text", text: result }] };
  }
);

server.tool(
  "delete_event",
  "Delete a calendar event. Provide etag from get_event for safe deletion (prevents deleting a concurrently-modified event).",
  {
    calendar_id: z.string().describe("Calendar ID from list_calendars"),
    uid: z.string().describe("Event UID to delete"),
    etag: z.string().optional().describe("ETag for safe deletion — recommended, from get_event"),
  },
  async (args) => {
    const result = await deleteEvent(args);
    return { content: [{ type: "text", text: result }] };
  }
);

server.tool(
  "search_events",
  "Search for events by text across summary, description, and location. Searches a time window (default: last 30 days to next 180 days) client-side.",
  {
    calendar_id: z.string().optional().describe("Limit search to this calendar ID. Omit to search all calendars."),
    query: z.string().describe("Search text (case-insensitive substring match)"),
    start: z.string().optional().describe("Search window start in ISO 8601 (default: 30 days ago)"),
    end: z.string().optional().describe("Search window end in ISO 8601 (default: 180 days from now)"),
    max_results: z.number().optional().default(20).describe("Maximum results to return (default: 20)"),
  },
  async (args) => {
    const result = await searchEvents(args);
    return { content: [{ type: "text", text: result }] };
  }
);

// ── Start ────────────────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
process.stderr.write("[mcp-ical] Server started on stdio.\n");
