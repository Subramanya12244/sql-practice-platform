/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** PGlite's own files with their sizes, from the pgliteFiles plugin (vite.site.config.ts). */
declare module "virtual:pglite-files" {
  export const engineFiles: import("./site/lib/pgliteEngine").EngineFiles;
}
