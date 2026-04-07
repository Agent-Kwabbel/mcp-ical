const ICLOUD_PASSWORD_RE = /^[a-z]{4}-[a-z]{4}-[a-z]{4}-[a-z]{4}$/i;

function require_env(name: string): string {
  const val = process.env[name];
  if (!val) {
    process.stderr.write(
      `[mcp-ical] ERROR: Required environment variable ${name} is not set.\n`
    );
    process.exit(1);
  }
  return val;
}

function optional_env(name: string, fallback: string): string {
  return process.env[name] ?? fallback;
}

export const config = {
  CALDAV_URL: optional_env("CALDAV_URL", "https://caldav.icloud.com"),
  CALDAV_USERNAME: require_env("CALDAV_USERNAME"),
  CALDAV_PASSWORD: require_env("CALDAV_PASSWORD"),
  CALDAV_DEFAULT_TIMEZONE: optional_env("CALDAV_DEFAULT_TIMEZONE", "UTC"),
  CALDAV_CACHE_TTL_SECONDS: parseInt(
    optional_env("CALDAV_CACHE_TTL_SECONDS", "60"),
    10
  ),
} as const;

// Warn (not fatal) if password doesn't look like an iCloud app-specific password.
if (
  config.CALDAV_URL.includes("icloud.com") &&
  !ICLOUD_PASSWORD_RE.test(config.CALDAV_PASSWORD)
) {
  process.stderr.write(
    "[mcp-ical] WARN: CALDAV_PASSWORD does not look like an iCloud app-specific password " +
      "(expected format: xxxx-xxxx-xxxx-xxxx). " +
      "Generate one at appleid.apple.com → Sign-In and Security → App-Specific Passwords.\n"
  );
}
