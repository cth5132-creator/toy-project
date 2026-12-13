// Renders the PWA / app icons into public/ and app/.
// Run: bun scripts/generate-app-icons.ts
import sharp from "sharp";

const BACKGROUND = "#9ae600"; // --primary
const FOREGROUND = "#35530e"; // --primary-foreground

// Full-bleed square so the same image works as a maskable icon.
// The glyph stays inside the central 50%, well within the 80% safe zone.
// Glyph paths: lucide "refresh-cw" (ISC license).
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
  <rect width="48" height="48" fill="${BACKGROUND}"/>
  <g transform="translate(12 12)" fill="none" stroke="${FOREGROUND}" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/>
    <path d="M21 3v5h-5"/>
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/>
    <path d="M8 16H3v5"/>
  </g>
</svg>`;

const targets: Array<[string, number]> = [
  ["public/icon-192.png", 192],
  ["public/icon-512.png", 512],
  ["app/apple-icon.png", 180],
];

for (const [path, size] of targets) {
  await sharp(Buffer.from(svg), { density: 72 * (size / 48) })
    .resize(size, size)
    .png()
    .toFile(path);
  console.log(`wrote ${path}`);
}
