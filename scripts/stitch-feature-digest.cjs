// Builds a compact feature digest from cached Stitch screen HTML.
// Everything here is read off the actual markup — headings, controls, table
// columns, handlers, icons and print rules — so the inventory is evidence, not
// a reading of the screen title.
const fs = require("fs");
const path = require("path");

const dir = process.argv[2];
const out = process.argv[3];

const text = (s) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&rarr;|&larr;/g, "->")
    .replace(/\s+/g, " ")
    .trim();

const uniq = (arr, max = 40) => [...new Set(arr.filter(Boolean))].slice(0, max);
const lines = [];

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".html"))) {
  const html = fs.readFileSync(path.join(dir, file), "utf8");
  const strip = html.replace(/<header[\s\S]*?<\/header>/g, "").replace(/<footer[\s\S]*?<\/footer>/g, "");

  const h1 = uniq([...strip.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => text(m[1])), 4);
  const h2 = uniq([...strip.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => text(m[1])), 30);
  const h3 = uniq([...strip.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => text(m[1])), 40);

  const buttons = uniq(
    [...strip.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => text(m[1])),
    40,
  );
  const inputs = uniq(
    [...strip.matchAll(/<input[^>]*>/g)].map((m) => {
      const ph = (m[0].match(/placeholder="([^"]*)"/) || [])[1];
      const type = (m[0].match(/type="([^"]*)"/) || [])[1] || "text";
      const name = (m[0].match(/id="([^"]*)"/) || [])[1];
      return [type, name, ph].filter(Boolean).join(" · ");
    }),
    40,
  );
  const selects = uniq(
    [...strip.matchAll(/<select[^>]*id="([^"]*)"[\s\S]*?<\/select>/g)].map(
      (m) => `${m[1]}: ${uniq([...m[0].matchAll(/<option[^>]*>([\s\S]*?)<\/option>/g)].map((o) => text(o[1])), 8).join(" | ")}`,
    ),
    20,
  );
  const textareas = [...strip.matchAll(/<textarea[^>]*>/g)].length;
  const tables = [...strip.matchAll(/<table[\s\S]*?<\/table>/g)].map((t) =>
    uniq([...t[0].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => text(m[1])), 12).join(" | "),
  );
  const handlers = uniq(
    [...html.matchAll(/onclick="([^"]{0,60})"/g)].map((m) => m[1].replace(/&amp;/g, "&")),
    20,
  );
  const icons = uniq([...html.matchAll(/material-symbols-outlined[^>]*>([\w_]+)</g)].map((m) => m[1]), 80);
  const paths = uniq([...html.matchAll(/data-path="([^"]+)"/g)].map((m) => m[1]), 40);
  const roleClasses = uniq(
    [...html.matchAll(/(?:font|text)-(display-hero|headline-lg|headline-md|headline-sm|title-editorial|body-lg|body-md|body-sm|label-caps|label-table|data-mono)\b/g)].map((m) => m[1]),
    20,
  );
  const images = [...html.matchAll(/<img[^>]*>/g)].length;
  const externalImages = [...html.matchAll(/src="(https:\/\/lh3[^"]+)"/g)].length;
  const printCss = /@media print/.test(html);
  const scriptBlocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
  const jsFeatures = uniq(
    [
      scriptBlocks.includes("window.print") ? "window.print()" : "",
      scriptBlocks.includes("clipboard") ? "clipboard.writeText" : "",
      scriptBlocks.includes("createElement(\"a\")") || scriptBlocks.includes("setAttribute(\"download\"")
        ? "file download"
        : "",
      /addEventListener\(['"]change/.test(scriptBlocks) ? "client-side filtering" : "",
      scriptBlocks.includes("alert(") ? "alert()" : "",
    ],
    10,
  );

  lines.push(
    [
      `### ${file.replace(/\.html$/, "")}`,
      `- H1: ${h1.join("  ||  ") || "-"}`,
      `- H2 (${h2.length}): ${h2.join(" · ")}`,
      `- H3 (${h3.length}): ${h3.join(" · ")}`,
      `- Buttons (${buttons.length}): ${buttons.join(" · ")}`,
      `- Inputs (${inputs.length}): ${inputs.join(" · ")}`,
      `- Selects: ${selects.join(" ||| ") || "-"}`,
      `- Textareas: ${textareas}`,
      `- Table columns: ${tables.map((t) => `[${t}]`).join(" ") || "-"}`,
      `- onclick handlers: ${handlers.join(" ; ") || "-"}`,
      `- JS features: ${jsFeatures.join(", ") || "-"}`,
      `- Print stylesheet: ${printCss} · Images: ${images} (external ${externalImages})`,
      `- Icons used (${icons.length}): ${icons.join(", ")}`,
      `- data-path targets: ${paths.join(", ")}`,
      `- Type roles present: ${roleClasses.join(", ")}`,
      "",
    ].join("\n"),
  );
}

fs.writeFileSync(out, lines.join("\n"));
console.log("wrote", out, fs.statSync(out).size, "bytes for", lines.length, "screens");
