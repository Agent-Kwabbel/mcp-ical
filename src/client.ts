import { createDAVClient, type DAVClient } from "tsdav";
import { config } from "./config.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _client: any = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function getClient(): Promise<any> {
  if (_client) return _client;
  _client = await createDAVClient({
    serverUrl: config.CALDAV_URL,
    credentials: {
      username: config.CALDAV_USERNAME,
      password: config.CALDAV_PASSWORD,
    },
    authMethod: "Basic",
    defaultAccountType: "caldav",
  });
  return _client;
}

export type { DAVClient };

/** Call this when a 401 is received so the next call re-authenticates. */
export function resetClient(): void {
  _client = null;
}

/**
 * Runs fn with the DAV client, auto-resets and retries once on 401.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function withClient<T>(fn: (client: any) => Promise<T>): Promise<T> {
  const client = await getClient();
  try {
    return await fn(client);
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status;
    if (status === 401) {
      resetClient();
      const fresh = await getClient();
      return await fn(fresh);
    }
    throw err;
  }
}
