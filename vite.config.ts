import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  worker: {
    format: "es",
    rollupOptions: {
      output: {
        chunkFileNames: (chunk) =>
          chunk.moduleIds.some((id) => id.includes("/jschardet/"))
            ? "assets/jschardet-[hash].js"
            : "assets/[name]-[hash].js",
      },
    },
  },
  plugins: [
    {
      name: "offline-cache",
      enforce: "post",
      generateBundle(_, bundle) {
        const assets = [
          "./",
          "./index.html",
          ...Object.keys(bundle)
            .filter((k) => k.startsWith("assets/"))
            .map((k) => "./" + k),
        ];
        this.emitFile({
          type: "asset",
          fileName: "sw.js",
          source: `
 const prefix='bindery:'+self.registration.scope+':',key=prefix+'${Date.now()}';
 self.addEventListener('install',e=>e.waitUntil(caches.open(key).then(c=>c.addAll(${JSON.stringify(assets)}))));
 self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==key).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
 self.addEventListener('fetch',e=>{if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith(caches.open(key).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)))});
 `,
        });
      },
    },
  ],
});
