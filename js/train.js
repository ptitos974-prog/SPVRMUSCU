'use strict';

/* MuscuPro — Entraînements : tableau de bord, programmes par niveau, mes séances, plan du jour, séance en cours et mode guidé.
   (script classique : partage la portée globale avec les autres fichiers de js/) */

// ---------- Entraînements : tableau de bord ----------
function viewTrain() {
    const sub = ui.trainTab;
    const head = tabsRow([['dash', 'Tableau de bord'], ['mine', 'Mes séances'], ['history', 'Historique'], ['programs', 'Programmes']], sub, 'trainTab');
    if (sub === 'history') return head + viewHistory();
    if (sub === 'programs') return head + viewPrograms();
    if (sub === 'mine') return head + viewMine();
    return head + viewDash();
}

function weekStart(d = new Date()) {   // lundi 00:00 de la semaine de d
    const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
    return m;
}

function viewDash() {
    const week = data.logs.filter(l => l.date >= dayKey(weekStart())).length;
    const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
    let html = '';
    if (workout) {
        html += `<div class="card warn" data-act="resume"><div class="grow"><div class="name">▶️ Séance en cours</div><div class="muted">${esc(workout.day.name)} · toucher pour reprendre</div></div><span class="arrow">›</span></div>
            <button class="link" style="margin:-4px 0 10px;color:var(--danger)" data-act="abandon">Abandonner cette séance</button>`;
    }
    html += `<div class="banner">
        <div class="bt">${week ? plural(week, 'séance') + ' cette semaine' : 'Prêt pour une séance ?'}</div>
        <div class="bm">${plural(data.logs.length, 'séance')} au total · ${plural(data.sessions.length, 'séance')} perso</div>
        <div class="bs">Lance un programme prêt à l’emploi ou crée ta propre séance.</div></div>
        <div class="quick"><button data-act="ui" data-key="trainTab" data-val="programs"><span>🎯</span>Programmes</button><button data-act="newSession"><span>＋</span>Ma séance</button><button data-act="openPlan"><span>📅</span>Planifier</button><button data-act="toTimer"><span>⏱</span>Minuteur</button></div>`;

    html += `<div class="section">Calendrier d'entraînement</div>${calendar()}`;

    const ws = data.weights, last = ws[ws.length - 1], prev = ws[ws.length - 2];
    html += `<div class="section row-between"><span>Mon poids</span><button class="link" data-act="toMeasures">Plus ›</button></div>
        <div class="muted" style="display:flex;justify-content:space-between"><span>Poids actuel :</span>
        <b style="color:var(--text)">${last ? last.kg + ' kg' : '—'}${last && prev ? ` <span class="muted">(${last.kg - prev.kg > 0 ? '+' : ''}${r1(last.kg - prev.kg)} kg)</span>` : ''}</b></div>
        ${last ? lineChart([{ values: ws.slice(-7).map(w => w.kg), color: '#4FB3B0' }], ws.slice(-7).map(w => fmtShort(w.date)), { area: true, height: 140 }) : '<div class="empty">Ajoute ton poids dans Analyse › Mensurations.</div>'}`;
    return html + viewSettings();
}

function calendar() {
    const byDay = {}, plan = {};
    data.logs.forEach(l => { byDay[l.date] = l; });
    data.planned.forEach(p => { (plan[p.date] = plan[p.date] || []).push(p); });
    const first = new Date(calCursor.y, calCursor.m, 1);
    const offset = (first.getDay() + 6) % 7;
    const nb = new Date(calCursor.y, calCursor.m + 1, 0).getDate();
    const cells = [...Array(offset).fill(null), ...Array.from({ length: nb }, (_, i) => i + 1)];
    const tone = p => (p >= 100 ? 'var(--accent)' : p >= 70 ? 'var(--ok)' : 'var(--orange)');
    const today = dayKey();
    return `<div class="cal-head"><button data-act="month" data-d="-1">←</button><span>${MONTHS[calCursor.m]} ${calCursor.y}</span><button data-act="month" data-d="1">→</button></div>
        <div class="cal">${DAYS.map(d => `<div class="dow">${d}</div>`).join('')}${cells.map(d => {
            if (!d) return '<div class="cell"></div>';
            const k = `${calCursor.y}-${pad2(calCursor.m + 1)}-${pad2(d)}`, l = byDay[k], pl = plan[k];
            let inner = '';
            if (l) inner = `<br><span class="badge" style="background:${tone(logPct(l))}">${logPct(l)}%</span><span class="lbl">${esc(l.short || '')}</span>`;
            else if (pl) inner = `<br><span class="badge plan">prévu</span><span class="lbl">${esc(pl[0].name)}</span>`;
            return `<div class="cell ${k === today ? 'today' : ''}" data-act="calDay" data-date="${k}">${d}${inner}</div>`;
        }).join('')}</div><p class="muted center" style="margin-top:6px">Touche un jour pour voir ou planifier une séance.</p>`;
}

// ---------- Programmer une semaine (lundi → dimanche) : les séances apparaissent dans le calendrier ----------
const WEEK_PATTERNS = { 1: [2], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };

function weekRange(offset = 0) {
    const monday = weekStart(); monday.setDate(monday.getDate() + offset * 7);
    const keys = Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(monday.getDate() + i); return dayKey(d); });
    return { keys, label: `${fmtDate(keys[0])} – ${fmtDate(keys[6])}` };
}

// Répartit les jours d'un programme sur les jours restants de la semaine affichée.
function scheduleWeek(pid, lvl, offset) {
    const p = PROGRAMS.find(x => x.id === pid);
    if (!p) return false;
    const days = getDays(pid, lvl), { keys } = weekRange(offset), today = dayKey();
    const pattern = WEEK_PATTERNS[Math.min(7, Math.max(1, days.length))];
    const slots = pattern.map(i => keys[i]).filter(k => k >= today);
    if (!slots.length) { toast('⚠️ Plus de jour disponible cette semaine : passe à la semaine suivante (›)'); return false; }
    const old = data.planned.filter(x => keys.includes(x.date) && x.date >= today);
    if (old.length && !confirm(`Remplacer les ${old.length} séance(s) déjà prévue(s) sur cette semaine ?`)) return false;
    data.planned = data.planned.filter(x => !old.includes(x));
    slots.slice(0, days.length).forEach((k, i) => {
        data.planned.push({ id: 'p' + Date.now().toString(36) + i + Math.random().toString(36).slice(2, 5), date: k, src: { pid, lvl, idx: i }, name: days[i].name });
    });
    saveData();
    toast(slots.length < days.length ? `📅 ${slots.length} séance(s) sur ${days.length} (jours restants)` : `📅 Semaine programmée : ${p.name}`);
    return true;
}

// Supprime une séance effectuée (historique ou calendrier) : statistiques, records et charges proposées sont recalculés.
function deleteLog(id) {
    const l = data.logs.find(x => x.id === id);
    if (!l) return;
    if (!confirm(`Supprimer la séance « ${l.name} » du ${fmtDate(l.date)} ?\nLes statistiques et records seront recalculés.`)) return;
    data.logs = data.logs.filter(x => x.id !== id);
    saveData(); toast('🗑️ Séance supprimée');
    render(true);
    if (modal && modal.type === 'day') openModal(modal);
}

function viewHistory() {
    if (!data.logs.length) return '<div class="empty">Aucune séance pour le moment.<br>Commence depuis le tableau de bord.</div>';
    return [...data.logs].reverse().slice(0, 60).map(l => {
        const pct = logPct(l);
        return `<div class="card static"><div class="ring ${ringClass(pct)}">${pct}%</div>
            <div class="grow"><div class="name">${esc(l.name)}</div><div class="muted">${fmtDate(l.date)} · ${l.done}/${l.total} séries</div></div><button class="mini del" data-act="delLog" data-id="${esc(l.id)}" aria-label="Supprimer cette séance">🗑️</button></div>`;
    }).join('');
}

const LEVEL_STARS = ['★☆☆☆', '★★★☆'];
const LEVEL_INFO = [
    'Charges de base : idéal pour apprendre les mouvements et installer une routine.',
    'Une série de plus par exercice, charges +15 % et plus de cardio.'
];
const placeIcon = p => (p === 'Salle' ? '🏢' : p === 'Maison' ? '🏠' : '🌳');

// Page « Programmes » : on choisit d'abord le niveau, puis le programme.
function viewPrograms() {
    const lvl = Number(ui.progLevel) || 0;
    const list = programsForLevel(lvl).filter(p => ui.progPlace === 'Tous' || p.place === ui.progPlace);
    return `<div class="seg">${LEVELS.map((l, i) => `<button class="${lvl === i ? 'on' : ''}" data-act="progLevel" data-v="${i}"><span class="stars">${LEVEL_STARS[i]}</span> ${l}</button>`).join('')}</div>
        <div class="muted" style="margin:-4px 0 8px">${LEVEL_INFO[lvl]}</div>
        <div class="chips">${['Tous', 'Salle', 'Maison'].map(pl => `<button class="chip sm ${ui.progPlace === pl ? 'active' : ''}" data-act="ui" data-key="progPlace" data-val="${pl}">${pl === 'Tous' ? 'Tous les lieux' : placeIcon(pl) + ' ' + pl}</button>`).join('')}</div>
        <div class="section" style="margin-top:8px">Programmes niveau ${LEVELS[lvl].toLowerCase()}</div>
        ${list.map(p => {
            const days = getDays(p.id, lvl);
            const done = days.filter((d, i) => latestLog(p.id, lvl, i)).length;
            const avg = Math.round(days.reduce((t, d) => t + dayMinutes(d), 0) / days.length);
            return `<div class="card" data-act="program" data-pid="${esc(p.id)}" data-lvl="${lvl}"><div class="dbadge dark">${days.length}</div>
                <div class="grow"><div class="name">${esc(p.name)}</div>
                <div class="muted">${placeIcon(p.place)} ${esc(p.place)} · ${p.perWeek} séances/sem. · ~ ${fmtDuration(avg)}</div>
                <div class="muted">${days.length} jours · ${done}/${days.length} déjà faits</div></div><span class="arrow">›</span></div>`;
        }).join('') || '<div class="empty">Aucun programme pour ce lieu.</div>'}`;
}

// Détail d'un programme à un niveau donné : la liste de ses jours d'entraînement.
function viewProgram(params) {
    const p = PROGRAMS.find(x => x.id === params.pid);
    if (!p) return '<div class="empty">Programme introuvable.</div>';
    const lvl = Math.min(Math.max(Number(params.lvl) || 0, 0), LEVELS.length - 1), days = getDays(p.id, lvl), other = (lvl + 1) % LEVELS.length, canOther = !p.levels || p.levels.includes(other);
    return `<div class="banner"><div class="bt">${esc(p.name)}</div>
        <div class="bm">${placeIcon(p.place)} ${esc(p.place)} · <span class="stars">${LEVEL_STARS[lvl]}</span> ${LEVELS[lvl]}</div>
        <div class="bs">${days.length} jours d’entraînement (${p.perWeek} séances par semaine)</div>
        <div class="bm">${LEVEL_INFO[lvl]}</div></div>
        <div class="section">Jours d’entraînement</div>
        ${days.map((d, i) => {
            const pct = logPct(latestLog(p.id, lvl, i));
            return `<div class="card" data-act="day" data-pid="${esc(p.id)}" data-lvl="${lvl}" data-idx="${i}"><div class="ring ${ringClass(pct)}">${pct}%</div>
                <div class="grow"><div class="muted">Jour ${i + 1}</div><div class="name">${esc(d.name)}</div><div class="muted">${d.items.length} exercices · ~ ${fmtDuration(dayMinutes(d))}</div></div><span class="arrow">›</span></div>`;
        }).join('')}
        <button class="btn" style="margin-top:6px" data-act="weekFrom" data-pid="${esc(p.id)}" data-lvl="${lvl}">📅 PROGRAMMER MA SEMAINE AVEC CE PROGRAMME</button>
        ${canOther ? `<button class="btn outline" style="margin-top:6px" data-act="program" data-pid="${esc(p.id)}" data-lvl="${other}">Voir le niveau ${LEVELS[other].toLowerCase()}</button>` : ''}`;
}

// ---------- Mes séances ----------
function viewMine() {
    const list = data.sessions.map(s => `<div class="card" data-act="day" data-mine="${esc(s.id)}">
        <div class="dbadge dark">${s.items.length}</div>
        <div class="grow"><div class="name">${esc(s.name)}</div><div class="muted">${s.items.length} exercice${s.items.length > 1 ? 's' : ''} · ~ ${fmtDuration(dayMinutes({ items: s.items }))}</div></div><span class="arrow">›</span></div>`).join('');
    return `<button class="btn" data-act="newSession">＋ CRÉER UNE SÉANCE</button><div style="height:12px"></div>` +
        (list || '<div class="empty">Tu n’as pas encore de séance personnelle.<br>Compose la tienne avec n’importe quel exercice de la bibliothèque.</div>');
}

function openBuilder(session) {
    builder = session
        ? { id: session.id, name: session.name, items: session.items.map(i => ({ ...i })) }
        : { id: null, name: '', items: [] };
    go('builder');
}
function viewBuilder() {
    const items = builder.items.map((it, i) => {
        const e = getExercise(it.id);
        const sec = e.unit === 's';
        const fields = it.min
            ? `<div class="bf3 one"><label>Minutes<input type="text" inputmode="numeric" data-bi="${i}" data-bk="min" value="${esc(it.min)}"></label></div>`
            : `<div class="bf3 four"><label>Séries<input type="text" inputmode="numeric" data-bi="${i}" data-bk="sets" value="${esc(it.sets)}"></label>
                <label>${sec ? 'Secondes' : 'Reps'}<input type="text" inputmode="numeric" data-bi="${i}" data-bk="reps" value="${esc(it.reps)}"></label>
                <label>Kg<input type="text" inputmode="decimal" data-bi="${i}" data-bk="kg" value="${esc(it.kg)}"></label>
                <label>Repos (s)<input type="text" inputmode="numeric" data-bi="${i}" data-bk="rest" placeholder="${data.settings.rest}" value="${it.rest === undefined ? '' : esc(it.rest)}"></label></div>`;
        return `<div class="block"><div class="bhead">${exerciseThumb(e)}<div class="name grow">${esc(e.name)}</div>
            <button class="mini" data-act="bmove" data-i="${i}" data-d="-1" aria-label="Monter">▲</button><button class="mini" data-act="bmove" data-i="${i}" data-d="1" aria-label="Descendre">▼</button><button class="mini del" data-act="bdel" data-i="${i}" aria-label="Retirer">✕</button></div>${fields}</div>`;
    }).join('');
    const plan = builder.planDate ? `<div class="notice" style="margin:0 0 10px">📅 Cette séance sera planifiée le <b>${esc(fmtLong(builder.planDate))}</b>.</div>` : '';
    return plan + `<input class="input" id="bname" data-bf="name" autocomplete="off" name="seance-nom" maxlength="50" placeholder="Nom de la séance (ex. Pectoraux + triceps)" value="${esc(builder.name)}">
        <div class="section">Exercices (${builder.items.length})</div>
        ${items || '<div class="empty">Aucun exercice. Ajoute-en avec le bouton ci-dessous.</div>'}
        <button class="btn outline" data-act="addEx">＋ AJOUTER DES EXERCICES</button>
        ${foot(`<button class="btn" data-act="saveSession">${builder.planDate ? 'ENREGISTRER ET PLANIFIER' : 'ENREGISTRER LA SÉANCE'}</button>`)}`;
}
function saveSession() {
    if (!builder.items.length) { toast('⚠️ Ajoute au moins un exercice'); return; }
    const items = builder.items.map(cleanItem).filter(Boolean);
    const name = builder.name.trim().slice(0, 50) || 'Ma séance';
    if (builder.id) {
        const s = data.sessions.find(x => x.id === builder.id);
        if (s) { s.name = name; s.items = items; }
        data.planned.forEach(p => { if (p.src.mine === builder.id) p.name = name; });
    } else {
        const id = 's' + Date.now().toString(36);
        data.sessions.push({ id, name, items });
        if (builder.planDate && addPlanned(builder.planDate, { mine: id }, name)) {   // créée depuis le calendrier : planifiée directement
            const d = builder.planDate;
            saveData(); builder = null; ui.trainTab = 'dash'; setTab('train', true); toast(`✅ Séance créée et planifiée : ${fmtDate(d)}`);
            return;
        }
    }
    saveData(); builder = null; ui.trainTab = 'mine'; setTab('train', true); toast('✅ Séance enregistrée');
}
function deleteSession(id) {
    if (!confirm('Supprimer cette séance ?')) return;
    data.sessions = data.sessions.filter(s => s.id !== id);
    data.planned = data.planned.filter(p => p.src.mine !== id);
    saveData(); ui.trainTab = 'mine'; setTab('train', true); toast('🗑️ Séance supprimée');
}

// Sélection d'exercices
const newPick = (o = {}) => ({ q: '', group: 'Tous', equip: 'Tous', place: 'Tous', sel: [], ...o });
function pickList() {
    return allExercises().filter(e => (pick.group === 'Tous' || (pick.group === 'Mes exercices' ? e.custom : e.group === pick.group)) &&
        (pick.equip === 'Tous' || e.equipment === pick.equip) && (pick.place === 'Tous' || e.place === pick.place) && matchQ(e, pick.q));
}
const pickCount = n => `${n} exercice${n > 1 ? 's' : ''}${pick.sel.length ? ` · ${pick.sel.length} sélectionné${pick.sel.length > 1 ? 's' : ''}` : ''}`;
function pickRows() {
    const list = pickList(), shown = list.slice(0, 80);
    return `<div class="muted" id="pcount" style="margin:2px 0 8px">${pickCount(list.length)}</div>` +
        shown.map(e => `<div class="pickrow ${pick.sel.includes(e.id) ? 'sel' : ''}" data-act="pickToggle" data-id="${e.id}">${exerciseThumb(e)}
        <div class="grow"><div class="name">${esc(e.name)}</div><div class="muted">${esc(e.group)} · ${esc(e.equipment)}</div></div>
        <button class="mini" data-act="pickInfo" data-id="${esc(e.id)}" aria-label="Voir la fiche : ${esc(e.name)}">ℹ️</button><span class="chk">✓</span></div>`).join('') +
        (list.length > shown.length ? `<p class="muted center">${list.length - shown.length} autres exercices : précise ta recherche.</p>` : '') +
        (!list.length ? '<div class="empty">Aucun exercice trouvé.<br><button class="btn outline small" style="margin-top:10px" data-act="pickReset">Effacer la recherche et les filtres</button></div>' : '');
}
function viewPicker() {
    const groups = ['Tous', ...GROUP_NAMES, ...(data.customEx.length ? ['Mes exercices'] : [])];
    const chips = (label, key, opts) => `<div class="sl" style="margin:8px 0 2px">${label}</div><div class="chips">${opts.map(g => `<button class="chip sm ${pick[key] === g ? 'active' : ''}" data-act="pickSet" data-key="${key}" data-val="${esc(g)}">${esc(g)}</button>`).join('')}</div>`;
    return `<div class="pickhead"><div class="row"><input class="input" id="pq" type="text" inputmode="search" enterkeyhint="search" placeholder="🔍 Chercher un exercice" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="${esc(pick.q)}">
        <button class="btn small pdone" data-act="pickDone">AJOUTER (${pick.sel.length})</button></div></div>
        ${chips('Muscles', 'group', groups)}${chips('Équipement', 'equip', ['Tous', ...EQUIPMENTS])}${chips('Lieu', 'place', ['Tous', ...PLACES])}
        <div id="pbody" style="margin-top:8px">${pickRows()}</div>
        ${foot(`<button class="btn pdone" data-act="pickDone">AJOUTER (${pick.sel.length})</button>`)}`;
}
// Valeurs proposées quand on ajoute un exercice à une séance
const defaultItem = e => (e.type === 'cardio' ? { id: e.id, min: 15 } : { id: e.id, sets: 3, reps: e.unit === 's' ? 30 : 12, kg: 0 });
// Ajoute un exercice à la fin d'une de « Mes séances » : 'added' | 'dup' | null (introuvable)
function addExerciseToSession(sessionId, exId) {
    const s = data.sessions.find(x => x.id === sessionId), e = getExercise(exId);
    if (!s || !e) return null;
    if (s.items.some(it => it.id === exId)) return 'dup';
    s.items.push(defaultItem(e)); saveData();
    return 'added';
}
// Nouvelle séance déjà garnie d'un exercice (depuis la fiche exercice)
function startSessionWith(exId) {
    const e = getExercise(exId); if (!e) return;
    openBuilder(null); builder.items.push(defaultItem(e)); render();
}
function pickDone() {
    if (!builder) { stack.pop(); render(); return; }
    if (!pick.sel.length) { toast('Touche des exercices pour les sélectionner'); return; }
    pick.sel.forEach(id => {
        const e = getExercise(id); if (!e) return;
        builder.items.push(defaultItem(e));
    });
    stack.pop(); render();
}

// ---------- Plan du jour ----------
function viewDay(p) {
    const c = dayContext(p);
    if (!c) return '<div class="empty">Séance introuvable.</div>';
    const log = c.custom ? null : latestLog(c.pid, c.lvl, c.idx);
    const pct = logPct(log);
    const at = srcAttrs(c.src);
    let tools = '';
    if (c.custom) tools = `<button class="mini wide" data-act="saveCustom">💾 Enregistrer dans Mes séances</button>`;
    else tools = `<button class="mini wide" data-act="planDay" ${at}>📅 Planifier</button>` +
        (c.mine ? `<button class="mini wide" data-act="editSession" data-mine="${esc(c.mine)}">✏️ Modifier</button><button class="mini wide del" data-act="delSession" data-mine="${esc(c.mine)}">🗑️ Supprimer</button>` : '');
    return `<div class="summary"><div class="ring ${ringClass(pct)}">${pct}%</div>
        <div class="grow"><div class="muted">${esc(c.label)}</div><div class="name">${esc(c.day.name)}</div></div>
        <div class="muted">~ ${fmtDuration(dayMinutes(c.day))}</div></div>
        <div class="tools">${tools}</div>
        ${c.day.items.map(it => {
            const e = getExercise(it.id), ep = exercisePct(log, it.id);
            return `<div class="card" data-act="exercise" data-id="${it.id}">${exerciseThumb(e)}
                <div class="grow"><div class="name">${esc(e.name)}</div><div class="muted">${itemLabel(it)}${it.up ? ' <b class="up">↑ progression</b>' : it.down ? ' <b class="dn">↓ allègement</b>' : ''}${it.rest !== undefined ? ` · repos ${it.rest} s` : ''}</div></div>
                ${ep !== null ? `<span class="pct ${ep >= 100 ? 'ok' : ''}">${ep}%</span>` : ''}<span class="arrow">›</span></div>`;
        }).join('')}
        ${foot(`<button class="btn" data-act="start" ${at} ${p.plannedId ? `data-pl="${esc(p.plannedId)}"` : ''}>COMMENCER L'ENTRAÎNEMENT</button>`)}`;
}

// ---------- Séance en cours ----------
function startWorkout(ds) {
    const src = srcFrom(ds);
    const c = dayContext(src);
    if (!c) { toast('Séance introuvable'); return; }
    if (workout && !confirm('Une séance est déjà en cours. La remplacer ?\nLes séries déjà cochées seront perdues.')) return;
    const entries = c.day.items.flatMap(it => {
        if (it.min) return [{ exId: it.id, setIdx: 0, cardio: true, minutes: String(it.min), done: false }];
        return Array.from({ length: it.sets }, (_, i) => ({ exId: it.id, setIdx: i, reps: String(it.reps), weight: String(it.kg), tReps: String(it.reps), tKg: String(it.kg), up: !!it.up, down: !!it.down, done: false }));
    });
    workout = { ctx: { pid: c.pid, lvl: c.lvl, idx: c.idx, custom: !!c.custom, mine: c.mine || null, plannedId: ds.pl || null }, day: c.day, entries };
    stopRest(false);
    workout.cur = 0; playLog = false;
    workout.rests = {};
    c.day.items.forEach(it => { if (it.rest !== undefined) workout.rests[it.id] = it.rest; });
    saveDraft();
    go('play');
}
function abandonWorkout() {
    if (!workout) return;
    const n = workout.entries.filter(e => e.done).length;
    if (!confirm(`Abandonner la séance « ${workout.day.name} » ?${n ? `\n${n} série(s) cochée(s) ne seront pas enregistrées.` : ''}`)) return;
    workout = null; playLog = false; saveDraft(); stopRest(false);
    ui.trainTab = 'dash'; setTab('train'); toast('🗑️ Séance abandonnée');
}
function saveDraft() {
    try { workout ? localStorage.setItem(DRAFT_KEY, JSON.stringify(workout)) : localStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ }
}
function viewWorkout() {
    if (!workout) return '<div class="empty">Aucune séance en cours.</div>';
    return `<div class="bar"><div id="wbar"></div></div>
        <div class="muted" id="wlabel" style="margin:-6px 0 8px"></div>
        <button class="btn" style="margin-bottom:10px" data-act="toPlay">▶ MODE GUIDÉ (exercice par exercice)</button>
        <div class="chips"><button class="chip sm" data-act="toTimer">⏱ Minuteur ›</button></div>
        ${workout.day.items.map(it => {
            const e = getExercise(it.id);
            const sec = e.unit === 's';
            const rows = workout.entries.map((en, idx) => en.exId !== it.id ? '' : en.cardio
                ? `<div class="set cardio"><span>Durée</span>
                    <input type="text" inputmode="numeric" data-idx="${idx}" data-field="minutes" value="${esc(en.minutes)}"><span class="muted">min</span>
                    <button class="check ${en.done ? 'on' : ''}" data-act="check" data-idx="${idx}">✓</button></div>`
                : `<div class="set"><span>${en.setIdx + 1}</span>
                    <input type="text" inputmode="decimal" data-idx="${idx}" data-field="weight" value="${esc(en.weight)}">
                    <input type="text" inputmode="numeric" data-idx="${idx}" data-field="reps" value="${esc(en.reps)}">
                    <button class="check ${en.done ? 'on' : ''}" data-act="check" data-idx="${idx}">✓</button></div>`).join('');
            return `<div class="block"><div class="bhead">${exerciseThumb(e)}<div class="name grow">${esc(e.name)}</div>
                <a class="mini" href="${esc(videoUrl(e))}" target="_blank" rel="noopener noreferrer">▶️ Vidéo</a></div>
                ${it.min ? '' : `<div class="restline">⏱ Repos <select data-exrest="${it.id}">${REST_CHOICES.map(v => `<option value="${v}" ${restFor(it.id) === v ? 'selected' : ''}>${v ? v + ' s' : 'Aucun'}</option>`).join('')}</select></div>`}
                ${it.min ? '' : `<div class="set head"><span>Série</span><span>Kg</span><span>${sec ? 'Sec' : 'Reps'}</span><span>OK</span></div>`}${rows}</div>`;
        }).join('')}
        <button class="link" style="margin-top:10px;color:var(--danger)" data-act="abandon">Abandonner la séance</button>
        ${foot(`<button class="btn" data-act="finish">TERMINER LA SÉANCE</button>`)}`;
}
// ---------- Mode guidé : un exercice / une série à la fois ----------
function nextUndone(from) {
    const n = workout.entries.length;
    for (let k = 1; k <= n; k++) { const j = (from + k) % n; if (!workout.entries[j].done) return j; }
    return -1;
}
function lastTime(exId) {
    for (let k = data.logs.length - 1; k >= 0; k--) {
        const sets = data.logs[k].entries.filter(e => e.exId === exId && e.done);
        if (!sets.length) continue;
        return sets[0].cardio ? `${sets[0].minutes} min` : `${sets.length} × ${Math.max(...sets.map(x => toNum(x.reps)))} à ${Math.max(...sets.map(x => toNum(x.weight)))} kg`;
    }
    return '';
}
function viewPlay() {
    if (!workout) return '<div class="empty">Aucune séance en cours.</div>';
    const E = workout.entries;
    if (E.every(x => x.done)) {
        return `<div class="congrats" style="margin-top:20px"><div class="trophy">🏆</div><div><div class="name">Toutes les séries sont faites !</div><div>Enregistre ta séance pour la retrouver dans l’historique.</div></div></div>
            <button class="btn outline" data-act="toList">VOIR LA LISTE / MODIFIER</button>
            ${foot(`<button class="btn" data-act="finish">TERMINER LA SÉANCE</button>`)}`;
    }
    let i = workout.cur;
    if (!(i >= 0 && i < E.length)) i = workout.cur = Math.max(0, E.findIndex(x => !x.done));
    const en = E[i], e = getExercise(en.exId);
    const items = workout.day.items, exN = items.findIndex(it => it.id === en.exId) + 1;
    const same = E.filter(x => x.exId === en.exId), setN = same.indexOf(en) + 1;
    const nx = nextUndone(i), ne = nx >= 0 && nx !== i ? E[nx] : null;
    const doneCount = E.filter(x => x.done).length;
    const dots = same.map(x => `<i class="${x.done ? 'd' : ''} ${x === en ? 'c' : ''}"></i>`).join('');
    const sec = e.unit === 's';
    const tR = en.tReps !== undefined ? en.tReps : en.reps, tK = en.tKg !== undefined ? en.tKg : en.weight;
    const last = lastTime(en.exId);
    const goal = en.cardio
        ? `<div class="goal"><div class="gl">OBJECTIF</div><div class="gv">${esc(en.minutes)} min</div></div>`
        : `<div class="goal"><div class="gl">OBJECTIF</div><div class="gv">${esc(tR)} ${sec ? 'secondes' : 'répétitions'}</div><div class="gk">${toNum(tK) > 0 ? esc(tK) + ' kg' + (en.up ? ' <b class="up">↑</b>' : en.down ? ' <b class="dn">↓</b>' : '') : 'poids du corps'}</div></div>`;
    const stp = (f, label, d, val) => `<div class="pfield"><label>${label}</label><div class="stepper"><button data-act="pstep" data-f="${f}" data-d="-${d}">−</button><input type="text" inputmode="decimal" data-idx="${i}" data-field="${f}" value="${esc(val)}"><button data-act="pstep" data-f="${f}" data-d="${d}">+</button></div></div>`;
    const fields = playLog
        ? `<div class="logbox"><div class="name center">Ce que tu as réalisé</div>${en.cardio ? stp('minutes', 'Minutes', 1, en.minutes) : stp('reps', sec ? 'Secondes' : 'Répétitions', 1, en.reps) + stp('weight', 'Charge utilisée (kg)', 2.5, en.weight)}</div>`
        : goal + (last ? `<div class="muted center" style="margin-top:6px">Dernière fois : ${esc(last)}</div>` : '');
    const buttons = playLog
        ? `<button class="btn outline" data-act="pback">‹ Retour</button><button class="btn big" data-act="pdone">✓ VALIDER ET REPOS</button>`
        : `<button class="btn big" data-act="pfinish">✓ J’AI FINI ${en.cardio ? 'L’EXERCICE' : 'LA SÉRIE'}</button>`;
    return `<div class="bar"><div style="width:${Math.round((doneCount / E.length) * 100)}%"></div></div>
        <div class="muted center" style="margin:-6px 0 8px">Exercice ${exN} / ${items.length} · ${doneCount} / ${E.length} séries faites</div>
        <div class="pcard2"><div class="fig" style="margin:0">${bodyFigure(exerciseFills(e), { view: exerciseView(e), crop: exerciseCrop(e) })}</div>
            <h2 class="page" style="margin:8px 0 2px">${esc(e.name)}</h2>
            <div class="muted">${en.cardio ? 'Cardio' : `Série ${setN} / ${same.length}`}${en.done ? ' · ✓ déjà faite' : ''}</div>
            <div class="pdots">${dots}</div>
            <a class="mini" href="${esc(videoUrl(e))}" target="_blank" rel="noopener noreferrer">▶️ Voir la vidéo</a>
            <button class="mini" data-act="exercise" data-id="${e.id}">ℹ️ Instructions</button></div>
        ${fields}
        ${playLog ? '' : `<div class="row" style="margin-top:10px"><button class="btn outline" data-act="pnav" data-d="-1">‹ Précédent</button><button class="btn outline" data-act="pnav" data-d="1">Passer ›</button></div>`}
        ${ne ? `<div class="pnext">Ensuite : <b>${esc(getExercise(ne.exId).name)}</b>${ne.cardio ? '' : ` · série ${E.filter(x => x.exId === ne.exId).indexOf(ne) + 1}`}</div>` : ''}
        <div class="chips" style="margin-top:8px"><span class="muted rl">⏱ Repos de cet exercice</span>${REST_CHOICES.map(v => `<button class="chip sm ${restFor(en.exId) === v ? 'active' : ''}" data-act="setExRest" data-v="${v}">${v ? v + ' s' : 'Off'}</button>`).join('')}</div>
        <button class="link" style="margin-top:6px" data-act="toList">☰ Voir la liste complète</button>
        <button class="link" style="margin-top:6px;color:var(--danger)" data-act="abandon">Abandonner la séance</button>
        ${foot(`${buttons}`)}`;
}
function playDone() {
    const i = workout.cur, en = workout.entries[i];
    en.done = true;
    const nx = nextUndone(i);
    workout.cur = nx >= 0 ? nx : i;
    saveDraft();
    buzz(80);
    playLog = false;
    if (nx >= 0 && !en.cardio && restFor(en.exId) > 0) startRest(restFor(en.exId)); else stopRest(false);
    render();
}

function updateWorkoutProgress() {
    if (!workout) return;
    const done = workout.entries.filter(e => e.done).length;
    const pct = Math.round((done / workout.entries.length) * 100);
    const bar = $('wbar'), label = $('wlabel');
    if (bar) bar.style.width = pct + '%';
    if (label) label.textContent = `${done} / ${workout.entries.length} · ${pct}%`;
}
function finishWorkout() {
    const w = workout;
    const done = w.entries.filter(e => e.done).length, total = w.entries.length;
    data.logs.push({ id: String(Date.now()), date: dayKey(), pid: w.ctx.pid, lvl: w.ctx.lvl, idx: w.ctx.idx, name: w.day.name, short: w.day.short || 'perso', done, total, entries: w.entries });
    let msg = Math.round((done / total) * 100) === 100 ? '🏆 Bravo ! Séance complète' : `✅ Séance enregistrée (${Math.round((done / total) * 100)}%)`;
    // la séance planifiée correspondante est « faite »
    let pi = w.ctx.plannedId ? data.planned.findIndex(p => p.id === w.ctx.plannedId) : -1;
    if (pi < 0) pi = data.planned.findIndex(p => p.date === dayKey() && p.name === w.day.name);
    if (pi >= 0) data.planned.splice(pi, 1);
    saveData();
    workout = null; saveDraft(); stopRest(false);
    toast(msg);
    ui.trainTab = 'dash';
    setTab('train');
}
