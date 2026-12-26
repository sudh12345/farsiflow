/**
 * Generates FarsiFlow brand icons, splash screens, PWA icons, and social preview image
 * inspired by Persian shamseh geometric tilework in Firoozeh turquoise & saffron gold.
 */

import fs from 'node:fs';
import sharp from 'sharp';

fs.mkdirSync('assets', { recursive: true });
fs.mkdirSync('www/icons', { recursive: true });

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

const emblem = (scale = 1) => `
  <g transform="translate(512,512) scale(${scale})">
    <g fill="none" stroke="#f6f1e7" stroke-width="34" stroke-linejoin="round">
      <rect x="-200" y="-200" width="400" height="400" rx="36"/>
      <rect x="-200" y="-200" width="400" height="400" rx="36" transform="rotate(45)"/>
    </g>
    <circle cx="0" cy="0" r="142" fill="#f6f1e7" opacity="0.14"/>
    <circle cx="0" cy="0" r="78" fill="#e6a342"/>
    <circle cx="0" cy="0" r="38" fill="#095b5a"/>
    <circle cx="0" cy="0" r="16" fill="#fffcf5"/>
  </g>`;

const makeIconSvg = (scale = 1) => `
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
  ${emblem(scale)}
</svg>`;

const fgSvg = `
<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  ${emblem(0.76)}
</svg>`;

function makeSplashSvg(bgColor, titleColor, subColor, accentColor) {
  return `
<svg width="2732" height="2732" viewBox="0 0 2732 2732" xmlns="http://www.w3.org/2000/svg">
  <rect width="2732" height="2732" fill="${bgColor}"/>
  <g transform="translate(1366, 1210)">
    <g fill="none" stroke="${accentColor}" stroke-width="26" stroke-linejoin="round" opacity="0.92">
      <rect x="-165" y="-165" width="330" height="330" rx="34"/>
      <rect x="-165" y="-165" width="330" height="330" rx="34" transform="rotate(45)"/>
    </g>
    <circle cx="0" cy="0" r="98" fill="#e6a342" opacity="0.18"/>
    <circle cx="0" cy="0" r="62" fill="#e6a342"/>
    <circle cx="0" cy="0" r="26" fill="${accentColor}"/>
  </g>
  <text x="1366" y="1585" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="112" fill="${titleColor}" letter-spacing="-1">FarsiFlow</text>
  <text x="1366" y="1675" text-anchor="middle" font-family="sans-serif" font-weight="600" font-size="68" fill="${subColor}" direction="rtl">فارسی‌فلو</text>
</svg>`;
}

const ogSvg = `
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="ogbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f6f1e7"/>
      <stop offset="100%" stop-color="#e8efe9"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#ogbg)"/>
  <rect x="36" y="36" width="1128" height="558" rx="32" fill="#fffcf5" stroke="#e1d7c4" stroke-width="2"/>
  <g transform="translate(260,315)">
    <circle cx="0" cy="0" r="150" fill="#0e7c7b"/>
    <g fill="none" stroke="#f6f1e7" stroke-width="14" stroke-linejoin="round">
      <rect x="-74" y="-74" width="148" height="148" rx="14"/>
      <rect x="-74" y="-74" width="148" height="148" rx="14" transform="rotate(45)"/>
    </g>
    <circle cx="0" cy="0" r="28" fill="#e6a342"/>
    <circle cx="0" cy="0" r="13" fill="#095b5a"/>
    <circle cx="0" cy="0" r="6" fill="#fffcf5"/>
  </g>
  <text x="468" y="280" font-family="Georgia, serif" font-weight="700" font-size="92" fill="#1e2421" letter-spacing="-1">FarsiFlow</text>
  <text x="472" y="346" font-family="sans-serif" font-weight="600" font-size="32" fill="#0e7c7b">Learn Persian from A1 to C2</text>
  <text x="472" y="400" font-family="sans-serif" font-weight="500" font-size="24" fill="#595347">Script Lab · Dialogues · Spaced Repetition · Offline Audio</text>
</svg>`;

const iconBuf = Buffer.from(makeIconSvg(1));
const maskableBuf = Buffer.from(makeIconSvg(0.76));

await sharp(iconBuf).png().toFile('assets/icon.png');
await sharp(Buffer.from(fgSvg)).png().toFile('assets/icon-foreground.png');
await sharp(Buffer.from(bgSvg)).png().toFile('assets/icon-background.png');
await sharp(Buffer.from(makeSplashSvg('#f6f1e7', '#1e2421', '#0e7c7b', '#0e7c7b'))).png().toFile('assets/splash.png');
await sharp(Buffer.from(makeSplashSvg('#0f181d', '#f1ece2', '#31b5b0', '#31b5b0'))).png().toFile('assets/splash-dark.png');

await sharp(iconBuf).resize(192, 192).png().toFile('www/icons/icon-192.png');
await sharp(iconBuf).resize(512, 512).png().toFile('www/icons/icon-512.png');
await sharp(maskableBuf).resize(512, 512).png().toFile('www/icons/icon-maskable-512.png');
await sharp(iconBuf).resize(180, 180).png().toFile('www/icons/apple-touch-icon.png');
await sharp(Buffer.from(ogSvg)).png().toFile('www/icons/og-preview.png');

console.log('Generated Android assets, PWA icons (www/icons/), and og-preview.png');
