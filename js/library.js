'use strict';

/* MuscuPro — Bibliothèque d'exercices : catégories, recherche, fiche exercice, création d'exercice, feuille de filtres.
   (script classique : partage la portée globale avec les autres fichiers de js/) */

// ---------- Exercices ----------
function filtersActive() { return custom.place.length || custom.muscles.length || custom.equipment.length; }
function matchExercise(e, q) {
    return (!custom.place.length || custom.place.includes(e.place)) &&
        (!custom.equipment.length || custom.equipment.includes(e.equipment)) &&
        (!custom.muscles.length || custom.muscles.some(m => MUSCLE_FILTERS[m].some(z => e.main.includes(z)))) &&
        matchQ(e, q);
}
function matchQ(e, q) {
    const words = normalize(q).split(/\s+/).filter(Boolean);
    if (!words.length) return true;
    const hay = normalize(e.name + ' ' + e.group + ' ' + e.equipment);
    return words.every(w => hay.includes(w));
}
function normalize(s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

function exerciseRows(list, limit = 60) {
    const shown = list.slice(0, limit);
    return shown.map(e => `<div class="card" data-act="exercise" data-id="${e.id}">${exerciseThumb(e)}
        <div class="grow"><div class="name">${esc(e.name)}</div><div class="muted">${esc(e.group)} · ${esc(e.place)} · ${esc(e.equipment)}</div></div>
        ${e.custom ? '<span class="tag">perso</span>' : ''}${data.favorites.includes(e.id) ? '<span class="star">★</span>' : ''}<span class="arrow">›</span></div>`).join('') +
        (list.length > shown.length ? `<p class="muted center">${list.length - shown.length} autres exercices : précise ta recherche ou utilise les filtres.</p>` : '') +
        (!list.length ? '<div class="empty">Aucun exercice trouvé.</div>' : '');
}

function viewExercises() {
    const n = custom.place.length + custom.muscles.length + custom.equipment.length;
    return `<div class="row"><input class="input" id="search" type="search" placeholder="🔍 Chercher parmi ${allExercises().length} exercices" value="${esc(ui.q)}" autocomplete="off">
        <button class="btn small outline" data-act="openSheet">⚙︎ ${n ? n : ''}</button></div>
        <button class="btn outline" style="margin:10px 0" data-act="newEx">＋ CRÉER MON EXERCICE</button><div id="exbody">${exerciseBody()}</div>`;
}
function exerciseBody() {
    if (ui.q.trim() || filtersActive()) {
        const list = allExercises().filter(e => matchExercise(e, ui.q));
        const act = [...custom.muscles, ...custom.place, ...custom.equipment];
        const banner = act.length ? `<div class="fbanner"><span>Filtres actifs : <b>${act.map(esc).join(' · ')}</b></span><button data-act="filtersClear">Effacer</button></div>` : '';
        const cta = `<button class="btn" style="margin-bottom:10px" data-act="makeSession">＋ CHOISIR DES EXERCICES POUR UNE SÉANCE</button>`;
        return banner + cta + `<div class="muted" style="margin-bottom:8px">${list.length} exercice${list.length > 1 ? 's' : ''}</div>` + exerciseRows(list);
    }
    const fav = data.favorites.length ? `<div class="gcard plain" data-act="group" data-group="Favoris"><span>⭐ Favoris</span><b>${data.favorites.length}</b></div>` : '';
    const mine = data.customEx.length ? `<div class="gcard plain" data-act="group" data-group="Mes exercices"><span>🛠️ Mes exercices</span><b>${data.customEx.length}</b></div>` : '';
    return `<div class="ggrid">${fav}${mine}${GROUPS.map(g => {
        const fills = {}; g.zones.forEach(z => { fills[z] = MAIN_COLOR; });
        const back = g.zones.every(z => BACK_ONLY.includes(z));
        const lower = g.zones.every(z => ['quads', 'hamstrings', 'glutes', 'calves'].includes(z));
        const nb = allExercises().filter(e => e.group === g.name).length;
        return `<div class="gcard" data-act="group" data-group="${g.name}"><span>${g.name}<small>${nb}</small></span>
            <div class="gfig">${bodyFigure(fills, { view: back ? 'back' : 'front', crop: lower ? 'lower' : 'upper', dark: true })}</div></div>`;
    }).join('')}</div>`;
}
function viewGroup(group) {
    const list = allExercises().filter(e => (group === 'Favoris' ? data.favorites.includes(e.id) : group === 'Mes exercices' ? e.custom : e.group === group) && matchExercise(e, ''));
    return (filtersActive() ? '<div class="muted" style="margin-bottom:8px">Filtres de personnalisation actifs.</div>' : '') + exerciseRows(list, 200);
}

// Fiche exercice : Infos / Muscles / Historique / Progrès
function exerciseSessions(exId) {
    return data.logs.map(l => {
        const sets = l.entries.filter(e => e.exId === exId && e.done);
        return sets.length ? { date: l.date, sets } : null;
    }).filter(Boolean);
}
// Barre d'action fixe de la fiche : ajouter l'exercice à la sélection en cours, ou à une séance
function exerciseFoot(e) {
    if (stack.some(s => s.screen === 'play' || s.screen === 'workout')) { foot(''); return; }   // pas pendant une séance
    if (builder && stack.some(s => s.screen === 'picker')) {
        const on = pick.sel.includes(e.id);
        foot(`<button class="btn" data-act="exPick" data-id="${esc(e.id)}">${on ? '✓ SÉLECTIONNÉ · RETIRER' : '＋ AJOUTER À MA SÉANCE'}</button>`);
    } else foot(`<button class="btn" data-act="addTo" data-id="${esc(e.id)}">＋ AJOUTER À UNE SÉANCE</button>`);
}
function viewExercise(e) {
    exerciseFoot(e);
    const t = ui.exTab;
    const fav = data.favorites.includes(e.id);
    const tabs = `<div class="chips">${['Infos', 'Muscles', 'Historique', 'Progrès'].map(x => `<button class="chip ${t === x ? 'active' : ''}" data-act="ui" data-key="exTab" data-val="${x}">${x}</button>`).join('')}
        <button class="chip fav ${fav ? 'active' : ''}" data-act="fav" data-id="${e.id}" aria-label="Favori">${fav ? '★' : '☆'}</button></div>`;
    const fig = `<div class="fig">${bodyFigure(exerciseFills(e), { view: 'both' })}</div>`;
    const title = `<h2 class="page">${esc(e.name)}</h2><div class="muted">${esc(e.group)} · ${esc(e.place)} · ${esc(e.equipment)}</div>`;
    if (t === 'Infos') {
        const mine = data.videos[e.id];
        return tabs + fig + title +
            `<a class="btn vid" href="${esc(videoUrl(e))}" target="_blank" rel="noopener noreferrer">▶️ ${mine ? 'VOIR MA VIDÉO' : 'VOIR UNE VIDÉO DE L’EXERCICE'}</a>
            <button class="btn outline" style="margin-top:8px" data-act="setVideo" data-id="${e.id}">🔗 ${mine ? 'Changer mon lien vidéo' : 'Coller mon propre lien vidéo'}</button>
            <p class="muted" style="margin-top:6px">${mine ? 'Ton lien personnel est utilisé.' : 'Sans lien personnel, la vidéo s’ouvre sur une recherche YouTube de cet exercice.'}</p>
            <div class="section">Instruction</div>` +
            (e.steps.length ? e.steps.map((s, i) => `<div class="step"><div class="num">${i + 1}</div><div>${esc(s)}</div></div>`).join('') : '<div class="muted">Aucune instruction saisie.</div>') +
            (e.custom ? `<div class="row" style="margin-top:14px"><button class="btn outline" data-act="editEx" data-id="${e.id}">✏️ MODIFIER</button><button class="btn danger" data-act="delEx" data-id="${e.id}">🗑️ SUPPRIMER</button></div>` : '');
    }
    if (t === 'Muscles') {
        const li = (zs, cls) => zs.map(z => `<div class="mrow"><div class="top"><span>${ZONE_LABEL[z]}</span><span class="muted">${cls === 'm' ? 'Principal' : 'Secondaire'}</span></div><div class="track"><div style="width:${cls === 'm' ? 100 : 50}%;background:${cls === 'm' ? MAIN_COLOR : SEC_COLOR}"></div></div></div>`).join('');
        return tabs + fig + title + `<div class="section">Muscles sollicités</div>${li(e.main, 'm')}${li(e.sec, 's')}`;
    }
    const sessions = exerciseSessions(e.id);
    if (t === 'Historique') {
        return tabs + title + (sessions.length ? [...sessions].reverse().map(s => `<div class="hist"><b>${fmtDate(s.date)}</b>
            <div class="muted">${s.sets.map(x => x.cardio ? `${x.minutes} min` : `${x.reps} × ${x.weight || 0} kg`).join(' · ')}</div></div>`).join('')
            : '<div class="empty">Aucune série enregistrée pour cet exercice.</div>');
    }
    const last7 = sessions.slice(-7), labels = last7.map(s => fmtShort(s.date));
    if (e.type === 'cardio') {
        return tabs + title + `<div class="section">Durée (min)</div>` + lineChart([{ values: last7.map(s => Math.max(...s.sets.map(x => toNum(x.minutes)))), color: '#E8A03A' }], labels);
    }
    const kg = last7.map(s => Math.max(...s.sets.map(x => toNum(x.weight))));
    const reps = last7.map(s => Math.max(...s.sets.map(x => toNum(x.reps))));
    const all = sessions.map(s => Math.max(...s.sets.map(x => toNum(x.weight))));
    const rec = all.length ? Math.max(...all) : 0;
    const dTotal = all.length > 1 ? r1(all[all.length - 1] - all[0]) : 0;
    const dLast = all.length > 1 ? r1(all[all.length - 1] - all[all.length - 2]) : 0;
    return tabs + title + `<div class="recline"><span>Record : <b>${rec} kg</b></span><span>${dTotal >= 0 ? '+' : ''}${dTotal} kg</span><span class="delta">${dLast >= 0 ? '+' : ''}${dLast} kg ${dLast >= 0 ? '↑' : '↓'}</span></div>
        <div class="legend"><span style="color:#E8A03A">● kg</span><span style="color:#5D7499">● reps</span></div>` +
        lineChart([{ values: kg, color: '#E8A03A' }, { values: reps, color: '#5D7499' }], labels);
}
function setVideo(id) {
    const v = prompt('Colle ici le lien de la vidéo (YouTube, Instagram, TikTok…).\nLaisse vide pour revenir à la recherche automatique.', data.videos[id] || '');
    if (v === null) return;
    if (!v.trim()) { delete data.videos[id]; saveData(); toast('Lien supprimé'); render(true); return; }
    const u = safeUrl(v);
    if (!u) { toast('⚠️ Lien non valide'); return; }
    data.videos[id] = u; saveData(); toast('✅ Lien enregistré'); render(true);
}

// ---------- Création / modification d'un exercice ----------
function openExForm(e) {
    exf = e
        ? { id: e.id, name: e.name, group: e.group, place: e.place, equipment: e.equipment, main: [...e.main], sec: [...e.sec], steps: e.steps.join('\n'), unit: e.unit === 's' ? 's' : 'reps', video: data.videos[e.id] || '' }
        : { id: null, name: '', group: 'Poitrine', place: 'Salle', equipment: 'Machine', main: [], sec: [], steps: '', unit: 'reps', video: '' };
    go('exform');
}
function viewExForm() {
    const one = (label, key, opts) => `<div class="sl">${label}</div><div class="sc">${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<button class="sch blue ${exf[key] === v ? 'on' : ''}" data-act="efSet" data-key="${key}" data-val="${esc(v)}">${esc(l)}</button>`; }).join('')}</div>`;
    const multi = (label, key, cls) => `<div class="sl">${label}</div><div class="sc">${ZONES.map(z => `<button class="sch ${cls} ${exf[key].includes(z) ? 'on' : ''}" data-act="efZone" data-key="${key}" data-val="${z}">${esc(ZONE_LABEL[z])}</button>`).join('')}</div>`;
    return `<div class="sl" style="margin-top:0">Nom de l’exercice</div>
        <input class="input" data-ef="name" maxlength="60" placeholder="ex. Développé machine convergente" value="${esc(exf.name)}">
        ${one('Catégorie', 'group', GROUP_NAMES)}
        ${one('Lieu', 'place', PLACES)}
        ${one('Équipement', 'equipment', EQUIPMENTS)}
        ${exf.group === 'Cardio' ? '' : multi('Muscles principaux', 'main', 'orange') + multi('Muscles secondaires', 'sec', 'green')}
        ${exf.group === 'Cardio' ? '' : one('Mesure', 'unit', [['reps', 'Répétitions'], ['s', 'Secondes']])}
        <div class="sl">Instructions (une étape par ligne)</div>
        <textarea class="input" data-ef="steps" rows="5" placeholder="Règle le siège…&#10;Pousse sans verrouiller les coudes…">${esc(exf.steps)}</textarea>
        <div class="sl">Lien vidéo (facultatif)</div>
        <input class="input" data-ef="video" type="url" inputmode="url" autocapitalize="off" placeholder="https://…" value="${esc(exf.video)}">
        ${foot(`<button class="btn" data-act="saveEx">ENREGISTRER L’EXERCICE</button>`)}`;
}
function efToggleZone(key, z) {
    const other = key === 'main' ? 'sec' : 'main';
    const i = exf[key].indexOf(z);
    if (i >= 0) exf[key].splice(i, 1); else { exf[key].push(z); exf[other] = exf[other].filter(x => x !== z); }
}
function saveEx() {
    const name = exf.name.trim();
    if (!name) { toast('⚠️ Donne un nom à l’exercice'); return; }
    if (exf.group !== 'Cardio' && !exf.main.length) { toast('⚠️ Choisis au moins un muscle principal'); return; }
    if (allExercises().some(e => e.id !== exf.id && normalize(e.name) === normalize(name))) { toast('⚠️ Ce nom existe déjà'); return; }
    const ex = cleanEx({ id: exf.id || 'x' + Date.now().toString(36), name, group: exf.group, place: exf.place, equipment: exf.equipment, main: exf.group === 'Cardio' ? [] : exf.main, sec: exf.group === 'Cardio' ? [] : exf.sec, steps: exf.steps.split('\n'), unit: exf.unit });
    const i = data.customEx.findIndex(x => x.id === ex.id);
    if (i >= 0) data.customEx[i] = ex; else data.customEx.push(ex);
    setCustomExercises(data.customEx);
    const u = safeUrl(exf.video);
    if (exf.video.trim() && !u) toast('⚠️ Exercice enregistré, mais le lien vidéo n’est pas valide');
    if (u) data.videos[ex.id] = u; else delete data.videos[ex.id];
    saveData();
    exf = null; ui.exTab = 'Infos'; tab = 'exercises';
    stack = [{ screen: 'exercises' }, { screen: 'exercise', params: { id: ex.id } }];
    render();
    toast('✅ Exercice enregistré');
}
function deleteEx(id) {
    if (!confirm('Supprimer cet exercice ? Il sera aussi retiré de tes séances.')) return;
    data.customEx = data.customEx.filter(e => e.id !== id);
    setCustomExercises(data.customEx);
    data.favorites = data.favorites.filter(x => x !== id);
    delete data.videos[id];
    data.sessions.forEach(s => { s.items = s.items.filter(it => it.id !== id); });
    saveData(); setTab('exercises'); toast('🗑️ Exercice supprimé');
}

// ---------- Feuille de personnalisation ----------
function openSheet() {
    let s = $('sheet');
    if (!s) { s = document.createElement('div'); s.id = 'sheet'; document.body.appendChild(s); }
    renderSheet();
}
function renderSheet() {
    const s = $('sheet'); if (!s) return;
    const group = (label, key, opts, cls) => `<div class="sl">${label}</div><div class="sc">${opts.map(o => `<button class="sch ${cls} ${custom[key].includes(o) ? 'on' : ''}" data-act="sheetChip" data-key="${key}" data-val="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
    s.innerHTML = `<div class="sheet-bg" data-act="closeSheet"></div><div class="sheet-box"><div class="grip"></div><div class="sheethead"><h3>Personnalise tes entraînements</h3><button class="btn small" data-act="closeSheet">FINI</button></div>
        ${group('Lieu d’entraînement', 'place', PLACES, 'blue')}
        ${group('Muscles sollicités', 'muscles', Object.keys(MUSCLE_FILTERS), 'green')}
        ${group('Équipement utilisé', 'equipment', EQUIPMENTS, 'orange')}
        <div class="row" style="margin-top:16px"><button class="btn outline" data-act="sheetClear">EFFACER</button><button class="btn" data-act="closeSheet">FINI</button></div></div>`;
    a11y(s);
}
function closeSheet() { const s = $('sheet'); if (s) s.remove(); render(); }

function makeSession() {
    builder = { id: null, name: '', items: [] };
    const g = custom.muscles.length === 1 && GROUP_NAMES.includes(custom.muscles[0]) ? custom.muscles[0] : 'Tous';
    pick = newPick({ q: ui.q, group: g, equip: custom.equipment.length === 1 ? custom.equipment[0] : 'Tous', place: custom.place.length === 1 ? custom.place[0] : 'Tous' });
    go('builder'); go('picker');
}
