declare module 'exceljs/dist/exceljs.min.js';
declare module '*.wasm?url' {
  const url: string;
  export default url;
}
