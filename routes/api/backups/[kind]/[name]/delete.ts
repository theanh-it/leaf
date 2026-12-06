// khai báo các package cài từ npm
import type { Context } from "elysia";
import { z } from "zod";
// end

// helper
import { BackupFileNotFoundError, removeBackupFile } from "@be-helpers/backup";
import { acquireBackupOperation } from "@be-helpers/backup-operation";
import { validateData } from "@be-helpers/request";
import { createErrorMessage, createSuccessMessage } from "@be-helpers/response";
// end helper

// validate
const deleteSchema = z.object({
  kind: z.enum(["database", "files"]),
  name: z.string().min(1).max(255),
});
type DeleteParams = z.infer<typeof deleteSchema>;
// end validate

export default async (context: Context) => {
  const resultValidate = await validateData<DeleteParams>(
    context.params,
    deleteSchema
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
  const release = acquireBackupOperation("backup");
  if (!release) {
    const errorMessage = createErrorMessage({
      message: "backups.operationBusy",
    });
    return context.status(409, errorMessage);
  }

  try {
    await removeBackupFile(data.kind, data.name);
    return createSuccessMessage({
      message: "backups.deleteSuccess",
      result: { kind: data.kind, name: data.name },
    });
  } catch (error) {
    if (error instanceof BackupFileNotFoundError) {
      const errorMessage = createErrorMessage({
        message: "backups.fileNotFound",
      });
      return context.status(404, errorMessage);
    }
    throw error;
  } finally {
    release();
  }
};
