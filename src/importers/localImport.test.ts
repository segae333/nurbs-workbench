import { describe, expect, it } from "vitest";
import { createDefaultDocument, serializeDocument } from "../domain/document";
import { importLocalFile } from "./localImport";

describe("local import", () => {
  it("imports native JSON documents", async () => {
    const json = serializeDocument(createDefaultDocument());
    const file = new File([json], "project.json", { type: "application/json" });
    const result = await importLocalFile(file);

    expect(result.summary.editable).toBe(2);
    expect(result.document.objects).toHaveLength(2);
    expect(result.document.importedFrom).toBe("project.json");
  });

  it("returns a skipped result for unsupported files", async () => {
    const file = new File(["hello"], "mesh.obj", { type: "text/plain" });
    const result = await importLocalFile(file);

    expect(result.summary.skipped).toBe(1);
    expect(result.document.objects).toHaveLength(0);
    expect(result.summary.warnings[0]).toMatch(/not a supported/);
  });
});
