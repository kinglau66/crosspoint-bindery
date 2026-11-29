export function address(s: string) {
  const u = new URL(s.includes("://") ? s : "http://" + s);
  if (!["http:", "https:"].includes(u.protocol) || u.username || u.password)
    throw Error("Enter an HTTP or HTTPS device address.");
  return u.origin;
}
async function request(url: string, init: RequestInit) {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw Error(
      "Check reader Wi-Fi and Local Network Access permission. Try the reader IP if mDNS fails. If HTTPS blocks HTTP, download the book and open File Manager.",
    );
  }
  if (!response.ok)
    throw Error(
      "Reader returned HTTP " +
        response.status +
        ". Check the folder and reader mode.",
    );
  return response;
}
export async function probeStatus(base: string) {
  return (
    await request(address(base) + "/api/status", {
      signal: AbortSignal.timeout(8000),
    })
  ).json();
}
export async function uploadEpub(
  base: string,
  dir: string,
  file: Blob,
  name: string,
) {
  const body = new FormData();
  body.append("file", file, name);
  await request(
    address(base) + "/upload?path=" + encodeURIComponent(dir || "/"),
    { method: "POST", body, signal: AbortSignal.timeout(120000) },
  );
}
