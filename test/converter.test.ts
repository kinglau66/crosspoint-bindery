import { test, expect, vi, afterEach } from "vitest";
import { SaxesParser } from "saxes";
import { unzipSync, strFromU8, strToU8 } from "fflate";
import { build } from "../src/epub";
import { metadata, parse, paragraphs, bytes, escapeXml } from "../src/book";
import { decode } from "../src/encoding";
import { uploadEpub, probeStatus } from "../src/reader";
const opt = {
  title: 'A & <B> "C"',
  author: "O'Brien",
  lang: "en",
  safe: true,
  indent: 2,
  spacing: 0.3,
};
const special = "a<&\"'>\x01\uffff";
const archive = () => build([{ title: special, lines: [special] }], opt);
test("mimetype starts at offset zero, stored with no extra field, exact payload", () => {
  const raw = archive(),
    view = new DataView(raw.buffer, raw.byteOffset);
  expect(view.getUint32(0, true)).toBe(0x04034b50);
  expect(view.getUint16(8, true)).toBe(0);
  expect(view.getUint16(26, true)).toBe(8);
  expect(view.getUint16(28, true)).toBe(0);
  expect(view.getUint32(18, true)).toBe(20);
  expect(strFromU8(raw.slice(30, 38))).toBe("mimetype");
  expect(strFromU8(raw.slice(38, 58))).toBe("application/epub+zip");
});
test("all XML documents are namespace-well-formed and cleaned", () => {
  const files = unzipSync(archive());
  for (const path of [
    "META-INF/container.xml",
    "OEBPS/content.opf",
    "OEBPS/nav.xhtml",
    "OEBPS/toc.ncx",
    "OEBPS/ch001_001.xhtml",
  ]) {
    const xml = strFromU8(files[path]);
    new SaxesParser({ xmlns: true }).write(xml).close();
    expect(xml).not.toMatch(/[\x01\uffff]/);
  }
  expect(strFromU8(files["OEBPS/ch001_001.xhtml"])).toContain(
    "a&lt;&amp;&quot;&apos;&gt;",
  );
  expect(files["OEBPS/cover.jpg"]).toBeUndefined();
});
test("giant paragraphs round-trip intact with escaped-byte and code point limits", () => {
  const text = "古𠀀🌙&".repeat(1900),
    parts = paragraphs(text);
  expect(parts.join("")).toBe(text);
  for (const part of parts) {
    expect(bytes(escapeXml(part))).toBeLessThanOrEqual(1200);
    expect(
      !/(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])/u.test(
        part,
      ),
    ).toBe(true);
  }
  expect(parts.length).toBeGreaterThan(5);
});
test("split headingless novel preserves text, spine order and one nav/NCX entry", () => {
  const text = "漢𠀀".repeat(8000),
    chapters = parse(text, "Book");
  const files = unzipSync(build(chapters, opt)),
    paths = Object.keys(files).filter((p) => p.includes("/ch"));
  expect(paths.length).toBeGreaterThan(4);
  let joined = "";
  for (const path of paths) {
    expect(files[path].length).toBeLessThanOrEqual(7000);
    joined += Array.from(
      strFromU8(files[path]).matchAll(/<p>(.*?)<\/p>/g),
      (m) => m[1],
    ).join("");
  }
  expect(joined).toBe(text);
  const ids = Array.from(
    strFromU8(files["OEBPS/content.opf"]).matchAll(/<itemref idref="([^"]+)"/g),
    (m) => m[1],
  );
  expect(ids.map((id) => "OEBPS/" + id + ".xhtml")).toEqual(paths);
  for (const path of ["nav.xhtml", "toc.ncx"])
    expect(
      strFromU8(files["OEBPS/" + path]).match(/ch\d+_\d+\.xhtml/g),
    ).toEqual(["ch001_001.xhtml"]);
  expect(
    Object.keys(unzipSync(build(chapters, { ...opt, safe: false }))).filter(
      (p) => p.includes("/ch"),
    ),
  ).toHaveLength(1);
});
test("heading guards, preface, adjacent headings and regex override", () => {
  const text =
    "前文\n第一部分故事\n第二部队前进\n第三部门成立\n　第一章 开始\nChapter 1: Next\n第三章很精彩。\nPart IV";
  const c = parse(text, "Intro");
  expect(c.map((c) => c.title)).toEqual([
    "Intro",
    "第一章 开始",
    "Chapter 1: Next",
    "Part IV",
  ]);
  expect(c[0].lines).toHaveLength(4);
  expect(c[2].lines).toEqual(["第三章很精彩。"]);
  expect(
    parse("preface\nScene A\ntext", "Book", "^Scene ").map((c) => c.title),
  ).toEqual(["Book", "Scene A"]);
});
test.each([
  ["《书名》（校订）作者：张三.txt", "书名", "张三"],
  ["《书名》作者：李四.txt", "书名", "李四"],
  ["Book - Writer.txt", "Book", "Writer"],
  ["Book.txt", "Book", ""],
])("filename %s", (file, title, author) =>
  expect(metadata(file)).toEqual({ title, author }),
);
test.each([
  [[239, 187, 191, 65], "utf-8"],
  [[255, 254, 65, 0], "utf-16le"],
  [[254, 255, 0, 65], "utf-16be"],
] as const)("BOM decoding %j", async (raw, encoding) =>
  expect(await decode(Uint8Array.from(raw))).toEqual({ text: "A", encoding }),
);
test("strict UTF-8, GB18030 suggestion and manual override", async () => {
  expect((await decode(strToU8("月亮"))).text).toBe("月亮");
  const data = Uint8Array.from(
    Array.from({ length: 40 }, () => [
      0xd6, 0xd0, 0xce, 0xc4, 0xb2, 0xe2, 0xca, 0xd4,
    ]).flat(),
  );
  expect(await decode(data)).toEqual({
    text: "中文测试".repeat(40),
    encoding: "gb18030",
  });
  expect((await decode(Uint8Array.of(0x80), "windows-1252")).text).toBe("€");
});
afterEach(() => vi.unstubAllGlobals());
test("status and multipart upload use reader endpoints and encoded directory", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json({ version: "1.2", mode: "STA" }));
  vi.stubGlobal("fetch", fetch);
  expect(await probeStatus("reader.local")).toEqual({
    version: "1.2",
    mode: "STA",
  });
  expect(fetch.mock.calls[0][0]).toBe("http://reader.local/api/status");
  await uploadEpub(
    "http://reader.local",
    "/Books & 文",
    new Blob(["EPUB"]),
    "book.epub",
  );
  const [url, init] = fetch.mock.calls[1];
  expect(url).toBe(
    "http://reader.local/upload?path=" + encodeURIComponent("/Books & 文"),
  );
  expect(init.method).toBe("POST");
  expect(init.body.get("file").name).toBe("book.epub");
});
test("network denial and HTTP error feedback", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockRejectedValueOnce(new TypeError())
      .mockResolvedValueOnce(new Response(null, { status: 403 })),
  );
  await expect(probeStatus("reader.local")).rejects.toThrow(
    "Local Network Access",
  );
  await expect(
    uploadEpub("reader.local", "/", new Blob(), "a.epub"),
  ).rejects.toThrow("403");
});
