'use strict';

/* ==========================================================================
   MuscuPro — logique principale
   Navigation : une pile d'écrans. Toucher un onglet repart toujours de sa racine ;
   le bouton ‹ revient à l'écran précédent.
   ========================================================================== */

const APP_VERSION = 'v12';
const DATA_VERSION = 4;   // format des données sauvegardées / exportées
const STORAGE_KEY = 'muscuProV2';
const DRAFT_KEY = 'muscuProDraftV2';

// ---------- Utilitaires ----------
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = n => String(n).padStart(2, '0');
const toNum = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const r1 = n => Math.round(n * 10) / 10;
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const fmtDate = k => new Date(k + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const fmtShort = k => k.slice(8, 10) + '.' + k.slice(5, 7);
const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const DAYS = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'];
const MEASURE_TYPES = ['Poitrine', 'Taille', 'Hanches', 'Bras', 'Cuisse'];

function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2500);
}

// ---------- Données ----------
const ZONES = Object.keys(ZONE_LABEL);
const GROUP_NAMES = GROUPS.map(g => g.name);
const REST_CHOICES = [0, 30, 45, 60, 90, 120, 180];
const defaultSettings = () => ({ rest: 60, sound: true, vibrate: true });
const freshData = () => ({ logs: [], weights: [], measures: [], favorites: [], customEx: [], sessions: [], planned: [], videos: {}, settings: defaultSettings() });
let data = freshData();

const clamp = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
function safeUrl(u) {
    let s = String(u || '').trim(); if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    try { const x = new URL(s); return ['http:', 'https:'].includes(x.protocol) && x.hostname.includes('.') ? x.href : ''; } catch (e) { return ''; }
}
function cleanEx(x) {
    if (!isObj(x) || typeof x.id !== 'string' || !/^[\w-]{1,40}$/.test(x.id) || EXERCISES.some(b => b.id === x.id) || typeof x.name !== 'string' || !x.name.trim()) return null;   // id sûr : il est écrit dans des attributs HTML
    const group = GROUP_NAMES.includes(x.group) ? x.group : 'Poitrine';
    const zl = v => (Array.isArray(v) ? v : []).filter(z => ZONES.includes(z));
    return {
        id: x.id, name: x.name.trim().slice(0, 60), group, custom: true,
        place: PLACES.includes(x.place) ? x.place : 'Salle', equipment: EQUIPMENTS.includes(x.equipment) ? x.equipment : 'Sans équipement',
        main: zl(x.main), sec: zl(x.sec).filter(z => !zl(x.main).includes(z)),
        steps: (Array.isArray(x.steps) ? x.steps : []).map(s => String(s).trim()).filter(Boolean).slice(0, 20),
        type: group === 'Cardio' ? 'cardio' : 'force', unit: x.unit === 's' ? 's' : 'reps'
    };
}
function cleanItem(it) {
    if (!isObj(it) || !getExercise(it.id)) return null;
    if (it.min) return { id: it.id, min: clamp(it.min, 1, 240, 15) };
    const o = { id: it.id, sets: clamp(it.sets, 1, 12, 3), reps: clamp(it.reps, 1, 200, 12), kg: Math.max(0, r1(toNum(it.kg))) };
    if (it.rest !== undefined && it.rest !== null && String(it.rest).trim() !== '' && Number.isFinite(Number(it.rest))) o.rest = clamp(it.rest, 0, 600, 60);
    return o;
}
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const validSrc = (s, sessions) => isObj(s) && (s.mine ? sessions.some(x => x.id === s.mine) : PROGRAMS.some(p => p.id === s.pid) && Number.isFinite(Number(s.lvl)) && Number.isFinite(Number(s.idx)));

function cleanEntry(en) {
    if (!isObj(en) || typeof en.exId !== 'string') return null;
    if (en.cardio) return { exId: en.exId, setIdx: 0, cardio: true, minutes: String(Math.max(0, toNum(en.minutes))), done: !!en.done };
    return { exId: en.exId, setIdx: clamp(en.setIdx, 0, 50, 0), reps: String(Math.max(0, toNum(en.reps))), weight: String(Math.max(0, toNum(en.weight))), done: !!en.done };
}
function cleanLog(l) {
    if (!isObj(l) || !Array.isArray(l.entries) || !DATE_RE.test(l.date)) return null;
    const entries = l.entries.map(cleanEntry).filter(Boolean);
    if (!entries.length) return null;
    return {
        id: String(l.id ?? ''), date: l.date, pid: String(l.pid ?? 'custom').slice(0, 60), lvl: clamp(l.lvl, 0, 9, 0), idx: clamp(l.idx, 0, 99, 0),
        name: String(l.name || 'Séance').slice(0, 60), short: String(l.short || 'perso').slice(0, 30),
        done: entries.filter(e => e.done).length, total: entries.length, entries
    };
}

// Transforme n'importe quel objet (stockage local ou fichier importé) en données saines.
// Attention : met aussi à jour la liste des exercices personnalisés (nécessaire pour valider les séances).
function sanitize(raw) {
    const out = freshData();
    if (!isObj(raw)) { setCustomExercises([]); return out; }
    out.customEx = (Array.isArray(raw.customEx) ? raw.customEx : []).map(cleanEx).filter(Boolean);
    setCustomExercises(out.customEx);
    out.logs = (Array.isArray(raw.logs) ? raw.logs : []).map(cleanLog).filter(Boolean);
    const seen = new Set();   // chaque séance a un identifiant unique (nécessaire pour la supprimer)
    out.logs.forEach((l, i) => { if (!l.id || seen.has(l.id)) l.id = 'l' + Date.now().toString(36) + i; seen.add(l.id); });
    out.weights = (Array.isArray(raw.weights) ? raw.weights : []).filter(w => isObj(w) && DATE_RE.test(w.date) && toNum(w.kg) >= 20 && toNum(w.kg) <= 400)
        .map(w => ({ date: w.date, kg: r1(toNum(w.kg)) })).sort((a, b) => a.date.localeCompare(b.date));
    out.measures = (Array.isArray(raw.measures) ? raw.measures : []).filter(m => isObj(m) && DATE_RE.test(m.date) && MEASURE_TYPES.includes(m.type) && toNum(m.value) >= 5 && toNum(m.value) <= 300)
        .map(m => ({ date: m.date, type: m.type, value: r1(toNum(m.value)) })).sort((a, b) => a.date.localeCompare(b.date));
    out.favorites = (Array.isArray(raw.favorites) ? raw.favorites : []).filter(id => typeof id === 'string' && getExercise(id));
    out.sessions = (Array.isArray(raw.sessions) ? raw.sessions : []).filter(s => isObj(s) && typeof s.id === 'string' && typeof s.name === 'string')
        .map(s => ({ id: s.id, name: s.name.trim().slice(0, 50) || 'Ma séance', items: (Array.isArray(s.items) ? s.items : []).map(cleanItem).filter(Boolean) }));
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 60);
    out.planned = (Array.isArray(raw.planned) ? raw.planned : []).filter(p => isObj(p) && typeof p.id === 'string' && DATE_RE.test(p.date) && p.date >= dayKey(cutoff) && validSrc(p.src, out.sessions))
        .map(p => ({ id: p.id, date: p.date, src: p.src.mine ? { mine: p.src.mine } : { pid: p.src.pid, lvl: Number(p.src.lvl), idx: Number(p.src.idx) }, name: String(p.name || '').slice(0, 60) }));
    if (isObj(raw.videos)) Object.entries(raw.videos).forEach(([id, u]) => { const sUrl = safeUrl(u); if (sUrl && getExercise(id)) out.videos[id] = sUrl; });
    const st = isObj(raw.settings) ? raw.settings : {}, d0 = defaultSettings();
    out.settings = { rest: clamp(st.rest, 0, 600, d0.rest), sound: st.sound !== false, vibrate: st.vibrate !== false };
    return out;
}
function loadData() {
    try { data = sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')); }
    catch (e) { data = freshData(); setCustomExercises([]); }   // données illisibles : on repart de zéro
}
function saveData() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
    catch (e) { toast('⚠️ Sauvegarde impossible'); }
}

// ---------- État de l'interface ----------
let tab = 'train';
let stack = [{ screen: 'train' }];
const ROOTS = { train: 'train', exercises: 'exercises', analysis: 'analysis' };
const ui = { trainTab: 'dash', analysisTab: 'stats', period: 'week', bodyView: 'front', exTab: 'Infos', q: '', progLevel: 0, progPlace: 'Tous', weekOffset: 0 };
let calCursor = (() => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() }; })();
let custom = { place: [], muscles: [], equipment: [] };
let customDay = null;
let workout = null;     // { ctx, day, entries[] }
let measureType = 'Taille';
let builder = null;     // séance en cours de création / modification
let pick = { q: '', group: 'Tous', sel: [] };
let exf = null;         // formulaire d'exercice personnalisé
let modal = null;
let rest = null;        // minuteur de repos
let playLog = false;    // mode guidé : saisie du résultat de la série
const restFor = id => (workout && workout.rests && workout.rests[id] !== undefined ? workout.rests[id] : data.settings.rest);

function setTab(t, keepSub) { if (t === 'train' && !keepSub) ui.trainTab = 'dash'; if (t === 'exercises') ui.q = ''; tab = t; stack = [{ screen: ROOTS[t] }]; render(); }
function go(screen, params = {}) { stack.push({ screen, params }); render(); }
function back() { if (stack.length > 1) stack.pop(); render(); }
const current = () => stack[stack.length - 1];

// ---------- Contexte d'un jour d'entraînement ----------
// Une « source » de séance : { pid, lvl, idx } (programme) | { mine: id } (ma séance) | { custom: true } (séance éphémère)
const srcAttrs = s => (s.mine ? `data-mine="${esc(s.mine)}"` : s.custom ? 'data-custom="1"' : `data-pid="${esc(s.pid)}" data-lvl="${s.lvl}" data-idx="${s.idx}"`);
const srcFrom = d => (d.mine ? { mine: d.mine } : d.custom ? { custom: true } : { pid: d.pid, lvl: Number(d.lvl), idx: Number(d.idx) });

// Surcharge progressive : on repart de la dernière charge réussie et on ajoute un petit palier
// (1 kg en isolation aux haltères, 2 kg pour les mouvements aux haltères, sinon 2,5 kg).
// Deux séances ratées de suite à la même charge : on allège de 10 %.
function loadStep(e, w) {
    const iso = !!e && e.main.length === 1 && e.sec.length <= 1;
    if (iso) return e.equipment === 'Haltères' ? 1 : 2.5;
    if (e && e.equipment === 'Haltères') return 2;
    return w >= 20 ? 2.5 : 1;
}
function suggestKg(exId, baseKg, reps) {
    const e = getExercise(exId), hist = [];
    for (let k = data.logs.length - 1; k >= 0 && hist.length < 2; k--) {
        const en = data.logs[k].entries.filter(x => x.exId === exId && !x.cardio);
        const done = en.filter(x => x.done);
        if (!done.length) continue;
        hist.push({ w: Math.max(...done.map(x => toNum(x.weight))), ok: done.length === en.length && done.every(x => toNum(x.reps) >= toNum(reps)) });
    }
    const [a, b] = hist;
    if (!a || a.w <= 0) return { kg: baseKg || 0, up: false };
    if (a.ok) return { kg: Math.max(r1(a.w + loadStep(e, a.w)), baseKg || 0), up: true };
    if (b && !b.ok && b.w >= a.w) return { kg: Math.max(0, Math.round(a.w * 0.9 * 2) / 2), up: false, down: true };
    return { kg: a.w, up: false };
}
const withProgress = items => items.map(it => (it.min ? it : { ...it, ...suggestKg(it.id, it.kg, it.reps) }));

function dayContext(p) {
    if (p.custom) return customDay ? { day: { ...customDay, items: withProgress(customDay.items) }, pid: 'custom', lvl: 0, idx: 0, label: 'Séance personnalisée', custom: true, src: { custom: true } } : null;
    if (p.mine) {
        const s = data.sessions.find(x => x.id === p.mine);
        if (!s) return null;
        return { day: { name: s.name, short: s.name.slice(0, 10), items: withProgress(s.items.map(i => ({ ...i }))) }, pid: 'mine:' + s.id, lvl: 0, idx: 0, label: 'Ma séance', mine: s.id, src: { mine: s.id } };
    }
    const days = getDays(p.pid, p.lvl);
    if (!days[p.idx]) return null;
    return { day: { ...days[p.idx], items: withProgress(days[p.idx].items) }, pid: p.pid, lvl: p.lvl, idx: p.idx, label: `Jour ${p.idx + 1} · ${LEVELS[p.lvl]}`, src: { pid: p.pid, lvl: p.lvl, idx: p.idx } };
}
function latestLog(pid, lvl, idx) {
    return [...data.logs].reverse().find(l => l.pid === pid && l.lvl === lvl && l.idx === idx);
}
const logPct = l => (l && l.total ? Math.round((l.done / l.total) * 100) : 0);
function exercisePct(log, exId) {
    if (!log) return null;
    const en = log.entries.filter(e => e.exId === exId);
    return en.length ? Math.round((en.filter(e => e.done).length / en.length) * 100) : null;
}
const ringClass = p => (p >= 100 ? 'full' : p > 0 ? 'mid' : '');
const fmtLong = k => new Date(k + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const clock = s => `${Math.floor(Math.max(0, s) / 60)}:${pad2(Math.max(0, s) % 60)}`;
const videoUrl = e => data.videos[e.id] || videoSearchUrl(e);

// ---------- Composants communs ----------
function tabsRow(items, active, key) {
    return `<div class="seg">${items.map(([v, l]) => `<button class="${active === v ? 'on' : ''}" data-act="ui" data-key="${key}" data-val="${v}">${l}</button>`).join('')}</div>`;
}

function lineChart(series, labels, o = {}) {
    const n = labels.length;
    if (!n) return '<div class="empty">Pas encore de données.</div>';
    const W = 340, H = o.height || 170, pl = 34, pr = series.length > 1 ? 34 : 14, pt = 22, pb = 24;
    const x = i => (n === 1 ? (pl + W - pr) / 2 : pl + (i * (W - pl - pr)) / (n - 1));
    let svg = `<svg class="lchart" viewBox="0 0 ${W} ${H}">`;
    for (let g = 0; g < 3; g++) { const gy = pt + (g * (H - pt - pb)) / 2; svg += `<line x1="${pl}" x2="${W - pr}" y1="${gy}" y2="${gy}" stroke="#e4e9ee" stroke-width="1"/>`; }
    series.forEach((s, si) => {
        let min = Math.min(...s.values), max = Math.max(...s.values);
        if (min === max) { min -= 1; max += 1; }
        const y = v => pt + (1 - (v - min) / (max - min)) * (H - pt - pb);
        const pts = s.values.map((v, i) => [x(i), y(v)]);
        if (o.area) svg += `<path d="M${pts[0][0]} ${H - pb} L${pts.map(p => p.join(' ')).join(' L')} L${pts[pts.length - 1][0]} ${H - pb}Z" fill="${s.color}" opacity=".22"/>`;
        svg += `<polyline fill="none" stroke="${s.color}" stroke-width="2" points="${pts.map(p => p.join(',')).join(' ')}"/>`;
        pts.forEach(p => { svg += `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#fff" stroke="${s.color}" stroke-width="2"/>`; });
        const last = pts[pts.length - 1], lv = s.values[s.values.length - 1];
        svg += `<g transform="translate(${last[0]} ${last[1] - 15})"><rect x="-16" y="-10" width="32" height="18" rx="9" fill="${s.color}"/><text text-anchor="middle" y="3" font-size="10" font-weight="700" fill="#fff">${r1(lv)}</text></g>`;
        const side = si === 0 ? [4, 'start'] : [W - 4, 'end'];
        [max, (max + min) / 2, min].forEach((v, g) => { svg += `<text x="${side[0]}" y="${pt + (g * (H - pt - pb)) / 2 + 3}" font-size="9" fill="${s.color}" text-anchor="${side[1]}">${Math.round(v)}</text>`; });
    });
    labels.forEach((l, i) => { svg += `<text x="${x(i)}" y="${H - 6}" font-size="9" fill="#7B8794" text-anchor="middle">${esc(l)}</text>`; });
    return svg + '</svg>';
}

function barChart(items, color) {
    if (!items.length) return '<div class="empty">Pas encore de données.</div>';
    const max = Math.max(...items.map(i => i.value), 1);
    return `<div class="chart">${items.map(i => `<div class="col"><span>${r1(i.value)}</span><i style="height:${Math.max(3, (i.value / max) * 100)}px;${color ? 'background:' + color : ''}"></i><span>${esc(i.label)}</span></div>`).join('')}</div>`;
}

function donut(items) {
    const total = items.reduce((s, i) => s + i.value, 0);
    if (!total) return '';
    const R = 52, C = 2 * Math.PI * R;
    let off = 0, arcs = '';
    items.forEach(i => {
        const len = (i.value / total) * C;
        arcs += `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${i.color}" stroke-width="22" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"/>`;
        off += len;
    });
    return `<svg class="donut" viewBox="0 0 140 140">${arcs}<text x="70" y="75" text-anchor="middle" font-size="18" font-weight="800" fill="#2F4A6D">${Math.round(total)}</text><text x="70" y="90" text-anchor="middle" font-size="8" fill="#7B8794">séries</text></svg>`;
}

// ---------- Rendu ----------
let curFoot = '';
// Une vue déclare sa barre d'actions fixe avec foot(html) : elle est rendue hors de la zone défilante.
const foot = html => { curFoot = html; return ''; };

// Rend les éléments cliquables (div) utilisables au clavier / lecteur d'écran.
function a11y(root) {
    if (!root) return;
    root.querySelectorAll('[data-act]').forEach(el => {
        if (['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName) || el.classList.contains('sheet-bg')) return;
        el.setAttribute('role', 'button'); el.tabIndex = 0;
    });
}

function render(keep) {
    const { screen, params = {} } = current();
    const view = $('view');
    const st = keep ? view.scrollTop : 0;
    $('back').hidden = stack.length === 1;
    $('app').classList.toggle('full', screen === 'timer');   // minuteur : plein écran, sans barre d'onglets
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    if (rest && (!workout || screen === 'timer')) stopRest(false);   // le repos continue pendant qu'on consulte une fiche exercice
    let html = '', title = 'MuscuPro';
    curFoot = '';
    switch (screen) {
        case 'train': html = viewTrain(); title = 'Entraînements'; break;
        case 'day': html = viewDay(params); title = 'Exercices'; break;
        case 'program': html = viewProgram(params); title = 'Programme'; break;
        case 'workout': html = viewWorkout(); title = 'Séance'; break;
        case 'exercises': html = viewExercises(); title = 'Exercices'; break;
        case 'group': html = viewGroup(params.group); title = params.group; break;
        case 'exercise': { const e = getExercise(params.id); if (!e) { stack.pop(); return render(); } html = viewExercise(e); title = e.group; break; }
        case 'play': html = viewPlay(); title = 'Séance guidée'; break;
        case 'builder': html = viewBuilder(); title = builder.id ? 'Modifier la séance' : 'Nouvelle séance'; break;
        case 'picker': html = viewPicker(); title = 'Choisir des exercices'; break;
        case 'exform': html = viewExForm(); title = exf.id ? 'Modifier l’exercice' : 'Nouvel exercice'; break;
        case 'timer': html = viewTimer(); title = 'Minuteur'; break;
        case 'analysis': html = viewAnalysis(); title = 'Analyse'; break;
    }
    $('foot').innerHTML = curFoot;
    view.innerHTML = html;
    a11y(view); a11y($('foot'));
    $('title').textContent = title;
    view.scrollTop = st;
    if (screen === 'picker' && pick.scroll) { view.scrollTop = pick.scroll; pick.scroll = 0; }   // retour d'une fiche : on retrouve sa place
    if (screen === 'workout') updateWorkoutProgress();
}
