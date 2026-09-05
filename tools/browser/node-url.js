export function fileURLToPath(url) {
  const text = String(url);
  return text.startsWith("file://") ? text.slice("file://".length) : text;
}
export function pathToFileURL(path) {
  return new URL(`file://${path}`);
}
export default { fileURLToPath, pathToFileURL };
