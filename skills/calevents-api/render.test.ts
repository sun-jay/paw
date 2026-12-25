import { expect, test } from "bun:test";
import { readable_upcomingEvents } from "./functions.ts";

test("upcoming list formats successive months and tolerates malformed dates", async () => {
  const fetchBefore = globalThis.fetch;
  const events = ["2099-02-15", "2099-03-15", "invalid", null].map((date, i) => ({
    events_id: String(i), date, title: "Example"
  }));
  globalThis.fetch = (async () => new Response("1:" + JSON.stringify({ events, hasMore: false }))) as typeof fetch;
  try {
    const list = await readable_upcomingEvents(4);
    expect(list).toMatch(/  [A-Z][a-z]{2}, Feb 1[45]\n/);
    expect(list).toMatch(/  [A-Z][a-z]{2}, Mar 1[45]\n/);
    expect(list).toContain("  Invalid Date\n");
    expect(list).toContain("  no date\n");
  } finally {
    globalThis.fetch = fetchBefore;
  }
});
