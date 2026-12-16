import {
  Dirent,
  Stats,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { NodeFs, RecordingFs } from "./fs.js";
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

test("watch mode records a missing symlink target and continues discovery", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "convex-"));
  try {
    const file = path.join(dir, "active.js");
    writeFileSync(file, "export const active = true;");
    symlinkSync(path.join(dir, "missing"), path.join(dir, "link"), "junction");
    const fs = new RecordingFs(false);
    expect([...walkDir(fs, dir)]).toEqual([
      { isDir: false, path: file, depth: 0 },
    ]);
    expect(fs.finalize()).not.toBe("invalidated");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
