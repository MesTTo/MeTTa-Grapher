// POSIX path, which is the only shape the virtual tree has.
export const sep = "/";
const clean = (parts) => {
  const out = [];
  for (const part of parts.join("/").split("/")) {
    if (part === "" || part === ".") continue;
    if (part === ".." && out.length > 0 && out[out.length - 1] !== "..") out.pop();
    else out.push(part);
  }
  return out;
};
export function join(...parts) {
  const absolute = parts[0]?.startsWith("/");
  const body = clean(parts).join("/");
  return absolute ? `/${body}` : body;
}
export function resolve(...parts) {
  return `/${clean(parts).join("/")}`;
}
export function dirname(path) {
  const at = path.lastIndexOf("/");
  if (at < 0) return ".";
  return at === 0 ? "/" : path.slice(0, at);
}
export function basename(path) {
  return path.slice(path.lastIndexOf("/") + 1);
}
export function relative(from, to) {
  const a = clean([from]);
  const b = clean([to]);
  while (a.length > 0 && b.length > 0 && a[0] === b[0]) { a.shift(); b.shift(); }
  return [...a.map(() => ".."), ...b].join("/");
}
export const posix = { sep, join, resolve, dirname, basename, relative };
export default { sep, join, resolve, dirname, basename, relative, posix };
