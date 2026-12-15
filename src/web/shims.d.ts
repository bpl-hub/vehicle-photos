declare module 'exceljs/dist/exceljs.min.js';
declare module '*.wasm?url' {
  const url: string;
  export default url;
}
/** Build time (ISO, UTC), set by vite.config.ts. Shown as the app version in the field menu ☰. */
declare const __APP_BUILD__: string;
