# NURBS Workbench

A browser-based NURBS and mesh editing workbench built with React, Three.js, React Three Fiber, and rhino3dm.

NURBS Workbench lets you import local `.3dm`, `.glb`, `.gltf`, and native JSON files, inspect editable geometry, adjust object transforms, edit NURBS control points and weights, manipulate polygon mesh vertices, and save the current document back to JSON.

## Features

- Import Rhino `.3dm` files with editable NURBS curves, NURBS surfaces, Brep surface previews, and polygon meshes
- Import `.glb` and `.gltf` mesh files as editable polygon meshes
- Edit object transforms with translate, rotate, and scale controls
- Select and edit NURBS control points
- Adjust NURBS point weights
- Select and move polygon mesh vertices
- Tune curve and surface tessellation density
- Undo and redo document edits
- Save and reload native project JSON
- Built-in demo scene for quick testing

## Supported Geometry

| Source | Behavior |
| --- | --- |
| Native JSON | Restores saved NURBS Workbench documents |
| Rhino `.3dm` NURBS curves | Imported as editable curves |
| Rhino `.3dm` NURBS surfaces | Imported as editable surfaces |
| Rhino `.3dm` Breps | Editable when convertible to a surface; otherwise imported as mesh/preview |
| Rhino `.3dm` meshes | Imported as editable polygon meshes |
| `.glb` / `.gltf` meshes | Imported as editable polygon meshes |

Some unsupported Rhino geometry is preserved as a locked preview when possible.

## Tech Stack

- React
- TypeScript
- Vite
- Three.js
- React Three Fiber
- Drei
- rhino3dm
- Zustand
- Immer
- Vitest
- Playwright

## Getting Started

```bash
npm install
npm run dev
```

Then open the local Vite URL in your browser.

## Scripts

```bash
npm run dev        # Start the development server
npm run build      # Type-check and build for production
npm test           # Run unit tests
npm run test:e2e   # Run Playwright tests
npm run preview    # Preview the production build
```

## Project Structure

```text
src/
  components/   # Toolbar, panels, viewport, and editor UI
  domain/       # Document model, tessellation, geometry helpers
  importers/    # Local JSON, Rhino 3DM, GLB, and GLTF import logic
  store/        # Zustand editor state, selection, transforms, undo/redo
tests/e2e/      # Browser-level editor tests
```

## Current Limitations

- This is a local browser editor, not a full CAD system.
- Export is currently focused on the native JSON document format.
- Advanced Rhino object types may import as locked previews or polygon meshes.
- Editing operations are centered on transforms, control points, weights, tessellation, and mesh vertices.

## Validation

The current project passes:

```bash
npm test
npm run build
```

Production build may show a large chunk warning because Three.js and rhino3dm are bundled into the app.

## License

MIT
