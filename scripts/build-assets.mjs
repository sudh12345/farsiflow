import fs from 'fs';
import sharp from 'sharp';

fs.mkdirSync('assets', { recursive: true });

const bgSvg = `
<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#68e008"/>
      <stop offset="100%" stop-color="#4bb300"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <g transform="translate(512,512)" opacity="0.14" fill="#ffffff">
    <rect x="-250" y="-250" width="500" height="500" rx="48"/>
    <rect x="-250" y="-250" width="500" height="500" rx="48" transform="rotate(45)"/>
  </g>
</svg>`;

const iconSvg = `
<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#68e008"/>
      <stop offset="100%" stop-color="#4bb300"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffe047"/>
      <stop offset="100%" stop-color="#ffb800"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <g transform="translate(512,512)" opacity="0.14" fill="#ffffff">
    <rect x="-250" y="-250" width="500" height="500" rx="48"/>
    <rect x="-250" y="-250" width="500" height="500" rx="48" transform="rotate(45)"/>
  </g>
  <circle cx="512" cy="495" r="245" fill="#ffffff"/>
  <path d="M430 705 L512 775 L594 705 Z" fill="#ffffff"/>
  <circle cx="512" cy="395" r="34" fill="url(#gold)"/>
  <path d="M385 520 C385 455, 635 455, 635 520 C635 585, 395 585, 375 535" fill="none" stroke="#58a700" stroke-width="46" stroke-linecap="round"/>
  <path d="M365 605 Q512 655 659 605" fill="none" stroke="url(#gold)" stroke-width="26" stroke-linecap="round"/>
</svg>`;

const fgSvg = `
<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffe047"/>
      <stop offset="100%" stop-color="#ffb800"/>
    </linearGradient>
  </defs>
  <circle cx="512" cy="495" r="225" fill="#ffffff"/>
  <path d="M438 690 L512 752 L586 690 Z" fill="#ffffff"/>
  <circle cx="512" cy="402" r="31" fill="url(#gold)"/>
  <path d="M398 518 C398 460, 622 460, 622 518 C622 576, 408 576, 390 532" fill="none" stroke="#58a700" stroke-width="42" stroke-linecap="round"/>
  <path d="M380 595 Q512 640 644 595" fill="none" stroke="url(#gold)" stroke-width="24" stroke-linecap="round"/>
</svg>`;

function makeSplashSvg(bgColor, titleColor) {
  return `
<svg width="2732" height="2732" viewBox="0 0 2732 2732" xmlns="http://www.w3.org/2000/svg">
  <rect width="2732" height="2732" fill="${bgColor}"/>
  <g transform="translate(854, 760)">
    <circle cx="512" cy="495" r="235" fill="#ffffff"/>
    <path d="M434 700 L512 766 L590 700 Z" fill="#ffffff"/>
    <circle cx="512" cy="398" r="33" fill="#ffc800"/>
    <path d="M392 518 C392 458, 628 458, 628 518 C628 578, 402 578, 382 532" fill="none" stroke="#58a700" stroke-width="44" stroke-linecap="round"/>
    <path d="M372 600 Q512 648 652 600" fill="none" stroke="#ffc800" stroke-width="25" stroke-linecap="round"/>
  </g>
  <text x="1366" y="1675" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="118" fill="${titleColor}" letter-spacing="2">FarsiFlow</text>
  <text x="1366" y="1765" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="52" fill="${titleColor}" opacity="0.88">Learn Persian · A1 to C2</text>
</svg>`;
}

await sharp(Buffer.from(iconSvg)).png().toFile('assets/icon.png');
await sharp(Buffer.from(fgSvg)).png().toFile('assets/icon-foreground.png');
await sharp(Buffer.from(bgSvg)).png().toFile('assets/icon-background.png');
await sharp(Buffer.from(makeSplashSvg('#58cc02', '#ffffff'))).png().toFile('assets/splash.png');
await sharp(Buffer.from(makeSplashSvg('#131f24', '#e6eef2'))).png().toFile('assets/splash-dark.png');

console.log('Generated FarsiFlow icon and splash PNGs in assets/');
