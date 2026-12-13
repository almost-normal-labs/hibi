// Local-only launcher for the compiled application. Never expose the project tree.
import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";
import { execFile } from "node:child_process";

const demo = process.argv.includes("--demo");
const port = demo ? 4198 : 4197;
const host = "127.0.0.1";
const origin = "http://" + host + ":" + port;
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain",
  ".xml": "application/xml",
  ".json": "application/json",
};
const assets = new Map();
function index(dir, prefix = "") {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    const uri = prefix + "/" + entry.name;
    if (entry.isDirectory()) index(path, uri);
    else if (entry.isFile() && types[extname(path)]) assets.set(uri, readFileSync(path));
  }
}
index(join(import.meta.dirname, "..", "dist"));
if (demo) {
  const example = JSON.parse(readFileSync(join(import.meta.dirname, "ejemplo.json"), "utf8"));
  const init = function (seed) {
    const key = "minimal-class-manager:v1";

    const today = new Date();
    const day = (delta) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + delta, 12);
      return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join(
        "-",
      );
    };
    const original = ["2026-11-21", "2026-11-28", "2026-12-05"];
    const shift = (date) => day((original.indexOf(date) - 3) * 7);
    seed.settings.asOfDate = day(0);
    seed.settings.selectedMonth = day(0).slice(0, 7) + "-01";
    for (const g of seed.groups) g.weeklySchedule[0].dayOfWeek = today.getDay() || 7;
    for (const r of seed.classLog) {
      r.classDate = shift(r.classDate);
      if (r.paymentDate) r.paymentDate = r.classDate;
    }
    for (const m of seed.grades) m.date = shift(m.date);
    seed.classSchedules[0].startDate = day(0);
    const prior = localStorage.getItem(key);
    if (prior !== null) {
      // Only repair the exact untouched Sunday fixture the previous launcher generated.
      const invalid = JSON.parse(JSON.stringify(seed));
      for (const g of invalid.groups) g.weeklySchedule[0].dayOfWeek = 0;
      if (prior !== JSON.stringify(invalid)) return;
    }
    localStorage.setItem(key, JSON.stringify(seed));
    localStorage.setItem("hibi:language:v1", "es");
  };
  assets.set("/ejemplo.js", "(" + init.toString() + ")(" + JSON.stringify(example) + ");");
  assets.set(
    "/index.html",
    assets.get("/index.html").toString().replace("<head>", '<head><script src="/ejemplo.js"></script>'),
  );
}
const server = createServer((req, res) => {
  if (req.headers.host !== host + ":" + port || !["GET", "HEAD"].includes(req.method)) {
    res.writeHead(403).end();
    return;
  }
  const url = req.url.split("?")[0];
  const key = assets.has(url) ? url : !extname(url) ? "/index.html" : null;
  if (!key) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    "Content-Type": types[extname(key)],
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
  });
  res.end(req.method === "HEAD" ? undefined : assets.get(key));
});
server.on("error", (err) => {
  console.error(
    err.code === "EADDRINUSE"
      ? "El puerto " + port + " ya está ocupado. Revisa si Hibi Jornada ya está abierto."
      : err.message,
  );
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log("Hibi Jornada " + (demo ? "(ejemplo ficticio)" : "(local)") + "  " + origin);
  console.log("Mantén esta ventana abierta. Pulsa Ctrl+C para cerrar.");
  if (process.platform === "win32" && process.argv.includes("--open")) {
    execFile("rundll32.exe", ["url.dll,FileProtocolHandler", origin], { windowsHide: true }, (err) => {
      if (err) console.log("Abre " + origin + " en tu navegador.");
    });
  }
});
