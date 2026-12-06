/** Source: routes/api/backups/restore/post.ts */
import { describe, expect, test } from "bun:test";
import { signJWT } from "@be-helpers/auth";
import { acquireBackupOperation } from "@be-helpers/backup-operation";
import { isolatedDatabaseTests } from "@/tests/support/isolated-suite";

if (isolatedDatabaseTests(import.meta.path, "POST /api/backups/restore")) {
  const api = await import("@/tests/support/backup-api-context");
  const { app, headers } = api;
  describe("POST /api/backups/restore", () => {
    test("requires admin authorization for stored restores", async () => {
      const member = await signJWT({
        id: "00000000-0000-4000-8000-000000000002",
        username: "member",
      });
      for (const kind of ["database", "files"]) {
        const url = `http://localhost/api/backups/${kind}/backup.dump/restore`;
        const anonymous = await app.handle(
          new Request(url, { method: "POST" })
        );
        expect(anonymous.status).toBe(401);
        const forbidden = await app.handle(
          new Request(url, {
            method: "POST",
            headers: { Authorization: `Bearer ${member}` },
          })
        );
        expect(forbidden.status).toBe(403);
      }
    });

    test("validates two uploaded files without starting a restore", async () => {
      const body = new FormData();
      body.append("requestId", crypto.randomUUID());
      body.append("database", new File(["invalid"], "database.txt"));
      const result = await app.handle(
        new Request("http://localhost/api/backups/restore", {
          method: "POST",
          headers,
          body,
        })
      );
      expect(result.status).toBe(422);
      const response = await result.json();
      expect(response.status).toBe("validation_error");
      expect(response.result.database).toBe("backups.invalidDatabase");
      expect(response.result.files).toBeDefined();
    });

    test("returns conflict when backup is running", async () => {
      const release = acquireBackupOperation("backup");
      expect(release).not.toBeNull();
      try {
        const body = new FormData();
        body.append("requestId", crypto.randomUUID());
        body.append("database", new File(["PGDMP"], "database.dump"));
        body.append("files", new File(["archive"], "files.tar.gz"));
        const result = await app.handle(
          new Request("http://localhost/api/backups/restore", {
            method: "POST",
            headers,
            body,
          })
        );
        expect(result.status).toBe(409);
        expect((await result.json()).message).toBe("backups.operationBusy");
      } finally {
        release?.();
      }
    });

    test("validates the kind and request ID for stored backups", async () => {
      const result = await app.handle(
        new Request("http://localhost/api/backups/invalid/test.dump/restore", {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ requestId: "invalid" }),
        })
      );
      expect(result.status).toBe(422);
      const response = await result.json();
      expect(response.status).toBe("validation_error");
      expect(response.result.kind).toBeDefined();
      expect(response.result.requestId).toBeDefined();
    });

    test("returns not found for missing stored backups", async () => {
      const result = await app.handle(
        new Request(
          `http://localhost/api/backups/database/${crypto.randomUUID()}.dump/restore`,
          {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ requestId: crypto.randomUUID() }),
          }
        )
      );
      expect(result.status).toBe(404);
      expect((await result.json()).message).toBe("backups.fileNotFound");
    });

    test("rejects traversal names when restoring stored backups", async () => {
      const result = await app.handle(
        new Request(
          "http://localhost/api/backups/database/..%2Foutside.dump/restore",
          {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ requestId: crypto.randomUUID() }),
          }
        )
      );
      expect(result.status).toBe(404);
      expect((await result.json()).message).toBe("backups.fileNotFound");
    });
  });
}
