import { Dirent, Stats } from "node:fs";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { NodeFs } from "./fs.js";
import { walkDir } from "./index.js";

test("walkDir includes file symlinks without descending into directory links", () => {
  const fs = new NodeFs();
  const entries = ["public.js", "cycle", "broken"].map(
    (name) =>
      ({
        name,
        isDirectory: () => false,
        isFile: () => false,
        isSymbolicLink: () => true,
      }) as Dirent,
  );
  vi.spyOn(fs, "listDir").mockReturnValue(entries);
  vi.spyOn(fs, "exists").mockImplementation((p) => !p.endsWith("broken"));
  vi.spyOn(fs, "stat").mockImplementation(
    (p) => ({ isFile: () => p.endsWith("public.js") }) as Stats,
  );

  expect([...walkDir(fs, "component")]).toEqual([
    { isDir: false, path: path.join("component", "public.js"), depth: 0 },
  ]);
});
