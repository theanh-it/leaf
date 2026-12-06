import { api, baseApi } from "@fe-admin/plugins/ky";

import type { BackupFileInfo, BackupOverview } from "@fe-admin/types/backup";
import type { RestoreJob } from "@fe-admin/types/backup";
import type { ResponseApi } from "@fe-admin/types/api";

export const list = () => api.get<BackupOverview>("backups");

export const upload = (file: File) => {
  const body = new FormData();
  body.append("file", file);
  return baseApi
    .post("backups", { body, retry: 0 })
    .json<ResponseApi<BackupFileInfo>>();
};

export const download = (backup: BackupFileInfo) => {
  const kind = encodeURIComponent(backup.kind);
  const name = encodeURIComponent(backup.name);

  return baseApi.get(`backups/${kind}/${name}`).blob();
};

export const remove = (backup: BackupFileInfo) =>
  baseApi
    .delete(
      `backups/${encodeURIComponent(backup.kind)}/${encodeURIComponent(backup.name)}`,
      { retry: 0 }
    )
    .json<ResponseApi<Pick<BackupFileInfo, "kind" | "name">>>();

export const restoreStatus = () =>
  api.get<RestoreJob | null>("backups/restore", { cache: "no-store" });

export const restoreStored = (backup: BackupFileInfo, requestId: string) =>
  baseApi
    .post(
      `backups/${encodeURIComponent(backup.kind)}/${encodeURIComponent(backup.name)}/restore`,
      { json: { requestId }, retry: 0 }
    )
    .json<ResponseApi<RestoreJob>>();

export const restore = (database: File, files: File, requestId: string) => {
  const body = new FormData();
  body.append("database", database);
  body.append("files", files);
  body.append("requestId", requestId);

  // onUploadProgress dùng request stream, không tương thích HTTP/1.x trên Chrome.
  return baseApi
    .post("backups/restore", {
      body,
      retry: 0,
    })
    .json<ResponseApi<RestoreJob>>();
};

export const backupsApi = {
  download,
  list,
  remove,
  restore,
  restoreStored,
  restoreStatus,
  upload,
};
