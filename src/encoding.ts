export async function decode(data: Uint8Array, override = "") {
  const read = (encoding: string) => ({
    encoding,
    text: new TextDecoder(encoding).decode(data),
  });
  if (override) return read(override);
  const [a, b, c] = data;
  if (a === 239 && b === 187 && c === 191) return read("utf-8");
  if (a === 255 && b === 254) return read("utf-16le");
  if (a === 254 && b === 255) return read("utf-16be");
  try {
    return {
      encoding: "utf-8",
      text: new TextDecoder("utf-8", { fatal: true }).decode(data),
    };
  } catch {}
  const { default: detector } = await import("jschardet");
  let sample = "";
  for (const byte of data.subarray(0, 65536))
    sample += String.fromCharCode(byte);
  const label =
    detector.detect(sample).encoding?.toLowerCase() || "windows-1252";
  try {
    return read(/^(gb2312|gbk)$/.test(label) ? "gb18030" : label);
  } catch {
    return read("windows-1252");
  }
}
