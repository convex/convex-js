const arrayBufferByteLength = Object.getOwnPropertyDescriptor(
  ArrayBuffer.prototype,
  "byteLength",
)!.get!;

export function isArrayBuffer(value: unknown): value is ArrayBuffer {
  if (value instanceof ArrayBuffer) {
    return true;
  }
  // Keep ordinary records and arrays off the throwing path. A buffer can
  // override its display tag, so don't use the tag's value to identify it.
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    return false;
  }
  // The built-in getter recognizes buffers created in a different realm.
  try {
    arrayBufferByteLength.call(value);
    return true;
  } catch {
    return false;
  }
}
