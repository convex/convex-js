import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { oneoffContext } from "./context.js";
import { entryPoints } from "./index.js";

test("TypeScript entry points require module syntax outside comments", async () => {
  const ctx = await oneoffContext({ skipAuth: true });
  const dir = mkdtempSync(path.join(tmpdir(), "convex-"));
  try {
    const commented = "/*\nimport './other';\nexport const old = 1;\n*/";
    writeFileSync(path.join(dir, "old.ts"), commented);
    writeFileSync(
      path.join(dir, "text.ts"),
      "const text = `\nexport const old = 1;\n`;",
    );
    writeFileSync(
      path.join(dir, "copy.tsx"),
      "const copy = <p>\nexport your data\n</p>;",
    );
    const active = path.join(dir, "active.ts");
    writeFileSync(active, commented + "\nexport type Id = string;");
    const invalid = path.join(dir, "invalid.ts");
    writeFileSync(invalid, "/* header */\nexport const broken = ;");

    expect(await entryPoints(ctx, dir)).toEqual([active, invalid]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
