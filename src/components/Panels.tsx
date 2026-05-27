import { useMemo } from "react";
import {
  getActiveObject,
  getControlPoint,
  getPolygonVertex,
  serializeDocument,
} from "../domain/document";
import type {
  ControlPointRef,
  ImportSummary,
  ToolMode,
  TransformMode,
  TransformState,
  Vec3,
} from "../domain/types";
import { useEditorStore } from "../store/editorStore";
import {
  CursorIcon,
  ExampleIcon,
  FolderIcon,
  MoveIcon,
  PointIcon,
  RedoIcon,
  RotateIcon,
  SaveIcon,
  ScaleIcon,
  UndoIcon,
} from "./Icons";

interface TopToolbarProps {
  onOpen: () => void;
  onLoadExample: () => void;
  onSave: () => void;
}

export function TopToolbar({ onOpen, onLoadExample, onSave }: TopToolbarProps) {
  const toolMode = useEditorStore((state) => state.toolMode);
  const transformMode = useEditorStore((state) => state.transformMode);
  const past = useEditorStore((state) => state.past);
  const future = useEditorStore((state) => state.future);
  const setToolMode = useEditorStore((state) => state.setToolMode);
  const setTransformMode = useEditorStore((state) => state.setTransformMode);
  const undo = useEditorStore((state) => state.undo);
  const redo = useEditorStore((state) => state.redo);

  return (
    <header className="topbar">
      <div className="toolbar-group">
        <IconButton label="Open" onClick={onOpen}>
          <FolderIcon />
        </IconButton>
        <IconButton label="Load example" onClick={onLoadExample}>
          <ExampleIcon />
        </IconButton>
        <IconButton label="Save JSON" onClick={onSave}>
          <SaveIcon />
        </IconButton>
      </div>
      <div className="toolbar-group">
        <IconButton label="Undo" onClick={undo} disabled={past.length === 0}>
          <UndoIcon />
        </IconButton>
        <IconButton label="Redo" onClick={redo} disabled={future.length === 0}>
          <RedoIcon />
        </IconButton>
      </div>
      <SegmentedGroup>
        <IconButton
          label="Object mode"
          selected={toolMode === "object"}
          onClick={() => setToolMode("object")}
        >
          <CursorIcon />
        </IconButton>
        <IconButton
          label="Control point mode"
          selected={toolMode === "control-point"}
          onClick={() => setToolMode("control-point")}
        >
          <PointIcon />
        </IconButton>
        <button
          className={`icon-button text-icon ${toolMode === "weight" ? "is-selected" : ""}`}
          title="Weight mode"
          aria-label="Weight mode"
          onClick={() => setToolMode("weight")}
        >
          W
        </button>
        <button
          className={`icon-button text-icon ${toolMode === "polygon-vertex" ? "is-selected" : ""}`}
          title="Polygon vertex mode"
          aria-label="Polygon vertex mode"
          onClick={() => setToolMode("polygon-vertex")}
        >
          V
        </button>
      </SegmentedGroup>
      <SegmentedGroup>
        <IconButton
          label="Translate"
          selected={transformMode === "translate"}
          onClick={() => setTransformMode("translate")}
        >
          <MoveIcon />
        </IconButton>
        <IconButton
          label="Rotate"
          selected={transformMode === "rotate"}
          onClick={() => setTransformMode("rotate")}
        >
          <RotateIcon />
        </IconButton>
        <IconButton
          label="Scale"
          selected={transformMode === "scale"}
          onClick={() => setTransformMode("scale")}
        >
          <ScaleIcon />
        </IconButton>
      </SegmentedGroup>
    </header>
  );
}

export function ObjectTree() {
  const objects = useEditorStore((state) => state.document.objects);
  const selection = useEditorStore((state) => state.document.selection);
  const selectObject = useEditorStore((state) => state.selectObject);

  return (
    <aside className="side-panel left-panel">
      <div className="panel-heading">
        <span>Objects</span>
        <span className="panel-count">{objects.length}</span>
      </div>
      <div className="object-list">
        {objects.map((object) => (
          <button
            key={object.id}
            className={`object-row ${selection.objectIds.includes(object.id) ? "is-selected" : ""}`}
            onClick={(event) => selectObject(object.id, event.shiftKey)}
          >
            <span className={`object-kind ${object.kind}`} />
            <span className="object-name">{object.name}</span>
            <span className="object-badge">
              {object.kind === "locked-preview" ? "preview" : object.kind}
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}

export function Inspector() {
  const document = useEditorStore((state) => state.document);
  const activeObject = getActiveObject(document);
  const updateObjectTransform = useEditorStore((state) => state.updateObjectTransform);
  const updateSingleControlPoint = useEditorStore(
    (state) => state.updateSingleControlPoint,
  );
  const updateSinglePolygonVertex = useEditorStore(
    (state) => state.updateSinglePolygonVertex,
  );
  const updateSelectedWeight = useEditorStore((state) => state.updateSelectedWeight);
  const updateTessellation = useEditorStore((state) => state.updateTessellation);
  const selectedPointRefs = document.selection.controlPoints;
  const selectedPoints = selectedPointRefs
    .map((ref) => getControlPoint(document, ref))
    .filter((point): point is NonNullable<typeof point> => Boolean(point));
  const selectedWeight = useMemo(() => {
    if (selectedPoints.length === 0) return 1;
    return (
      selectedPoints.reduce((sum, point) => sum + point.weight, 0) /
      selectedPoints.length
    );
  }, [selectedPoints]);
  const singlePointRef = selectedPointRefs.length === 1 ? selectedPointRefs[0] : undefined;
  const singlePoint = singlePointRef ? selectedPoints[0] : undefined;
  const selectedVertexRefs = document.selection.polygonVertices;
  const selectedVertices = selectedVertexRefs
    .map((ref) => getPolygonVertex(document, ref))
    .filter((vertex): vertex is NonNullable<typeof vertex> => Boolean(vertex));
  const singleVertexRef =
    selectedVertexRefs.length === 1 ? selectedVertexRefs[0] : undefined;
  const singleVertex = singleVertexRef ? selectedVertices[0] : undefined;

  return (
    <aside className="side-panel right-panel">
      <div className="panel-heading">
        <span>Inspector</span>
      </div>
      {activeObject ? (
        <div className="inspector-stack">
          <section className="field-section">
            <div className="section-title">{activeObject.name}</div>
            <div className="meta-grid">
              <span>Type</span>
              <strong>{activeObject.kind}</strong>
              {activeObject.kind === "curve" ? (
                <>
                  <span>Degree</span>
                  <strong>{activeObject.degree}</strong>
                  <span>Points</span>
                  <strong>{activeObject.controlPoints.length}</strong>
                </>
              ) : null}
              {activeObject.kind === "surface" ? (
                <>
                  <span>Degree</span>
                  <strong>
                    {activeObject.degreeU} x {activeObject.degreeV}
                  </strong>
                  <span>Grid</span>
                  <strong>
                    {activeObject.controlGrid.length} x{" "}
                    {activeObject.controlGrid[0]?.length ?? 0}
                  </strong>
                </>
              ) : null}
              {activeObject.kind === "locked-preview" ? (
                <>
                  <span>Source</span>
                  <strong>{activeObject.sourceType}</strong>
                </>
              ) : null}
              {activeObject.kind === "polygon-mesh" ? (
                <>
                  <span>Source</span>
                  <strong>{activeObject.sourceType}</strong>
                  <span>Vertices</span>
                  <strong>{activeObject.vertices.length}</strong>
                  <span>Faces</span>
                  <strong>{Math.floor(activeObject.indices.length / 3)}</strong>
                </>
              ) : null}
            </div>
          </section>
          <TransformFields
            transform={activeObject.transform}
            onChange={(transform) => updateObjectTransform(activeObject.id, transform)}
          />
          {singlePoint && singlePointRef ? (
            <ControlPointFields
              pointRef={singlePointRef}
              position={singlePoint.position}
              weight={singlePoint.weight}
              onChange={updateSingleControlPoint}
            />
          ) : null}
          {singleVertex && singleVertexRef ? (
            <PolygonVertexFields
              vertexRef={singleVertexRef}
              position={singleVertex.position}
              onChange={updateSinglePolygonVertex}
            />
          ) : null}
          {selectedPoints.length > 0 ? (
            <section className="field-section">
              <div className="section-title">
                Weights <span>{selectedPoints.length}</span>
              </div>
              <label className="range-row">
                <input
                  type="range"
                  min="0.05"
                  max="5"
                  step="0.01"
                  value={selectedWeight}
                  onChange={(event) => updateSelectedWeight(Number(event.target.value))}
                />
                <input
                  type="number"
                  min="0.05"
                  step="0.01"
                  value={round(selectedWeight)}
                  onChange={(event) => updateSelectedWeight(Number(event.target.value))}
                />
              </label>
            </section>
          ) : null}
          <section className="field-section">
            <div className="section-title">Tessellation</div>
            <SliderField
              label="Curve"
              value={document.tessellation.curveSegments}
              min={8}
              max={160}
              step={1}
              onChange={(value) => updateTessellation({ curveSegments: value })}
            />
            <SliderField
              label="U"
              value={document.tessellation.surfaceSegmentsU}
              min={4}
              max={96}
              step={1}
              onChange={(value) => updateTessellation({ surfaceSegmentsU: value })}
            />
            <SliderField
              label="V"
              value={document.tessellation.surfaceSegmentsV}
              min={4}
              max={96}
              step={1}
              onChange={(value) => updateTessellation({ surfaceSegmentsV: value })}
            />
          </section>
        </div>
      ) : (
        <div className="empty-panel">No selection</div>
      )}
    </aside>
  );
}

export function StatusBar() {
  const document = useEditorStore((state) => state.document);
  const summary = document.lastImport;

  return (
    <footer className="statusbar">
      <span>{document.importedFrom ?? "demo"}</span>
      {summary ? <ImportSummaryView summary={summary} /> : null}
    </footer>
  );
}

export function serializeCurrentDocument() {
  return serializeDocument(useEditorStore.getState().document);
}

function ImportSummaryView({ summary }: { summary: ImportSummary }) {
  return (
    <span className="import-summary">
      editable {summary.editable} / locked {summary.locked} / skipped {summary.skipped}
      {summary.warnings.length > 0 ? ` / ${summary.warnings[0]}` : ""}
    </span>
  );
}

function TransformFields({
  transform,
  onChange,
}: {
  transform: TransformState;
  onChange: (transform: TransformState) => void;
}) {
  return (
    <section className="field-section">
      <div className="section-title">Transform</div>
      <Vec3Fields
        label="Position"
        value={transform.position}
        onChange={(position) => onChange({ ...transform, position })}
      />
      <Vec3Fields
        label="Rotation"
        value={transform.rotation.map(radToDeg) as Vec3}
        onChange={(rotation) => onChange({ ...transform, rotation: rotation.map(degToRad) as Vec3 })}
      />
      <Vec3Fields
        label="Scale"
        value={transform.scale}
        step={0.05}
        onChange={(scale) => onChange({ ...transform, scale })}
      />
    </section>
  );
}

function ControlPointFields({
  pointRef,
  position,
  weight,
  onChange,
}: {
  pointRef: ControlPointRef;
  position: Vec3;
  weight: number;
  onChange: (ref: ControlPointRef, patch: Partial<{ position: Vec3; weight: number }>) => void;
}) {
  return (
    <section className="field-section">
      <div className="section-title">Control Point</div>
      <Vec3Fields
        label="Position"
        value={position}
        onChange={(nextPosition) => onChange(pointRef, { position: nextPosition })}
      />
      <NumberField
        label="Weight"
        value={weight}
        step={0.01}
        min={0.05}
        onChange={(nextWeight) => onChange(pointRef, { weight: nextWeight })}
      />
    </section>
  );
}

function PolygonVertexFields({
  vertexRef,
  position,
  onChange,
}: {
  vertexRef: ControlPointRef;
  position: Vec3;
  onChange: (ref: ControlPointRef, position: Vec3) => void;
}) {
  return (
    <section className="field-section">
      <div className="section-title">Polygon Vertex</div>
      <Vec3Fields
        label="Position"
        value={position}
        onChange={(nextPosition) => onChange(vertexRef, nextPosition)}
      />
    </section>
  );
}

function Vec3Fields({
  label,
  value,
  step = 0.05,
  onChange,
}: {
  label: string;
  value: Vec3;
  step?: number;
  onChange: (value: Vec3) => void;
}) {
  return (
    <div className="vec-field">
      <span>{label}</span>
      {(["X", "Y", "Z"] as const).map((axis, index) => (
        <label key={axis} className="numeric-field compact">
          <span>{axis}</span>
          <input
            type="number"
            value={round(value[index])}
            step={step}
            onChange={(event) => {
              const next = [...value] as Vec3;
              next[index] = Number(event.target.value);
              onChange(next);
            }}
          />
        </label>
      ))}
    </div>
  );
}

function NumberField({
  label,
  value,
  min,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="numeric-field">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        step={step}
        value={round(value)}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="range-row">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function SegmentedGroup({ children }: { children: React.ReactNode }) {
  return <div className="toolbar-group segmented">{children}</div>;
}

function IconButton({
  label,
  selected,
  disabled,
  onClick,
  children,
}: {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      className={`icon-button ${selected ? "is-selected" : ""}`}
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function radToDeg(value: number): number {
  return (value * 180) / Math.PI;
}

function degToRad(value: number): number {
  return (value * Math.PI) / 180;
}

function round(value: number): number {
  return Number.isFinite(value) ? Number(value.toFixed(4)) : 0;
}
