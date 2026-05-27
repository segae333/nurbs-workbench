import { describe, expect, it, beforeEach } from "vitest";
import { createDefaultDocument, getActiveObject } from "../domain/document";
import { useEditorStore } from "./editorStore";

describe("editor store", () => {
  beforeEach(() => {
    useEditorStore.setState({
      document: createDefaultDocument(),
      toolMode: "object",
      transformMode: "translate",
      orbitEnabled: true,
      past: [],
      future: [],
      dragBaseline: undefined,
    });
  });

  it("records object transform edits in undo history", () => {
    const object = getActiveObject(useEditorStore.getState().document);
    if (!object) throw new Error("Missing active object");

    useEditorStore.getState().updateObjectTransform(object.id, {
      ...object.transform,
      position: [3, 2, 1],
    });
    expect(useEditorStore.getState().past).toHaveLength(1);
    expect(getActiveObject(useEditorStore.getState().document)?.transform.position).toEqual([
      3,
      2,
      1,
    ]);

    useEditorStore.getState().undo();
    expect(getActiveObject(useEditorStore.getState().document)?.transform.position).toEqual([
      0,
      0,
      0,
    ]);

    useEditorStore.getState().redo();
    expect(getActiveObject(useEditorStore.getState().document)?.transform.position).toEqual([
      3,
      2,
      1,
    ]);
  });
});
