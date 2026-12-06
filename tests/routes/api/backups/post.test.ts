/** Source: routes/api/backups/post.ts — upload chỉ lưu bản backup. */
import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ky from "ky";

import { signJWT } from "@be-helpers/auth";
import { getBackupFile, listBackups } from "@be-helpers/backup";
import { acquireBackupOperation } from "@be-helpers/backup-operation";
import { getRestoreJob } from "@be-helpers/restore-backup";
import { isolatedDatabaseTests } from "@/tests/support/isolated-suite";

if (isolatedDatabaseTests(import.meta.path, "POST /api/backups")) {
  const root = await mkdtemp(join(tmpdir(), "leaf-upload-test-"));
  const directories = {
    databaseDirectory: join(root, "databases"),
    filesDirectory: join(root, "files"),
  };
  process.env.BACKUP_DATABASE_DIRECTORY = directories.databaseDirectory;
  process.env.BACKUP_FILES_DIRECTORY = directories.filesDirectory;
  const { app, headers } = await import("@/tests/support/backup-api-context");
  afterAll(() => rm(root, { recursive: true, force: true }));

  const upload = (file: File, requestHeaders = headers) => {
    const body = new FormData();
    body.append("file", file);
    return app.handle(
      new Request("http://localhost/api/backups", {
        method: "POST",
        headers: requestHeaders,
        body,
      })
    );
  };

  describe("POST /api/backups", () => {
    test("uploads database and gzip files over HTTP with the frontend Ky client", async () => {
      app.listen({ port: 0, hostname: "127.0.0.1" });
      const client = ky.create({
        prefix: `${app.server!.url.href}api`,
        timeout: false,
        hooks: {
          beforeRequest: [
            ({ request }) => {
              request.headers.set("Authorization", headers.Authorization);
            },
          ],
        },
      });
      try {
        for (const kind of ["database", "files"] as const) {
          const content =
            kind === "database"
              ? new TextEncoder().encode("PGDMPtest")
              : Bun.gzipSync("archive");
          const file = new File(
            [content],
            kind === "database" ? "database.dump" : "files.tar.gz",
            {
              type:
                kind === "database"
                  ? "application/octet-stream"
                  : "application/gzip",
            }
          );
          const body = new FormData();
          body.append("file", file);
          const response = await client.post("backups", { body, retry: 0 });
          expect(response.status).toBe(201);
          const { result } = await response.json<{
            result: { kind: string; name: string };
          }>();
          expect(result.kind).toBe(kind);
          const saved = await getBackupFile(kind, result.name, directories);
          expect(await saved.file.arrayBuffer()).toEqual(
            await file.arrayBuffer()
          );
        }
      } finally {
        await app.stop(true);
      }
    });

    test("requires admin authorization", async () => {
      const anonymous = await app.handle(
        new Request("http://localhost/api/backups", { method: "POST" })
      );
      expect(anonymous.status).toBe(401);
      const member = await signJWT({
        id: "00000000-0000-4000-8000-000000000002",
        username: "member",
      });
      const forbidden = await upload(new File(["PGDMP"], "backup.dump"), {
        Authorization: `Bearer ${member}`,
      });
      expect(forbidden.status).toBe(403);
    });

    test.each(["database", "files"] as const)(
      "stores %s uploads in the matching group without restoring",
      async (kind) => {
        const content =
          kind === "database"
            ? new TextEncoder().encode("PGDMPtest")
            : Bun.gzipSync("archive");
        const file = new File(
          [content],
          kind === "database" ? "../../backup.DUMP" : "backup.TAR.GZ"
        );
        const previousJob = getRestoreJob();
        const response = await upload(file);
        expect(response.status).toBe(201);
        const { result } = await response.json();
        expect(result.kind).toBe(kind);
        expect(result.name).not.toContain("/");
        const saved = await getBackupFile(kind, result.name, directories);
        expect(await saved.file.arrayBuffer()).toEqual(
          await file.arrayBuffer()
        );
        const overview = await listBackups(directories);
        const group = kind === "database" ? overview.databases : overview.files;
        expect(group.items.some((item) => item.name === result.name)).toBe(
          true
        );
        expect(getRestoreJob()).toEqual(previousJob);
      }
    );

    test("keeps separate copies of repeated uploads and removes temporary files", async () => {
      const file = new File(["PGDMPtest"], "backup.dump");
      const first = await (await upload(file)).json();
      const second = await (await upload(file)).json();
      expect(first.result.name).not.toBe(second.result.name);
      const names = await readdir(directories.databaseDirectory);
      expect(names).toContain(first.result.name);
      expect(names).toContain(second.result.name);
      expect(names.some((name) => name.endsWith(".tmp"))).toBe(false);
    });

    test.each([
      ["backup.zip", "PGDMP", "backups.invalidUpload"],
      ["backup.dump", "", "backups.invalidUpload"],
      ["backup.dump", "invalid", "backups.invalidDatabase"],
      ["backup.tar.gz", "invalid", "backups.invalidArchive"],
    ])("rejects invalid upload %s (%s)", async (name, content, code) => {
      const response = await upload(new File([content!], name!));
      expect(response.status).toBe(422);
      expect((await response.json()).result.file).toBe(code);
    });

    test("does not write while another backup operation is running", async () => {
      const release = acquireBackupOperation("backup");
      try {
        const before = await readdir(directories.databaseDirectory);
        const response = await upload(new File(["PGDMPtest"], "backup.dump"));
        expect(response.status).toBe(409);
        expect((await response.json()).message).toBe("backups.operationBusy");
        expect(await readdir(directories.databaseDirectory)).toEqual(before);
      } finally {
        release?.();
      }
    });
  });
}
