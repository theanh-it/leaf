/** Source: routes/api/backups/[kind]/[name]/delete.ts */
import { afterAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { signJWT } from "@be-helpers/auth";
import { acquireBackupOperation } from "@be-helpers/backup-operation";
import { isolatedDatabaseTests } from "@/tests/support/isolated-suite";

if (
  isolatedDatabaseTests(import.meta.path, "DELETE /api/backups/:kind/:name")
) {
  const root = await mkdtemp(join(tmpdir(), "leaf-delete-backup-"));
  const databaseDirectory = join(root, "databases");
  const filesDirectory = join(root, "files");
  await mkdir(databaseDirectory);
  await mkdir(filesDirectory);
  process.env.BACKUP_DATABASE_DIRECTORY = databaseDirectory;
  process.env.BACKUP_FILES_DIRECTORY = filesDirectory;
  const { app, headers } = await import("@/tests/support/backup-api-context");
  afterAll(() => rm(root, { recursive: true, force: true }));

  const remove = (kind: string, name: string, requestHeaders = headers) =>
    app.handle(
      new Request(
        `http://localhost/api/backups/${kind}/${encodeURIComponent(name)}`,
        {
          method: "DELETE",
          headers: requestHeaders,
        }
      )
    );

  describe("DELETE /api/backups/:kind/:name", () => {
    test("requires admin authorization and leaves the file intact", async () => {
      const name = "protected.dump";
      const filePath = join(databaseDirectory, name);
      await Bun.write(filePath, "backup");
      expect(
        (await remove("database", name, { Authorization: "" })).status
      ).toBe(401);
      const member = await signJWT({
        id: "00000000-0000-4000-8000-000000000002",
        username: "member",
      });
      expect(
        (await remove("database", name, { Authorization: `Bearer ${member}` }))
          .status
      ).toBe(403);
      expect(await Bun.file(filePath).text()).toBe("backup");
    });

    test.each(["database", "files"] as const)(
      "deletes only the selected %s file and updates totals",
      async (kind) => {
        const name = `selected-${kind}.${kind === "database" ? "dump" : "tar.gz"}`;
        const directory =
          kind === "database" ? databaseDirectory : filesDirectory;
        const otherDirectory =
          kind === "database" ? filesDirectory : databaseDirectory;
        await Bun.write(join(directory, name), "selected");
        await Bun.write(join(otherDirectory, name), "other");
        const before = await (
          await app.handle(
            new Request("http://localhost/api/backups", { headers })
          )
        ).json();
        const response = await remove(kind, name);
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({
          status: "success",
          message: "backups.deleteSuccess",
          result: { kind, name },
        });
        expect(await Bun.file(join(directory, name)).exists()).toBe(false);
        expect(await Bun.file(join(otherDirectory, name)).text()).toBe("other");
        const after = await (
          await app.handle(
            new Request("http://localhost/api/backups", { headers })
          )
        ).json();
        const group = kind === "database" ? "databases" : "files";
        expect(after.result[group].totalFiles).toBe(
          before.result[group].totalFiles - 1
        );
        expect(after.result[group].totalSize).toBe(
          before.result[group].totalSize - 8
        );
        expect((await remove(kind, name)).status).toBe(404);
      }
    );

    test("validates backup kind", async () => {
      const response = await remove("invalid", "backup.dump");
      expect(response.status).toBe(422);
      expect((await response.json()).status).toBe("validation_error");
    });

    test("rejects traversal, internal files, symlinks and directories", async () => {
      const outside = join(root, "outside.dump");
      await Bun.write(outside, "outside");
      await Bun.write(join(databaseDirectory, ".hidden"), "internal");
      await Bun.write(
        join(databaseDirectory, "unfinished.dump.tmp"),
        "temporary"
      );
      await symlink(outside, join(databaseDirectory, "linked.dump"));
      await mkdir(join(databaseDirectory, "folder.dump"));
      for (const name of [
        "../outside.dump",
        "..\\outside.dump",
        ".hidden",
        "unfinished.dump.tmp",
        "linked.dump",
        "folder.dump",
        "missing.dump",
      ]) {
        const response = await remove("database", name);
        expect(response.status).toBe(404);
        expect((await response.json()).message).toBe("backups.fileNotFound");
      }
      expect(await Bun.file(outside).text()).toBe("outside");
      expect(await Bun.file(join(databaseDirectory, ".hidden")).text()).toBe(
        "internal"
      );
      expect(
        await Bun.file(join(databaseDirectory, "unfinished.dump.tmp")).text()
      ).toBe("temporary");
    });

    test.each(["backup", "restore"] as const)(
      "preserves backups while %s is running",
      async (operation) => {
        const name = `busy-${operation}.dump`;
        const filePath = join(databaseDirectory, name);
        await Bun.write(filePath, "backup");
        const release = acquireBackupOperation(operation);
        expect(release).not.toBeNull();
        try {
          const response = await remove("database", name);
          expect(response.status).toBe(operation === "restore" ? 503 : 409);
          expect((await response.json()).message).toBe(
            operation === "restore"
              ? "backups.restoreMaintenance"
              : "backups.operationBusy"
          );
          expect(await Bun.file(filePath).text()).toBe("backup");
        } finally {
          release?.();
        }
      }
    );
  });
}
