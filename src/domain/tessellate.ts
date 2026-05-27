import {
  BufferGeometry,
  Float32BufferAttribute,
  Uint32BufferAttribute,
  Vector3,
  Vector4,
} from "three";
import { NURBSCurve } from "three/examples/jsm/curves/NURBSCurve.js";
import { NURBSSurface } from "three/examples/jsm/curves/NURBSSurface.js";
import type {
  EditableNurbsCurveObject,
  EditableNurbsSurfaceObject,
  EditablePolygonMeshObject,
  NurbsObject,
  TessellationSettings,
  Vec3,
} from "./types";

export function tessellateObject(
  object: NurbsObject,
  settings: TessellationSettings,
): BufferGeometry | undefined {
  if (object.kind === "curve") {
    return tessellateCurve(object, settings.curveSegments);
  }
  if (object.kind === "surface") {
    return tessellateSurface(
      object,
      settings.surfaceSegmentsU,
      settings.surfaceSegmentsV,
    );
  }
  if (object.kind === "polygon-mesh") {
    return tessellatePolygonMesh(object);
  }
  if (object.kind === "locked-preview" && object.previewMesh) {
    return createPreviewMeshGeometry(object.previewMesh);
  }
  if (object.bbox) {
    return createBoundingBoxGeometry(object.bbox.min, object.bbox.max);
  }

  return undefined;
}

export function tessellateCurve(
  object: EditableNurbsCurveObject,
  segments: number,
): BufferGeometry {
  const curve = new NURBSCurve(
    object.degree,
    object.knots,
    object.controlPoints.map(
      (point) =>
        new Vector4(
          point.position[0],
          point.position[1],
          point.position[2],
          point.weight,
        ),
    ),
  );
  const points = curve.getPoints(Math.max(2, segments));
  return new BufferGeometry().setFromPoints(points);
}

export function tessellateSurface(
  object: EditableNurbsSurfaceObject,
  segmentsU: number,
  segmentsV: number,
): BufferGeometry {
  const surface = new NURBSSurface(
    object.degreeU,
    object.degreeV,
    object.knotsU,
    object.knotsV,
    object.controlGrid.map((column) =>
      column.map(
        (point) =>
          new Vector4(
            point.position[0],
            point.position[1],
            point.position[2],
            point.weight,
          ),
      ),
    ),
  );

  const safeU = Math.max(2, segmentsU);
  const safeV = Math.max(2, segmentsV);
  const positions: number[] = [];
  const indices: number[] = [];
  const target = new Vector3();

  for (let v = 0; v <= safeV; v += 1) {
    for (let u = 0; u <= safeU; u += 1) {
      surface.getPoint(u / safeU, v / safeV, target);
      positions.push(target.x, target.y, target.z);
    }
  }

  for (let v = 0; v < safeV; v += 1) {
    for (let u = 0; u < safeU; u += 1) {
      const a = v * (safeU + 1) + u;
      const b = a + 1;
      const c = a + safeU + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createControlCageGeometry(object: NurbsObject): BufferGeometry {
  const segments: number[] = [];

  if (object.kind === "curve") {
    for (let i = 0; i < object.controlPoints.length - 1; i += 1) {
      pushSegment(
        segments,
        object.controlPoints[i].position,
        object.controlPoints[i + 1].position,
      );
    }
  }

  if (object.kind === "surface") {
    const uCount = object.controlGrid.length;
    const vCount = object.controlGrid[0]?.length ?? 0;
    for (let u = 0; u < uCount; u += 1) {
      for (let v = 0; v < vCount - 1; v += 1) {
        pushSegment(
          segments,
          object.controlGrid[u][v].position,
          object.controlGrid[u][v + 1].position,
        );
      }
    }
    for (let u = 0; u < uCount - 1; u += 1) {
      for (let v = 0; v < vCount; v += 1) {
        pushSegment(
          segments,
          object.controlGrid[u][v].position,
          object.controlGrid[u + 1][v].position,
        );
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(segments, 3));
  return geometry;
}

export function getObjectControlPoints(object: NurbsObject) {
  if (object.kind === "curve") return object.controlPoints;
  if (object.kind === "surface") return object.controlGrid.flat();
  return [];
}

export function tessellatePolygonMesh(
  object: EditablePolygonMeshObject,
): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(
      object.vertices.flatMap((vertex) => vertex.position),
      3,
    ),
  );
  geometry.setIndex(new Uint32BufferAttribute(object.indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createPolygonWireGeometry(
  object: EditablePolygonMeshObject,
): BufferGeometry {
  const segments: number[] = [];
  for (let i = 0; i < object.indices.length; i += 3) {
    const a = object.vertices[object.indices[i]];
    const b = object.vertices[object.indices[i + 1]];
    const c = object.vertices[object.indices[i + 2]];
    if (!a || !b || !c) continue;
    pushSegment(segments, a.position, b.position);
    pushSegment(segments, b.position, c.position);
    pushSegment(segments, c.position, a.position);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(segments, 3));
  return geometry;
}

function pushSegment(target: number[], from: Vec3, to: Vec3): void {
  target.push(from[0], from[1], from[2], to[0], to[1], to[2]);
}

function createBoundingBoxGeometry(min: Vec3, max: Vec3): BufferGeometry {
  const [x0, y0, z0] = min;
  const [x1, y1, z1] = max;
  const corners: Vec3[] = [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y1, z0],
    [x0, y1, z0],
    [x0, y0, z1],
    [x1, y0, z1],
    [x1, y1, z1],
    [x0, y1, z1],
  ];
  const edges = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 4],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  const positions: number[] = [];

  for (const [from, to] of edges) {
    pushSegment(positions, corners[from], corners[to]);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  return geometry;
}

function createPreviewMeshGeometry(previewMesh: {
  positions: number[];
  indices: number[];
}): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(previewMesh.positions, 3),
  );
  geometry.setIndex(new Uint32BufferAttribute(previewMesh.indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}
