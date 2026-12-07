/* On-device file store. The editor needs no bridge, clone or server: mods live in
 * this browser's localStorage, which also works in installed web apps on a phone. */

  const LS_LOCAL_INDEX = "nab-live-local-index";
  const LS_LOCAL_PREFIX = "nab-live-local:";
  const MAX_LOCAL_FILE_BYTES = 2 * 1024 * 1024;

  const nlcLocalFiles = (() => {
    function allPaths() {
      const parsed = nlcSafeJson(nlcLsGet(LS_LOCAL_INDEX), []);
      return Array.isArray(parsed) ? parsed.filter((p) => typeof p === "string" && nlcNormPath(p) === p) : [];
    }

    function setPaths(paths) {
      nlcLsSet(LS_LOCAL_INDEX, JSON.stringify(paths));
    }

    function contentKey(path) {
      return LS_LOCAL_PREFIX + path;
    }

    function mtimeKey(path) {
      return LS_LOCAL_PREFIX + path + ":mtime";
    }

    function list(query) {
      const needle = String(query || "").trim().toLowerCase();
      return allPaths()
        .filter((path) => !needle || path.toLowerCase().includes(needle))
        .map((path) => {
          const content = nlcLsGet(contentKey(path)) || "";
          return { path, size: nlcByteLength(content), mtime: nlcNum(nlcLsGet(mtimeKey(path)), 0) };
        })
        .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    }

    function read(path) {
      const rel = nlcNormPath(path);
      if (!rel || !allPaths().includes(rel)) throw new Error("File not found: " + rel);
      return { path: rel, content: nlcLsGet(contentKey(rel)) || "", mtime: nlcNum(nlcLsGet(mtimeKey(rel)), 0) };
    }

    function write(path, content) {
      const rel = nlcNormPath(path);
      if (!rel) throw new Error("A file name is required.");
      const text = String(content == null ? "" : content);
      const size = nlcByteLength(text);
      if (size > MAX_LOCAL_FILE_BYTES) throw new Error("File is larger than the 2 MiB on-device limit.");
      const ts = Date.now();
      nlcLsSet(contentKey(rel), text);
      // localStorage writes are silent on quota errors; verify the result.
      if ((nlcLsGet(contentKey(rel)) || "") !== text) throw new Error("Device storage is full. Delete a file or use a smaller mod.");
      nlcLsSet(mtimeKey(rel), String(ts));
      const paths = allPaths();
      if (!paths.includes(rel)) setPaths(paths.concat([rel]).sort());
      return { path: rel, size, mtime: ts };
    }

    function remove(path) {
      const rel = nlcNormPath(path);
      if (!rel || !allPaths().includes(rel)) throw new Error("File not found: " + rel);
      nlcLsSet(contentKey(rel), null);
      nlcLsSet(mtimeKey(rel), null);
      setPaths(allPaths().filter((p) => p !== rel));
      return { path: rel };
    }

    function seed() {
      if (allPaths().length) return false;
      try {
        write("welcome.js", newFileTemplate("welcome"));
        return true;
      } catch {
        return false;
      }
    }

    return { list, read, write, remove, seed, limit: MAX_LOCAL_FILE_BYTES };
  })();
