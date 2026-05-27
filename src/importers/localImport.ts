import type { ImportResult, NurbsDocument } from "../domain/types";
import {
  createDefaultDocument,
  parseDocumentJson,
} from "../domain/document";
import { importGltfFile } from "./gltfImport";
import { importRhino3dmFile } from "./rhino3dmImport";

export async function importLocalFile(file: File): Promise<ImportResult> {
  const extension = file.name.split(".").pop()?.toLowerCase();

  if (extension === "json") {
    const document = parseDocumentJson(await file.text(), file.name);
    const summary = summarizeNativeDocument(file.name, document);
    return {
      document: {
        ...document,
        importedFrom: file.name,
        lastImport: summary,
      },
      summary,
    };
  }

  if (extension === "3dm") {
    return importRhino3dmFile(file);
  }

  if (extension === "glb" || extension === "gltf") {
    return importGltfFile(file, extension);
  }

  const fallback = createDefaultDocument();
  const summary = {
    fileName: file.name,
    editable: 0,
    locked: 0,
    skipped: 1,
    warnings: [`${file.name} is not a supported .json or .3dm file.`],
  };

  return {
    document: {
      ...fallback,
      objects: [],
      selection: {
        objectIds: [],
        activeObjectId: undefined,
        controlPoints: [],
        polygonVertices: [],
      },
      importedFrom: file.name,
      lastImport: summary,
    },
    summary,
  };
}

function summarizeNativeDocument(
  fileName: string,
  document: NurbsDocument,
): ImportResult["summary"] {
  const editable = document.objects.filter(
    (object) => object.kind === "curve" || object.kind === "surface",
  ).length;
  const locked = document.objects.filter(
    (object) => object.kind === "locked-preview",
  ).length;

  return {
    fileName,
    editable,
    locked,
    skipped: 0,
    warnings: [],
  };
}
