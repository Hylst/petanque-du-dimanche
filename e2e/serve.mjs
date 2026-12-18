import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Petit serveur statique de test : monte dist/ sous /petanque-du-dimanche/ comme Nginx en production.
const root = fileURLToPath(new URL("../dist", import.meta.url));
const base = "/petanque-du-dimanche/";
const port = Number(process.env.PORT ?? 4174);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

createServer(async (request, response) => {
  const { pathname } = new URL(request.url ?? "/", "http://localhost");
  if (!pathname.startsWith(base)) {
    response.writeHead(404, { "content-type": "text/plain" });
    response.end("introuvable");
    return;
  }
  const relative = decodeURIComponent(pathname.slice(base.length)) || "index.html";
  const file = join(root, normalize(relative));
  if (file !== root && !file.startsWith(root + sep)) {
    response.writeHead(403);
    response.end();
    return;
  }
  try {
    const body = await readFile(file);
    response.writeHead(200, { "content-type": types[extname(file).toLowerCase()] ?? "application/octet-stream" });
    response.end(body);
  } catch {
    try {
      const body = await readFile(join(root, "index.html"));
      response.writeHead(200, { "content-type": types[".html"] });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`petanque sur http://127.0.0.1:${port}${base}`);
});
