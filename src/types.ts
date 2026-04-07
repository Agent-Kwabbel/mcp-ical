import type { DateTime } from "luxon";

export interface CalendarInfo {
  id: string;
  displayName: string;
  color: string;
  writable: boolean;
  url: string;
  ctag?: string;
}

export interface Attendee {
  email: string;
  status: "accepted" | "declined" | "tentative" | "needs-action" | "unknown";
  name?: string;
}

export interface Alarm {
  /** Minutes before the event (positive = before, negative = after) */
  trigger: number;
  action: "display" | "email" | "audio";
  description?: string;
}

export interface NormalizedEvent {
  uid: string;
  summary: string;
  start: DateTime;
  end: DateTime;
  allDay: boolean;
  timezone: string;
  description?: string;
  location?: string;
  url?: string;
  organizer?: string;
  attendees: Attendee[];
  rrule?: string;
  recurrenceId?: DateTime;
  exdates?: DateTime[];
  alarms: Alarm[];
  status: "CONFIRMED" | "TENTATIVE" | "CANCELLED";
  etag: string;
  calDavUrl: string;
  calendarId: string;
  rawIcs?: string;
}

export interface EventBuildInput {
  uid: string;
  summary: string;
  start: DateTime;
  end: DateTime;
  allDay: boolean;
  timezone: string;
  description?: string;
  location?: string;
  url?: string;
  attendees?: Attendee[];
  rrule?: string;
  alarm_minutes?: number;
  status?: "CONFIRMED" | "TENTATIVE" | "CANCELLED";
  recurrenceId?: DateTime;
}
