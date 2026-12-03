// Vite's raw loader lets integration tests use the actual page markup.
declare module "*.html?raw" {
  var markup: string;
  export default markup;
}
