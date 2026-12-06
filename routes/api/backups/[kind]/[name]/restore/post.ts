// khai báo các package cài từ npm
import type { Context } from "elysia";
import { z } from "zod";
// end

// helper
import { BackupFileNotFoundError, getBackupFile } from "@be-helpers/backup";
import { validateData } from "@be-helpers/request";
import { createErrorMessage, createSuccessMessage } from "@be-helpers/response";
import {
  RestoreBackupError,
  startRestoreBackup,
} from "@be-helpers/restore-backup";
// end helper

// validate
const restoreSchema = z.object({
  kind: z.enum(["database", "files"]),
  name: z.string().min(1).max(255),
  requestId: z.uuid(),
});
type RestoreBody = z.infer<typeof restoreSchema>;
// end validate

export default async (context: Context) => {
  const body = context.body as Pick<RestoreBody, "requestId"> | undefined;
  const resultValidate = await validateData<RestoreBody>(
    { ...context.params, requestId: body?.requestId },
    restoreSchema
  );
  if (resultValidate.errors) {
    const errorMessage = createErrorMessage({
      status: "validation_error",
      message: "validation.error",
      result: resultValidate.errors,
    });
    return context.status(422, errorMessage);
  }

  const data = resultValidate.output;
  try {
    const backup = await getBackupFile(data.kind, data.name);
    const job = startRestoreBackup(
      data.kind === "database" ? backup.file : undefined,
      data.kind === "files" ? backup.file : undefined,
      data.requestId
    );
    return context.status(
      202,
      createSuccessMessage({ message: "backups.restoreStarted", result: job })
    );
  } catch (error) {
    if (error instanceof BackupFileNotFoundError) {
      const errorMessage = createErrorMessage({
        message: "backups.fileNotFound",
      });
      return context.status(404, errorMessage);
    }
    if (error instanceof RestoreBackupError) {
      const errorMessage = createErrorMessage({ message: error.code });
      return context.status(409, errorMessage);
    }
    throw error;
  }
};
