import { useRef, useState } from "react";
import { createDefaultDocument } from "./domain/document";
import { importLocalFile } from "./importers/localImport";
import { useEditorStore } from "./store/editorStore";
import {
  Inspector,
  ObjectTree,
  serializeCurrentDocument,
  StatusBar,
  TopToolbar,
} from "./components/Panels";
import { Viewport } from "./components/Viewport";

export function App() {
  const inputRef = useRef<HTMLInputElement>(null);
  const replaceDocument = useEditorStore((state) => state.replaceDocument);
  const [dropActive, setDropActive] = useState(false);
  const [busy, setBusy] = useState(false);

  const importFiles = async (files: FileList | File[]) => {
    const [file] = Array.from(files);
    if (!file) return;

    setBusy(true);
    try {
      const result = await importLocalFile(file);
      replaceDocument(result.document, result.summary);
    } catch (error) {
      console.error(error);
      window.alert(error instanceof Error ? error.message : "Import failed.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const saveDocument = () => {
    const blob = new Blob([serializeCurrentDocument()], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "nurbs-editor-project.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const loadExample = () => {
    replaceDocument(createDefaultDocument());
  };

  return (
    <div
      className={`app-shell ${dropActive ? "is-drop-active" : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        setDropActive(true);
      }}
      onDragLeave={() => setDropActive(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDropActive(false);
        void importFiles(event.dataTransfer.files);
      }}
    >
      <input
        ref={inputRef}
        className="hidden-file-input"
        type="file"
        accept=".3dm,.json,.glb,.gltf,application/json,model/gltf-binary,model/gltf+json"
        onChange={(event) => {
          if (event.target.files) void importFiles(event.target.files);
        }}
      />
      <TopToolbar
        onOpen={() => inputRef.current?.click()}
        onLoadExample={loadExample}
        onSave={saveDocument}
      />
      <main className="workspace">
        <ObjectTree />
        <section className="viewport-panel">
          <Viewport />
          {busy ? <div className="busy-layer">Importing</div> : null}
          {dropActive ? <div className="drop-layer">Import</div> : null}
        </section>
        <Inspector />
      </main>
      <StatusBar />
    </div>
  );
}
