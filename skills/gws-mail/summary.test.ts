import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("inbox and search request selected headers, while a message read still requests full content", () => {
  const dir = mkdtempSync(join(tmpdir(), "mail-summary-"));
  try {
    // Run with only a fixture CLI on PATH and no inherited credentials.
    writeFileSync(join(dir, "gws"), `#!/bin/sh
printf '%s\\n' "$6" >> "$HOME/requests"
case "$4" in
  list) echo '{"messages":[{"id":"a"},{"id":"b"}]}' ;;
  get) case "$6" in
    *'"id":"b"'*) exit 1 ;;
    *'"format":"full"'*) echo '{"payload":{"body":{"data":"body"}}}' ;;
    *) echo '{"payload":{"headers":[{"name":"subject","value":"News"},{"name":"From","value":"Pat"},{"name":"Date","value":"Today"}]}}' ;;
  esac ;;
  *) exit 2 ;;
esac
`, { mode: 0o700 });
    const child = Bun.spawnSync([process.execPath, "--no-env-file", "-e", `
      import { readable_triage, readable_searchMessages, raw_getMessage } from "./functions.ts";
      console.log(JSON.stringify([await readable_triage(), await readable_searchMessages("news"),
        (await raw_getMessage("a")).payload.body.data]));
    `], {
      cwd: import.meta.dir,
      env: { HOME: dir, PATH: dir, TMPDIR: dir,
        GWS_CLIENT_ID: "fixture", GWS_CLIENT_SECRET: "fixture", GWS_REFRESH_TOKEN: "fixture" },
    });
    expect(child.exitCode).toBe(0);
    const [inbox, search, body] = JSON.parse(child.stdout.toString());
    for (const summary of [inbox, search]) {
      expect(summary.split("\n").slice(2)).toEqual([
        "- **News** — from Pat — Today (id: a)",
        "- Message b (could not fetch details)",
      ]);
    }
    expect(body).toBe("body");
    const requests = readFileSync(join(dir, "requests"), "utf8").trim().split("\n").map(line => JSON.parse(line));
    const headers = (id: string) => ({ userId: "me", id, format: "metadata", metadataHeaders: ["Subject", "From", "Date"] });
    expect(requests.filter(p => p.id)).toEqual([
      headers("a"), headers("b"), headers("a"), headers("b"), { userId: "me", id: "a", format: "full" },
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
