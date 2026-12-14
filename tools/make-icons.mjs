// The "thinking bloom" icon (DESIGN-v4 §1.3, DESIGN-v5 WP20): six petals in the six skill colours,
// three each side of a thin gap like the two halves of a brain seen from above, a white spark in
// the gap, on the deep green rounded square. Writes www/icons/icon.svg and every PNG the app,
// Android (legacy, round, adaptive foreground and monochrome), iOS, the store and the splash screens
// use, by drawing the SVG in Chromium (Playwright). Run: node tools/make-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pw from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GREEN = '#0f3d2e', GREEN2 = '#1d6b4c';
const LEFT = ['#6fd3ff', '#c4a5ff', '#ffc266']; // attention, memory, speed
const RIGHT = ['#ff9cc7', '#5fe3ab', '#d9e86a']; // flex, logic, words
const LOBES = [[-82, 24, 60], [0, 0, 72], [82, -24, 60]]; // dy, tilt, dx (512 units, before scale)
const S = 1.12;

export function petals({ cx = 256, cy = 256, mono = false } = {}) {
  const out = [];
  for (const [side, cols] of [[-1, LEFT], [1, RIGHT]]) {
    const ox = cx + side * 14 * S;
    LOBES.forEach(([dy, tilt, dx], i) => {
      const x = (ox + side * dx * S).toFixed(1), y = (cy + dy * S).toFixed(1);
      out.push(`<ellipse cx="${x}" cy="${y}" rx="${(70 * S).toFixed(1)}" ry="${(46 * S).toFixed(1)}" transform="rotate(${tilt * side} ${x} ${y})" fill="${mono ? '#fff' : cols[i]}"/>`);
    });
  }
  // the spark: white in colour; in the monochrome layer a hole would vanish, so it stays a dot
  out.push(`<circle cx="${cx}" cy="${cy}" r="${(13 * S).toFixed(1)}" fill="#fff"/>`);
  return out.join('\n  ');
}
const BG = `<defs><radialGradient id="bg" cx="50%" cy="22%" r="85%"><stop offset="0" stop-color="${GREEN2}"/><stop offset="1" stop-color="${GREEN}"/></radialGradient></defs>`;
// the app icon: rounded square (web, store); square: full bleed (iOS masks it); round: a circle
export const iconSvg = ({ shape = 'rounded' } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  ${BG}
  ${shape === 'circle' ? '<circle cx="256" cy="256" r="256" fill="url(#bg)"/>' : `<rect width="512" height="512"${shape === 'square' ? '' : ' rx="112"'} fill="url(#bg)"/>`}
  ${petals()}
</svg>
`;
// adaptive icon layers: the petals inside the 66 dp safe circle of the 108 dp canvas
const layerSvg = (mono) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-113 -113 738 738">
  ${petals({ mono })}
</svg>
`;
const splashSvg = (w, h) => {
  const u = Math.min(w, h) / 1000; // icon 280 u, word 96 u
  const ic = 280 * u, top = h / 2 - ic / 2 - 60 * u;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs><radialGradient id="sg" cx="50%" cy="30%" r="80%"><stop offset="0" stop-color="${GREEN2}"/><stop offset="1" stop-color="${GREEN}"/></radialGradient></defs>
  <rect width="${w}" height="${h}" fill="url(#sg)"/>
  <svg x="${(w - ic) / 2}" y="${top}" width="${ic}" height="${ic}" viewBox="0 0 512 512">${BG}<rect width="512" height="512" rx="112" fill="url(#bg)"/>${petals()}</svg>
  <text x="${w / 2}" y="${top + ic + 120 * u}" text-anchor="middle" font-family="system-ui, Roboto, sans-serif" font-weight="800" font-size="${96 * u}" fill="#fff">Brain Games</text>
</svg>`;
};

const RES = path.join(root, 'android/app/src/main/res');
const DPI = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const jobs = [];
const add = (file, svg, w, h = w, opaque = false) => jobs.push({ file: path.join(root, file), svg, w, h, opaque });
add('www/icons/icon-192.png', iconSvg(), 192);
add('www/icons/icon-512.png', iconSvg(), 512);
add('www/icons/icon-1024.png', iconSvg(), 1024);
add('fastlane/metadata/android/en-US/images/icon.png', iconSvg({ shape: 'square' }), 512, 512, true);
add('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', iconSvg({ shape: 'square' }), 1024, 1024, true);
for (const [d, k] of Object.entries(DPI)) {
  const dir = `android/app/src/main/res/mipmap-${d}`;
  add(`${dir}/ic_launcher.png`, iconSvg(), 48 * k);
  add(`${dir}/ic_launcher_round.png`, iconSvg({ shape: 'circle' }), 48 * k);
  add(`${dir}/ic_launcher_foreground.png`, layerSvg(false), 108 * k);
  add(`${dir}/ic_launcher_monochrome.png`, layerSvg(true), 108 * k);
}
for (const dir of fs.readdirSync(RES).filter((d) => /^drawable/.test(d) && fs.existsSync(path.join(RES, d, 'splash.png')))) {
  const f = path.join(RES, dir, 'splash.png');
  const [w, h] = sizeOf(f);
  add(path.relative(root, f), splashSvg(w, h), w, h, true);
}
for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) add(`ios/App/App/Assets.xcassets/Splash.imageset/${f}`, splashSvg(2732, 2732), 2732, 2732, true);

function sizeOf(file) { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; }

fs.writeFileSync(path.join(root, 'www/icons/icon.svg'), iconSvg());
const browser = await pw.chromium.launch();
const page = await browser.newPage();
for (const j of jobs) {
  await page.setViewportSize({ width: j.w, height: j.h });
  const svg = j.svg.replace('<svg ', `<svg width="${j.w}" height="${j.h}" `);
  await page.setContent(`<!doctype html><html><body style="margin:0;background:${j.opaque ? GREEN : 'transparent'}">${svg}</body></html>`);
  await page.screenshot({ path: j.file, omitBackground: !j.opaque, clip: { x: 0, y: 0, width: j.w, height: j.h } });
}
await browser.close();
console.log(`wrote icon.svg and ${jobs.length} PNGs`);
