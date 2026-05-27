import { useEffect, useMemo, useRef } from "react";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import {
  GizmoHelper,
  GizmoViewport,
  Grid,
  OrbitControls,
  TransformControls,
} from "@react-three/drei";
import {
  Color,
  DoubleSide,
  Group,
  Line,
  LineBasicMaterial,
  MeshStandardMaterial,
  Object3D,
} from "three";
import type { RefObject } from "react";
import {
  getActiveObject,
  getSelectedControlPointCentroid,
  getSelectedPolygonVertexCentroid,
} from "../domain/document";
import {
  createControlCageGeometry,
  createPolygonWireGeometry,
  getObjectControlPoints,
  tessellateObject,
} from "../domain/tessellate";
import type { ControlPointRef, NurbsObject, TransformState, Vec3 } from "../domain/types";
import { useEditorStore } from "../store/editorStore";

const selectedMaterial = new MeshStandardMaterial({
  color: new Color("#6ec7ff"),
  roughness: 0.48,
  metalness: 0.08,
  transparent: true,
  opacity: 0.82,
  side: DoubleSide,
});

const lockedMaterial = new LineBasicMaterial({ color: "#98a2b3" });

const lockedMeshMaterial = new MeshStandardMaterial({
  color: "#9ca8b8",
  roughness: 0.62,
  metalness: 0.02,
  transparent: true,
  opacity: 0.62,
  side: DoubleSide,
});

export function Viewport() {
  const selectObject = useEditorStore((state) => state.selectObject);

  return (
    <Canvas
      camera={{ position: [5.5, 4.25, 6], fov: 45, near: 0.05, far: 1000 }}
      className="editor-canvas"
      onPointerMissed={() => selectObject(undefined)}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: false }}
    >
      <color attach="background" args={["#11161d"]} />
      <ambientLight intensity={0.65} />
      <directionalLight position={[5, 8, 4]} intensity={1.8} />
      <directionalLight position={[-4, 5, -5]} intensity={0.55} color="#b9d9ff" />
      <Grid
        args={[24, 24]}
        cellSize={0.5}
        cellThickness={0.65}
        sectionSize={2}
        sectionThickness={1.1}
        fadeDistance={32}
        fadeStrength={1.4}
        cellColor="#334155"
        sectionColor="#64748b"
        infiniteGrid
      />
      <axesHelper args={[2.25]} />
      <SceneObjects />
      <EditorTransformControls />
      <Orbit />
      <GizmoHelper alignment="bottom-right" margin={[80, 70]}>
        <GizmoViewport axisColors={["#ff6b6b", "#62d394", "#6ea8ff"]} labelColor="#f8fafc" />
      </GizmoHelper>
    </Canvas>
  );
}

function Orbit() {
  const enabled = useEditorStore((state) => state.orbitEnabled);
  return <OrbitControls makeDefault enabled={enabled} />;
}

function SceneObjects() {
  const objects = useEditorStore((state) => state.document.objects);

  return (
    <>
      {objects.map((object) => (
        <NurbsObjectView key={object.id} object={object} />
      ))}
    </>
  );
}

function NurbsObjectView({ object }: { object: NurbsObject }) {
  const document = useEditorStore((state) => state.document);
  const toolMode = useEditorStore((state) => state.toolMode);
  const selectObject = useEditorStore((state) => state.selectObject);
  const selectControlPoint = useEditorStore((state) => state.selectControlPoint);
  const selectPolygonVertex = useEditorStore((state) => state.selectPolygonVertex);
  const selected = document.selection.objectIds.includes(object.id);
  const showControlCage = selected && object.kind !== "locked-preview";
  const showPolygonVertices = selected && object.kind === "polygon-mesh";
  const renderGeometry = useMemo(
    () => tessellateObject(object, document.tessellation),
    [object, document.tessellation],
  );
  const cageGeometry = useMemo(() => createControlCageGeometry(object), [object]);
  const polygonWireGeometry = useMemo(
    () => (object.kind === "polygon-mesh" ? createPolygonWireGeometry(object) : undefined),
    [object],
  );
  const objectMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        color: object.color,
        roughness: 0.52,
        metalness: 0.04,
        transparent: true,
        opacity: selected ? 0.9 : 0.72,
        side: DoubleSide,
      }),
    [object.color, selected],
  );
  const curveMaterial = useMemo(
    () => new LineBasicMaterial({ color: selected ? "#ffffff" : object.color }),
    [object.color, selected],
  );
  const curveLine = useMemo(
    () =>
      object.kind === "curve" && renderGeometry
        ? new Line(renderGeometry, curveMaterial)
        : undefined,
    [curveMaterial, object.kind, renderGeometry],
  );
  const cageMaterial = useMemo(
    () =>
      new LineBasicMaterial({
        color: selected ? "#f6d365" : "#7f8ea3",
        transparent: true,
        opacity: selected ? 0.95 : 0.55,
      }),
    [selected],
  );

  if (!object.visible) return null;

  const handleObjectClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    selectObject(object.id, event.nativeEvent.shiftKey);
  };

  return (
    <group
      position={object.transform.position}
      rotation={object.transform.rotation}
      scale={object.transform.scale}
    >
      {object.kind === "surface" && renderGeometry ? (
        <mesh geometry={renderGeometry} onClick={handleObjectClick}>
          <primitive object={selected ? selectedMaterial : objectMaterial} attach="material" />
        </mesh>
      ) : null}
      {curveLine ? (
        <primitive object={curveLine} onClick={handleObjectClick} />
      ) : null}
      {object.kind === "locked-preview" && object.previewMesh && renderGeometry ? (
        <mesh geometry={renderGeometry} onClick={handleObjectClick}>
          <primitive object={lockedMeshMaterial} attach="material" />
        </mesh>
      ) : null}
      {object.kind === "locked-preview" && !object.previewMesh && renderGeometry ? (
        <lineSegments geometry={renderGeometry} onClick={handleObjectClick}>
          <primitive object={lockedMaterial} attach="material" />
        </lineSegments>
      ) : null}
      {object.kind === "polygon-mesh" && renderGeometry ? (
        <mesh geometry={renderGeometry} onClick={handleObjectClick}>
          <primitive object={objectMaterial} attach="material" />
        </mesh>
      ) : null}
      {object.kind === "polygon-mesh" && polygonWireGeometry ? (
        <lineSegments geometry={polygonWireGeometry}>
          <primitive object={cageMaterial} attach="material" />
        </lineSegments>
      ) : null}
      {showControlCage ? (
        <lineSegments geometry={cageGeometry}>
          <primitive object={cageMaterial} attach="material" />
        </lineSegments>
      ) : null}
      {showControlCage
        ? getObjectControlPoints(object).map((point) => {
            const pointRef: ControlPointRef = {
              objectId: object.id,
              pointId: point.id,
            };
            const pointSelected = document.selection.controlPoints.some(
              (ref) => ref.objectId === object.id && ref.pointId === point.id,
            );
            return (
              <mesh
                key={point.id}
                position={point.position}
                onClick={(event) => {
                  event.stopPropagation();
                  selectControlPoint(pointRef, event.nativeEvent.shiftKey);
                }}
              >
                <sphereGeometry args={[pointSelected ? 0.075 : 0.052, 18, 12]} />
                <meshStandardMaterial
                  color={pointSelected ? "#ffef8a" : toolMode === "weight" ? "#ff9f6e" : "#e5edf7"}
                  emissive={pointSelected ? "#6b5300" : "#000000"}
                  roughness={0.35}
                />
              </mesh>
            );
          })
        : null}
      {showPolygonVertices
        ? object.vertices.map((vertex) => {
            const vertexRef: ControlPointRef = {
              objectId: object.id,
              pointId: vertex.id,
            };
            const vertexSelected = document.selection.polygonVertices.some(
              (ref) => ref.objectId === object.id && ref.pointId === vertex.id,
            );
            return (
              <mesh
                key={vertex.id}
                position={vertex.position}
                onClick={(event) => {
                  event.stopPropagation();
                  selectPolygonVertex(vertexRef, event.nativeEvent.shiftKey);
                }}
              >
                <boxGeometry args={[vertexSelected ? 0.1 : 0.07, vertexSelected ? 0.1 : 0.07, vertexSelected ? 0.1 : 0.07]} />
                <meshStandardMaterial
                  color={vertexSelected ? "#ffef8a" : "#67d4c2"}
                  emissive={vertexSelected ? "#4c3e00" : "#000000"}
                  roughness={0.4}
                />
              </mesh>
            );
          })
        : null}
    </group>
  );
}

function EditorTransformControls() {
  const document = useEditorStore((state) => state.document);
  const toolMode = useEditorStore((state) => state.toolMode);
  const transformMode = useEditorStore((state) => state.transformMode);
  const dragBaseline = useEditorStore((state) => state.dragBaseline);
  const beginObjectDrag = useEditorStore((state) => state.beginObjectDrag);
  const previewObjectTransform = useEditorStore((state) => state.previewObjectTransform);
  const beginControlPointDrag = useEditorStore((state) => state.beginControlPointDrag);
  const previewControlPointDrag = useEditorStore((state) => state.previewControlPointDrag);
  const beginPolygonVertexDrag = useEditorStore((state) => state.beginPolygonVertexDrag);
  const previewPolygonVertexDrag = useEditorStore((state) => state.previewPolygonVertexDrag);
  const finishDrag = useEditorStore((state) => state.finishDrag);
  const proxyRef = useRef<Group>(null);
  const activeObject = getActiveObject(document);
  const selectedPointCentroid = getSelectedControlPointCentroid(document);
  const selectedPolygonCentroid = getSelectedPolygonVertexCentroid(document);
  const hasPointTarget =
    toolMode === "control-point" && document.selection.controlPoints.length > 0;
  const hasPolygonVertexTarget =
    toolMode === "polygon-vertex" && document.selection.polygonVertices.length > 0;
  const hasObjectTarget = toolMode === "object" && Boolean(activeObject);
  const enabled = hasPointTarget || hasPolygonVertexTarget || hasObjectTarget;

  useEffect(() => {
    const proxy = proxyRef.current;
    if (!proxy || dragBaseline || !enabled) return;

    if (hasPointTarget && selectedPointCentroid) {
      proxy.position.set(...selectedPointCentroid);
      proxy.rotation.set(0, 0, 0);
      proxy.scale.set(1, 1, 1);
    } else if (hasPolygonVertexTarget && selectedPolygonCentroid) {
      proxy.position.set(...selectedPolygonCentroid);
      proxy.rotation.set(0, 0, 0);
      proxy.scale.set(1, 1, 1);
    } else if (activeObject) {
      proxy.position.set(...activeObject.transform.position);
      proxy.rotation.set(...activeObject.transform.rotation);
      proxy.scale.set(...activeObject.transform.scale);
    }
  }, [
    activeObject,
    dragBaseline,
    enabled,
    hasPointTarget,
    hasPolygonVertexTarget,
    selectedPolygonCentroid,
    selectedPointCentroid,
  ]);

  const onMouseDown = () => {
    const proxy = proxyRef.current;
    if (!proxy) return;

    if (hasPointTarget && selectedPointCentroid) {
      beginControlPointDrag(selectedPointCentroid);
    } else if (hasPolygonVertexTarget && selectedPolygonCentroid) {
      beginPolygonVertexDrag(selectedPolygonCentroid);
    } else if (activeObject) {
      beginObjectDrag(activeObject.id);
    }
  };

  const onObjectChange = () => {
    const proxy = proxyRef.current;
    if (!proxy) return;
    const baseline = useEditorStore.getState().dragBaseline;

    if (baseline?.kind === "control-points") {
      previewControlPointDrag([
        proxy.position.x - baseline.origin[0],
        proxy.position.y - baseline.origin[1],
        proxy.position.z - baseline.origin[2],
      ]);
    } else if (baseline?.kind === "polygon-vertices") {
      previewPolygonVertexDrag([
        proxy.position.x - baseline.origin[0],
        proxy.position.y - baseline.origin[1],
        proxy.position.z - baseline.origin[2],
      ]);
    } else if (baseline?.kind === "object") {
      previewObjectTransform(baseline.objectId, transformFromObject(proxy));
    }
  };

  return (
    <>
      <group ref={proxyRef} />
      {enabled ? (
        <TransformControls
          object={proxyRef as RefObject<Object3D>}
          mode={hasPointTarget || hasPolygonVertexTarget ? "translate" : transformMode}
          size={0.78}
          space="local"
          onMouseDown={onMouseDown}
          onObjectChange={onObjectChange}
          onMouseUp={finishDrag}
        />
      ) : null}
    </>
  );
}

function transformFromObject(object: Object3D): TransformState {
  return {
    position: [object.position.x, object.position.y, object.position.z],
    rotation: [object.rotation.x, object.rotation.y, object.rotation.z],
    scale: [object.scale.x, object.scale.y, object.scale.z],
  };
}
