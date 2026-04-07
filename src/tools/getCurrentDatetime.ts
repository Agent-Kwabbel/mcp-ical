import { DateTime } from "luxon";
import { config } from "../config.js";

export function getCurrentDatetime(): string {
  const tz = config.CALDAV_DEFAULT_TIMEZONE;
  const now = DateTime.now().setZone(tz);
  const iso = now.toISO({ suppressMilliseconds: true }) ?? now.toString();
  const weekday = now.weekdayLong ?? now.toFormat("EEEE");
  return `${iso} | ${weekday} | tz:${tz}`;
}
