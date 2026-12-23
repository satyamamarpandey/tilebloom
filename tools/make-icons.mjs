// The app icon and splash screens (DESIGN-v6 §9): an H of two pillars around one focal point, paper
// and brass on flat ink. Writes www/icons/icon.svg and every PNG the app, Android (legacy, round, adaptive
// foreground and monochrome), iOS, the store and the light and dark splash screens use, by drawing the
// SVG in Chromium (Playwright). Run: node tools/make-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pw from 'playwright';
import { INK, PAPER, KEYLINE, DARK, PAPER_ON_DARK, MUTED, MUTED_ON_DARK, WORD_W, SUB_W, pieces, word, sub } from './brand.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// the ground: rounded square with a keyline that holds its edge on black wallpapers (web, launcher);
// square: full bleed (iOS and Play mask it); circle: the round launcher icon
const GROUND = {
  rounded: `<rect width="512" height="512" rx="116" fill="${INK}"/>
  <rect x="3" y="3" width="506" height="506" rx="113" fill="none" stroke="${KEYLINE}" stroke-width="6"/>`,
  square: `<rect width="512" height="512" fill="${INK}"/>`,
  circle: `<circle cx="256" cy="256" r="256" fill="${INK}"/>`,
};
const iconSvg = ({ shape = 'rounded' } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  ${GROUND[shape]}
  ${pieces({ scale: shape === 'circle' ? 0.8 : 1 })}
</svg>
`;
// adaptive icon layers: 860 units to the 108 dp canvas, so the farthest corner (220 units) is well inside
// the 66 dp safe circle (263 units) and has air under the 72 dp round mask (287 units)
const layerSvg = (mono) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-174 -174 860 860">
  ${pieces({ mono })}
</svg>
`;
// The icon, the wordmark and a smaller "Brain Games" on the flat page colour, in units of the shorter side
// / 1000. iOS fills a tall phone with the square image and shows only its middle 46 %, so the word stays
// under 400 u.
const splashSvg = (w, h, dark = false) => {
  const u = Math.min(w, h) / 1000, ic = 240 * u, size = 66 * u, small = 34 * u;
  const top = h / 2 - 196 * u;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${dark ? DARK : PAPER}"/>
  <svg x="${(w - ic) / 2}" y="${top}" width="${ic}" height="${ic}" viewBox="0 0 512 512">${GROUND.rounded}${pieces()}</svg>
  ${word((w - (WORD_W * size) / 1000) / 2, top + ic + 96 * u, size, dark ? PAPER_ON_DARK : INK)}
  ${sub((w - (SUB_W * small) / 1000) / 2, top + ic + 154 * u, small, dark ? MUTED_ON_DARK : MUTED)}
</svg>`;
};

const RES = path.join(root, 'android/app/src/main/res');
const DPI = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const jobs = [];
const add = (file, svg, w, h = w, opaque = null) => jobs.push({ file: path.join(root, file), svg, w, h, opaque });
add('www/icons/icon-192.png', iconSvg(), 192);
add('www/icons/icon-512.png', iconSvg(), 512);
add('www/icons/icon-1024.png', iconSvg(), 1024);
add('fastlane/metadata/android/en-US/images/icon.png', iconSvg({ shape: 'square' }), 512, 512, INK);
add('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', iconSvg({ shape: 'square' }), 1024, 1024, INK);
for (const [d, k] of Object.entries(DPI)) {
  const dir = `android/app/src/main/res/mipmap-${d}`;
  add(`${dir}/ic_launcher.png`, iconSvg(), 48 * k);
  add(`${dir}/ic_launcher_round.png`, iconSvg({ shape: 'circle' }), 48 * k);
  add(`${dir}/ic_launcher_foreground.png`, layerSvg(false), 108 * k);
  add(`${dir}/ic_launcher_monochrome.png`, layerSvg(true), 108 * k);
}
// Android: each light splash gets a dark twin. In resource names "night" comes after the orientation and
// before the density (drawable-port-night-hdpi); aapt rejects any other order.
for (const dir of fs.readdirSync(RES).filter((d) => /^drawable/.test(d) && !/-night/.test(d) && fs.existsSync(path.join(RES, d, 'splash.png')))) {
  const [w, h] = sizeOf(path.join(RES, dir, 'splash.png'));
  const night = dir.replace(/^drawable(-port|-land)?/, '$&-night');
  fs.mkdirSync(path.join(RES, night), { recursive: true });
  add(`android/app/src/main/res/${dir}/splash.png`, splashSvg(w, h), w, h, PAPER);
  add(`android/app/src/main/res/${night}/splash.png`, splashSvg(w, h, true), w, h, DARK);
}
for (const n of ['', '-1', '-2']) {
  add(`ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732${n}.png`, splashSvg(2732, 2732), 2732, 2732, PAPER);
  add(`ios/App/App/Assets.xcassets/Splash.imageset/splash-dark-2732x2732${n}.png`, splashSvg(2732, 2732, true), 2732, 2732, DARK);
}

function sizeOf(file) { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; }

fs.writeFileSync(path.join(root, 'www/icons/icon.svg'), iconSvg());
const browser = await pw.chromium.launch();
const page = await browser.newPage();
for (const j of jobs) {
  await page.setViewportSize({ width: j.w, height: j.h });
  const svg = j.svg.replace('<svg ', `<svg width="${j.w}" height="${j.h}" `);
  await page.setContent(`<!doctype html><html><body style="margin:0;background:${j.opaque || 'transparent'}">${svg}</body></html>`);
  await page.screenshot({ path: j.file, omitBackground: !j.opaque, clip: { x: 0, y: 0, width: j.w, height: j.h } });
}
await browser.close();
console.log(`wrote icon.svg and ${jobs.length} PNGs`);
