export type Vec3 = [number, number, number];
export type Vec4 = [number, number, number, number];

export type ToolMode = "object" | "control-point" | "weight" | "polygon-vertex";
export type TransformMode = "translate" | "rotate" | "scale";

export interface TransformState {
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
}

export interface TessellationSettings {
  curveSegments: number;
  surfaceSegmentsU: number;
  surfaceSegmentsV: number;
}

export interface ControlPoint {
  id: string;
  position: Vec3;
  weight: number;
}

export interface NurbsObjectBase {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  transform: TransformState;
  color: string;
}

export interface EditableNurbsCurveObject extends NurbsObjectBase {
  kind: "curve";
  degree: number;
  knots: number[];
  controlPoints: ControlPoint[];
}

export interface EditableNurbsSurfaceObject extends NurbsObjectBase {
  kind: "surface";
  degreeU: number;
  degreeV: number;
  knotsU: number[];
  knotsV: number[];
  controlGrid: ControlPoint[][];
}

export interface PolygonVertex {
  id: string;
  position: Vec3;
}

export interface EditablePolygonMeshObject extends NurbsObjectBase {
  kind: "polygon-mesh";
  sourceType: "3dm-mesh" | "3dm-brep-preview" | "glb" | "gltf" | "native";
  vertices: PolygonVertex[];
  indices: number[];
}

export interface LockedPreviewObject extends NurbsObjectBase {
  kind: "locked-preview";
  sourceType: string;
  reason: string;
  previewMesh?: {
    positions: number[];
    indices: number[];
  };
  bbox?: {
    min: Vec3;
    max: Vec3;
  };
}

export type NurbsObject =
  | EditableNurbsCurveObject
  | EditableNurbsSurfaceObject
  | EditablePolygonMeshObject
  | LockedPreviewObject;

export interface ControlPointRef {
  objectId: string;
  pointId: string;
}

export interface SelectionState {
  objectIds: string[];
  activeObjectId?: string;
  controlPoints: ControlPointRef[];
  polygonVertices: ControlPointRef[];
}

export interface ImportSummary {
  fileName: string;
  editable: number;
  locked: number;
  skipped: number;
  warnings: string[];
}

export interface NurbsDocument {
  schema: "nurbs-editor.document";
  version: 1;
  units: "unitless" | "mm" | "cm" | "m" | "in";
  objects: NurbsObject[];
  selection: SelectionState;
  tessellation: TessellationSettings;
  importedFrom?: string;
  lastImport?: ImportSummary;
}

export interface ImportResult {
  document: NurbsDocument;
  summary: ImportSummary;
}
