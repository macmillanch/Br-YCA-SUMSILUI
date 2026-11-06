// Unwraps every Stitch MCP JSON dump in a directory into stitch-screens/<title-slug>.html
// and prints a one-line manifest so nothing fetched is lost or unnamed.
const fs = require("fs");
const path = require("path");

const srcDir = process.argv[2];
const outDir = process.argv[3];
fs.mkdirSync(outDir, { recursive: true });

const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);

const seen = new Map();
for (const file of fs.readdirSync(srcDir).filter((f) => f.endsWith(".txt"))) {
  const raw = fs.readFileSync(path.join(srcDir, file), "utf8");
  if (!raw.trimStart().startsWith("{")) continue;
  let html;
  try {
    html = JSON.parse(raw).html;
  } catch {
    continue;
  }
  if (!html || !html.includes("<!DOCTYPE html>")) continue;

  const title = (html.match(/<title>([^<]*)<\/title>/) || [, ""])[1].trim();
  // Stitch screens carry no <title>; their first h1 is the screen's name.
  const name =
    title ||
    (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [, ""])[1]
      .replace(/<[^>]+>/g, "")
      .replace(/\s+/g, " ")
      .trim() ||
    file;

  const id = (html.match(/projects\/\d+\/screens\/([a-f0-9]{32})/) || [])[1] || "";
  const key = slug(name);
  const count = seen.get(key) || 0;
  seen.set(key, count + 1);
  const out = path.join(outDir, `${key}${count ? "-" + count : ""}.html`);
  fs.writeFileSync(out, html.replace(/></g, ">\n<"));
  console.log(
    JSON.stringify({
      file: path.basename(out),
      name: name.slice(0, 70),
      bytes: fs.statSync(out).size,
      source: file,
    }),
  );
}
console.log("total", seen.size);
