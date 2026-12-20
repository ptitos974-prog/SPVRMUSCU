'use strict';

/* ==========================================================================
   Silhouettes anatomiques (dessin vectoriel original), vues face et dos.
   Tout est dessiné pour le côté gauche puis reflété : chaque muscle est une
   forme anatomique avec ses fibres.
   bodyFigure(fills, options) → chaîne SVG
     fills   : { zone: couleur }
     options : view 'front' | 'back' | 'both', crop 'full' | 'upper' | 'lower',
               labels { zone: texte }, dark (fond sombre)
   ========================================================================== */

const MAIN_COLOR = '#E8A03A';
const SEC_COLOR = '#8FD3CF';
const BACK_ONLY = ['traps', 'lats', 'lowback', 'triceps', 'glutes', 'hamstrings'];
const FRONT_ONLY = ['pecs', 'abs', 'obliques', 'quads', 'biceps', 'adductors'];

// Contour du corps (moitié gauche) : épaule, bras, main, torse, hanche, jambe, pied
const OUTLINE = 'M100 54 L93.5 54 L92.5 64 C84 66 74 69 66 75 C58 80 52 90 50 104 C48 118 47 132 46 146 C45 162 43 180 41 196 C39 206 37 214 38 222 C41 229 47 227 48 219 C51 204 55 186 58 168 C60 154 62 142 64 130 C65 122 66 114 67 108 C69 124 72 142 75 160 C77 176 76 190 72 202 C69 212 68 224 69 238 C70 258 72 280 74 298 C75 310 72 322 72 336 C72 350 76 362 79 372 C77 380 70 384 70 390 L86 392 C90 388 90 380 89 372 C90 358 90 344 90 330 C90 318 92 306 91 296 C92 276 94 248 98 226 L100 214 Z';

const DELT = 'M66 75 C58 80 52 90 50 104 C52 111 59 113 65 108 C69 99 70 86 66 75Z';
const ARM = 'M50 110 C48 122 47 134 48 146 C54 150 60 148 62 144 C63 132 64 120 65 110 C60 106 54 106 50 110Z';
const FOREARM = 'M46 150 C45 166 43 182 41 198 C46 202 52 200 54 196 C57 182 60 166 62 150 C56 154 50 154 46 150Z';
const CALF_BACK = 'M73 308 C69 326 71 346 77 366 L86.5 366 C92 346 92 326 89 308 C84 302 77 302 73 308Z';

// [formes, fibres] par muscle, côté gauche
const SHAPES = {
    front: {
        delts: [`<path d="${DELT}"/>`, '<path d="M58 84 C57 94 58 102 60 108"/><path d="M62 80 C63 90 63 98 62 106"/>'],
        pecs: ['<path d="M99.5 80 C90 78 79 80 70 86 C68 97 70 108 78 114 C87 118 96 115 99.5 109Z"/>', '<path d="M97 88 C88 88 80 92 74 99"/><path d="M97 98 C90 99 84 103 79 109"/><path d="M96 107 C91 109 87 111 83 114"/>'],
        abs: ['<rect x="90.5" y="119" width="8.5" height="13" rx="3.2"/><rect x="90.5" y="135" width="8.5" height="13" rx="3.2"/><rect x="90.5" y="151" width="8.5" height="14" rx="3.2"/><rect x="91" y="168" width="8" height="12" rx="3.2"/>', ''],
        obliques: ['<path d="M76 118 C77 138 80 160 80 184 L88.5 182 L88.5 118 C84 120 80 120 76 118Z"/>', '<path d="M80 128 L87 130"/><path d="M80 142 L87 144"/><path d="M80 156 L87 158"/>'],
        biceps: [`<path d="${ARM}"/>`, '<path d="M56 113 C55 125 55 136 56 146"/>'],
        forearms: [`<path d="${FOREARM}"/>`, '<path d="M52 158 C50 172 47 186 45 198"/>'],
        quads: ['<path d="M70 222 C69 244 70 272 74 297 C80 301 88 299 91 294 C92 272 95 246 98 226 C90 219 79 218 70 222Z"/>', '<path d="M84 226 C82 250 82 274 84 295"/><path d="M76 236 C75 256 76 276 78 293"/><path d="M91 232 C90 254 89 274 88 292"/>'],
        adductors: ['<path d="M98 228 C95 248 93 272 91 294 L86 292 C88 270 90 248 92 232 Z"/>', ''],
        calves: ['<path d="M73 310 C71 326 72 346 77 366 L86.5 366 C89 346 91 326 90 312 C84 307 78 306 73 310Z"/>', '<path d="M82 316 C81 332 82 348 84 362"/>']
    },
    back: {
        traps: ['<path d="M100 58 L94 62 C86 66 78 70 70 76 C74 88 80 100 88 110 C93 116 97 124 100 132Z"/>', '<path d="M100 72 C92 78 86 90 84 102"/><path d="M96 68 C88 72 80 76 74 80"/>'],
        delts: [`<path d="${DELT}"/>`, '<path d="M58 84 C57 94 58 102 60 108"/><path d="M62 80 C63 90 63 98 62 106"/>'],
        lats: ['<path d="M70 108 C72 128 78 148 86 160 L100 166 L100 140 C92 136 84 128 78 114 C76 110 74 108 70 108Z"/>', '<path d="M96 158 C88 148 82 134 76 118"/><path d="M96 148 C90 140 84 130 80 120"/>'],
        lowback: ['<path d="M92 150 L100 150 L100 200 L90 200 C89 184 90 166 92 150Z"/>', '<path d="M95 156 L95 196"/>'],
        triceps: [`<path d="${ARM}"/>`, '<path d="M57 112 C60 124 60 136 57 146"/><path d="M52 114 C51 126 51 136 52 146"/>'],
        forearms: [`<path d="${FOREARM}"/>`, '<path d="M52 158 C50 172 47 186 45 198"/>'],
        glutes: ['<path d="M70 204 C68 216 72 232 84 237 C94 238 100 230 100 218 L100 204 C94 198 82 196 70 204Z"/>', '<path d="M86 208 C84 218 86 228 92 234"/>'],
        hamstrings: ['<path d="M70 240 C70 262 72 282 76 297 C82 299 88 297 90 293 C92 270 96 252 98 240 C90 236 78 236 70 240Z"/>', '<path d="M84 244 C82 262 82 280 84 294"/><path d="M92 246 C90 262 89 278 88 292"/>'],
        calves: [`<path d="${CALF_BACK}"/>`, '<path d="M81 312 C79 330 81 348 83 362"/>']
    }
};

// Étiquettes dans les marges : [x visé (moitié gauche), y visé, côté, y de l'étiquette]
const LABEL_POS = {
    front: { delts: [57, 92, 'L', 64], biceps: [55, 126, 'L', 112], abs: [94, 146, 'L', 150], forearms: [50, 176, 'L', 192], adductors: [93, 262, 'L', 270],
             pecs: [82, 98, 'R', 78], obliques: [82, 150, 'R', 128], quads: [80, 256, 'R', 250], calves: [80, 338, 'R', 335] },
    back: { traps: [96, 90, 'L', 70], triceps: [55, 126, 'L', 118], lowback: [94, 172, 'L', 162], forearms: [50, 176, 'L', 194],
            delts: [57, 92, 'R', 64], lats: [80, 130, 'R', 110], glutes: [84, 218, 'R', 204], hamstrings: [82, 266, 'R', 258], calves: [80, 336, 'R', 335] }
};

const mirrored = inner => inner + `<g transform="translate(200 0) scale(-1 1)">${inner}</g>`;

function oneBody(view, fills, labels, dark) {
    const base = dark ? '#243D5C' : '#D5DEE9';
    const edge = dark ? 'rgba(255,255,255,.18)' : '#AEBBCC';
    const idle = dark ? '#33537C' : '#BAC7D8';
    const muscleEdge = dark ? 'rgba(255,255,255,.16)' : 'rgba(30,45,70,.30)';
    const fiber = dark ? 'rgba(255,255,255,.20)' : 'rgba(255,255,255,.55)';

    // Silhouette : tête, cou, corps
    let out = `<g fill="${base}" stroke="${edge}" stroke-width="1" stroke-linejoin="round">
        <ellipse cx="100" cy="34" rx="16.5" ry="20"/>${mirrored(`<path d="${OUTLINE}"/>`)}</g>`;
    if (view === 'back') {
        out += `<path d="M100 66 L100 204" stroke="${edge}" stroke-width="1.2" fill="none"/>`;
    } else {
        out += `<g fill="${edge}" opacity=".5">${mirrored('<ellipse cx="82" cy="303" rx="7" ry="5.5"/>')}</g>`;
    }
    // Muscles
    for (const [zone, [shape, lines]] of Object.entries(SHAPES[view])) {
        out += `<g fill="${fills[zone] || idle}" stroke="${muscleEdge}" stroke-width=".8" stroke-linejoin="round">${mirrored(shape)}</g>`;
        if (lines) out += `<g fill="none" stroke="${fiber}" stroke-width=".9" stroke-linecap="round">${mirrored(lines)}</g>`;
    }
    // Étiquettes de pourcentage
    if (labels) {
        for (const [zone, text] of Object.entries(labels)) {
            const pos = LABEL_POS[view][zone];
            if (!pos) continue;
            const [ax0, ay, side, ly] = pos;
            const ax = side === 'R' ? 200 - ax0 : ax0, lx = side === 'L' ? 4 : 196, ex = side === 'L' ? 21 : 179;
            out += `<line x1="${ex}" y1="${ly}" x2="${ax}" y2="${ay}" stroke="#2F4A6D" stroke-width="1" opacity=".55"/><circle cx="${ax}" cy="${ay}" r="2.2" fill="#2F4A6D"/>
                <g transform="translate(${lx} ${ly})"><rect x="-17" y="-9" width="34" height="18" rx="9" fill="#fff" stroke="#2F4A6D" stroke-width="1"/>
                <text text-anchor="middle" y="4" font-size="11" font-weight="700" fill="#2F4A6D" font-family="-apple-system,Arial,sans-serif">${text}</text></g>`;
        }
    }
    return out;
}

function bodyFigure(fills = {}, o = {}) {
    const view = o.view || 'front';
    const crop = { full: [0, 0, 200, 400], upper: [20, 30, 160, 200], lower: [20, 190, 160, 210] }[o.crop || 'full'];
    const labels = o.labels || null;
    let inner, vb;
    if (view === 'both') {
        inner = oneBody('front', fills, labels, o.dark) + `<g transform="translate(200 0)">${oneBody('back', fills, labels, o.dark)}</g>`;
        vb = `0 ${crop[1]} 400 ${crop[3]}`;
    } else {
        inner = oneBody(view, fills, labels, o.dark);
        vb = labels && (o.crop || 'full') === 'full' ? '-16 0 232 400' : crop.join(' ');
    }
    return `<svg class="${o.cls || ''}" viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Schéma des muscles">${inner}</svg>`;
}

// Couleurs de mise en avant pour un exercice
function exerciseFills(e) {
    const f = {};
    e.sec.forEach(z => { f[z] = SEC_COLOR; });
    e.main.forEach(z => { f[z] = MAIN_COLOR; });
    return f;
}
function exerciseView(e) {
    const back = e.main.filter(z => BACK_ONLY.includes(z)).length;
    const front = e.main.filter(z => FRONT_ONLY.includes(z)).length;
    return back > front ? 'back' : 'front';
}
function exerciseCrop(e) {
    const lower = ['quads', 'hamstrings', 'calves', 'glutes', 'adductors'];
    const upper = ['pecs', 'delts', 'biceps', 'triceps', 'lats', 'traps', 'forearms', 'abs', 'obliques', 'lowback'];
    if (e.main.every(z => lower.includes(z))) return 'lower';
    if (e.main.every(z => upper.includes(z))) return 'upper';
    return 'full';
}
function exerciseThumb(e) {
    return `<div class="thumb">${bodyFigure(exerciseFills(e), { view: exerciseView(e), crop: exerciseCrop(e) })}</div>`;
}

// Dégradé d'intensité (0 → 1) pour la carte de chaleur
function heatColor(t) {
    const a = [191, 230, 228], b = [47, 74, 109];
    const c = a.map((v, i) => Math.round(v + (b[i] - v) * Math.max(0, Math.min(1, t))));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
}
