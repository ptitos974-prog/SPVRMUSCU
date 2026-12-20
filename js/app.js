'use strict';

/* MuscuPro — Point d'entrée : événements (délégation) et démarrage.
   (script classique : partage la portée globale avec les autres fichiers de js/) */

// ---------- Événements (délégation : un seul écouteur) ----------
document.addEventListener('click', e => {
    initAudio();
    const tabBtn = e.target.closest('#tabs button');
    if (tabBtn) { const s = $('sheet'); if (s) s.remove(); const m = $('modal'); if (m) { m.remove(); modal = null; } setTab(tabBtn.dataset.tab); return; }
    if (e.target.closest('#back')) { back(); return; }
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const d = el.dataset;
    switch (d.act) {
        case 'ui': ui[d.key] = d.val; render(); break;
        case 'day': go('day', { ...srcFrom(d), plannedId: d.pl || null }); break;
        case 'start': startWorkout(d); break;
        case 'abandon': abandonWorkout(); break;
        case 'resume': playLog = false; go('play'); break;
        case 'toList': playLog = false; stack.pop(); go('workout'); break;
        case 'toPlay': stack.pop(); go('play'); break;
        case 'exercise': ui.exTab = 'Infos'; go('exercise', { id: d.id }); break;
        case 'group': go('group', { group: d.group }); break;
        case 'fav': {
            const i = data.favorites.indexOf(d.id);
            if (i >= 0) data.favorites.splice(i, 1); else data.favorites.push(d.id);
            saveData(); render(true); break;
        }
        case 'pfinish': playLog = true; initAudio(); render(); break;
        case 'pback': playLog = false; render(); break;
        case 'setExRest': { if (workout) { workout.rests = workout.rests || {}; workout.rests[workout.entries[workout.cur].exId] = Number(d.v); saveDraft(); render(true); } break; }
        case 'pdone': playDone(); break;
        case 'pnav': { playLog = false; const n = workout.entries.length; workout.cur = (workout.cur + Number(d.d) + n) % n; saveDraft(); render(); break; }
        case 'pstep': {
            const en = workout.entries[workout.cur], f = d.f;
            en[f] = String(Math.max(0, Math.round((toNum(en[f]) + Number(d.d)) * 10) / 10)); saveDraft(); render(true); break;
        }
        case 'check': {
            const en = workout.entries[Number(d.idx)]; en.done = !en.done; el.classList.toggle('on', en.done); saveDraft(); updateWorkoutProgress();
            if (en.done && !en.cardio && restFor(en.exId) > 0 && workout.entries.some(x => !x.done)) startRest(restFor(en.exId));
            break;
        }
        case 'finish': {
            if (!workout.entries.some(x => x.done) && !confirm('Aucune série cochée. Enregistrer quand même ?')) break;
            finishWorkout(); break;
        }
        case 'month': { const m = new Date(calCursor.y, calCursor.m + Number(d.d), 1); calCursor = { y: m.getFullYear(), m: m.getMonth() }; render(true); break; }
        case 'progLevel': ui.progLevel = Number(d.v); render(true); break;
        case 'program': if (current().screen === 'program') stack.pop(); go('program', { pid: d.pid, lvl: Number(d.lvl) }); break;
        case 'planLvl': { const dv = ($('mdate') || {}).value; if (dv) modal.date = dv; modal.lvl = Number(d.v); openModal(modal); break; }
        case 'toMeasures': ui.analysisTab = 'measures'; setTab('analysis'); break;
        case 'openSheet': openSheet(); break;
        case 'closeSheet': closeSheet(); break;
        case 'sheetChip': {
            const list = custom[d.key], i = list.indexOf(d.val);
            if (i >= 0) list.splice(i, 1); else list.push(d.val);
            renderSheet(); break;
        }
        case 'sheetClear': custom = { place: [], muscles: [], equipment: [] }; renderSheet(); break;
        case 'makeSession': makeSession(); break;
        case 'filtersClear': custom = { place: [], muscles: [], equipment: [] }; render(true); break;
        case 'addWeight': addWeight(); break;
        case 'addMeasure': addMeasure(); break;
        case 'forceUpdate': forceUpdate(); break;
        case 'export': exportData(); break;
        case 'import': importData(); break;
        case 'reset': resetAll(); break;

        // Mes séances
        case 'newSession': openBuilder(null); break;
        case 'editSession': { const s = data.sessions.find(x => x.id === d.mine); if (s) { stack.pop(); openBuilder(s); } break; }
        case 'delSession': deleteSession(d.mine); break;
        case 'saveCustom': if (customDay) { stack.pop(); builder = { id: null, name: '', items: customDay.items.map(i => ({ ...i })) }; go('builder'); } break;
        case 'addEx': pick = newPick(); go('picker'); break;
        case 'pickSet': pick[d.key] = d.val; render(true); break;
        case 'pickReset': pick = newPick({ sel: pick.sel }); render(true); break;
        case 'pickToggle': {
            const i = pick.sel.indexOf(d.id);
            if (i >= 0) pick.sel.splice(i, 1); else pick.sel.push(d.id);
            el.classList.toggle('sel', i < 0);
            document.querySelectorAll('.pdone').forEach(b => { b.textContent = `AJOUTER (${pick.sel.length})`; });
            const pc = $('pcount'); if (pc) pc.textContent = pickCount(pickList().length);
            if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur();
            break;
        }
        case 'pickDone': pickDone(); break;
        case 'pickInfo': pick.scroll = $('view').scrollTop; ui.exTab = 'Infos'; go('exercise', { id: d.id }); break;   // la sélection est conservée
        case 'exPick': {   // depuis la fiche : (dé)sélectionner l'exercice puis revenir au sélecteur
            const i = pick.sel.indexOf(d.id);
            if (i >= 0) pick.sel.splice(i, 1); else pick.sel.push(d.id);
            toast(i >= 0 ? 'Retiré de la sélection' : `✅ Sélectionné (${pick.sel.length})`);
            back(); break;
        }
        case 'addTo': openModal({ type: 'addto', id: d.id }); break;
        case 'addToNew': { const id = modal.id; const mEl = $('modal'); if (mEl) mEl.remove(); modal = null; startSessionWith(id); break; }
        case 'addToMine': {
            const r = addExerciseToSession(d.mine, modal.id), s = data.sessions.find(x => x.id === d.mine);
            if (r === 'added') { toast(`✅ Ajouté à « ${s.name} »`); closeModal(); }
            else if (r === 'dup') toast('Cet exercice est déjà dans cette séance');
            break;
        }
        case 'bmove': {
            const i = Number(d.i), j = i + Number(d.d);
            if (j >= 0 && j < builder.items.length) { [builder.items[i], builder.items[j]] = [builder.items[j], builder.items[i]]; render(true); }
            break;
        }
        case 'bdel': builder.items.splice(Number(d.i), 1); render(true); break;
        case 'saveSession': saveSession(); break;

        // Mes exercices
        case 'newEx': openExForm(null); break;
        case 'editEx': { const x = getExercise(d.id); if (x && x.custom) openExForm(x); break; }
        case 'delEx': deleteEx(d.id); break;
        case 'efSet': exf[d.key] = d.val; render(true); break;
        case 'efZone': efToggleZone(d.key, d.val); render(true); break;
        case 'saveEx': saveEx(); break;
        case 'setVideo': setVideo(d.id); break;

        // Planning
        case 'calDay': openModal({ type: 'day', date: d.date }); break;
        case 'openPlan': openModal({ type: 'pick', date: d.date || dayKey(), lvl: Number(ui.progLevel) || 0 }); break;
        case 'planDay': { const src = srcFrom(d); openModal({ type: 'plan', src, name: srcName(src), date: dayKey() }); break; }
        case 'planSet': { const o = planOptions(modal.lvl || 0)[Number(d.i)]; if (o && addPlanned(($('mdate') || {}).value || '', o.src, o.name)) closeModal(); break; }
        case 'planCreate': {   // créer sa propre séance pour la date choisie
            const dv = ($('mdate') || {}).value || modal.date;
            if (!/^\d{4}-\d{2}-\d{2}$/.test(dv) || dv < dayKey()) { toast('⚠️ Choisis une date à partir d’aujourd’hui'); break; }
            const mEl = $('modal'); if (mEl) mEl.remove(); modal = null;
            openBuilder(null); builder.planDate = dv; render(); break;
        }
        case 'planConfirm': if (addPlanned(($('mdate') || {}).value || '', modal.src, modal.name)) closeModal(); break;
        case 'planDel': data.planned = data.planned.filter(p => p.id !== d.id); saveData(); openModal(modal); break;
        case 'planGo': { const p = data.planned.find(x => x.id === d.id); if (p) { const m = $('modal'); if (m) m.remove(); modal = null; go('day', { ...p.src, plannedId: p.id }); } break; }
        case 'closeModal': closeModal(); break;

        // Minuteurs
        case 'toTimer': go('timer'); break;
        case 'setRest': data.settings.rest = Number(d.v); saveData(); render(true); break;
        case 'toggleSet': data.settings[d.k] = !data.settings[d.k]; saveData(); render(true); if (d.k === 'sound' && data.settings.sound) { initAudio(); beep(880, 0.15); } break;
        case 'restAdd': if (rest) { rest.end += Number(d.d) * 1000; if (Number(d.d) > 0) rest.total += Number(d.d); rest.shown = -1; restTick(); } break;
        case 'restStop': stopRest(false); break;

        // Historique et programmation d'une semaine
        case 'delLog': deleteLog(d.id); break;
        case 'weekFrom': if (scheduleWeek(d.pid, Number(d.lvl), ui.weekOffset)) { ui.trainTab = 'dash'; setTab('train', true); } break;
    }
});

document.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset && t.dataset.exrest && workout) { workout.rests = workout.rests || {}; workout.rests[t.dataset.exrest] = Number(t.value); saveDraft(); }
});
document.addEventListener('keydown', e => {
    const t = e.target;
    if (e.key === 'Enter' && t.tagName === 'INPUT' && ['pq', 'search'].includes(t.id)) { t.blur(); return; }
    // éléments cliquables (div role=button) : Entrée / Espace comme un bouton
    if ((e.key === 'Enter' || e.key === ' ') && t.getAttribute && t.getAttribute('role') === 'button' && t.dataset.act) { e.preventDefault(); t.click(); }
});

function syncSearch(t) {
    if (t.id === 'search') { if (t.value !== ui.q) { ui.q = t.value; $('exbody').innerHTML = exerciseBody(); } return true; }
    if (t.id === 'pq') { if (t.value !== pick.q) { pick.q = t.value; $('pbody').innerHTML = pickRows(); } return true; }
    return false;
}
['keyup', 'change', 'search', 'compositionend'].forEach(n => document.addEventListener(n, e => syncSearch(e.target)));

document.addEventListener('input', e => {
    const t = e.target, ds = t.dataset || {};
    if (syncSearch(t)) return;
    if (ds.field && workout) { workout.entries[Number(ds.idx)][ds.field] = t.value.replace(',', '.'); saveDraft(); return; }
    if (ds.bf && builder) { builder[ds.bf] = t.value; return; }
    if (ds.bi !== undefined && builder) { builder.items[Number(ds.bi)][ds.bk] = t.value.replace(',', '.'); return; }
    if (ds.ef && exf) { exf[ds.ef] = t.value; }
});

// ---------- Démarrage ----------
loadData();
try {   // séance interrompue : proposée sur le tableau de bord
    const dr = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    if (isObj(dr) && isObj(dr.day) && Array.isArray(dr.entries) && Array.isArray(dr.day.items) && dr.day.items.every(it => getExercise(it.id)) && dr.entries.every(x => isObj(x) && getExercise(x.exId))) workout = dr;
} catch (e) { /* ignore */ }
render();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController && !window.__reloaded) { window.__reloaded = true; location.reload(); }
    });
}
