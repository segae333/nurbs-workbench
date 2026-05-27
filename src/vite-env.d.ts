/// <reference types="vite/client" />

declare module "*.wasm?url" {
  const src: string;
  export default src;
}

declare module "rhino3dm/rhino3dm.module.js" {
  const rhino3dm: (options?: unknown) => Promise<any>;
  export default rhino3dm;
}
