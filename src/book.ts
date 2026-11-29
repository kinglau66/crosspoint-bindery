export type Chapter = { title: string; lines: string[] };
export const bytes = (s: string) => new TextEncoder().encode(s).length;
export const clean = (s: string) =>
  s.replace(
    /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,
    "",
  );
const entities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};
export const escapeXml = (s: string) =>
  clean(s).replace(/[&<>"']/g, (c) => entities[c]);
export function metadata(name: string) {
  const base = name.replace(/\.txt$/i, "");
  const chinese = base.match(/^《(.+?)》.*?(?:作者\s*[:：]\s*(.+))?$/);
  const western = base.match(/^(.+?)\s+-\s+(.+)$/);
  return {
    title: (chinese?.[1] ?? western?.[1] ?? base).trim(),
    author: (
      base.match(/作者\s*[:：]\s*(.+)$/)?.[1] ??
      western?.[2] ??
      ""
    ).trim(),
  };
}
export function parse(text: string, title: string, custom = ""): Chapter[] {
  const pattern = custom
    ? new RegExp(custom, "u")
    : /^(?:第[零〇一二三四五六七八九十百千万两0-9]+(?:[章节回卷集篇话]|部(?!分|队|门))|(?:序章|楔子|前言|引子|后记|尾声|番外)(?:$|[\s：:])|(?:chapter|part|section|book)\s+(?:\d+|[ivxlcdm]+)\b)/iu;
  const chapters: Chapter[] = [];
  let current: Chapter = { title, lines: [] };
  const intro = current;
  for (const raw of clean(text).split(/\r\n?|\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (
      line.length <= 50 &&
      !/[。！？!?…．.]$/u.test(line) &&
      pattern.test(line)
    ) {
      if (current.lines.length || current !== intro) chapters.push(current);
      current = { title: line, lines: [] };
    } else current.lines.push(line);
  }
  chapters.push(current);
  return chapters;
}
export function paragraphs(line: string): string[] {
  if (bytes(escapeXml(line)) <= 1600) return [line];
  const chars = Array.from(line),
    result: string[] = [];
  let start = 0;
  while (start < chars.length) {
    let end = start,
      size = 0,
      sentence = 0,
      clause = 0;
    while (end < chars.length) {
      const c = chars[end];
      size +=
        entities[c]?.length ??
        (c.length === 2
          ? 4
          : c.charCodeAt(0) < 128
            ? 1
            : c.charCodeAt(0) < 2048
              ? 2
              : 3);
      if (size > 1200) break;
      end++;
      if (/[。！？…!?.]/u.test(c)) sentence = end;
      else if (/[，；：,;:\s]/u.test(c)) clause = end;
    }
    if (end < chars.length) end = sentence || clause || end;
    result.push(chars.slice(start, end).join(""));
    start = end;
  }
  return result;
}
