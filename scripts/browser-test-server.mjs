// Serve only application assets; configuration and repository files stay private.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

var files = {
  "/": ["../index.html", "text/html; charset=utf-8"],
  "/assets/css/style.css": ["../assets/css/style.css", "text/css"],
  "/assets/js/app.js": ["../assets/js/app.js", "text/javascript"],
  "/assets/img/apple-touch-icon.png": ["../assets/img/apple-touch-icon.png", "image/png"],
  "/favicon.ico": ["../assets/img/apple-touch-icon.png", "image/png"]
};

createServer(async function (request, response) {
  var file = files[new URL(request.url, "http://127.0.0.1").pathname];
  if (!file) { response.writeHead(404); response.end(); return; }
  try {
    var body = await readFile(new URL(file[0], import.meta.url));
    response.writeHead(200, { "Content-Type": file[1], "Cache-Control": "no-store" });
    response.end(body);
  } catch (error) {
    response.writeHead(500);
    response.end("Unable to load application asset");
  }
}).listen(4173, "127.0.0.1");
