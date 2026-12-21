import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { compareValues } from "./compare.js";
import { getConvexSize } from "./size.js";
import { convexToJson } from "./value.js";

describe("ArrayBuffers from another context", () => {
  const external = runInNewContext(
    "new Uint8Array([0, 1, 127, 255]).buffer",
  ) as ArrayBuffer;
  const local = new Uint8Array([0, 1, 127, 255]).buffer;

  it("serializes the same bytes as a local buffer", () => {
    expect(convexToJson({ payload: external })).toEqual({
      payload: { $bytes: "AAF//w==" },
    });
  });

  it("uses the same size and ordering as a local buffer", () => {
    expect(getConvexSize(external)).toBe(getConvexSize(local));
    expect(compareValues(external, local)).toBe(0);
  });
});
