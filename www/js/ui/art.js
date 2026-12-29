/**
 * Original FarsiFlow SVG illustration system.
 * Single consistent style: 1.75px rounded strokes, soft turquoise/saffron fills
 * using CSS theme tokens so every motif adapts cleanly to light and dark modes.
 * Zero emoji, zero external files, tiny inline footprint.
 */

const wrap = (inner, size = 56, cls = 'ff-art', viewBox = '0 0 64 64') =>
  `<svg class="${cls}" width="${size}" height="${size}" viewBox="${viewBox}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

export function brandLogoSvg(size = 64) {
  return wrap(`
    <rect x="14" y="14" width="36" height="36" rx="5" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="2.4"/>
    <rect x="14" y="14" width="36" height="36" rx="5" fill="none" stroke="var(--accent)" stroke-width="2.4" transform="rotate(45 32 32)"/>
    <circle cx="32" cy="32" r="10.5" fill="var(--accent-saffron-soft)" stroke="none"/>
    <circle cx="32" cy="32" r="6" fill="var(--accent-saffron)" stroke="none"/>
    <circle cx="32" cy="32" r="2.2" fill="var(--bg-elev)" stroke="none"/>
  `, size, 'ff-art ff-logo');
}

export function levelMotifSvg(levelIdx, size = 40) {
  const scenes = [
    // 0 (A1): Reed pen & ink dot
    `<path d="M16 48 L42 14 L50 22 L26 48 Z" fill="var(--accent-soft)" stroke="var(--accent)"/>
     <path d="M16 48 L22 40" stroke="var(--accent-saffron)" stroke-width="2"/>
     <circle cx="44" cy="44" r="5" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/>`,
    // 1 (A2): Tea glass & steam / hospitality arch
    `<path d="M16 48 V30 C16 18 32 10 32 10 C32 10 48 18 48 30 V48 Z" fill="var(--accent-soft)" stroke="var(--accent)"/>
     <path d="M24 48 V34 C24 27 32 23 32 23 C32 23 40 27 40 34 V48" stroke="var(--accent-saffron)"/>
     <line x1="12" y1="48" x2="52" y2="48" stroke="var(--accent)"/>`,
    // 2 (B1): Wayfinding compass & dome
    `<circle cx="32" cy="32" r="20" fill="var(--accent-soft)" stroke="var(--accent)"/>
     <polygon points="32,16 37,32 32,48 27,32" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/>
     <circle cx="32" cy="32" r="3" fill="var(--accent-saffron)" stroke="none"/>`,
    // 3 (B2): Open book / manuscript
    `<path d="M10 18 Q21 14 32 20 Q43 14 54 18 V46 Q43 42 32 48 Q21 42 10 46 Z" fill="var(--accent-soft)" stroke="var(--accent)"/>
     <line x1="32" y1="20" x2="32" y2="48" stroke="var(--accent)"/>
     <path d="M16 26 H26 M16 33 H25 M38 26 H48 M38 33 H47" stroke="var(--accent-saffron)"/>`,
    // 4 (C1): Cypress garden tree
    `<path d="M32 10 C22 22 20 34 26 42 H38 C44 34 42 22 32 10 Z" fill="var(--accent-soft)" stroke="var(--accent)"/>
     <line x1="32" y1="42" x2="32" y2="52" stroke="var(--accent-saffron)" stroke-width="2.4"/>
     <path d="M18 52 H46" stroke="var(--accent)"/>`,
    // 5 (C2): Shamseh star & pearl
    `<rect x="17" y="17" width="30" height="30" rx="4" fill="var(--accent-soft)" stroke="var(--accent)"/>
     <rect x="17" y="17" width="30" height="30" rx="4" fill="none" stroke="var(--accent-saffron)" transform="rotate(45 32 32)"/>
     <circle cx="32" cy="32" r="5" fill="var(--accent-saffron)" stroke="none"/>`
  ];
  return wrap(scenes[levelIdx % scenes.length], size, 'ff-art ff-motif');
}

export function historyEraSvg(index, size = 38) {
  const eras = [
    // Old Persian: cuneiform clay tablet
    `<rect x="14" y="10" width="36" height="44" rx="5" fill="var(--accent-soft)" stroke="var(--accent)"/>
     <path d="M22 21 H42 M22 29 H36 M22 37 H40 M22 45 H32" stroke="var(--accent-saffron)"/>
     <polygon points="22,19 26,21 22,23" fill="var(--accent)" stroke="none"/>
     <polygon points="22,27 26,29 22,31" fill="var(--accent)" stroke="none"/>`,
    // Middle Persian: royal round seal / coin
    `<circle cx="32" cy="32" r="20" fill="var(--accent-soft)" stroke="var(--accent)"/>
     <circle cx="32" cy="32" r="14" stroke="var(--accent-saffron)" stroke-dasharray="3 3"/>
     <path d="M25 38 Q32 20 39 38" stroke="var(--accent)"/>`,
    // Classical New Persian: illuminated book
    `<rect x="14" y="12" width="36" height="40" rx="4" fill="var(--accent-soft)" stroke="var(--accent)"/>
     <path d="M20 12 V52" stroke="var(--accent)"/>
     <circle cx="36" cy="32" r="7" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/>
     <circle cx="36" cy="32" r="2.2" fill="var(--accent-saffron)" stroke="none"/>`,
    // Modern / Global: globe meridian
    `<circle cx="32" cy="32" r="19" fill="var(--accent-soft)" stroke="var(--accent)"/>
     <ellipse cx="32" cy="32" rx="9" ry="19" stroke="var(--accent-saffron)"/>
     <line x1="13" y1="32" x2="51" y2="32" stroke="var(--accent)"/>`
  ];
  return wrap(eras[index % eras.length], size, 'ff-art ff-motif');
}

export function emptyStateSvg(kind = 'search', size = 64) {
  if (kind === 'book') {
    return wrap(`
      <path d="M12 20 Q22 15 32 21 Q42 15 52 20 V46 Q42 41 32 47 Q22 41 12 46 Z" fill="var(--accent-soft)" stroke="var(--accent)"/>
      <line x1="32" y1="21" x2="32" y2="47" stroke="var(--accent)"/>
      <circle cx="44" cy="24" r="3" fill="var(--accent-saffron)" stroke="none"/>
    `, size, 'ff-art ff-empty-art');
  }
  if (kind === 'done') {
    return wrap(`
      <circle cx="32" cy="32" r="20" fill="var(--ok-soft)" stroke="var(--ok)"/>
      <polyline points="22,33 29,40 43,25" stroke="var(--ok)" stroke-width="2.6"/>
    `, size, 'ff-art ff-empty-art');
  }
  return wrap(`
    <circle cx="29" cy="29" r="14" fill="var(--accent-soft)" stroke="var(--accent)"/>
    <line x1="39.5" y1="39.5" x2="51" y2="51" stroke="var(--accent-saffron)" stroke-width="2.8"/>
    <path d="M23 26 H35 M23 32 H31" stroke="var(--accent)" stroke-width="1.6"/>
  `, size, 'ff-art ff-empty-art');
}

export function completeArtSvg(size = 84) {
  return wrap(`
    <g transform="translate(32,32)">
      <rect x="-17" y="-17" width="34" height="34" rx="4" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="2"/>
      <rect x="-17" y="-17" width="34" height="34" rx="4" fill="none" stroke="var(--accent-saffron)" stroke-width="1.8" transform="rotate(45)"/>
      <circle r="11" fill="var(--bg-elev)" stroke="var(--accent)" stroke-width="1.6"/>
      <polyline points="-5,0 -1,4 6,-4" stroke="var(--ok)" stroke-width="2.8"/>
    </g>
    <circle cx="11" cy="14" r="2.2" fill="var(--accent-saffron)" stroke="none"/>
    <circle cx="53" cy="16" r="2.4" fill="var(--accent)" stroke="none"/>
    <circle cx="13" cy="50" r="2" fill="var(--accent)" stroke="none"/>
    <circle cx="52" cy="49" r="2.2" fill="var(--accent-saffron)" stroke="none"/>
  `, size, 'ff-art ff-complete-art');
}

// Compact spot SVGs for common beginner Persian words (matched by exact Persian word)
const VOCAB_ART = {
  'آب': `<path d="M32 10 C32 10 16 28 16 39 C16 48 23 54 32 54 C41 54 48 48 48 39 C48 28 32 10 32 10 Z" fill="var(--accent-soft)" stroke="var(--accent)"/>`,
  'چای': `<path d="M16 26 H44 V38 C44 45 38 50 30 50 C22 50 16 45 16 38 Z" fill="var(--accent-soft)" stroke="var(--accent)"/><path d="M44 29 H49 C52 29 52 38 44 38" stroke="var(--accent)"/><path d="M24 20 Q26 15 24 12 M32 20 Q34 15 32 12 M39 20 Q41 15 39 12" stroke="var(--accent-saffron)"/>`,
  'نان': `<path d="M14 40 C14 26 22 20 32 20 C42 20 50 26 50 40 C50 44 46 46 42 46 H22 C18 46 14 44 14 40 Z" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/><path d="M24 30 L27 36 M32 28 L35 35 M40 30 L42 36" stroke="var(--accent-saffron)"/>`,
  'کتاب': `<path d="M12 18 Q22 14 32 20 Q42 14 52 18 V46 Q42 42 32 48 Q22 42 12 46 Z" fill="var(--accent-soft)" stroke="var(--accent)"/><line x1="32" y1="20" x2="32" y2="48" stroke="var(--accent)"/>`,
  'خانه': `<path d="M12 31 L32 14 L52 31" stroke="var(--accent-saffron)" stroke-width="2.2"/><path d="M17 28 V50 H47 V28" fill="var(--accent-soft)" stroke="var(--accent)"/><rect x="27" y="36" width="10" height="14" rx="1.5" fill="var(--bg-elev)" stroke="var(--accent)"/>`,
  'گل': `<circle cx="32" cy="24" r="6" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/><circle cx="24" cy="30" r="6" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/><circle cx="40" cy="30" r="6" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/><circle cx="32" cy="28" r="4" fill="var(--accent-saffron)" stroke="none"/><line x1="32" y1="36" x2="32" y2="54" stroke="var(--accent)"/>`,
  'ستاره': `<polygon points="32,12 37,25 51,26 40,35 44,49 32,41 20,49 24,35 13,26 27,25" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/>`,
  'ماه': `<path d="M38 14 A18 18 0 1 0 46 44 A14 14 0 1 1 38 14 Z" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/>`,
  'خورشید': `<circle cx="32" cy="32" r="10" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/><path d="M32 10 V16 M32 48 V54 M10 32 H16 M48 32 H54 M17 17 L21 21 M43 43 L47 47 M47 17 L43 21 M21 43 L17 47" stroke="var(--accent-saffron)"/>`,
  'باران': `<path d="M18 34 A10 10 0 0 1 25 18 A12 12 0 0 1 46 23 A8 8 0 0 1 46 34 Z" fill="var(--accent-soft)" stroke="var(--accent)"/><path d="M22 41 L19 49 M32 41 L29 49 M42 41 L39 49" stroke="var(--accent-saffron)"/>`,
  'درخت': `<circle cx="32" cy="24" r="13" fill="var(--accent-soft)" stroke="var(--accent)"/><line x1="32" y1="37" x2="32" y2="54" stroke="var(--accent-saffron)" stroke-width="2.6"/><path d="M24 54 H40" stroke="var(--accent)"/>`,
  'سیب': `<path d="M32 22 C24 18 16 24 17 36 C18 46 25 52 32 50 C39 52 46 46 47 36 C48 24 40 18 32 22 Z" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/><path d="M32 22 C33 15 37 12 40 12" stroke="var(--accent)"/>`,
  'انار': `<circle cx="32" cy="36" r="16" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/><path d="M26 20 L29 13 L32 18 L35 13 L38 20" stroke="var(--accent-saffron)"/>`,
  'ماهی': `<path d="M12 32 C20 20 36 18 48 32 C36 46 20 44 12 32 Z" fill="var(--accent-soft)" stroke="var(--accent)"/><polygon points="46,32 55,24 55,40" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/><circle cx="22" cy="30" r="1.8" fill="var(--accent)" stroke="none"/>`,
  'پرنده': `<path d="M14 38 Q24 18 40 24 L50 22 L44 30 Q42 46 24 46 Z" fill="var(--accent-soft)" stroke="var(--accent)"/><circle cx="38" cy="26" r="1.6" fill="var(--accent-saffron)" stroke="none"/>`,
  'دل': `<path d="M32 50 C32 50 12 38 12 24 C12 16 22 12 32 22 C42 12 52 16 52 24 C52 38 32 50 32 50 Z" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/>`,
  'در': `<rect x="18" y="10" width="28" height="44" rx="2" fill="var(--accent-soft)" stroke="var(--accent)"/><circle cx="40" cy="33" r="2.2" fill="var(--accent-saffron)" stroke="none"/>`,
  'قلم': `<path d="M16 48 L44 14 L50 20 L24 48 Z" fill="var(--accent-soft)" stroke="var(--accent)"/><line x1="14" y1="50" x2="20" y2="44" stroke="var(--accent-saffron)" stroke-width="2"/>`,
  'میز': `<line x1="10" y1="26" x2="54" y2="26" stroke="var(--accent)" stroke-width="2.4"/><line x1="16" y1="26" x2="16" y2="50" stroke="var(--accent-saffron)"/><line x1="48" y1="26" x2="48" y2="50" stroke="var(--accent-saffron)"/>`,
  'سلام': `<circle cx="32" cy="32" r="18" fill="var(--accent-soft)" stroke="var(--accent)"/><path d="M24 35 Q32 43 40 35" stroke="var(--accent-saffron)" stroke-width="2"/><circle cx="26" cy="27" r="1.8" fill="var(--accent)" stroke="none"/><circle cx="38" cy="27" r="1.8" fill="var(--accent)" stroke="none"/>`,
  'صبح': `<path d="M14 44 H50" stroke="var(--accent)"/><path d="M20 44 A12 12 0 0 1 44 44" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/><path d="M32 18 V24 M19 25 L23 29 M45 25 L41 29" stroke="var(--accent-saffron)"/>`,
  'شب': `<path d="M36 16 A16 16 0 1 0 46 40 A12 12 0 1 1 36 16 Z" fill="var(--accent-soft)" stroke="var(--accent)"/><circle cx="44" cy="18" r="2" fill="var(--accent-saffron)" stroke="none"/>`,
  'دریا': `<path d="M10 30 Q20 22 30 30 T54 30" stroke="var(--accent)" stroke-width="2"/><path d="M10 40 Q20 32 30 40 T54 40" stroke="var(--accent-saffron)" stroke-width="2"/>`,
  'کوه': `<polygon points="10,48 28,18 40,34 46,26 56,48" fill="var(--accent-soft)" stroke="var(--accent)"/><polyline points="23,26 28,18 33,26" stroke="var(--accent-saffron)"/>`,
  'برف': `<path d="M32 14 V50 M14 32 H50 M19 19 L45 45 M45 19 L19 45" stroke="var(--accent)"/>`,
  'دوست': `<circle cx="24" cy="26" r="6" fill="var(--accent-soft)" stroke="var(--accent)"/><circle cx="40" cy="26" r="6" fill="var(--accent-saffron-soft)" stroke="var(--accent-saffron)"/><path d="M14 48 C14 40 20 36 24 36 C28 36 32 39 32 42 C32 39 36 36 40 36 C44 36 50 40 50 48" stroke="var(--accent)"/>`,
  'مدرسه': `<path d="M12 28 L32 16 L52 28 Z" fill="var(--accent-soft)" stroke="var(--accent)"/><rect x="16" y="28" width="32" height="22" fill="var(--bg-elev)" stroke="var(--accent)"/><line x1="32" y1="28" x2="32" y2="50" stroke="var(--accent-saffron)"/>`
};

export function vocabArtSvg(fa, size = 34) {
  const clean = (fa || '').trim();
  const body = VOCAB_ART[clean];
  return body ? wrap(body, size, 'ff-art ff-vocab-art') : '';
}
