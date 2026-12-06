import { describe, expect, test } from "bun:test";
import ky, { HTTPError } from "ky";
import { computed, createSSRApp, defineComponent, h, ref } from "vue";
import { renderToString } from "vue/server-renderer";

import {
  BACKUP_UPLOAD_ACCEPT,
  getBackupApiErrorMessage,
  isBackupUploadFile,
} from "@fe-admin/helpers/backup-upload";
import { customRule, requiredRule } from "@fe-admin/helpers/validate-rule";
import { useValidate } from "@fe-admin/composables/validate";

describe("backup upload frontend", () => {
  test("validates upload independently of the unopened restore dialog", async () => {
    let uploadValidation: ReturnType<typeof useValidate> | undefined;
    let restoreValidation: ReturnType<typeof useValidate> | undefined;
    const RestoreDialog = defineComponent({
      setup() {
        const form = ref({
          database: null as File | null,
          files: null as File | null,
        });
        restoreValidation = useValidate(
          form,
          computed(() => ({
            database: requiredRule("database"),
            files: requiredRule("files"),
          }))
        );
        return () => h("div");
      },
    });
    const UploadPage = defineComponent({
      setup() {
        const form = ref({ file: new File(["backup"], "database.dump") });
        uploadValidation = useValidate(
          form,
          computed(() => ({
            file: customRule(isBackupUploadFile, "invalid backup"),
          })),
          { $scope: false }
        );
        return () => h(RestoreDialog);
      },
    });
    await renderToString(createSSRApp(UploadPage));
    expect(restoreValidation?.v$.value.$invalid).toBe(true);
    expect(await uploadValidation?.v$.value.$validate()).toBe(true);
    expect(uploadValidation?.errors.value.file).toBe("");
    expect(restoreValidation?.v$.value.$dirty).toBe(false);
  });

  test.each(["database.dump", "DATABASE.DUMP", "files.tar.gz", "FILES.TAR.GZ"])(
    "validates native File %s before upload",
    async (name) => {
      const form = ref({ file: null as File | null });
      const rules = computed(() => ({
        file: customRule(isBackupUploadFile, "invalid backup"),
      }));
      const { v$ } = useValidate(form, rules);
      expect(await v$.value.$validate()).toBe(false);
      form.value.file = new File(["backup"], name);
      expect(await v$.value.$validate()).toBe(true);
      form.value.file = null;
      v$.value.$reset();
      form.value.file = new File(["backup"], name);
      expect(await v$.value.$validate()).toBe(true);
    }
  );

  test("allows gzip in native pickers while rejecting unsupported uploads", () => {
    expect(BACKUP_UPLOAD_ACCEPT.split(",")).toContain(".gz");
    expect(BACKUP_UPLOAD_ACCEPT.split(",")).toContain("application/gzip");
    expect(isBackupUploadFile(new File([], "database.dump"))).toBe(false);
    expect(isBackupUploadFile(new File(["invalid"], "files.zip"))).toBe(false);
    expect(isBackupUploadFile(new File(["invalid"], "other.gz"))).toBe(false);
  });

  test("shows the parsed Ky API error after response body has been consumed", async () => {
    const client = ky.create({
      retry: 0,
      fetch: async () =>
        Response.json(
          {
            status: "validation_error",
            message: "validation.error",
            result: { file: "backups.invalidArchive" },
          },
          { status: 422 }
        ),
    });
    try {
      await client.post("http://localhost/backups");
      throw new Error("Expected upload rejection");
    } catch (error) {
      expect(error).toBeInstanceOf(HTTPError);
      if (!(error instanceof HTTPError)) throw error;
      expect(error.response.bodyUsed).toBe(true);
      expect(getBackupApiErrorMessage(error, "fallback")).toContain(
        "File backup files không hợp lệ"
      );
    }
  });

  test("shows a size error for non-JSON 413 responses", async () => {
    const client = ky.create({
      retry: 0,
      fetch: async () => new Response("Too large", { status: 413 }),
    });
    try {
      await client.post("http://localhost/backups");
      throw new Error("Expected upload rejection");
    } catch (error) {
      expect(error).toBeInstanceOf(HTTPError);
      expect(getBackupApiErrorMessage(error, "fallback")).toContain(
        "vượt giới hạn upload"
      );
    }
  });
});
