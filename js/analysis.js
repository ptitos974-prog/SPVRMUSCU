'use strict';

/* MuscuPro — Analyse (statistiques, muscles, mensurations), réglages et sauvegarde / import / export.
   (script classique : partage la portée globale avec les autres fichiers de js/) */

// ---------- Analyse ----------
function viewAnalysis() {
    const sub = ui.analysisTab;
    const head = tabsRow([['stats', 'Statistiques'], ['muscles', 'Muscles'], ['measures', 'Mensurations']], sub, 'analysisTab');
    return head + (sub === 'muscles' ? viewMuscles() : sub === 'measures' ? viewMeasures() : viewStats());
}

function weeklySeries(fn) {   // 8 semaines calendaires (lundi → dimanche)
    const out = [], monday = weekStart();
    for (let w = 7; w >= 0; w--) {
        const start = new Date(monday); start.setDate(monday.getDate() - w * 7);
        const end = new Date(start); end.setDate(start.getDate() + 6);
        const logs = data.logs.filter(l => l.date >= dayKey(start) && l.date <= dayKey(end));
        out.push({ label: w === 0 ? 'Cette sem.' : fmtShort(dayKey(start)), value: fn(logs) });
    }
    return out;
}
const tonnage = logs => logs.reduce((s, l) => s + l.entries.reduce((a, e) => a + (e.done && !e.cardio ? toNum(e.reps) * toNum(e.weight) : 0), 0), 0);

function viewStats() {
    const sets = data.logs.reduce((s, l) => s + l.done, 0);
    const recs = allExercises().filter(e => e.type === 'force').map(e => ({ e, kg: Math.max(0, ...exerciseSessions(e.id).map(s => Math.max(...s.sets.map(x => toNum(x.weight))))) }))
        .filter(r => r.kg > 0).sort((a, b) => b.kg - a.kg).slice(0, 6);
    return `<div class="stats">
        <div class="stat"><b>${data.logs.length}</b><span class="muted">séances</span></div>
        <div class="stat"><b>${sets}</b><span class="muted">séries faites</span></div>
        <div class="stat"><b>${Math.round(tonnage(data.logs)).toLocaleString('fr-FR')}</b><span class="muted">kg soulevés</span></div>
        <div class="stat"><b>${data.logs.length ? Math.round(data.logs.reduce((s, l) => s + logPct(l), 0) / data.logs.length) : 0}%</b><span class="muted">réussite moyenne</span></div></div>
        <div class="section">Séances par semaine (depuis le lundi indiqué)</div>${barChart(weeklySeries(l => l.length), 'var(--primary)')}
        <div class="section">Volume par semaine (kg)</div>${barChart(weeklySeries(l => Math.round(tonnage(l))), 'var(--accent)')}
        <div class="section">Records</div>${recs.length ? recs.map(r => `<div class="card" data-act="exercise" data-id="${r.e.id}">${exerciseThumb(r.e)}<div class="grow"><div class="name">${esc(r.e.name)}</div></div><b>${r.kg} kg</b></div>`).join('') : '<div class="empty">Tes records apparaîtront ici.</div>'}` + viewBackup();
}

function zoneScores() {
    const now = new Date(); let logs = data.logs;
    if (ui.period === 'last') logs = logs.slice(-1);
    else if (ui.period !== 'all') { const from = new Date(now); from.setDate(now.getDate() - (ui.period === 'week' ? 6 : 29)); logs = logs.filter(l => l.date >= dayKey(from)); }
    const sc = {};
    logs.forEach(l => l.entries.forEach(en => {
        if (!en.done) return;
        const e = getExercise(en.exId); if (!e) return;
        const w = en.cardio ? Math.max(1, toNum(en.minutes) / 10) : 1;
        e.main.forEach(z => { sc[z] = (sc[z] || 0) + w; });
        e.sec.forEach(z => { sc[z] = (sc[z] || 0) + w * 0.5; });
    }));
    return sc;
}
function viewMuscles() {
    const seg = tabsRow([['last', 'Dernière'], ['week', '7 jours'], ['month', '30 jours'], ['all', 'Tout']], ui.period, 'period');
    const sc = zoneScores();
    const total = Object.values(sc).reduce((a, b) => a + b, 0);
    if (!total) return seg + '<div class="empty">Termine une séance pour voir la répartition musculaire sur cette période.</div>';
    const max = Math.max(...Object.values(sc));
    const fills = {}, labels = {};
    Object.entries(sc).forEach(([z, v]) => { fills[z] = heatColor(v / max); labels[z] = Math.round((v / total) * 100) + '%'; });
    const groups = {};
    Object.entries(sc).forEach(([z, v]) => { const g = ZONE_GROUP[z]; groups[g] = (groups[g] || 0) + v; });
    const items = Object.entries(groups).sort((a, b) => b[1] - a[1]).map(([g, v]) => ({ label: g, value: v, color: GROUP_COLORS[g] || '#999' }));
    return seg + `<div class="seg small">${[['front', 'Face'], ['back', 'Dos']].map(([v, l]) => `<button class="${ui.bodyView === v ? 'on' : ''}" data-act="ui" data-key="bodyView" data-val="${v}">${l}</button>`).join('')}</div>
        <div class="fig tall">${bodyFigure(fills, { view: ui.bodyView, labels: Object.fromEntries(Object.entries(labels).filter(([z]) => SHAPES[ui.bodyView][z])) })}</div>
        <div class="section">Répartition par groupe</div>
        <div class="donutwrap">${donut(items)}<div class="dleg">${items.map(i => `<div><i style="background:${i.color}"></i>${i.label} <b>${Math.round((i.value / total) * 100)}%</b></div>`).join('')}</div></div>
        <div class="section">Détail par muscle</div>
        ${Object.entries(sc).sort((a, b) => b[1] - a[1]).map(([z, v]) => `<div class="mrow"><div class="top"><span>${ZONE_LABEL[z]}</span><span class="muted">${Math.round((v / total) * 100)}%</span></div><div class="track"><div style="width:${(v / max) * 100}%"></div></div></div>`).join('')}`;
}

function viewMeasures() {
    const ws = data.weights, last = ws[ws.length - 1], prev = ws[ws.length - 2];
    const latest = t => { const l = data.measures.filter(m => m.type === t); return [l[l.length - 1], l[l.length - 2]]; };
    return `<div class="section" style="margin-top:6px">Mon poids</div>
        <div>${last ? `Poids actuel : <b>${last.kg} kg</b> ${prev ? `<span class="muted">(${last.kg - prev.kg > 0 ? '+' : ''}${r1(last.kg - prev.kg)} kg)</span>` : ''}` : '<span class="muted">Aucune mesure</span>'}</div>
        <div class="row" style="margin:10px 0"><input class="input" id="wInput" type="text" inputmode="decimal" placeholder="ex. 72,5 kg"><button class="btn small" data-act="addWeight">AJOUTER</button></div>
        ${last ? lineChart([{ values: ws.slice(-10).map(w => w.kg), color: '#4FB3B0' }], ws.slice(-10).map(w => fmtShort(w.date)), { area: true }) : ''}
        <div class="section">Mensurations (cm)</div>
        <div class="row" style="margin-bottom:10px"><select class="input" id="mType">${MEASURE_TYPES.map(t => `<option ${t === measureType ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <input class="input" id="mInput" type="text" inputmode="decimal" placeholder="cm"><button class="btn small" data-act="addMeasure">OK</button></div>
        ${MEASURE_TYPES.map(t => { const [l, p] = latest(t); return `<div class="card static"><div class="grow"><div class="name">${t}</div><div class="muted">${l ? fmtDate(l.date) : 'Aucune mesure'}</div></div>
            <b>${l ? l.value + ' cm' : '—'}</b>${l && p ? `<span class="pct ${l.value <= p.value ? 'ok' : ''}">${l.value - p.value > 0 ? '+' : ''}${r1(l.value - p.value)}</span>` : ''}</div>`; }).join('')}`;
}
function addWeight() {
    const v = parseFloat(String($('wInput').value).replace(',', '.'));
    if (!Number.isFinite(v) || v < 20 || v > 400) { toast('⚠️ Entre un poids en kg'); return; }
    const today = dayKey();
    data.weights = [...data.weights.filter(w => w.date !== today), { date: today, kg: v }].sort((a, b) => a.date.localeCompare(b.date));
    saveData(); toast('✅ Poids enregistré'); render();
}
function addMeasure() {
    const v = parseFloat(String($('mInput').value).replace(',', '.'));
    const type = $('mType').value; measureType = type;
    if (!Number.isFinite(v) || v < 5 || v > 300) { toast('⚠️ Entre une mesure en cm'); return; }
    const today = dayKey();
    data.measures = [...data.measures.filter(m => !(m.type === type && m.date === today)), { date: today, type, value: v }].sort((a, b) => a.date.localeCompare(b.date));
    saveData(); toast('✅ Mesure enregistrée'); render();
}

// ---------- Réglages (tableau de bord) et sauvegarde (Analyse) ----------
function viewSettings() {
    const st = data.settings;
    return `<div class="section">Réglages de séance</div>
        <div class="sl" style="margin-top:0">Repos par défaut entre les séries <span class="muted">(réglable aussi exercice par exercice)</span></div>
        <div class="sc">${REST_CHOICES.map(v => `<button class="sch blue ${st.rest === v ? 'on' : ''}" data-act="setRest" data-v="${v}">${v ? v + ' s' : 'Désactivé'}</button>`).join('')}</div>
        <div class="sc" style="margin-top:10px"><button class="sch green ${st.sound ? 'on' : ''}" data-act="toggleSet" data-k="sound">🔔 Sons : ${st.sound ? 'oui' : 'non'}</button>
        <button class="sch green ${st.vibrate ? 'on' : ''}" data-act="toggleSet" data-k="vibrate">📳 Vibration : ${st.vibrate ? 'oui' : 'non'}</button></div>
        <p class="muted" style="margin-top:6px">La vibration n’est pas disponible sur iPhone (les sons le sont).</p>
        <div class="section">Version</div>
        <p class="muted">MuscuPro ${APP_VERSION} · ${allExercises().length} exercices</p>
        <button class="btn outline small" data-act="forceUpdate">🔄 Forcer la mise à jour</button>
        <p class="notice">⚠️ Échauffe-toi avant chaque séance, choisis des charges que tu maîtrises et arrête-toi en cas de douleur. Ces repères sont indicatifs et ne remplacent pas l’avis d’un coach ou d’un médecin.</p>`;
}
function viewBackup() {
    let kb = 0;
    try { kb = Math.round((localStorage.getItem(STORAGE_KEY) || '').length / 1024); } catch (e) { /* ignore */ }
    return `<div class="section">Sauvegarde</div>
        <p class="muted">Tes données sont enregistrées uniquement sur cet appareil. Exporte-les de temps en temps pour ne rien perdre (changement de téléphone, effacement des données de Safari).</p>
        <p class="muted">Taille actuelle : ${kb} Ko${kb > 3500 ? ' ⚠️ proche de la limite du navigateur : exporte puis allège tes données.' : ''}</p>
        <div class="row" style="margin-top:8px"><button class="btn outline" data-act="export">📤 Exporter</button><button class="btn outline" data-act="import">📥 Importer</button></div>
        <button class="link" style="margin-top:10px;color:var(--danger)" data-act="reset">Tout effacer</button>`;
}
async function forceUpdate() {
    toast('Mise à jour…');
    try {
        if ('serviceWorker' in navigator) (await navigator.serviceWorker.getRegistrations()).forEach(r => r.unregister());
        if (window.caches) (await caches.keys()).forEach(k => caches.delete(k));
    } catch (e) { /* ignore */ }
    setTimeout(() => { location.href = location.pathname + '?u=' + Date.now(); }, 600);
}
function exportData() {
    const json = JSON.stringify({ ...data, exportDate: new Date().toISOString(), version: DATA_VERSION }, null, 2);
    const name = `muscupro-${dayKey()}.json`;
    (async () => {
        try {
            const file = new File([json], name, { type: 'application/json' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'MuscuPro' }); return; }
        } catch (e) { if (e && e.name === 'AbortError') return; }
        try {
            const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
            const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000); toast('📤 Données exportées');
        } catch (e) { toast('❌ Export impossible'); }
    })();
}
function importData() {
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.json,application/json';
    input.onchange = ev => {
        const f = ev.target.files[0]; if (!f) return;
        const r = new FileReader();
        r.onload = e => {
            try {
                const raw = JSON.parse(e.target.result);
                if (!isObj(raw) || !Array.isArray(raw.logs)) { toast('❌ Fichier invalide'); return; }
                if (toNum(raw.version, 1) > DATA_VERSION) { toast('❌ Fichier créé par une version plus récente'); return; }
                const next = sanitize(raw);   // validation complète avant d'écrire quoi que ce soit
                if (!confirm(`Remplacer tes données actuelles par celles du fichier (${next.logs.length} séance(s) enregistrée(s), ${next.sessions.length} séance(s) perso) ?`)) { setCustomExercises(data.customEx); return; }
                data = next; saveData(); workout = null; saveDraft(); setTab('train'); toast('📥 Données importées');
            } catch (err) { toast('❌ Erreur à l’import'); }
        };
        r.readAsText(f);
    };
    input.click();
}
function resetAll() {
    if (!confirm('Effacer tout : historique, mesures, séances et exercices personnels ?')) return;
    data = freshData(); setCustomExercises([]);
    workout = null; saveDraft(); stopRest(false); saveData(); setTab('train'); toast('🗑️ Données effacées');
}
