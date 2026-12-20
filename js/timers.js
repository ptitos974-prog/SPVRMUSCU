'use strict';

/* MuscuPro — Sons, vibration, écran allumé, minuteur de repos, minuteur d'intervalles et planning.
   (script classique : partage la portée globale avec les autres fichiers de js/) */

// ---------- Sons, vibration, écran allumé ----------
let actx = null, wl = null;
function initAudio() {
    try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        actx = actx || new AC();
        if (actx.state === 'suspended') actx.resume();
    } catch (e) { /* ignore */ }
}
function beep(freq = 880, dur = 0.14, delay = 0) {
    if (!data.settings.sound || !actx) return;
    try {
        const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
        o.type = 'sine'; o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* ignore */ }
}
function buzz(p) { if (data.settings.vibrate && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { /* ignore */ } } }
async function lock() { try { if ('wakeLock' in navigator && !wl) wl = await navigator.wakeLock.request('screen'); } catch (e) { wl = null; } }
function unlock() { try { if (wl) wl.release(); } catch (e) { /* ignore */ } wl = null; }

// ---------- Minuteur de repos (entre les séries) ----------
function startRest(sec) {
    initAudio();
    rest = { end: Date.now() + sec * 1000, total: sec, shown: -1 };
    const bar = $('restbar');
    bar.hidden = false;
    bar.innerHTML = `<div class="rbfill" id="rbfill"></div><div class="rbrow"><span>⏱ Repos</span><b id="rbtime">${clock(sec)}</b>
        <button data-act="restAdd" data-d="-15">−15</button><button data-act="restAdd" data-d="15">+15</button><button data-act="restStop">Passer</button></div>`;
    restTick();
}
function stopRest(done) {
    const had = !!rest;
    rest = null;
    const bar = $('restbar'); if (bar) { bar.hidden = true; bar.innerHTML = ''; }
    if (done && had) { beep(1000, 0.5); beep(1000, 0.5, 0.6); buzz([300, 100, 300]); toast('💪 Repos terminé, on y retourne !'); }
}
function restTick() {
    if (!rest) return;
    const left = Math.ceil((rest.end - Date.now()) / 1000);
    if (left <= 0) { stopRest(true); return; }
    if (left !== rest.shown) {
        rest.shown = left;
        const t = $('rbtime'); if (t) t.textContent = clock(left);
        if (left <= 3) beep(760, 0.1);
    }
    const f = $('rbfill'); if (f) f.style.width = Math.min(100, (1 - (rest.end - Date.now()) / (rest.total * 1000)) * 100) + '%';
}

// ---------- Minuteur intervalles (travail / repos / tours) ----------
const TM_PRESETS = [
    ['Tabata', { prep: 10, work: 20, rest: 10, rounds: 8 }], ['HIIT', { prep: 10, work: 40, rest: 20, rounds: 10 }],
    ['Circuit', { prep: 10, work: 45, rest: 15, rounds: 6 }], ['Gainage', { prep: 5, work: 60, rest: 30, rounds: 4 }],
    ['Force', { prep: 5, work: 40, rest: 90, rounds: 5 }]
];
const TM_FIELDS = [['prep', 'Préparation', 's', 5, 0, 60], ['work', 'Travail', 's', 5, 5, 600], ['rest', 'Repos', 's', 5, 0, 600], ['rounds', 'Tours', '', 1, 1, 50]];
const tmDur = ph => { const c = data.settings.timer; return (ph === 'prep' ? c.prep : ph === 'work' ? c.work : c.rest) * 1000; };
function tmSet(ph) { tm.phase = ph; tm.left = tmDur(ph); tm.last = Date.now(); tm.lastSec = -1; }
function tmStartCue(ph) { beep(ph === 'work' ? 1200 : 700, 0.45); buzz(ph === 'work' ? [400] : [150, 80, 150]); }

function viewTimer() {
    const c = data.settings.timer;
    const same = p => p.prep === c.prep && p.work === c.work && p.rest === c.rest && p.rounds === c.rounds;
    return `<div class="tmain" id="tmain"><div class="tphase" id="tphase" aria-live="polite"></div><div class="tclock" id="tclock" role="timer"></div><div class="tround" id="tround"></div><div class="tnext" id="tnext"></div></div>
        <div class="tctl"><button class="tbtn" data-act="tmReset" aria-label="Remettre à zéro">↺</button><button class="tbtn tplay" id="tplay" data-act="tmToggle" aria-label="Démarrer / pause">▶</button><button class="tbtn" data-act="tmSkip" aria-label="Phase suivante">⏭</button></div>
        <div class="chips">${TM_PRESETS.map(([n, p]) => `<button class="chip ${same(p) ? 'active' : ''}" data-act="tmPreset" data-n="${n}">${n}</button>`).join('')}</div>
        ${TM_FIELDS.map(([k, label, u, step]) => `<div class="tmrow"><span>${label}</span><div class="stepper"><button data-act="tcfg" data-k="${k}" data-d="-${step}">−</button><b>${c[k]}${u ? ' ' + u : ''}</b><button data-act="tcfg" data-k="${k}" data-d="${step}">+</button></div></div>`).join('')}
        <p class="muted center" style="margin-top:10px">Durée totale : ${clock(c.prep + c.rounds * c.work + (c.rounds - 1) * c.rest)}${'wakeLock' in navigator ? ' · l’écran reste allumé pendant le minuteur.' : ' · garde l’écran allumé toi-même (non géré ici).'}</p>`;
}
function updateTimerView() {
    const el = $('tmain'); if (!el) return;
    const c = data.settings.timer, ph = tm.phase;
    el.className = 'tmain ph-' + ph;
    const secs = ph === 'idle' ? c.work : Math.ceil(Math.max(0, tm.left) / 1000);
    $('tclock').textContent = clock(secs);
    $('tphase').textContent = { idle: 'PRÊT ?', prep: 'PRÉPARE-TOI', work: 'TRAVAIL !', rest: 'REPOS', done: 'TERMINÉ 🎉' }[ph];
    $('tround').textContent = ph === 'idle' ? `${c.rounds} tours` : ph === 'done' ? `${c.rounds} tours faits` : `Tour ${tm.round} / ${c.rounds}`;
    $('tnext').textContent = ph === 'prep' ? `Ensuite : travail ${c.work} s` : ph === 'work' ? (tm.round >= c.rounds ? 'Dernier tour !' : c.rest ? `Ensuite : repos ${c.rest} s` : 'Ensuite : tour suivant')
        : ph === 'rest' ? `Ensuite : travail ${c.work} s` : '';
    const pb = $('tplay'); if (pb) pb.textContent = tm.running ? '⏸' : '▶';
}
function tmAdvance() {
    const c = data.settings.timer;
    if (tm.phase === 'prep') { tmSet('work'); tmStartCue('work'); }
    else if (tm.phase === 'work') {
        if (tm.round >= c.rounds) { tm.phase = 'done'; tm.running = false; tm.left = 0; unlock(); beep(1000, 0.3); beep(1000, 0.3, 0.4); beep(1400, 0.6, 0.8); buzz([300, 100, 300, 100, 600]); }
        else if (c.rest > 0) { tmSet('rest'); tmStartCue('rest'); }
        else { tm.round++; tmSet('work'); tmStartCue('work'); }
    } else if (tm.phase === 'rest') { tm.round++; tmSet('work'); tmStartCue('work'); }
    updateTimerView();
}
function tmToggle() {
    initAudio();
    if (tm.phase === 'idle' || tm.phase === 'done') {
        tm.round = 1; tmSet(data.settings.timer.prep > 0 ? 'prep' : 'work'); tm.running = true; tmStartCue(tm.phase); lock();
    } else {
        tm.running = !tm.running; tm.last = Date.now();
        tm.running ? lock() : unlock();
    }
    updateTimerView();
}
function tmReset() { tm.phase = 'idle'; tm.running = false; tm.round = 1; unlock(); updateTimerView(); }
function tmTick() {
    if (!tm.running) return;
    const now = Date.now();
    tm.left -= now - tm.last; tm.last = now;
    const sec = Math.ceil(tm.left / 1000);
    if (sec !== tm.lastSec) {
        tm.lastSec = sec;
        if (sec > 0 && sec <= 3) beep(760, 0.1);
        const c = $('tclock'); if (c) c.textContent = clock(sec);
    }
    if (tm.left <= 0) tmAdvance();
}
setInterval(() => { restTick(); tmTick(); }, 200);
document.addEventListener('visibilitychange', () => { if (!document.hidden && tm.running) lock(); });

// ---------- Planning (fenêtres) ----------
function addPlanned(date, src, name) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < dayKey()) { toast('⚠️ Choisis une date à partir d’aujourd’hui'); return false; }
    data.planned.push({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), date, src, name });
    saveData(); toast(`📅 Planifié : ${fmtDate(date)}`);
    return true;
}
function planOptions(lvl = 0) {
    const opts = data.sessions.map(x => ({ src: { mine: x.id }, name: x.name, sub: 'Ma séance' }));
    programsForLevel(lvl).forEach(p => getDays(p.id, lvl).forEach((d, i) => opts.push({ src: { pid: p.id, lvl, idx: i }, name: d.name, sub: `${p.name} · ${LEVELS[lvl]} · Jour ${i + 1}` })));
    return opts;
}
function openModal(m) {
    modal = m;
    let el = $('modal');
    if (!el) { el = document.createElement('div'); el.id = 'modal'; document.body.appendChild(el); }
    el.innerHTML = `<div class="sheet-bg" data-act="closeModal"></div><div class="sheet-box"><div class="grip"></div>${modalBody()}</div>`;
    a11y(el);
}
function closeModal() { modal = null; const el = $('modal'); if (el) el.remove(); render(true); }
function dateField(v) { return `<input class="input" id="mdate" type="date" min="${dayKey()}" value="${esc(v)}" style="margin-bottom:10px">`; }
function modalBody() {
    if (modal.type === 'day') {
        const logs = data.logs.filter(l => l.date === modal.date), pl = data.planned.filter(p => p.date === modal.date);
        const today = dayKey();
        return `<h3 style="text-transform:capitalize">${fmtLong(modal.date)}</h3>
            ${logs.map(l => `<div class="card static"><div class="ring ${ringClass(logPct(l))}">${logPct(l)}%</div><div class="grow"><div class="name">${esc(l.name)}</div><div class="muted">Fait · ${l.done}/${l.total} séries</div></div></div>`).join('')}
            ${pl.map(p => `<div class="card static"><div class="dbadge">📅</div><div class="grow"><div class="name">${esc(p.name)}</div><div class="muted">Prévu</div></div>
                <button class="mini" data-act="planGo" data-id="${esc(p.id)}">▶️ Ouvrir</button><button class="mini del" data-act="planDel" data-id="${esc(p.id)}" aria-label="Retirer">✕</button></div>`).join('')}
            ${!logs.length && !pl.length ? '<div class="empty">Rien de prévu ce jour.</div>' : ''}
            ${modal.date >= today ? `<button class="btn" style="margin-top:6px" data-act="openPlan" data-date="${modal.date}">＋ PLANIFIER UNE SÉANCE</button>` : ''}
            <button class="btn outline" style="margin-top:8px" data-act="closeModal">FERMER</button>`;
    }
    if (modal.type === 'pick') {
        const lvl = modal.lvl || 0, opts = planOptions(lvl);
        return `<h3>Planifier une séance</h3><div class="sl" style="margin-top:0">Date</div>${dateField(modal.date)}
            <div class="sl">Niveau des programmes</div>
            <div class="seg">${LEVELS.map((l, i) => `<button class="${lvl === i ? 'on' : ''}" data-act="planLvl" data-v="${i}">${l}</button>`).join('')}</div>
            <div class="sl">Choisis la séance</div>
            ${opts.map((o, i) => `<div class="pickopt" data-act="planSet" data-i="${i}"><div class="name">${esc(o.name)}</div><div class="muted">${esc(o.sub)}</div></div>`).join('')}
            <button class="btn outline" style="margin-top:8px" data-act="closeModal">ANNULER</button>`;
    }
    return `<h3>Planifier : ${esc(modal.name)}</h3><div class="sl" style="margin-top:0">Date de la séance</div>${dateField(modal.date)}
        <div class="row"><button class="btn outline" data-act="closeModal">ANNULER</button><button class="btn" data-act="planConfirm">PLANIFIER</button></div>`;
}
function srcName(src) { const c = dayContext(src); return c ? c.day.name : 'Séance'; }
