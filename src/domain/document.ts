import type {
  ControlPoint,
  ControlPointRef,
  EditablePolygonMeshObject,
  EditableNurbsCurveObject,
  EditableNurbsSurfaceObject,
  NurbsDocument,
  NurbsObject,
  SelectionState,
  TransformState,
  Vec3,
} from "./types";

export const DEFAULT_TESSELLATION = {
  curveSegments: 72,
  surfaceSegmentsU: 32,
  surfaceSegmentsV: 32,
};

export function makeId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }

  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function identityTransform(): TransformState {
  return {
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  };
}

export function createClampedKnots(degree: number, pointCount: number): number[] {
  const safeDegree = Math.max(1, Math.min(degree, pointCount - 1));
  const knotCount = pointCount + safeDegree + 1;
  const interiorCount = knotCount - 2 * (safeDegree + 1);
  const knots: number[] = [];

  for (let i = 0; i <= safeDegree; i += 1) knots.push(0);
  for (let i = 1; i <= interiorCount; i += 1) {
    knots.push(i / (interiorCount + 1));
  }
  for (let i = 0; i <= safeDegree; i += 1) knots.push(1);

  return knots;
}

export function normalizeKnots(
  sourceKnots: number[],
  degree: number,
  pointCount: number,
): number[] {
  const targetLength = pointCount + degree + 1;
  if (sourceKnots.length === targetLength) return [...sourceKnots];

  if (sourceKnots.length === targetLength - 2 && sourceKnots.length > 0) {
    return [
      sourceKnots[0],
      ...sourceKnots,
      sourceKnots[sourceKnots.length - 1],
    ];
  }

  if (sourceKnots.length > targetLength) {
    return sourceKnots.slice(0, targetLength);
  }

  return createClampedKnots(degree, pointCount);
}

export function cloneDocument(document: NurbsDocument): NurbsDocument {
  return structuredClone(document) as NurbsDocument;
}

export function createControlPoint(
  position: Vec3,
  weight = 1,
  idPrefix = "cp",
): ControlPoint {
  return {
    id: makeId(idPrefix),
    position,
    weight,
  };
}

export function createPolygonVertex(
  position: Vec3,
  idPrefix = "vtx",
): EditablePolygonMeshObject["vertices"][number] {
  return {
    id: makeId(idPrefix),
    position,
  };
}

export function createDefaultDocument(): NurbsDocument {
  const surfaceGrid: ControlPoint[][] = [];
  const size = 3;

  for (let u = 0; u < 4; u += 1) {
    const column: ControlPoint[] = [];
    for (let v = 0; v < 4; v += 1) {
      const x = (u / 3 - 0.5) * size;
      const z = (v / 3 - 0.5) * size;
      const lift = Math.sin(u * 0.9) * Math.cos(v * 0.8) * 0.55;
      column.push(createControlPoint([x, lift, z], 1, "spt"));
    }
    surfaceGrid.push(column);
  }

  const surface: EditableNurbsSurfaceObject = {
    id: "surface-demo",
    kind: "surface",
    name: "Demo NURBS Surface",
    visible: true,
    locked: false,
    color: "#4fb8ff",
    transform: identityTransform(),
    degreeU: 3,
    degreeV: 3,
    knotsU: createClampedKnots(3, 4),
    knotsV: createClampedKnots(3, 4),
    controlGrid: surfaceGrid,
  };

  const curvePoints = [
    createControlPoint([-2.2, 0.1, -2.1], 1, "cpt"),
    createControlPoint([-1.2, 1.15, -1.2], 1.4, "cpt"),
    createControlPoint([0.2, 0.55, -2.0], 0.75, "cpt"),
    createControlPoint([1.35, 1.35, -1.25], 1.25, "cpt"),
    createControlPoint([2.35, 0.1, -2.0], 1, "cpt"),
  ];

  const curve: EditableNurbsCurveObject = {
    id: "curve-demo",
    kind: "curve",
    name: "Demo Weighted Curve",
    visible: true,
    locked: false,
    color: "#f5b74d",
    transform: identityTransform(),
    degree: 3,
    knots: createClampedKnots(3, curvePoints.length),
    controlPoints: curvePoints,
  };

  return {
    schema: "nurbs-editor.document",
    version: 1,
    units: "unitless",
    objects: [surface, curve],
    selection: {
      objectIds: [surface.id],
      activeObjectId: surface.id,
      controlPoints: [],
      polygonVertices: [],
    },
    tessellation: { ...DEFAULT_TESSELLATION },
    lastImport: {
      fileName: "demo",
      editable: 2,
      locked: 0,
      skipped: 0,
      warnings: [],
    },
  };
}

export function serializeDocument(document: NurbsDocument): string {
  return JSON.stringify(document, null, 2);
}

export function parseDocumentJson(text: string, fileName = "project.json"): NurbsDocument {
  const parsed = JSON.parse(text) as unknown;
  if (!isNurbsDocument(parsed)) {
    throw new Error(`${fileName} is not a valid NURBS editor document.`);
  }

  return {
    ...parsed,
    selection: sanitizeSelection(parsed.selection, parsed.objects),
    tessellation: {
      ...DEFAULT_TESSELLATION,
      ...parsed.tessellation,
    },
  };
}

export function getActiveObject(document: NurbsDocument): NurbsObject | undefined {
  return document.objects.find(
    (object) => object.id === document.selection.activeObjectId,
  );
}

export function getObjectById(
  document: NurbsDocument,
  objectId: string,
): NurbsObject | undefined {
  return document.objects.find((object) => object.id === objectId);
}

export function getControlPoint(
  document: NurbsDocument,
  ref: ControlPointRef,
): ControlPoint | undefined {
  const object = getObjectById(document, ref.objectId);
  if (!object || object.kind === "locked-preview" || object.kind === "polygon-mesh") return undefined;
  if (object.kind === "curve") {
    return object.controlPoints.find((point) => point.id === ref.pointId);
  }

  for (const column of object.controlGrid) {
    const point = column.find((candidate) => candidate.id === ref.pointId);
    if (point) return point;
  }

  return undefined;
}

export function getPolygonVertex(
  document: NurbsDocument,
  ref: ControlPointRef,
): EditablePolygonMeshObject["vertices"][number] | undefined {
  const object = getObjectById(document, ref.objectId);
  if (!object || object.kind !== "polygon-mesh") return undefined;
  return object.vertices.find((vertex) => vertex.id === ref.pointId);
}

export function forEachSelectedControlPoint(
  document: NurbsDocument,
  refs: ControlPointRef[],
  visitor: (point: ControlPoint) => void,
): void {
  for (const ref of refs) {
    const point = getControlPoint(document, ref);
    if (point) visitor(point);
  }
}

export function forEachSelectedPolygonVertex(
  document: NurbsDocument,
  refs: ControlPointRef[],
  visitor: (vertex: EditablePolygonMeshObject["vertices"][number]) => void,
): void {
  for (const ref of refs) {
    const vertex = getPolygonVertex(document, ref);
    if (vertex) visitor(vertex);
  }
}

export function getSelectedControlPointCentroid(
  document: NurbsDocument,
): Vec3 | undefined {
  const points = document.selection.controlPoints
    .map((ref) => getControlPoint(document, ref))
    .filter((point): point is ControlPoint => Boolean(point));

  if (points.length === 0) return undefined;

  const sum = points.reduce<Vec3>(
    (acc, point) => [
      acc[0] + point.position[0],
      acc[1] + point.position[1],
      acc[2] + point.position[2],
    ],
    [0, 0, 0],
  );

  return [sum[0] / points.length, sum[1] / points.length, sum[2] / points.length];
}

export function getSelectedPolygonVertexCentroid(
  document: NurbsDocument,
): Vec3 | undefined {
  const vertices = document.selection.polygonVertices
    .map((ref) => getPolygonVertex(document, ref))
    .filter((vertex): vertex is EditablePolygonMeshObject["vertices"][number] =>
      Boolean(vertex),
    );

  if (vertices.length === 0) return undefined;

  const sum = vertices.reduce<Vec3>(
    (acc, vertex) => [
      acc[0] + vertex.position[0],
      acc[1] + vertex.position[1],
      acc[2] + vertex.position[2],
    ],
    [0, 0, 0],
  );

  return [
    sum[0] / vertices.length,
    sum[1] / vertices.length,
    sum[2] / vertices.length,
  ];
}

function sanitizeSelection(
  selection: SelectionState,
  objects: NurbsObject[],
): SelectionState {
  const existing = new Set(objects.map((object) => object.id));
  const objectIds = selection.objectIds.filter((id) => existing.has(id));
  const activeObjectId =
    selection.activeObjectId && existing.has(selection.activeObjectId)
      ? selection.activeObjectId
      : objectIds[0];

  return {
    objectIds,
    activeObjectId,
    controlPoints: selection.controlPoints.filter((ref) =>
      existing.has(ref.objectId),
    ),
    polygonVertices: (selection.polygonVertices ?? []).filter((ref) =>
      existing.has(ref.objectId),
    ),
  };
}

function isTransformState(value: unknown): value is TransformState {
  if (!value || typeof value !== "object") return false;
  const transform = value as TransformState;
  return (
    isVec3(transform.position) &&
    isVec3(transform.rotation) &&
    isVec3(transform.scale)
  );
}

function isVec3(value: unknown): value is Vec3 {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((component) => typeof component === "number")
  );
}

function isControlPoint(value: unknown): value is ControlPoint {
  if (!value || typeof value !== "object") return false;
  const point = value as ControlPoint;
  return (
    typeof point.id === "string" &&
    isVec3(point.position) &&
    typeof point.weight === "number"
  );
}

function isNurbsObject(value: unknown): value is NurbsObject {
  if (!value || typeof value !== "object") return false;
  const object = value as NurbsObject;
  if (
    typeof object.id !== "string" ||
    typeof object.name !== "string" ||
    typeof object.visible !== "boolean" ||
    typeof object.locked !== "boolean" ||
    typeof object.color !== "string" ||
    !isTransformState(object.transform)
  ) {
    return false;
  }

  if (object.kind === "curve") {
    return (
      typeof object.degree === "number" &&
      Array.isArray(object.knots) &&
      object.knots.every((knot) => typeof knot === "number") &&
      Array.isArray(object.controlPoints) &&
      object.controlPoints.every(isControlPoint)
    );
  }

  if (object.kind === "surface") {
    return (
      typeof object.degreeU === "number" &&
      typeof object.degreeV === "number" &&
      Array.isArray(object.knotsU) &&
      Array.isArray(object.knotsV) &&
      Array.isArray(object.controlGrid) &&
      object.controlGrid.every(
        (column) => Array.isArray(column) && column.every(isControlPoint),
      )
    );
  }

  if (object.kind === "polygon-mesh") {
    return (
      Array.isArray(object.vertices) &&
      object.vertices.every(
        (vertex) =>
          typeof vertex.id === "string" &&
          isVec3(vertex.position),
      ) &&
      Array.isArray(object.indices) &&
      object.indices.every((index) => Number.isInteger(index))
    );
  }

  return object.kind === "locked-preview";
}

function isNurbsDocument(value: unknown): value is NurbsDocument {
  if (!value || typeof value !== "object") return false;
  const document = value as NurbsDocument;
  return (
    document.schema === "nurbs-editor.document" &&
    document.version === 1 &&
    Array.isArray(document.objects) &&
    document.objects.every(isNurbsObject) &&
    Boolean(document.selection)
  );
}
