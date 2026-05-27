import { expect, test } from "@playwright/test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import rhino3dm from "rhino3dm";

test("renders the NURBS editor viewport and panels", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Objects")).toBeVisible();
  await expect(page.getByText("Inspector")).toBeVisible();
  await expect(page.locator("canvas")).toBeVisible();

  const canvasBox = await page.locator("canvas").boundingBox();
  expect(canvasBox?.width).toBeGreaterThanOrEqual(300);
  expect(canvasBox?.height).toBeGreaterThanOrEqual(300);

  const canvasShot = await page.locator("canvas").screenshot();
  expect(canvasShot.byteLength).toBeGreaterThan(1000);

  await expect(
    page.getByRole("button", { name: "Demo NURBS Surface surface" }),
  ).toBeVisible();
});

test("imports a local 3dm Brep surface as an editable NURBS surface", async ({
  page,
}) => {
  const fixturePath = await createBrepSurface3dm();

  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(fixturePath);

  await expect(
    page.getByRole("button", { name: "Brep Surface surface" }),
  ).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/editable 1 \/ locked 0 \/ skipped 0/)).toBeVisible({
    timeout: 15000,
  });
});

test("restores the built-in example after importing a local file", async ({
  page,
}) => {
  const fixturePath = await createBrepSurface3dm();

  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(fixturePath);
  await expect(
    page.getByRole("button", { name: "Brep Surface surface" }),
  ).toBeVisible({ timeout: 15000 });

  await page.getByRole("button", { name: "Load example" }).click();

  await expect(
    page.getByRole("button", { name: "Demo NURBS Surface surface" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Demo Weighted Curve curve" }),
  ).toBeVisible();
});

test("imports a local 3dm mesh as an editable polygon mesh", async ({ page }) => {
  const fixturePath = await createMesh3dm();

  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(fixturePath);

  await expect(
    page.getByRole("button", { name: "Locked Mesh polygon-mesh" }),
  ).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/editable 1 \/ locked 0 \/ skipped 0/)).toBeVisible({
    timeout: 15000,
  });
});

test("imports a local glb mesh as an editable polygon mesh", async ({ page }) => {
  const fixturePath = await createGlbMesh();

  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(fixturePath);

  await expect(
    page.getByRole("button", { name: "GLB_Triangle polygon-mesh" }),
  ).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/editable 1 \/ locked 0 \/ skipped 0/)).toBeVisible({
    timeout: 15000,
  });
});

async function createBrepSurface3dm(): Promise<string> {
  const rhino = await rhino3dm();
  const surface = rhino.NurbsSurface.create(3, false, 4, 4, 4, 4);

  for (let u = 0; u < 4; u += 1) {
    for (let v = 0; v < 4; v += 1) {
      surface.points().set(u, v, [u - 1.5, Math.sin(u + v) * 0.35, v - 1.5, 1]);
    }
  }

  surface.knotsU().createUniformKnots(1);
  surface.knotsV().createUniformKnots(1);

  const brep = rhino.Brep.createFromSurface(surface);
  const document = new rhino.File3dm();
  const attributes = new rhino.ObjectAttributes();
  attributes.name = "Brep Surface";
  document.objects().addBrep(brep, attributes);

  const fixturePath = path.join(os.tmpdir(), `nurbs-editor-${Date.now()}.3dm`);
  await fs.writeFile(fixturePath, document.toByteArray());
  return fixturePath;
}

async function createMesh3dm(): Promise<string> {
  const rhino = await rhino3dm();
  const mesh = new rhino.Mesh();

  mesh.vertices().add(-1, 0, -1);
  mesh.vertices().add(1, 0, -1);
  mesh.vertices().add(1, 0, 1);
  mesh.vertices().add(-1, 0, 1);
  mesh.vertices().add(0, 1.25, 0);
  mesh.faces().addQuadFace(0, 1, 2, 3);
  mesh.faces().addTriFace(0, 1, 4);
  mesh.faces().addTriFace(1, 2, 4);
  mesh.faces().addTriFace(2, 3, 4);
  mesh.faces().addTriFace(3, 0, 4);

  const document = new rhino.File3dm();
  const attributes = new rhino.ObjectAttributes();
  attributes.name = "Locked Mesh";
  document.objects().addMesh(mesh, attributes);

  const fixturePath = path.join(os.tmpdir(), `nurbs-editor-mesh-${Date.now()}.3dm`);
  await fs.writeFile(fixturePath, document.toByteArray());
  return fixturePath;
}

async function createGlbMesh(): Promise<string> {
  const positions = new Float32Array([
    -1, 0, 0,
    1, 0, 0,
    0, 1.25, 0,
  ]);
  const indices = new Uint16Array([0, 1, 2]);
  const bin = Buffer.concat([
    Buffer.from(positions.buffer),
    Buffer.from(indices.buffer),
  ]);
  const json = {
    asset: { version: "2.0", generator: "nurbs-editor-test" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: "GLB Triangle" }],
    meshes: [
      {
        primitives: [
          {
            attributes: { POSITION: 0 },
            indices: 1,
          },
        ],
      },
    ],
    buffers: [{ byteLength: bin.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positions.byteLength, target: 34962 },
      {
        buffer: 0,
        byteOffset: positions.byteLength,
        byteLength: indices.byteLength,
        target: 34963,
      },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: "VEC3",
        min: [-1, 0, 0],
        max: [1, 1.25, 0],
      },
      {
        bufferView: 1,
        componentType: 5123,
        count: 3,
        type: "SCALAR",
      },
    ],
  };
  const glb = createGlbBuffer(json, bin);
  const fixturePath = path.join(os.tmpdir(), `nurbs-editor-glb-${Date.now()}.glb`);
  await fs.writeFile(fixturePath, glb);
  return fixturePath;
}

function createGlbBuffer(json: object, bin: Buffer): Buffer {
  const jsonBuffer = padChunk(Buffer.from(JSON.stringify(json), "utf8"), 0x20);
  const binBuffer = padChunk(bin, 0x00);
  const totalLength = 12 + 8 + jsonBuffer.length + 8 + binBuffer.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBuffer.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binBuffer.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonHeader, jsonBuffer, binHeader, binBuffer]);
}

function padChunk(buffer: Buffer, padByte: number): Buffer {
  const padding = (4 - (buffer.length % 4)) % 4;
  return padding === 0
    ? buffer
    : Buffer.concat([buffer, Buffer.alloc(padding, padByte)]);
}
