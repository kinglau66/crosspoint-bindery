import "./style.css";
import { metadata, bytes } from "./book";
import { probeStatus, uploadEpub, address } from "./reader";
const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const value = (id: string) => input(id).value;
const btn = (id: string) => el(id) as HTMLButtonElement;
const link = (id: string) => el(id) as HTMLAnchorElement;
const status = (s: string) => {
  el("status").textContent = s;
};
type Group = {
  title: string;
  parts: { id: number; title: string }[];
  bytes: number;
  chars: number;
};
let groups: Group[] = [],
  worker: Worker,
  job = 0,
  book: Blob | undefined,
  url = "",
  name = "";
function clearBook() {
  if (url) URL.revokeObjectURL(url);
  url = "";
  book = undefined;
  el("delivery").hidden = true;
  btn("send").disabled = true;
}
function render() {
  el("count").textContent = groups.length + " chapters";
  el("chapters").replaceChildren(
    ...groups.map((g, i) => {
      const row = document.createElement("div"),
        field = document.createElement("input"),
        info = document.createElement("small"),
        merge = document.createElement("button");
      row.className = "row";
      field.value = g.title;
      field.maxLength = 200;
      field.ariaLabel = "Chapter " + (i + 1) + " title";
      field.oninput = () => {
        g.title = field.value;
        clearBook();
      };
      info.textContent = g.chars + " chars · " + g.bytes + " B";
      merge.textContent = "Merge ↑";
      merge.disabled = !i;
      merge.title = "Merge into previous chapter";
      merge.onclick = () => {
        const prev = groups[i - 1];
        g.parts[0].title = g.title;
        const separators = Number(prev.chars > 0) + Number(g.chars > 0);
        prev.parts.push(...g.parts);
        prev.bytes += g.bytes + bytes(g.title) + separators;
        prev.chars += g.chars + Array.from(g.title).length + separators;
        job++;
        btn("build").disabled = false;
        groups.splice(i, 1);
        clearBook();
        render();
      };
      row.append(field, info, merge);
      return row;
    }),
  );
}
function preview() {
  const file = input("file").files?.[0];
  if (!file) return;
  worker?.terminate();
  clearBook();
  groups = [];
  render();
  el("sample").textContent = "";
  el("detected").textContent = "";
  el("editor").hidden = false;
  btn("build").disabled = true;
  worker = new Worker(new URL("./worker.ts", import.meta.url), {
    type: "module",
  });
  worker.onerror = (e) => status(e.message);
  worker.onmessage = ({ data: d }) => {
    if (d.id !== job) return;
    if (d.stage) {
      status(d.stage + "…");
      return;
    }
    if (d.error) {
      status(d.error);
      btn("build").disabled = !groups.length;
      return;
    }
    if (d.book) {
      book = new Blob([d.book], { type: "application/epub+zip" });
      url = URL.createObjectURL(book);
      link("download").href = url;
      link("download").download = name;
      el("delivery").hidden = false;
      btn("send").disabled = false;
      status("EPUB ready.");
    } else {
      groups = d.groups;
      el("sample").textContent = d.sample;
      el("detected").textContent = d.encoding;
      render();
      status("Manuscript ready.");
    }
    btn("build").disabled = false;
  };
  worker.postMessage({
    id: ++job,
    file,
    title: value("title"),
    regex: value("regex"),
    encoding: value("encoding"),
  });
}
for (const label of [
  "utf-8",
  "utf-16le",
  "utf-16be",
  "gb18030",
  "big5",
  "shift-jis",
  "euc-jp",
  "euc-kr",
  "windows-1252",
  "windows-1251",
]) {
  (el("encoding") as HTMLSelectElement).add(new Option(label, label));
}
input("file").onchange = () => {
  const f = input("file").files?.[0];
  if (!f) return;
  const m = metadata(f.name);
  input("title").value = m.title;
  input("author").value = m.author;
  preview();
};
input("encoding").onchange = preview;
input("regex").oninput = preview;
async function cover() {
  const f = input("cover").files?.[0];
  if (!f) return;
  const img = await createImageBitmap(f);
  try {
    const x4 = value("model").startsWith("X4"),
      ratio = Math.min(
        1,
        (x4 ? 480 : 528) / img.width,
        (x4 ? 800 : 792) / img.height,
      );
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * ratio));
    c.height = Math.max(1, Math.round(img.height * ratio));
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    if (input("gray").checked) {
      const pixels = ctx.getImageData(0, 0, c.width, c.height),
        a = pixels.data;
      for (let i = 0; i < a.length; i += 4)
        a[i] =
          a[i + 1] =
          a[i + 2] =
            Math.round(0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2]);
      ctx.putImageData(pixels, 0, 0);
    }
    const blob = await new Promise<Blob>((ok, fail) =>
      c.toBlob(
        (b) => (b ? ok(b) : fail(Error("Cover conversion failed"))),
        "image/jpeg",
        0.85,
      ),
    );
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    img.close();
  }
}
btn("build").onclick = async () => {
  const id = ++job;
  btn("build").disabled = true;
  try {
    const image = await cover();
    if (id !== job) return;
    const title = value("title").trim() || "Untitled";
    name = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_") + ".epub";
    worker.postMessage({
      id,
      groups,
      options: {
        title,
        author: value("author"),
        lang: value("lang"),
        safe: value("preset") === "CrossPoint Safe",
        indent: Number(value("indent")),
        spacing: Number(value("spacing")),
        cover: image,
      },
    });
  } catch (e) {
    status(String(e));
    btn("build").disabled = false;
  }
};
el("editor").addEventListener("input", (e) => {
  if (!["regex", "encoding"].includes((e.target as HTMLElement).id)) {
    if (groups.length) job++;
    clearBook();
    btn("build").disabled = !groups.length;
  }
});
type Directory = {
  getFileHandle: (
    name: string,
    opt: { create: boolean },
  ) => Promise<{
    createWritable: () => Promise<{
      write: (b: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
};
const picker = (
  window as Window & { showDirectoryPicker?: () => Promise<Directory> }
).showDirectoryPicker;
el("sd").hidden = !picker;
btn("sd").onclick = async () => {
  if (!book || !picker) return;
  const b = book,
    n = name;
  try {
    const dir = await picker.call(window);
    const file = await dir.getFileHandle(n, { create: true });
    const w = await file.createWritable();
    await w.write(b);
    await w.close();
    status("Saved to folder.");
  } catch (e) {
    status(String(e));
  }
};
function connection() {
  try {
    link("manager").href = address(value("base")) + "/files";
  } catch {
    link("manager").removeAttribute("href");
  }
}
for (const [key, fallback] of [
  ["base", "http://crosspoint.local"],
  ["dir", "/"],
]) {
  input(key).value = localStorage.getItem(key) || fallback;
  input(key).oninput = () => {
    localStorage.setItem(key, value(key));
    connection();
  };
}
connection();
async function network(action: () => Promise<string>) {
  el("network").textContent = "Connecting…";
  try {
    el("network").textContent = await action();
  } catch (e) {
    el("network").textContent = String(e);
  }
}
btn("test").onclick = () =>
  network(async () => {
    const info = await probeStatus(value("base"));
    return [
      "Connected",
      info.firmwareVersion ??
        info.firmware_version ??
        info.version ??
        info.firmware,
      info.mode ?? info.deviceMode ?? info.device_mode,
    ]
      .filter(Boolean)
      .join(" � ");
  });
btn("send").onclick = () =>
  network(async () => {
    await uploadEpub(value("base"), value("dir"), book!, name);
    return "Upload complete.";
  });
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
