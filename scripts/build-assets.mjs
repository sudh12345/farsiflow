/**
 * Generates FarsiFlow brand icons and splash screens inspired by
 * Persian shamseh (8-point geometric tilework) in Firoozeh turquoise & saffron gold.
 */

import fs from 'node:fs';
import sharp from 'sharp';

fs.mkdirSync('assets', { recursive: true });

const bgSvg = `
<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#149694"/>
      <stop offset="100%" stop-color="#095b5a"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="42%" r="55%">
      <stop offset="0%" stop-color="#2fc2bc" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#095b5a" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <rect width="1024" height="1024" fill="url(#glow)"/>
  <g transform="translate(512,512)" opacity="0.1" fill="none" stroke="#f6f1e7" stroke-width="10">
    <rect x="-340" y="-340" width="680" height="680" rx="28"/>
    <rect x="-340" y="-340" width="680" height="680" rx="28" transform="rotate(45)"/>
  </g>
</svg>`;

const emblem = `
  <g transform="translate(512,512)">
    <g fill="none" stroke="#f6f1e7" stroke-width="34" stroke-linejoin="round">
      <rect x="-200" y="-200" width="400" height="400" rx="36"/>
      <rect x="-200" y="-200" width="400" height="400" rx="36" transform="rotate(45)"/>
    </g>
    <circle cx="0" cy="0" r="142" fill="#f6f1e7" opacity="0.14"/>
    <circle cx="0" cy="0" r="78" fill="#e6a342"/>
    <circle cx="0" cy="0" r="38" fill="#095b5a"/>
    <circle cx="0" cy="0" r="16" fill="#fffcf5"/>
  </g>`;

const iconSvg = `
<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#149694"/>
      <stop offset="100%" stop-color="#095b5a"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="42%" r="55%">
      <stop offset="0%" stop-color="#2fc2bc" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#095b5a" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <rect width="1024" height="1024" fill="url(#glow)"/>
  <g transform="translate(512,512)" opacity="0.1" fill="none" stroke="#f6f1e7" stroke-width="10">
    <rect x="-340" y="-340" width="680" height="680" rx="28"/>
    <rect x="-340" y="-340" width="680" height="680" rx="28" transform="rotate(45)"/>
  </g>
  ${emblem}
</svg>`;

const fgSvg = `
<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  ${emblem}
</svg>`;

function makeSplashSvg(bgColor, titleColor, subColor) {
  return `
<svg width="2732" height="2732" viewBox="0 0 2732 2732" xmlns="http://www.w3.org/2000/svg">
  <rect width="2732" height="2732" fill="${bgColor}"/>
  <g transform="translate(854, 720)">
    <g transform="translate(512,512)">
      <g fill="none" stroke="#f6f1e7" stroke-width="30" stroke-linejoin="round">
        <rect x="-185" y="-185" width="370" height="370" rx="34"/>
        <rect x="-185" y="-185" width="370" height="370" rx="34" transform="rotate(45)"/>
      </g>
      <circle cx="0" cy="0" r="72" fill="#e6a342"/>
      <circle cx="0" cy="0" r="34" fill="${bgColor}"/>
      <circle cx="0" cy="0" r="14" fill="#f6f1e7"/>
    </g>
  </g>
  <text x="1366" y="1660" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="116" fill="${titleColor}" letter-spacing="1">FarsiFlow</text>
  <text x="1366" y="1750" text-anchor="middle" font-family="sans-serif" font-weight="600" font-size="46" fill="${subColor}" letter-spacing="3">PERSIAN STUDIO · A1–C2</text>
</svg>`;
}

await sharp(Buffer.from(iconSvg)).png().toFile('assets/icon.png');
await sharp(Buffer.from(fgSvg)).png().toFile('assets/icon-foreground.png');
await sharp(Buffer.from(bgSvg)).png().toFile('assets/icon-background.png');
await sharp(Buffer.from(makeSplashSvg('#0e7c7b', '#fffcf5', '#dff1ef'))).png().toFile('assets/splash.png');
await sharp(Buffer.from(makeSplashSvg('#0f181d', '#f1ece2', '#93a1a8'))).png().toFile('assets/splash-dark.png');

console.log('Generated FarsiFlow shamseh icons and splash PNGs in assets/');
