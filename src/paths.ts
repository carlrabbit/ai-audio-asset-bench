// Path rules for package contents. A manifest is data from disk: nothing in it is trusted as a path
// until it has passed these.
import { lstatSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

/** True when `child` is strictly below `parent` (Windows drive letters and case included). */
export function isInside(parent: string, child: string): boolean {
  const r = relative(resolve(parent), resolve(child));
  return r !== "" && r !== ".." && !r.startsWith(`..${sep}`) && !isAbsolute(r);
}

// No leading or trailing dot, no space, colon or backslash: excludes "..", drive letters, alternate
// data streams and the names Windows silently rewrites.
const SEGMENT = /^[a-z0-9]([a-z0-9._-]*[a-z0-9_-])?$/i;
const DEVICE = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;

/** A relative, "/"-separated path that can only name something below the package directory. */
export function isPackagePath(path: unknown): path is string {
  return typeof path === "string" && path.length <= 240 && path.split("/").every((s) => SEGMENT.test(s) && !DEVICE.test(s));
}

/**
 * The first existing component of `root`/`path` that is a symbolic link or junction, if any.
 * `root` itself is the caller's choice and may be one.
 */
export function linkOnPath(root: string, path: string): string | undefined {
  let current = root;
  for (const segment of path.split("/")) {
    current = join(current, segment);
    let stat;
    try {
      stat = lstatSync(current);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      return current; // unreadable is as unsafe as redirected
    }
    if (stat.isSymbolicLink()) return current;
  }
  return undefined;
}
