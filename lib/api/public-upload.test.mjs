import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = ts.transpileModule(
  readFileSync(new URL("./public-upload.ts", import.meta.url), "utf8"),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;

function loadPublicUpload(fetchImpl) {
  const loaded = { exports: {} };
  const logs = [];
  vm.runInNewContext(source, {
    module: loaded,
    exports: loaded.exports,
    process: { env: { NEXT_PUBLIC_API_URL: "https://api.example.test" } },
    FormData,
    fetch: fetchImpl,
    setTimeout,
    console: { error: (...args) => logs.push(args) },
  });
  return { ...loaded.exports, logs };
}

test("sanitizeUploadFilename cleans special characters and falls back to MIME extension", () => {
  const { sanitizeUploadFilename } = loadPublicUpload(() => {
    throw new Error("should not fetch");
  });

  assert.equal(
    sanitizeUploadFilename("O'Level (WAEC) Result..pdf", "application/pdf"),
    "O_Level_WAEC_Result.pdf",
  );
  assert.equal(sanitizeUploadFilename("scan", "image/jpeg"), "scan.jpg");
  assert.equal(sanitizeUploadFilename("!!!.png", "image/png"), "document.png");
});

test("uploadPublicFile sends Accept JSON header and sanitized filename", async () => {
  let capturedInit;
  let capturedFilename;
  const { uploadPublicFile } = loadPublicUpload(async (url, init) => {
    assert.equal(url, "https://api.example.test/api/public/onboarding-applications/app-1/upload");
    capturedInit = init;
    capturedFilename = init.body.get("file").name;
    return new Response(
      JSON.stringify({ data: { fileName: capturedFilename, storagePath: "/file/1", uploadedAt: "2026-12-30T10:00:00Z", fileId: "f1" } }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });

  const file = new File(["pdf-bytes"], "Mary's O-Level (2026)..pdf", { type: "application/pdf" });
  const data = await uploadPublicFile("app-1", file, "applicant_olevel_app-1");

  assert.equal(capturedInit.headers.Accept, "application/json");
  assert.equal(capturedFilename, "Mary_s_O-Level_2026.pdf");
  assert.equal(data.fileId, "f1");
});

test("uploadPublicFile logs safe diagnostics and throws firewall message on non-JSON 403 without retrying", async () => {
  let calls = 0;
  const { uploadPublicFile, logs } = loadPublicUpload(async () => {
    calls++;
    return new Response("<html>403 Forbidden</html>", {
      status: 403,
      headers: {
        "Content-Type": "text/html",
        Server: "hcdn",
        "x-hcdn-request-id": "req-123",
      },
    });
  });

  const file = new File(["pdf-bytes"], "O'Level.pdf", { type: "application/pdf" });
  await assert.rejects(
    uploadPublicFile("app-1", file, "applicant_olevel_app-1"),
    /server firewall blocked this file \(403\)/i,
  );
  assert.equal(calls, 1);
  assert.equal(logs.length, 1);
  assert.equal(logs[0][0], "[Public upload upstream rejection]");
  assert.equal(logs[0][1].status, 403);
  assert.equal(logs[0][1].server, "hcdn");
  assert.equal(logs[0][1].hcdnRequestId, "req-123");
  assert.equal(logs[0][1].contentType, "text/html");
  assert.equal(logs[0][1].safeFilename, "O_Level.pdf");
});
