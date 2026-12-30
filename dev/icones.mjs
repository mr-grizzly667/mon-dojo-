// Fabrique les icônes de l'app à partir du dessin de Sensei Kaze : node dev/icones.mjs
import { readFileSync } from "node:fs";
import sharp from "sharp";
const dessin = readFileSync("src/components/Kaze.tsx", "utf8").match(/<path[\s\S]*?(?=\s*<\/svg>)/)[0]
  .replace(/stroke([WL])(\w+)=/g, (_, l, r) => `stroke-${l.toLowerCase()}${r}=`);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#e1e7f8"/><g transform="translate(19 19) scale(.62)">${dessin}</g></svg>`;
await Promise.all([180, 192, 512].map((t) => sharp(Buffer.from(svg), { density: 400 }).resize(t).png().toFile(`public/icone-${t}.png`)));
