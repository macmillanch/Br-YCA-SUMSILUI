// WCAG 2.1 contrast checker for the Option B palette. Run: node contrast.cjs
const P = {
  brandGreen: "#00923F",
  forestDeep: "#043D25",
  forest: "#075C35",
  brandRed: "#DA251C",
  ink: "#1F1A17",
  canvas: "#FAFAF7",
  surface: "#FFFFFF",
  border: "#E3E6E1",
  muted: "#69736B",
};
function lum(hex) {
  const c = hex.replace("#", "");
  const v = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((x) =>
    x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)
  );
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
function ratio(a, b) {
  const l1 = lum(a), l2 = lum(b), hi = Math.max(l1, l2), lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}
function grade(r) {
  return r >= 7 ? "AAA" : r >= 4.5 ? "AA" : r >= 3 ? "AA-large / UI only" : "FAIL";
}
const pairs = [
  ["ink on canvas", P.ink, P.canvas],
  ["ink on surface(white)", P.ink, P.surface],
  ["muted on surface(white)", P.muted, P.surface],
  ["muted on canvas", P.muted, P.canvas],
  ["white on brandGreen", P.surface, P.brandGreen],
  ["white on forest", P.surface, P.forest],
  ["white on forestDeep", P.surface, P.forestDeep],
  ["brandGreen text on white", P.brandGreen, P.surface],
  ["brandGreen text on canvas", P.brandGreen, P.canvas],
  ["brandRed text on white", P.brandRed, P.surface],
  ["white on brandRed", P.surface, P.brandRed],
  ["border on white (non-text)", P.border, P.surface],
];
console.log("OPTION B CONTRAST (WCAG 2.1)\n");
for (const [name, fg, bg] of pairs) {
  const r = ratio(fg, bg);
  console.log(`${name.padEnd(26)} ${r.toFixed(2).padStart(5)}:1  ${grade(r)}`);
}
