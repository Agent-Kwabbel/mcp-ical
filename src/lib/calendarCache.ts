import type { CalendarInfo } from "../types.js";
import { config } from "../config.js";

interface CacheEntry {
  calendars: CalendarInfo[];
  expiresAt: number;
}

let cache: CacheEntry | null = null;

export function getCached(): CalendarInfo[] | null {
  if (!cache) return null;
  if (Date.now() > cache.expiresAt) {
    cache = null;
    return null;
  }
  return cache.calendars;
}

export function setCache(calendars: CalendarInfo[]): void {
  cache = {
    calendars,
    expiresAt: Date.now() + config.CALDAV_CACHE_TTL_SECONDS * 1000,
  };
}

export function invalidate(): void {
  cache = null;
}

export function findCalendar(id: string): CalendarInfo | undefined {
  return getCached()?.find((c) => c.id === id);
}
