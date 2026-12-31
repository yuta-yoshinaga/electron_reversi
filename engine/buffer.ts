const Buffer = {
  byteLength(value: string, encoding: string): number {
    if (encoding !== "utf8") throw new TypeError("Only utf8 is supported");
    return new TextEncoder().encode(value).length;
  },
};
export { Buffer };
