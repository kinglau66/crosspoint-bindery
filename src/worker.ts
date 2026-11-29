import { decode } from "./encoding";
import { bytes, parse, type Chapter } from "./book";
import { build, type Options } from "./epub";
let chapters: Chapter[] = [];
type Job = {
  id: number;
  file: File;
  encoding: string;
  title: string;
  regex: string;
  options?: Options;
  groups: { title: string; parts: { id: number; title: string }[] }[];
};
self.onmessage = async ({ data: j }: { data: Job }) => {
  const send = (payload: object) => self.postMessage({ id: j.id, ...payload });
  try {
    if (j.options) {
      send({ stage: "Building" });
      const edited = j.groups.map((g) => ({
        title: g.title,
        lines: g.parts.flatMap(({ id, title }, i) =>
          i ? [title, ...chapters[id].lines] : chapters[id].lines,
        ),
      }));
      const book = build(edited, j.options, () => send({ stage: "Zipping" }));
      postMessage({ id: j.id, book }, { transfer: [book.buffer] });
    } else {
      send({ stage: "Decoding" });
      const d = await decode(
        new Uint8Array(await j.file.arrayBuffer()),
        j.encoding,
      );
      send({ stage: "Parsing" });
      chapters = parse(d.text, j.title, j.regex);
      send({
        encoding: d.encoding,
        sample: d.text.slice(0, 1600),
        groups: chapters.map((c, id) => {
          const body = c.lines.join("\n");
          return {
            title: c.title,
            parts: [{ id, title: c.title }],
            chars: Array.from(body).length,
            bytes: bytes(body),
          };
        }),
      });
    }
  } catch (e) {
    send({ error: String(e) });
  }
};
