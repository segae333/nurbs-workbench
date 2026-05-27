import rhino3dm from "rhino3dm/rhino3dm.module.js";
import wasmUrl from "rhino3dm/rhino3dm.wasm?url";
import {
  createControlPoint,
  createPolygonVertex,
  DEFAULT_TESSELLATION,
  identityTransform,
  makeId,
  normalizeKnots,
} from "../domain/document";
import type {
  EditableNurbsCurveObject,
  EditableNurbsSurfaceObject,
  EditablePolygonMeshObject,
  ImportResult,
  LockedPreviewObject,
  NurbsObject,
  Vec3,
} from "../domain/types";

let rhinoModulePromise: Promise<any> | undefined;

export async function importRhino3dmFile(file: File): Promise<ImportResult> {
  const rhino = await getRhinoModule();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const rhinoFile = rhino.File3dm.fromByteArray(bytes);

  if (!rhinoFile) {
    throw new Error(`${file.name} could not be read as a Rhino 3DM file.`);
  }

  const objects: NurbsObject[] = [];
  const warnings: string[] = [];
  let editable = 0;
  let locked = 0;
  let skipped = 0;

  try {
    const table = rhinoFile.objects();
    for (let index = 0; index < table.count; index += 1) {
      const item = table.get(index);
      const attributes = item.attributes?.();
      const geometry = item.geometry?.();
      const name = attributes?.name || `Rhino Object ${index + 1}`;

      if (!geometry) {
        skipped += 1;
        warnings.push(`${name} has no readable geometry.`);
        continue;
      }

      const objectType = geometry.objectType;
      const imported = importEditableGeometry(rhino, geometry, name, index);
      if (imported) {
        objects.push(imported);
        editable += 1;
        continue;
      }

      warnings.push(
        `${name} imported as locked preview (${typeNameFor(rhino, objectType)}).`,
      );
      const lockedObject = createLockedPreview(
        rhino,
        geometry,
        name,
        typeNameFor(rhino, objectType),
      );
      objects.push(lockedObject);
      locked += 1;
    }
  } finally {
    rhinoFile.destroy?.();
  }

  const summary = {
    fileName: file.name,
    editable,
    locked,
    skipped,
    warnings,
  };

  return {
    document: {
      schema: "nurbs-editor.document",
      version: 1,
      units: "unitless",
      importedFrom: file.name,
      objects,
      selection: {
        objectIds: objects[0] ? [objects[0].id] : [],
        activeObjectId: objects[0]?.id,
        controlPoints: [],
        polygonVertices: [],
      },
      tessellation: { ...DEFAULT_TESSELLATION },
      lastImport: summary,
    },
    summary,
  };
}

async function getRhinoModule() {
  if (!rhinoModulePromise) {
    rhinoModulePromise = rhino3dm({
      locateFile: (path: string) => (path.endsWith(".wasm") ? wasmUrl : path),
    });
  }

  return rhinoModulePromise;
}

function importEditableGeometry(
  rhino: any,
  geometry: any,
  name: string,
  index: number,
):
  | EditableNurbsCurveObject
  | EditableNurbsSurfaceObject
  | EditablePolygonMeshObject
  | undefined {
  if (geometry.objectType === rhino.ObjectType.Curve) {
    const curve = toNurbsCurve(geometry);
    return curve ? curveFromRhino(curve, name, index) : undefined;
  }

  if (geometry.objectType === rhino.ObjectType.Surface) {
    const surface = toNurbsSurface(geometry);
    return surface ? surfaceFromRhino(surface, name, index) : undefined;
  }

  if (geometry.objectType === rhino.ObjectType.Brep) {
    const surface = toEditableSurfaceFromBrep(geometry);
    if (surface) return surfaceFromRhino(surface, name, index);
    return polygonMeshFromBrep(rhino, geometry, name, index);
  }

  if (geometry.objectType === rhino.ObjectType.Mesh) {
    return polygonMeshFromRhinoMesh(geometry, name, "3dm-mesh");
  }

  return undefined;
}

function toNurbsCurve(geometry: any): any | undefined {
  if (typeof geometry.points === "function" && typeof geometry.knots === "function") {
    return geometry;
  }

  if (typeof geometry.toNurbsCurve === "function") {
    return geometry.toNurbsCurve();
  }

  return undefined;
}

function toNurbsSurface(geometry: any): any | undefined {
  if (typeof geometry.points === "function" && typeof geometry.knotsU === "function") {
    return geometry;
  }

  if (typeof geometry.toNurbsSurface === "function") {
    return geometry.toNurbsSurface();
  }

  return undefined;
}

function toEditableSurfaceFromBrep(brep: any): any | undefined {
  if (!brep?.isSurface) return undefined;

  const face = brep.faces?.().get?.(0);
  const faceSurface = face?.duplicateSurface?.() ?? face?.underlyingSurface?.();
  const nurbsFromFace = faceSurface ? toNurbsSurface(faceSurface) : undefined;
  if (nurbsFromFace) return nurbsFromFace;

  const surface = brep.surfaces?.().get?.(0);
  return surface ? toNurbsSurface(surface) : undefined;
}

function curveFromRhino(
  curve: any,
  name: string,
  index: number,
): EditableNurbsCurveObject | undefined {
  const points = curve.points?.();
  const pointCount = points?.count ?? 0;
  if (!points || pointCount < 2) return undefined;

  const rawDegree =
    typeof curve.degree === "number"
      ? curve.degree
      : typeof curve.order === "number"
        ? curve.order - 1
        : 1;
  const degree = Math.max(1, Math.min(rawDegree, pointCount - 1));
  const controlPoints = [];

  for (let i = 0; i < pointCount; i += 1) {
    controlPoints.push(createControlPoint(readPoint4(points.get(i)), readWeight(points.get(i)), "rcp"));
  }

  return {
    id: makeId("curve"),
    kind: "curve",
    name: name || `NURBS Curve ${index + 1}`,
    visible: true,
    locked: false,
    color: "#f5b74d",
    transform: identityTransform(),
    degree,
    knots: normalizeKnots(readKnots(curve.knots?.()), degree, pointCount),
    controlPoints,
  };
}

function surfaceFromRhino(
  surface: any,
  name: string,
  index: number,
): EditableNurbsSurfaceObject | undefined {
  const points = surface.points?.();
  const countU = points?.countU ?? 0;
  const countV = points?.countV ?? 0;
  if (!points || countU < 2 || countV < 2) return undefined;

  const degreeU = Math.max(1, Math.min(surface.orderU - 1, countU - 1));
  const degreeV = Math.max(1, Math.min(surface.orderV - 1, countV - 1));
  const controlGrid = [];

  for (let u = 0; u < countU; u += 1) {
    const column = [];
    for (let v = 0; v < countV; v += 1) {
      const point = points.get(u, v);
      column.push(createControlPoint(readPoint4(point), readWeight(point), "rsp"));
    }
    controlGrid.push(column);
  }

  return {
    id: makeId("surface"),
    kind: "surface",
    name: name || `NURBS Surface ${index + 1}`,
    visible: true,
    locked: false,
    color: "#4fb8ff",
    transform: identityTransform(),
    degreeU,
    degreeV,
    knotsU: normalizeKnots(readKnots(surface.knotsU?.()), degreeU, countU),
    knotsV: normalizeKnots(readKnots(surface.knotsV?.()), degreeV, countV),
    controlGrid,
  };
}

function createLockedPreview(
  rhino: any,
  geometry: any,
  name: string,
  sourceType: string,
): LockedPreviewObject {
  const previewMesh = readPreviewMesh(rhino, geometry);

  return {
    id: makeId("locked"),
    kind: "locked-preview",
    name,
    visible: true,
    locked: true,
    color: "#8d98a7",
    transform: identityTransform(),
    sourceType,
    reason: "This object is preserved as a locked preview in v1.",
    previewMesh,
    bbox: readBoundingBox(geometry),
  };
}

function polygonMeshFromBrep(
  rhino: any,
  brep: any,
  name: string,
  index: number,
): EditablePolygonMeshObject | undefined {
  const preview = readBrepPreview(rhino, brep);
  return preview
    ? polygonMeshFromPreview(
        preview,
        name || `Brep Polygon Preview ${index + 1}`,
        "3dm-brep-preview",
      )
    : undefined;
}

function polygonMeshFromRhinoMesh(
  mesh: any,
  name: string,
  sourceType: EditablePolygonMeshObject["sourceType"],
): EditablePolygonMeshObject | undefined {
  const preview = readMeshPreview(mesh);
  return preview ? polygonMeshFromPreview(preview, name, sourceType) : undefined;
}

function polygonMeshFromPreview(
  preview: NonNullable<LockedPreviewObject["previewMesh"]>,
  name: string,
  sourceType: EditablePolygonMeshObject["sourceType"],
): EditablePolygonMeshObject {
  const vertices = [];
  for (let i = 0; i < preview.positions.length; i += 3) {
    vertices.push(
      createPolygonVertex(
        [
          preview.positions[i],
          preview.positions[i + 1],
          preview.positions[i + 2],
        ],
        "rpv",
      ),
    );
  }

  return {
    id: makeId("poly"),
    kind: "polygon-mesh",
    name,
    visible: true,
    locked: false,
    color: "#67d4c2",
    transform: identityTransform(),
    sourceType,
    vertices,
    indices: [...preview.indices],
  };
}

function readPoint4(point: number[]): Vec3 {
  const weight = readWeight(point);
  if (point.length >= 4 && weight !== 0 && weight !== 1) {
    return [point[0] / weight, point[1] / weight, point[2] / weight];
  }

  return [point[0] ?? 0, point[1] ?? 0, point[2] ?? 0];
}

function readWeight(point: number[]): number {
  const candidate = point[3];
  return typeof candidate === "number" && Number.isFinite(candidate) && candidate > 0
    ? candidate
    : 1;
}

function readKnots(list: any): number[] {
  if (!list) return [];
  if (typeof list.toList === "function") return list.toList();
  const knots = [];
  for (let i = 0; i < (list.count ?? 0); i += 1) {
    knots.push(list.get(i));
  }
  return knots;
}

function readBoundingBox(geometry: any): LockedPreviewObject["bbox"] {
  try {
    const box = geometry.getBoundingBox?.(false);
    const json = box?.toJSON?.();
    const min = json?.Min ?? json?.min;
    const max = json?.Max ?? json?.max;
    if (min && max) {
      return {
        min: readNamedPoint(min),
        max: readNamedPoint(max),
      };
    }
  } catch {
    return undefined;
  }

  return undefined;
}

function readPreviewMesh(
  rhino: any,
  geometry: any,
): LockedPreviewObject["previewMesh"] {
  if (geometry.objectType === rhino.ObjectType.Mesh) {
    return readMeshPreview(geometry);
  }

  if (geometry.objectType === rhino.ObjectType.Brep) {
    return readBrepPreview(rhino, geometry);
  }

  return undefined;
}

function readBrepPreview(
  rhino: any,
  brep: any,
): LockedPreviewObject["previewMesh"] {
  const faces = brep.faces?.();
  const positions: number[] = [];
  const indices: number[] = [];
  let vertexOffset = 0;

  for (let i = 0; i < (faces?.count ?? 0); i += 1) {
    const face = faces.get(i);
    const mesh =
      face?.getMesh?.(rhino.MeshType.Render) ??
      face?.getMesh?.(rhino.MeshType.Preview) ??
      face?.getMesh?.(rhino.MeshType.Any);
    const preview = mesh ? readMeshPreview(mesh) : undefined;
    if (!preview || preview.positions.length === 0) continue;

    positions.push(...preview.positions);
    indices.push(...preview.indices.map((index) => index + vertexOffset));
    vertexOffset += preview.positions.length / 3;
  }

  return positions.length > 0 && indices.length > 0
    ? { positions, indices }
    : undefined;
}

function readMeshPreview(mesh: any): LockedPreviewObject["previewMesh"] {
  const vertices = mesh.vertices?.();
  const faces = mesh.faces?.();
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < (vertices?.count ?? 0); i += 1) {
    const vertex = vertices.get(i);
    positions.push(vertex[0] ?? 0, vertex[1] ?? 0, vertex[2] ?? 0);
  }

  for (let i = 0; i < (faces?.count ?? 0); i += 1) {
    const face = faces.get(i) as number[];
    if (!Array.isArray(face) || face.length < 3) continue;

    const [a, b, c, d] = face;
    indices.push(a, b, c);
    if (typeof d === "number" && d !== c) {
      indices.push(a, c, d);
    }
  }

  return positions.length > 0 && indices.length > 0
    ? { positions, indices }
    : undefined;
}

function readNamedPoint(value: Record<string, number>): Vec3 {
  return [
    value.X ?? value.x ?? 0,
    value.Y ?? value.y ?? 0,
    value.Z ?? value.z ?? 0,
  ];
}

function typeNameFor(rhino: any, objectType: number): string {
  for (const key of Object.keys(rhino.ObjectType)) {
    if (rhino.ObjectType[key] === objectType) return key;
  }
  return `ObjectType ${objectType}`;
}
