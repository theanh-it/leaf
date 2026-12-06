<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { HTTPError } from "ky";

import AdminCard from "@fe-admin/components/app/admin-card.vue";
import ButtonApp from "@fe-admin/components/app/button.vue";
import TabApp from "@fe-admin/components/app/tab.vue";
import BackupList from "@fe-admin/components/backup/list.vue";
import RestoreModal from "@fe-admin/components/backup/restore-modal.vue";
import AdminPage from "@fe-admin/components/page/admin.vue";

import { backupsApi } from "@fe-admin/apis/backups";
import { useConfirm } from "@fe-admin/composables/confirm";
import { useNotification } from "@fe-admin/composables/notification";
import { useValidate } from "@fe-admin/composables/validate";
import { customRule } from "@fe-admin/helpers/validate-rule";
import {
  BACKUP_UPLOAD_ACCEPT,
  getBackupApiErrorMessage,
  isBackupUploadFile,
} from "@fe-admin/helpers/backup-upload";
import { API_ERROR_MESSAGE } from "@fe-admin/constants/api-message";

import type { BackupFileInfo, BackupOverview } from "@fe-admin/types/backup";

type BackupTab = "database" | "files";

const EMPTY_BACKUPS: BackupOverview = {
  databases: { items: [], totalFiles: 0, totalSize: 0 },
  files: { items: [], totalFiles: 0, totalSize: 0 },
};

const { notifyError, notifySuccess } = useNotification();
const { openConfirm } = useConfirm();

const activeTab = ref<BackupTab>("database");
const downloadingKey = ref<string | null>(null);
const deletingKey = ref<string | null>(null);
const isLoading = ref(true);
const backups = ref<BackupOverview>(EMPTY_BACKUPS);
const isRestoreOpen = ref(false);
const selectedBackup = ref<BackupFileInfo | null>(null);
const isRestoring = ref(false);
const uploadInput = ref<HTMLInputElement | null>(null);
const isUploading = ref(false);
const isBackupBusy = computed(
  () => isRestoring.value || isUploading.value || !!deletingKey.value
);
const uploadForm = ref({ file: null as File | null });
const uploadRules = computed(() => ({
  file: {
    ...customRule(
      isBackupUploadFile,
      API_ERROR_MESSAGE["backups.invalidUpload"]!
    ),
  },
}));
const { v$, errors, setApiErrors } = useValidate(uploadForm, uploadRules, {
  // Không gom validation từ RestoreModal đang đóng vào form upload.
  $scope: false,
});

const tabs = computed(() => [
  {
    icon: "database",
    label: `Database (${backups.value.databases.totalFiles})`,
    key: "database",
  },
  {
    icon: "folder-open",
    label: `Files (${backups.value.files.totalFiles})`,
    key: "files",
  },
]);

const fetchBackups = async () => {
  isLoading.value = true;

  try {
    const response = await backupsApi.list();
    backups.value = response.result || EMPTY_BACKUPS;
  } catch (error) {
    if (error instanceof HTTPError && error.response.status === 503) return;
    notifyError("Không thể tải danh sách backup");
  } finally {
    isLoading.value = false;
  }
};

const handleDownload = async (backup: BackupFileInfo) => {
  if (downloadingKey.value || isBackupBusy.value) return;

  downloadingKey.value = `${backup.kind}:${backup.name}`;

  try {
    const blob = await backupsApi.download(backup);
    downloadBlob(blob, backup.name);
  } catch {
    notifyError("Không thể tải file backup");
  } finally {
    downloadingKey.value = null;
  }
};

const openRestore = (backup: BackupFileInfo | null = null) => {
  if (isBackupBusy.value) return;
  selectedBackup.value = backup;
  isRestoreOpen.value = true;
};

const handleDelete = async (backup: BackupFileInfo) => {
  if (isBackupBusy.value || downloadingKey.value) return;
  const confirmed = await openConfirm({
    title: "Xóa bản backup",
    message: `Bạn có chắc chắn muốn xóa bản backup “${backup.name}”? Thao tác này không thể hoàn tác.`,
    confirmText: "Xóa",
    cancelText: "Hủy",
  });
  if (!confirmed || isBackupBusy.value || downloadingKey.value) return;

  deletingKey.value = `${backup.kind}:${backup.name}`;
  try {
    await backupsApi.remove(backup);
    await fetchBackups();
    notifySuccess("Xóa bản backup thành công.");
  } catch (error) {
    notifyError(getBackupApiErrorMessage(error, "Không thể xóa bản backup."));
  } finally {
    deletingKey.value = null;
  }
};

const handleUpload = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file || isBackupBusy.value) return;

  uploadForm.value.file = file;
  setApiErrors({});
  if (!(await v$.value.$validate())) {
    const message = errors.value.file || "File backup không hợp lệ.";
    console.warn("[Backup upload] Validation failed", {
      fileName: file.name,
      fileSize: file.size,
      message,
    });
    notifyError(message);
    return;
  }

  isUploading.value = true;
  try {
    const response = await backupsApi.upload(file);
    activeTab.value = response.result.kind;
    await fetchBackups();
    notifySuccess("Upload backup thành công.");
  } catch (error) {
    const message = getBackupApiErrorMessage(
      error,
      "Không thể upload file backup."
    );
    console.error("[Backup upload] Upload failed", {
      fileName: file.name,
      fileSize: file.size,
      status: error instanceof HTTPError ? error.response.status : undefined,
      error: error instanceof Error ? error.message : message,
      message,
    });
    notifyError(message);
  } finally {
    isUploading.value = false;
    uploadForm.value.file = null;
    v$.value.$reset();
  }
};

onMounted(fetchBackups);

const downloadBlob = (blob: Blob, name: string): void => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = name;
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 1_000);
};
</script>

<template>
  <AdminPage
    title="Backup / Restore"
    :breadcrumbs="[
      { label: 'Trang chủ', to: '/admin' },
      { label: 'Backup / Restore' },
    ]"
  >
    <AdminCard
      :loading="isLoading"
      title="Quản lý backup / restore"
      :show-add="false"
    >
      <template #action>
        <ButtonApp
          size="sm"
          color="primary"
          icon="upload"
          :label="isUploading ? 'Đang upload…' : 'Upload'"
          :disabled="isLoading || isBackupBusy"
          @click="uploadInput?.click()"
        />
        <input
          ref="uploadInput"
          type="file"
          :accept="BACKUP_UPLOAD_ACCEPT"
          aria-label="Upload backup files hoặc database"
          hidden
          :disabled="isBackupBusy"
          @change="handleUpload"
        />
      </template>
      <TabApp v-model="activeTab" :tabs="tabs" hidden-border-radius>
        <template #database>
          <BackupList
            :items="backups.databases.items"
            :downloading-key="downloadingKey"
            :deleting-key="deletingKey"
            :restoring="isRestoring || isUploading"
            @download="handleDownload"
            @restore="openRestore"
            @delete="handleDelete"
          />
        </template>
        <template #files>
          <BackupList
            :items="backups.files.items"
            :downloading-key="downloadingKey"
            :deleting-key="deletingKey"
            :restoring="isRestoring || isUploading"
            @download="handleDownload"
            @restore="openRestore"
            @delete="handleDelete"
          />
        </template>
      </TabApp>
    </AdminCard>
  </AdminPage>
  <RestoreModal
    v-model="isRestoreOpen"
    :backup="selectedBackup"
    @busy="isRestoring = $event"
    @restored="fetchBackups"
  />
</template>
