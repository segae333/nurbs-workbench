import { BufferGeometry, Matrix4, Mesh } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  DEFAULT_TESSELLATION,
  identityTransform,
  makeId,
  createPolygonVertex,
} from "../domain/document";
import type {
  EditablePolygonMeshObject,
  ImportResult,
  NurbsObject,
} from "../domain/types";

export async function importGltfFile(
  file: File,
  extension: "glb" | "gltf",
): Promise<ImportResult> {
  const loader = new GLTFLoader();
  const arrayBuffer = await file.arrayBuffer();
  const gltf = await loader.parseAsync(arrayBuffer, "");
  const objects: NurbsObject[] = [];
  const warnings: string[] = [];

  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((node) => {
    if (!(node instanceof Mesh) || !node.geometry) return;
    const object = polygonMeshFromBufferGeometry(
      node.geometry,
      node.matrixWorld,
      node.name || `GLB Mesh ${objects.length + 1}`,
      extension,
    );
    if (object) objects.push(object);
  });

  if (objects.length === 0) {
    warnings.push(`${file.name} did not contain readable polygon meshes.`);
  }

  const summary = {
    fileName: file.name,
    editable: objects.length,
    locked: 0,
    skipped: objects.length === 0 ? 1 : 0,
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

export function polygonMeshFromBufferGeometry(
  geometry: BufferGeometry,
  matrixWorld: Matrix4,
  name: string,
  sourceType: EditablePolygonMeshObject["sourceType"],
): EditablePolygonMeshObject | undefined {
  const source = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const position = source.getAttribute("position");
  if (!position || position.count < 3) return undefined;

  const vertices = [];
  const indices = [];

  for (let i = 0; i < position.count; i += 1) {
    const point = [position.getX(i), position.getY(i), position.getZ(i)] as [
      number,
      number,
      number,
    ];
    const transformed = pointToWorld(point, matrixWorld);
    vertices.push(createPolygonVertex(transformed, "glv"));
    indices.push(i);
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
    indices,
  };
}

function pointToWorld(
  point: [number, number, number],
  matrixWorld: Matrix4,
): [number, number, number] {
  const e = matrixWorld.elements;
  const x = point[0];
  const y = point[1];
  const z = point[2];
  return [
    e[0] * x + e[4] * y + e[8] * z + e[12],
    e[1] * x + e[5] * y + e[9] * z + e[13],
    e[2] * x + e[6] * y + e[10] * z + e[14],
  ];
}
