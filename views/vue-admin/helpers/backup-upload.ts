import { HTTPError } from "ky";

import { API_ERROR_MESSAGE } from "@fe-admin/constants/api-message";

// Native file dialogs nhận diện .gz và MIME gzip tốt hơn đuôi kép .tar.gz.
export const BACKUP_UPLOAD_ACCEPT =
  ".dump,.gz,application/gzip,application/x-gzip,application/octet-stream";

export const isBackupUploadFile = (file: File | null): boolean =>
  !!file && file.size > 0 && /\.(dump|tar\.gz)$/i.test(file.name);

export const getBackupApiErrorMessage = (
  error: unknown,
  fallback: string
): string => {
  if (!(error instanceof HTTPError)) return fallback;

  // Ky đã consume response body khi tạo HTTPError; dùng data đã parse.
  const data = error.data;
  if (data && typeof data === "object") {
    const result = "result" in data ? data.result : undefined;
    if (result && typeof result === "object") {
      for (const value of Object.values(result)) {
        if (typeof value === "string" && API_ERROR_MESSAGE[value]) {
          return API_ERROR_MESSAGE[value];
        }
      }
    }
    if ("message" in data && typeof data.message === "string") {
      const message = API_ERROR_MESSAGE[data.message];
      if (message) return message;
    }
  }

  if (error.response.status === 413)
    return API_ERROR_MESSAGE["backups.restoreFileTooLarge"]!;
  if (error.response.status === 401)
    return API_ERROR_MESSAGE["auth.invalidToken"]!;
  if (error.response.status === 403)
    return API_ERROR_MESSAGE["auth.forbidden"]!;
  return fallback;
};
