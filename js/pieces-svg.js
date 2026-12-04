/**
 * Handcrafted Wooden Staunton Chess Pieces (SVG)
 * - White pieces: Warm carved maple / boxwood with rich grain gradients & dark espresso bevel outlines
 * - Black pieces: Deep walnut / rosewood mahogany with subtle warm amber carved highlights & rim definition
 *   so they remain unmistakably legible on both pure white and obsidian black squares.
 */

const SHARED_SVG_DEFS = `
<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">
  <defs>
    <!-- Light Wood (Boxwood / Honey Maple) -->
    <linearGradient id="wood-light-body" x1="15%" y1="5%" x2="85%" y2="95%">
      <stop offset="0%" stop-color="#fdf1d6"/>
      <stop offset="32%" stop-color="#eed09d"/>
      <stop offset="68%" stop-color="#d7a866"/>
      <stop offset="100%" stop-color="#b47e3c"/>
    </linearGradient>
    <linearGradient id="wood-light-sheen" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#fff8e8" stop-opacity="0.7"/>
      <stop offset="35%" stop-color="#f3d8a8" stop-opacity="0.15"/>
      <stop offset="75%" stop-color="#8c5a25" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#5c3610" stop-opacity="0.35"/>
    </linearGradient>
    <linearGradient id="wood-light-base" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#e8c387"/>
      <stop offset="55%" stop-color="#c6914e"/>
      <stop offset="100%" stop-color="#96632a"/>
    </linearGradient>
    <pattern id="wood-grain-light" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(8)">
      <path d="M0 3 Q6 2 12 3 M0 8 Q6 9.5 12 8" stroke="#9b6a32" stroke-width="0.45" fill="none" opacity="0.22"/>
    </pattern>

    <!-- Dark Wood (Walnut / Rosewood Mahogany) -->
    <linearGradient id="wood-dark-body" x1="15%" y1="5%" x2="85%" y2="95%">
      <stop offset="0%" stop-color="#9d6338"/>
      <stop offset="28%" stop-color="#744020"/>
      <stop offset="68%" stop-color="#4e2610"/>
      <stop offset="100%" stop-color="#2c1306"/>
    </linearGradient>
    <linearGradient id="wood-dark-base" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#804926"/>
      <stop offset="50%" stop-color="#522912"/>
      <stop offset="100%" stop-color="#291105"/>
    </linearGradient>
    <pattern id="wood-grain-dark" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-10)">
      <path d="M0 4 Q6 2.5 12 4 M0 9 Q6 10.5 12 9" stroke="#d9a166" stroke-width="0.45" fill="none" opacity="0.16"/>
    </pattern>

    <!-- Drop Shadow for tactile 3D wooden elevation on B&W squares -->
    <filter id="piece-shadow-w" x="-15%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="0" dy="1.8" stdDeviation="1.4" flood-color="#000000" flood-opacity="0.48"/>
    </filter>
    <filter id="piece-shadow-b" x="-15%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="0" dy="1.6" stdDeviation="1.3" flood-color="#000000" flood-opacity="0.6"/>
    </filter>
  </defs>
</svg>
`;

export function injectPieceSVGDefs() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('chess-wood-defs')) return;
  const wrapper = document.createElement('div');
  wrapper.id = 'chess-wood-defs';
  wrapper.innerHTML = SHARED_SVG_DEFS;
  document.body.prepend(wrapper);
}

function getPalette(color) {
  if (color === 'w') {
    return {
      body: 'url(#wood-light-body)',
      base: 'url(#wood-light-base)',
      grain: 'url(#wood-grain-light)',
      stroke: '#3a200c',
      innerStroke: '#6d411c',
      highlight: '#fff7e4',
      filter: 'url(#piece-shadow-w)',
      halo: 'none',
    };
  }
  return {
    body: 'url(#wood-dark-body)',
    base: 'url(#wood-dark-base)',
    grain: 'url(#wood-grain-dark)',
    stroke: '#e3ba86',       // Warm carved rim glow so dark mahogany pops crisply on pure black squares!
    innerStroke: '#cfa06b',
    highlight: '#d69d63',
    filter: 'url(#piece-shadow-b)',
    halo: '#140802',
  };
}

/**
 * Generates an inline SVG string for a wooden Staunton chess piece.
 * @param {'w'|'b'} color
 * @param {'k'|'q'|'r'|'b'|'n'|'p'} type
 * @returns {string}
 */
export function getPieceSVG(color, type) {
  const p = getPalette(color);
  const sw = color === 'w' ? '1.65' : '1.35';
  const detailStroke = p.innerStroke;
  let shapes = '';

  switch (type) {
    case 'p': // Pawn (Peón)
      shapes = `
        <g filter="${p.filter}">
          <!-- Pedestal Base -->
          <path d="M11.5 39.5 C11.5 36.2 14.5 34.5 22.5 34.5 C30.5 34.5 33.5 36.2 33.5 39.5 L34.5 41.5 L10.5 41.5 Z"
                fill="${p.base}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <!-- Body stem -->
          <path d="M16.5 34.5 C17.8 29.5 19.2 25.5 19.6 21.5 L25.4 21.5 C25.8 25.5 27.2 29.5 28.5 34.5 Z"
                fill="${p.body}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <path d="M16.5 34.5 C17.8 29.5 19.2 25.5 19.6 21.5 L25.4 21.5 C25.8 25.5 27.2 29.5 28.5 34.5 Z"
                fill="${p.grain}" pointer-events="none"/>
          <!-- Collar ring -->
          <ellipse cx="22.5" cy="21" rx="5.2" ry="2.1" fill="${p.base}" stroke="${p.stroke}" stroke-width="${sw}"/>
          <!-- Head sphere -->
          <circle cx="22.5" cy="14.2" r="5.6" fill="${p.body}" stroke="${p.stroke}" stroke-width="${sw}"/>
          <circle cx="22.5" cy="14.2" r="5.6" fill="${p.grain}" pointer-events="none"/>
          <!-- Carved wood specular highlight -->
          <path d="M19.8 11.4 A3.8 3.8 0 0 1 22.8 10.2" stroke="${p.highlight}" stroke-width="1.3" stroke-linecap="round" fill="none" opacity="0.65"/>
          <path d="M14.5 38.5 L30.5 38.5" stroke="${detailStroke}" stroke-width="1" stroke-linecap="round" opacity="0.7"/>
        </g>
      `;
      break;

    case 'r': // Rook (Torre)
      shapes = `
        <g filter="${p.filter}">
          <!-- Base -->
          <path d="M9.5 41.5 L35.5 41.5 L34.5 37.5 L10.5 37.5 Z"
                fill="${p.base}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <path d="M12.5 37.5 L14 33.8 L31 33.8 L32.5 37.5 Z"
                fill="${p.body}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <!-- Tower shaft -->
          <path d="M14.5 33.8 L15.8 18.2 L29.2 18.2 L30.5 33.8 Z"
                fill="${p.body}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <path d="M14.5 33.8 L15.8 18.2 L29.2 18.2 L30.5 33.8 Z"
                fill="${p.grain}" pointer-events="none"/>
          <!-- Battlements / Crown -->
          <path d="M12 18.2 L12 8.5 L16.2 8.5 L16.2 12.2 L20.1 12.2 L20.1 8.5 L24.9 8.5 L24.9 12.2 L28.8 12.2 L28.8 8.5 L33 8.5 L33 18.2 Z"
                fill="${p.body}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <path d="M12 18.2 L12 8.5 L16.2 8.5 L16.2 12.2 L20.1 12.2 L20.1 8.5 L24.9 8.5 L24.9 12.2 L28.8 12.2 L28.8 8.5 L33 8.5 L33 18.2 Z"
                fill="${p.grain}" pointer-events="none"/>
          <!-- Carved details -->
          <path d="M15.8 20.5 L29.2 20.5 M15 31.6 L30 31.6" stroke="${detailStroke}" stroke-width="1" opacity="0.75"/>
          <path d="M17.8 21.5 L17.1 30.5" stroke="${p.highlight}" stroke-width="1.2" stroke-linecap="round" opacity="0.45"/>
        </g>
      `;
      break;

    case 'n': // Knight (Caballo)
      shapes = `
        <g filter="${p.filter}">
          <!-- Base -->
          <path d="M9.5 41.5 L35.5 41.5 L34.2 37.5 L10.8 37.5 Z"
                fill="${p.base}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <!-- Carved Horse Head & Neck -->
          <path d="M13 37.5 C13.5 31 15 27.5 18.5 24.5 C16.5 24.8 13.5 25.5 11.4 24.6 C9.5 23.7 9.4 21.5 10.6 19.6
                   C12.2 17 15.2 14.2 17.4 11.8 C17.2 9.4 18.4 7.5 20 6.8 C20.7 8.4 21.4 9.5 22.3 9.7
                   C25.5 9.6 29.2 11.2 31.8 14.8 C34.5 18.6 34.8 25.2 33.4 33.5 L32.2 37.5 Z"
                fill="${p.body}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <path d="M13 37.5 C13.5 31 15 27.5 18.5 24.5 C16.5 24.8 13.5 25.5 11.4 24.6 C9.5 23.7 9.4 21.5 10.6 19.6
                   C12.2 17 15.2 14.2 17.4 11.8 C17.2 9.4 18.4 7.5 20 6.8 C20.7 8.4 21.4 9.5 22.3 9.7
                   C25.5 9.6 29.2 11.2 31.8 14.8 C34.5 18.6 34.8 25.2 33.4 33.5 L32.2 37.5 Z"
                fill="${p.grain}" pointer-events="none"/>
          <!-- Mane ridge -->
          <path d="M23.5 11.5 C27.2 12.5 30.2 16 31.2 21.5 C32 25.8 31.2 30.5 30 34.8"
                stroke="${detailStroke}" stroke-width="1.3" stroke-linecap="round" fill="none" opacity="0.85"/>
          <!-- Bridle / Jaw contour -->
          <path d="M18.5 24.5 C21 22.8 22.8 21.2 23.5 19.2" stroke="${detailStroke}" stroke-width="1.15" stroke-linecap="round" fill="none" opacity="0.8"/>
          <!-- Eye & Nostril -->
          <circle cx="17.8" cy="15.2" r="1.25" fill="${p.stroke}"/>
          <circle cx="12.2" cy="21.4" r="0.85" fill="${p.stroke}"/>
          <!-- Specular highlight -->
          <path d="M14.2 17.2 C15.8 15.1 17.5 13.3 19.2 11.8" stroke="${p.highlight}" stroke-width="1.1" stroke-linecap="round" fill="none" opacity="0.5"/>
        </g>
      `;
      break;

    case 'b': // Bishop (Alfil)
      shapes = `
        <g filter="${p.filter}">
          <!-- Base -->
          <path d="M9.5 41.5 L35.5 41.5 L34.2 37.8 L10.8 37.8 Z"
                fill="${p.base}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <!-- Ribbons / Collar base -->
          <path d="M13 37.8 C14.5 34.8 17.5 33.2 22.5 33.2 C27.5 33.2 30.5 34.8 32 37.8 Z"
                fill="${p.body}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <!-- Body -->
          <path d="M16.5 33.5 C17.6 29.8 18.6 26.8 18.6 24.4 L26.4 24.4 C26.4 26.8 27.4 29.8 28.5 33.5 Z"
                fill="${p.body}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <!-- Mitre head -->
          <path d="M17.2 24.4 C14.2 20.6 15.2 14.5 22.5 9.8 C29.8 14.5 30.8 20.6 27.8 24.4 Z"
                fill="${p.body}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <path d="M17.2 24.4 C14.2 20.6 15.2 14.5 22.5 9.8 C29.8 14.5 30.8 20.6 27.8 24.4 Z"
                fill="${p.grain}" pointer-events="none"/>
          <!-- Top finial -->
          <circle cx="22.5" cy="7.5" r="2.5" fill="${p.body}" stroke="${p.stroke}" stroke-width="${sw}"/>
          <!-- Mitre diagonal slit & cross -->
          <path d="M23.5 14.5 L27.6 18.6" stroke="${p.stroke}" stroke-width="1.6" stroke-linecap="round"/>
          <path d="M19.8 17.2 L23.8 17.2 M21.8 15.2 L21.8 19.2" stroke="${detailStroke}" stroke-width="1.2" stroke-linecap="round" opacity="0.85"/>
          <!-- Collar ring -->
          <ellipse cx="22.5" cy="24.5" rx="5.8" ry="1.8" fill="${p.base}" stroke="${p.stroke}" stroke-width="1.2"/>
          <path d="M18.2 17.5 C18.2 15.2 19.5 13.2 21.3 11.8" stroke="${p.highlight}" stroke-width="1.15" stroke-linecap="round" fill="none" opacity="0.5"/>
        </g>
      `;
      break;

    case 'q': // Queen (Dama)
      shapes = `
        <g filter="${p.filter}">
          <!-- Base -->
          <path d="M9 41.5 L36 41.5 L34.6 37.5 L10.4 37.5 Z"
                fill="${p.base}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <!-- Lower skirt -->
          <path d="M12.2 37.5 C13.5 34.4 16.2 33 22.5 33 C28.8 33 31.5 34.4 32.8 37.5 Z"
                fill="${p.body}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <!-- Crown & torso -->
          <path d="M14.5 33.4 L9.2 14.8 L16.2 22.8 L17.6 11.2 L22.5 21.8 L27.4 11.2 L28.8 22.8 L35.8 14.8 L30.5 33.4 Z"
                fill="${p.body}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <path d="M14.5 33.4 L9.2 14.8 L16.2 22.8 L17.6 11.2 L22.5 21.8 L27.4 11.2 L28.8 22.8 L35.8 14.8 L30.5 33.4 Z"
                fill="${p.grain}" pointer-events="none"/>
          <!-- Crown pearls -->
          <circle cx="8.6" cy="13.2" r="2.1" fill="${p.body}" stroke="${p.stroke}" stroke-width="1.3"/>
          <circle cx="17.5" cy="9.6" r="2.2" fill="${p.body}" stroke="${p.stroke}" stroke-width="1.3"/>
          <circle cx="22.5" cy="8.2" r="2.4" fill="${p.body}" stroke="${p.stroke}" stroke-width="1.3"/>
          <circle cx="27.5" cy="9.6" r="2.2" fill="${p.body}" stroke="${p.stroke}" stroke-width="1.3"/>
          <circle cx="36.4" cy="13.2" r="2.1" fill="${p.body}" stroke="${p.stroke}" stroke-width="1.3"/>
          <!-- Ornamental crown bands -->
          <path d="M14.2 30.2 Q22.5 28 30.8 30.2" stroke="${detailStroke}" stroke-width="1.2" fill="none" opacity="0.85"/>
          <path d="M13.5 33.2 Q22.5 31.2 31.5 33.2" stroke="${detailStroke}" stroke-width="1.1" fill="none" opacity="0.8"/>
          <path d="M13.2 20.5 L15.5 29" stroke="${p.highlight}" stroke-width="1.1" stroke-linecap="round" opacity="0.45"/>
        </g>
      `;
      break;

    case 'k': // King (Rey)
      shapes = `
        <g filter="${p.filter}">
          <!-- Cross at top -->
          <path d="M22.5 4.8 L22.5 13.5 M18.6 8.2 L26.4 8.2"
                stroke="${p.stroke}" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M22.5 5.2 L22.5 13.2 M19 8.2 L26 8.2"
                stroke="${p.highlight}" stroke-width="0.9" stroke-linecap="round" opacity="0.7"/>
          <!-- Base -->
          <path d="M9 41.5 L36 41.5 L34.6 37.5 L10.4 37.5 Z"
                fill="${p.base}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <!-- Lower pedestal -->
          <path d="M12.2 37.5 C13.5 34.4 16.5 33 22.5 33 C28.5 33 31.5 34.4 32.8 37.5 Z"
                fill="${p.body}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <!-- Regal crown lobes -->
          <path d="M14.2 33.5 C10.8 28.5 8.8 22.8 11.4 18.2 C13.4 14.8 18.2 15.2 21.5 19.2
                   L22.5 13.2 L23.5 19.2
                   C26.8 15.2 31.6 14.8 33.6 18.2 C36.2 22.8 34.2 28.5 30.8 33.5 Z"
                fill="${p.body}" stroke="${p.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
          <path d="M14.2 33.5 C10.8 28.5 8.8 22.8 11.4 18.2 C13.4 14.8 18.2 15.2 21.5 19.2
                   L22.5 13.2 L23.5 19.2
                   C26.8 15.2 31.6 14.8 33.6 18.2 C36.2 22.8 34.2 28.5 30.8 33.5 Z"
                fill="${p.grain}" pointer-events="none"/>
          <!-- Center spine & crown arcs -->
          <path d="M22.5 13.5 L22.5 31.5" stroke="${detailStroke}" stroke-width="1.25" opacity="0.8"/>
          <path d="M14.2 30.4 Q22.5 27.6 30.8 30.4" stroke="${detailStroke}" stroke-width="1.2" fill="none" opacity="0.85"/>
          <path d="M13 20.5 C13.5 18 15.8 17.5 18.2 19.2" stroke="${p.highlight}" stroke-width="1.15" stroke-linecap="round" fill="none" opacity="0.5"/>
        </g>
      `;
      break;

    default:
      return '';
  }

  return `<svg class="chess-piece-svg piece-${color}" viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" draggable="false" aria-hidden="true">${shapes}</svg>`;
}
