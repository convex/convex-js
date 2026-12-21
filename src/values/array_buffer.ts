const arrayBufferByteLength = Object.getOwnPropertyDescriptor(
  ArrayBuffer.prototype,
  "byteLength",
)!.get!;

export function isArrayBuffer(value: unknown): value is ArrayBuffer {
  if (value instanceof ArrayBuffer) {
    return true;
  }
  if (Object.prototype.toString.call(value) !== "[object ArrayBuffer]") {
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
