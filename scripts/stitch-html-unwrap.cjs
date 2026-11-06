// Unwraps a Stitch MCP JSON dump into readable HTML for grepping.
const fs = require("fs");

const src = process.argv[2];
const out = process.argv[3];
let html = fs.readFileSync(src, "utf8");
if (html.trimStart().startsWith("{")) {
  const parsed = JSON.parse(html);
  html = parsed.html || parsed.markdown || "";
}
// One tag per line keeps the file greppable.
html = html.replace(/></g, ">\n<");
fs.writeFileSync(out, html);
console.log("wrote", out, fs.statSync(out).size, "bytes");
