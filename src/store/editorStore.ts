import { create } from "zustand";
import { produce } from "immer";
import {
  cloneDocument,
  createDefaultDocument,
  forEachSelectedControlPoint,
  forEachSelectedPolygonVertex,
  getControlPoint,
  getObjectById,
  getPolygonVertex,
} from "../domain/document";
import type {
  ControlPointRef,
  ImportSummary,
  NurbsDocument,
  TessellationSettings,
  ToolMode,
  TransformMode,
  TransformState,
  Vec3,
} from "../domain/types";

type DragBaseline =
  | {
      kind: "object";
      objectId: string;
      document: NurbsDocument;
    }
  | {
      kind: "control-points";
      origin: Vec3;
      document: NurbsDocument;
    }
  | {
      kind: "polygon-vertices";
      origin: Vec3;
      document: NurbsDocument;
    };

interface EditorStore {
  document: NurbsDocument;
  toolMode: ToolMode;
  transformMode: TransformMode;
  orbitEnabled: boolean;
  past: NurbsDocument[];
  future: NurbsDocument[];
  dragBaseline?: DragBaseline;
  setToolMode: (mode: ToolMode) => void;
  setTransformMode: (mode: TransformMode) => void;
  selectObject: (objectId?: string, additive?: boolean) => void;
  selectControlPoint: (ref: ControlPointRef, additive?: boolean) => void;
  selectPolygonVertex: (ref: ControlPointRef, additive?: boolean) => void;
  replaceDocument: (document: NurbsDocument, summary?: ImportSummary) => void;
  updateTessellation: (patch: Partial<TessellationSettings>) => void;
  updateObjectTransform: (objectId: string, transform: TransformState) => void;
  updateSelectedWeight: (weight: number) => void;
  updateSingleControlPoint: (
    ref: ControlPointRef,
    patch: Partial<{ position: Vec3; weight: number }>,
  ) => void;
  updateSinglePolygonVertex: (ref: ControlPointRef, position: Vec3) => void;
  beginObjectDrag: (objectId: string) => void;
  previewObjectTransform: (objectId: string, transform: TransformState) => void;
  beginControlPointDrag: (origin: Vec3) => void;
  previewControlPointDrag: (delta: Vec3) => void;
  beginPolygonVertexDrag: (origin: Vec3) => void;
  previewPolygonVertexDrag: (delta: Vec3) => void;
  finishDrag: () => void;
  undo: () => void;
  redo: () => void;
}

const HISTORY_LIMIT = 80;

export const useEditorStore = create<EditorStore>((set, get) => ({
  document: createDefaultDocument(),
  toolMode: "object",
  transformMode: "translate",
  orbitEnabled: true,
  past: [],
  future: [],

  setToolMode: (mode) => {
    set({ toolMode: mode });
  },

  setTransformMode: (mode) => {
    set({ transformMode: mode });
  },

  selectObject: (objectId, additive = false) => {
    set((state) => ({
      document: produce(state.document, (draft) => {
        if (!objectId) {
          draft.selection = {
            objectIds: [],
            activeObjectId: undefined,
            controlPoints: [],
            polygonVertices: [],
          };
          return;
        }

        const current = new Set(draft.selection.objectIds);
        if (additive && current.has(objectId)) {
          current.delete(objectId);
        } else if (additive) {
          current.add(objectId);
        } else {
          current.clear();
          current.add(objectId);
        }

        draft.selection.objectIds = [...current];
        draft.selection.activeObjectId = objectId;
        draft.selection.controlPoints = draft.selection.controlPoints.filter(
          (ref) => ref.objectId === objectId && current.has(ref.objectId),
        );
        draft.selection.polygonVertices = draft.selection.polygonVertices.filter(
          (ref) => ref.objectId === objectId && current.has(ref.objectId),
        );
      }),
    }));
  },

  selectControlPoint: (ref, additive = false) => {
    set((state) => ({
      document: produce(state.document, (draft) => {
        draft.selection.objectIds = [ref.objectId];
        draft.selection.activeObjectId = ref.objectId;
        draft.selection.polygonVertices = [];
        const exists = draft.selection.controlPoints.some(
          (candidate) =>
            candidate.objectId === ref.objectId && candidate.pointId === ref.pointId,
        );

        if (additive && exists) {
          draft.selection.controlPoints = draft.selection.controlPoints.filter(
            (candidate) =>
              candidate.objectId !== ref.objectId || candidate.pointId !== ref.pointId,
          );
        } else if (additive) {
          draft.selection.controlPoints.push(ref);
        } else {
          draft.selection.controlPoints = [ref];
        }
      }),
      toolMode: state.toolMode === "object" ? "control-point" : state.toolMode,
    }));
  },

  selectPolygonVertex: (ref, additive = false) => {
    set((state) => ({
      document: produce(state.document, (draft) => {
        draft.selection.objectIds = [ref.objectId];
        draft.selection.activeObjectId = ref.objectId;
        draft.selection.controlPoints = [];
        const exists = draft.selection.polygonVertices.some(
          (candidate) =>
            candidate.objectId === ref.objectId && candidate.pointId === ref.pointId,
        );

        if (additive && exists) {
          draft.selection.polygonVertices = draft.selection.polygonVertices.filter(
            (candidate) =>
              candidate.objectId !== ref.objectId || candidate.pointId !== ref.pointId,
          );
        } else if (additive) {
          draft.selection.polygonVertices.push(ref);
        } else {
          draft.selection.polygonVertices = [ref];
        }
      }),
      toolMode:
        state.toolMode === "object" ? "polygon-vertex" : state.toolMode,
    }));
  },

  replaceDocument: (document, summary) => {
    const current = cloneDocument(get().document);
    set((state) => ({
      document: {
        ...document,
        lastImport: summary ?? document.lastImport,
      },
      past: pushHistory(state.past, current),
      future: [],
      toolMode: "object",
      transformMode: "translate",
    }));
  },

  updateTessellation: (patch) => {
    set((state) => ({
      document: produce(state.document, (draft) => {
        draft.tessellation = { ...draft.tessellation, ...patch };
      }),
    }));
  },

  updateObjectTransform: (objectId, transform) => {
    commit(set, get, (draft) => {
      const object = getObjectById(draft, objectId);
      if (object) object.transform = transform;
    });
  },

  updateSelectedWeight: (weight) => {
    commit(set, get, (draft) => {
      forEachSelectedControlPoint(draft, draft.selection.controlPoints, (point) => {
        point.weight = Math.max(0.05, weight);
      });
    });
  },

  updateSingleControlPoint: (ref, patch) => {
    commit(set, get, (draft) => {
      const point = getControlPoint(draft, ref);
      if (!point) return;
      if (patch.position) point.position = patch.position;
      if (typeof patch.weight === "number") point.weight = Math.max(0.05, patch.weight);
    });
  },

  updateSinglePolygonVertex: (ref, position) => {
    commit(set, get, (draft) => {
      const vertex = getPolygonVertex(draft, ref);
      if (vertex) vertex.position = position;
    });
  },

  beginObjectDrag: (objectId) => {
    set({
      dragBaseline: {
        kind: "object",
        objectId,
        document: cloneDocument(get().document),
      },
      orbitEnabled: false,
    });
  },

  previewObjectTransform: (objectId, transform) => {
    const baseline = get().dragBaseline;
    if (!baseline || baseline.kind !== "object") return;
    set({
      document: produce(baseline.document, (draft) => {
        const object = getObjectById(draft, objectId);
        if (object) object.transform = transform;
      }),
    });
  },

  beginControlPointDrag: (origin) => {
    set({
      dragBaseline: {
        kind: "control-points",
        origin,
        document: cloneDocument(get().document),
      },
      orbitEnabled: false,
    });
  },

  previewControlPointDrag: (delta) => {
    const baseline = get().dragBaseline;
    if (!baseline || baseline.kind !== "control-points") return;

    set({
      document: produce(baseline.document, (draft) => {
        forEachSelectedControlPoint(draft, draft.selection.controlPoints, (point) => {
          point.position = [
            point.position[0] + delta[0],
            point.position[1] + delta[1],
            point.position[2] + delta[2],
          ];
        });
      }),
    });
  },

  beginPolygonVertexDrag: (origin) => {
    set({
      dragBaseline: {
        kind: "polygon-vertices",
        origin,
        document: cloneDocument(get().document),
      },
      orbitEnabled: false,
    });
  },

  previewPolygonVertexDrag: (delta) => {
    const baseline = get().dragBaseline;
    if (!baseline || baseline.kind !== "polygon-vertices") return;

    set({
      document: produce(baseline.document, (draft) => {
        forEachSelectedPolygonVertex(
          draft,
          draft.selection.polygonVertices,
          (vertex) => {
            vertex.position = [
              vertex.position[0] + delta[0],
              vertex.position[1] + delta[1],
              vertex.position[2] + delta[2],
            ];
          },
        );
      }),
    });
  },

  finishDrag: () => {
    const baseline = get().dragBaseline;
    if (!baseline) return;

    set((state) => ({
      past: documentsEqual(baseline.document, state.document)
        ? state.past
        : pushHistory(state.past, baseline.document),
      future: documentsEqual(baseline.document, state.document) ? state.future : [],
      dragBaseline: undefined,
      orbitEnabled: true,
    }));
  },

  undo: () => {
    const { past, document, future } = get();
    const previous = past[past.length - 1];
    if (!previous) return;

    set({
      document: previous,
      past: past.slice(0, -1),
      future: [cloneDocument(document), ...future].slice(0, HISTORY_LIMIT),
      dragBaseline: undefined,
      orbitEnabled: true,
    });
  },

  redo: () => {
    const { past, document, future } = get();
    const next = future[0];
    if (!next) return;

    set({
      document: next,
      past: pushHistory(past, cloneDocument(document)),
      future: future.slice(1),
      dragBaseline: undefined,
      orbitEnabled: true,
    });
  },
}));

function commit(
  set: (partial: Partial<EditorStore> | ((state: EditorStore) => Partial<EditorStore>)) => void,
  get: () => EditorStore,
  producer: (document: NurbsDocument) => void,
): void {
  const before = cloneDocument(get().document);
  const next = produce(get().document, producer);

  if (documentsEqual(before, next)) return;

  set((state) => ({
    document: next,
    past: pushHistory(state.past, before),
    future: [],
  }));
}

function pushHistory(history: NurbsDocument[], document: NurbsDocument): NurbsDocument[] {
  return [...history, cloneDocument(document)].slice(-HISTORY_LIMIT);
}

function documentsEqual(a: NurbsDocument, b: NurbsDocument): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
