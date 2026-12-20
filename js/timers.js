'use strict';

/* MuscuPro — Sons, vibration, écran allumé, minuteur de repos, minuteur d'intervalles et planning.
   (script classique : partage la portée globale avec les autres fichiers de js/) */

// ---------- Sons, vibration, écran allumé ----------
let actx = null;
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

// ---------- Minuteur Tabata / Rounds / Chronomètre ----------
// Page autonome tabata.html (son, vibration, flash, notifications, écran allumé), affichée plein écran.
function viewTimer() {
    return `<iframe class="tabata" src="tabata.html" title="Minuteur : Tabata, rounds, chronomètre" allow="autoplay; fullscreen"></iframe>`;
}
setInterval(restTick, 200);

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
            ${logs.map(l => `<div class="card static"><div class="ring ${ringClass(logPct(l))}">${logPct(l)}%</div><div class="grow"><div class="name">${esc(l.name)}</div><div class="muted">Fait · ${l.done}/${l.total} séries</div></div><button class="mini del" data-act="delLog" data-id="${esc(l.id)}" aria-label="Supprimer cette séance">🗑️</button></div>`).join('')}
            ${pl.map(p => `<div class="card static"><div class="dbadge">📅</div><div class="grow"><div class="name">${esc(p.name)}</div><div class="muted">Prévu</div></div>
                <button class="mini" data-act="planGo" data-id="${esc(p.id)}">▶️ Ouvrir</button><button class="mini del" data-act="planDel" data-id="${esc(p.id)}" aria-label="Retirer">✕</button></div>`).join('')}
            ${!logs.length && !pl.length ? '<div class="empty">Rien de prévu ce jour.</div>' : ''}
            ${modal.date >= today ? `<button class="btn" style="margin-top:6px" data-act="openPlan" data-date="${modal.date}">＋ PLANIFIER UNE SÉANCE</button>` : ''}
            <button class="btn outline" style="margin-top:8px" data-act="closeModal">FERMER</button>`;
    }
    if (modal.type === 'addto') {
        const e = getExercise(modal.id);
        if (!e) return '<div class="empty">Exercice introuvable.</div>';
        return `<h3>Ajouter « ${esc(e.name)} »</h3>
            <button class="btn" data-act="addToNew">＋ NOUVELLE SÉANCE</button>
            ${data.sessions.length ? '<div class="sl">Ou à une de mes séances</div>' : '<p class="muted" style="margin-top:6px">Tu n’as pas encore de séance perso : crée-la avec cet exercice.</p>'}
            ${data.sessions.map(s => { const has = s.items.some(it => it.id === e.id); return `<div class="pickopt" data-act="addToMine" data-mine="${esc(s.id)}"><div class="name">${esc(s.name)}</div><div class="muted">${s.items.length} exercice${s.items.length > 1 ? 's' : ''}${has ? ' · ✓ déjà dedans' : ''}</div></div>`; }).join('')}
            <button class="btn outline" style="margin-top:8px" data-act="closeModal">ANNULER</button>`;
    }
    if (modal.type === 'pick') {
        const lvl = modal.lvl || 0, opts = planOptions(lvl);
        const row = (o, i) => `<div class="pickopt" data-act="planSet" data-i="${i}"><div class="name">${esc(o.name)}</div><div class="muted">${esc(o.sub)}</div></div>`;
        const mine = opts.map((o, i) => (o.src.mine ? row(o, i) : '')).join(''), progs = opts.map((o, i) => (o.src.mine ? '' : row(o, i))).join('');
        return `<h3>Planifier une séance</h3><div class="sl" style="margin-top:0">Date</div>${dateField(modal.date)}
            <button class="btn" data-act="planCreate">＋ CRÉER MA SÉANCE</button>
            ${mine ? `<div class="sl">Mes séances</div>${mine}` : '<p class="muted" style="margin-top:6px">Tu n’as pas encore de séance perso : compose la tienne avec les exercices de la bibliothèque.</p>'}
            <div class="sl">Ou un programme prêt à l’emploi</div>
            <div class="seg">${LEVELS.map((l, i) => `<button class="${lvl === i ? 'on' : ''}" data-act="planLvl" data-v="${i}">${l}</button>`).join('')}</div>
            ${progs}
            <button class="btn outline" style="margin-top:8px" data-act="closeModal">ANNULER</button>`;
    }
    return `<h3>Planifier : ${esc(modal.name)}</h3><div class="sl" style="margin-top:0">Date de la séance</div>${dateField(modal.date)}
        <div class="row"><button class="btn outline" data-act="closeModal">ANNULER</button><button class="btn" data-act="planConfirm">PLANIFIER</button></div>`;
}
function srcName(src) { const c = dayContext(src); return c ? c.day.name : 'Séance'; }
