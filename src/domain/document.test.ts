import { describe, expect, it } from "vitest";
import {
  createDefaultDocument,
  parseDocumentJson,
  serializeDocument,
} from "./document";

describe("NURBS document serialization", () => {
  it("round-trips the native JSON document format", () => {
    const document = createDefaultDocument();
    const parsed = parseDocumentJson(serializeDocument(document));

    expect(parsed.schema).toBe("nurbs-editor.document");
    expect(parsed.objects).toHaveLength(document.objects.length);
    expect(parsed.objects[0]).toMatchObject({
      id: document.objects[0].id,
      kind: document.objects[0].kind,
      name: document.objects[0].name,
    });
    expect(parsed.tessellation.surfaceSegmentsU).toBe(
      document.tessellation.surfaceSegmentsU,
    );
  });

  it("rejects non-editor JSON payloads", () => {
    expect(() => parseDocumentJson(JSON.stringify({ hello: "world" }))).toThrow(
      /not a valid NURBS editor document/,
    );
  });
});
