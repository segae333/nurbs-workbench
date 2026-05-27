import { describe, expect, it } from "vitest";
import { createDefaultDocument, cloneDocument } from "./document";
import { tessellateCurve, tessellateSurface } from "./tessellate";

describe("NURBS tessellation", () => {
  it("creates non-empty geometry for demo curve and surface", () => {
    const document = createDefaultDocument();
    const surface = document.objects.find((object) => object.kind === "surface");
    const curve = document.objects.find((object) => object.kind === "curve");

    expect(surface?.kind).toBe("surface");
    expect(curve?.kind).toBe("curve");

    if (surface?.kind !== "surface" || curve?.kind !== "curve") {
      throw new Error("Demo document is missing editable NURBS objects.");
    }

    const surfaceGeometry = tessellateSurface(surface, 12, 12);
    const curveGeometry = tessellateCurve(curve, 24);

    expect(surfaceGeometry.getAttribute("position").count).toBeGreaterThan(0);
    expect(curveGeometry.getAttribute("position").count).toBeGreaterThan(0);
  });

  it("changes surface geometry after a control point move", () => {
    const document = createDefaultDocument();
    const surface = document.objects.find((object) => object.kind === "surface");
    if (surface?.kind !== "surface") throw new Error("Missing surface");

    const before = Array.from(
      tessellateSurface(surface, 10, 10).getAttribute("position").array,
    );
    const editedDocument = cloneDocument(document);
    const editedSurface = editedDocument.objects.find(
      (object) => object.id === surface.id,
    );
    if (editedSurface?.kind !== "surface") throw new Error("Missing edited surface");
    editedSurface.controlGrid[1][1].position[1] += 2;

    const after = Array.from(
      tessellateSurface(editedSurface, 10, 10).getAttribute("position").array,
    );
    expect(hasCoordinateChange(before, after)).toBe(true);
  });

  it("changes curve geometry after a weight edit", () => {
    const document = createDefaultDocument();
    const curve = document.objects.find((object) => object.kind === "curve");
    if (curve?.kind !== "curve") throw new Error("Missing curve");

    const before = tessellateCurve(curve, 32).getAttribute("position").array[16];
    curve.controlPoints[1].weight = 4;
    const after = tessellateCurve(curve, 32).getAttribute("position").array[16];

    expect(after).not.toBe(before);
  });
});

function hasCoordinateChange(before: number[], after: number[]): boolean {
  return before.some((value, index) => Math.abs(value - after[index]) > 1e-5);
}
