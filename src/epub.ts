import { zipSync, strToU8, type Zippable } from "fflate";
import { escapeXml as x, bytes, paragraphs, type Chapter } from "./book";
export interface Options {
  title: string;
  author: string;
  lang: string;
  safe: boolean;
  indent: number;
  spacing: number;
  cover?: Uint8Array;
}
const ns = "http://www.w3.org/1999/xhtml";
export function build(chapters: Chapter[], o: Options, zipping = () => {}) {
  const files: Zippable = {
    mimetype: [strToU8("application/epub+zip"), { level: 0 }],
  };
  const put = (name: string, s: string) => {
    files[name] = strToU8(s);
  };
  put(
    "META-INF/container.xml",
    '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
  );
  const manifest: string[] = [],
    spine: string[] = [],
    nav: string[] = [],
    ncx: string[] = [];
  const uid = "urn:uuid:" + crypto.randomUUID();
  const lang = x(o.lang || "und");
  const doc = (title: string, body: string) =>
    `<html xmlns="${ns}" xml:lang="${lang}"><head><title>${title}</title><link rel="stylesheet" href="styles.css" type="text/css"/></head><body>${body}</body></html>`;
  chapters.forEach((ch, i) => {
    const title = x(ch.title),
      head = "<h1>" + title + "</h1>";
    const prefix = "ch" + String(i + 1).padStart(3, "0") + "_";
    let part = 1,
      group: string[] = [],
      size = bytes(doc(title, head));
    const target = 7000;
    const flush = () => {
      const id = prefix + String(part).padStart(3, "0"),
        path = id + ".xhtml";
      put(
        "OEBPS/" + path,
        doc(title, (part === 1 ? head : "") + group.join("")),
      );
      manifest.push(
        `<item id="${id}" href="${path}" media-type="application/xhtml+xml"/>`,
      );
      spine.push(`<itemref idref="${id}"/>`);
      if (part === 1) {
        nav.push(`<li><a href="${path}">${title}</a></li>`);
        ncx.push(
          `<navPoint id="n${i}" playOrder="${i + 1}"><navLabel><text>${title}</text></navLabel><content src="${path}"/></navPoint>`,
        );
      }
      part++;
      group = [];
      size = bytes(doc(title, ""));
    };
    const blocks = ch.lines
      .flatMap((s) => (o.safe ? paragraphs(s) : [s]))
      .map((s) => "<p>" + x(s) + "</p>");
    const split = o.safe && blocks.reduce((n, s) => n + bytes(s), size) > 9500;
    for (const s of blocks) {
      const n = bytes(s);
      if (split && group.length && size + n > target) flush();
      group.push(s);
      size += n;
    }
    flush();
  });
  put(
    "OEBPS/styles.css",
    `img,svg{max-width:100%;height:auto} body{overflow-wrap:break-word} pre,code{white-space:pre-wrap;word-wrap:break-word} *{box-sizing:border-box} p{text-indent:${o.indent}em;margin:0 0 ${o.spacing}em} h1{font-size:1.4em}`,
  );
  put(
    "OEBPS/nav.xhtml",
    doc(
      x(o.title),
      `<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><h1>Contents</h1><ol>${nav.join("")}</ol></nav>`,
    ),
  );
  put(
    "OEBPS/toc.ncx",
    `<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${uid}"/></head><docTitle><text>${x(o.title)}</text></docTitle><navMap>${ncx.join("")}</navMap></ncx>`,
  );
  if (o.cover) {
    files["OEBPS/cover.jpg"] = [o.cover, { level: 0 }];
    manifest.push(
      '<item id="cover" href="cover.jpg" media-type="image/jpeg" properties="cover-image"/>',
    );
  }
  put(
    "OEBPS/content.opf",
    `<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">${uid}</dc:identifier><dc:title>${x(o.title)}</dc:title><dc:creator>${x(o.author)}</dc:creator><dc:language>${lang}</dc:language><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d{3}Z$/, "Z")}</meta>${o.cover ? '<meta name="cover" content="cover"/>' : ""}</metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="styles.css" media-type="text/css"/>${manifest.join("")}</manifest><spine toc="ncx">${spine.join("")}</spine></package>`,
  );
  zipping();
  return zipSync(files);
}
