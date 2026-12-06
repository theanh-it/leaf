// khai báo các package cài từ npm
import type { Context } from "elysia";
import { z } from "zod";
// end

import { config } from "@be-config";

// helper
import { saveBackup } from "@be-helpers/backup";
import { acquireBackupOperation } from "@be-helpers/backup-operation";
import { validateData } from "@be-helpers/request";
import { createErrorMessage, createSuccessMessage } from "@be-helpers/response";
// end helper

// validate
const uploadSchema = z.object({
  file: z
    .file()
    .min(1, "backups.invalidUpload")
    .max(config.backup.restoreMaxFileSize, "backups.restoreFileTooLarge")
    .refine(
      (file) => /\.(dump|tar\.gz)$/i.test(file.name),
      "backups.invalidUpload"
    ),
});
type UploadBody = z.infer<typeof uploadSchema>;
// end validate

export default async (context: Context) => {
  const resultValidate = await validateData<UploadBody>(
    context.body,
    uploadSchema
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
  const kind = data.file.name.toLowerCase().endsWith(".dump")
    ? "database"
    : "files";
  const header = new Uint8Array(await data.file.slice(0, 5).arrayBuffer());
  const validHeader =
    kind === "database"
      ? new TextDecoder().decode(header) === "PGDMP"
      : header[0] === 0x1f && header[1] === 0x8b;
  if (!validHeader) {
    const errorMessage = createErrorMessage({
      status: "validation_error",
      message: "validation.error",
      result: {
        file:
          kind === "database"
            ? "backups.invalidDatabase"
            : "backups.invalidArchive",
      },
    });
    return context.status(422, errorMessage);
  }

  const release = acquireBackupOperation("backup");
  if (!release) {
    const errorMessage = createErrorMessage({
      message: "backups.operationBusy",
    });
    return context.status(409, errorMessage);
  }

  try {
    const backup = await saveBackup(data.file, kind);
    return context.status(
      201,
      createSuccessMessage({
        message: "backups.uploadSuccess",
        result: backup,
      })
    );
  } finally {
    release();
  }
};
