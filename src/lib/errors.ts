export class CalDAVError extends Error {
  constructor(
    message: string,
    public readonly httpStatus?: number
  ) {
    super(message);
    this.name = "CalDAVError";
  }
}

export function formatError(err: unknown, context?: string): string {
  if (err instanceof CalDAVError) return err.message;

  const status = (err as { status?: number; statusCode?: number })?.status
    ?? (err as { status?: number; statusCode?: number })?.statusCode;
  const message = (err as { message?: string })?.message ?? String(err);
  const prefix = context ? `${context}: ` : "";

  if (status === 401) {
    return (
      prefix +
      "auth-error: Check CALDAV_USERNAME and CALDAV_PASSWORD. " +
      "For iCloud, use an app-specific password from appleid.apple.com → Sign-In and Security → App-Specific Passwords."
    );
  }
  if (status === 403) {
    return prefix + "forbidden: You do not have permission to perform this operation on the calendar.";
  }
  if (status === 404) {
    return prefix + "not-found: Resource not found. Call list_calendars to verify calendar IDs.";
  }
  if (status === 409) {
    return prefix + "conflict: Resource already exists or a conflict occurred.";
  }
  if (status === 412) {
    return (
      prefix +
      "conflict: Event was modified externally since last fetch. " +
      "Call get_event to refresh the etag, then retry."
    );
  }
  if (status === 507) {
    return prefix + "quota-exceeded: Calendar storage quota exceeded.";
  }
  if (
    message.toLowerCase().includes("network") ||
    message.toLowerCase().includes("econnrefused") ||
    message.toLowerCase().includes("enotfound")
  ) {
    return prefix + `network-error: Could not reach CalDAV server. Check connectivity. (${message})`;
  }

  return prefix + (message || "unknown-error");
}
