'use strict';
/* Zyklia – Synchronisation über eine JSON-Datei in einem privaten GitHub-Repo (wie Chronika, Rhythmo).
   Jeder Tag wird einzeln zusammengeführt (neuere Änderung gewinnt), Löschungen über Löschvermerke.
   So kann ein Gerät nie die Einträge eines anderen überschreiben. Jeder Sync ist ein Commit → frühere Stände bleiben abrufbar. */
const Sync = (() => {
  const CFG_KEY = 'zy.sync';
  const DEF = { repo: '', token: '', file: 'zyklia-daten.json' };
  const state = { busy: false, last: 0, error: '', dirty: false };
  let timer = null;

  function cfg() { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(CFG_KEY) || '{}')); } catch (e) { return Object.assign({}, DEF); } }
  function setCfg(c) { try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch (e) { /* privat */ } }
  const enabled = () => { const c = cfg(); return !!(c.repo && c.token); };
  try { state.last = +localStorage.getItem('zy.synced') || 0; } catch (e) { /* privat */ }

  const b64enc = s => { const b = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(bin); };
  const b64dec = s => { const bin = atob(s.replace(/\s/g, '')); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return new TextDecoder().decode(b); };
  const headers = c => ({ Authorization: 'Bearer ' + c.token.trim(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });

  async function gh(c, method, body, ref) {
    const url = 'https://api.github.com/repos/' + c.repo.trim() + '/contents/' + c.file.split('/').map(encodeURIComponent).join('/') + (ref ? '?ref=' + encodeURIComponent(ref) : '');
    return fetch(url, { method, cache: 'no-store', headers: Object.assign(headers(c), body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
  }
  function explain(res) {
    if (res.status === 401) return 'Token ungültig oder abgelaufen';
    if (res.status === 403) return 'Keine Berechtigung (Token braucht „Contents: Read and write“)';
    if (res.status === 404) return 'Repo nicht gefunden (Name prüfen, Token muss Zugriff darauf haben)';
    return 'GitHub-Fehler ' + res.status;
  }
  async function readFile(res) {
    const j = await res.json();
    let text = j.content ? b64dec(j.content) : '';
    if (!text && j.download_url) text = await (await fetch(j.download_url, { cache: 'no-store', headers: headers(cfg()) })).text();
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('Datei im Repo ist kein gültiges JSON'); }
    if (!data || data.format !== 'zyklia-sync') throw new Error('Datei im Repo ist keine Zyklia-Datei');
    return { data, sha: j.sha };
  }

  /* ---- Zusammenführen ---- */
  const TOMB_AGE = 180 * 86400000;
  function merge(L, R) {
    const items = {}, tomb = Object.assign({}, R.tomb || {});
    Object.keys(L.tomb || {}).forEach(k => { tomb[k] = Math.max(tomb[k] || 0, L.tomb[k]); });
    const ids = new Set(Object.keys(L.items || {}).concat(Object.keys(R.items || {})));
    ids.forEach(id => {
      const a = (L.items || {})[id], b = (R.items || {})[id];
      const w = !a ? b : !b ? a : ((b.m || 0) > (a.m || 0) ? b : a);
      if ((tomb[id] || 0) > (w.m || 0)) return;
      items[id] = w;
      delete tomb[id];
    });
    const old = Date.now() - TOMB_AGE;
    Object.keys(tomb).forEach(k => { if (tomb[k] < old) delete tomb[k]; });
    const lm = L.meta || {}, rm = R.meta || {};
    const meta = (rm.m || 0) > (lm.m || 0) ? rm : lm;
    return { items, tomb, meta: JSON.parse(JSON.stringify(meta)) };
  }
  const payload = M => ({ format: 'zyklia-sync', v: 1, saved: Date.now(), items: M.items, tomb: M.tomb, meta: M.meta });
  const sameData = (a, b) => JSON.stringify([a.items, a.tomb, a.meta]) === JSON.stringify([b.items, b.tomb, b.meta]);

  function apply(M) {
    S.items = M.items; S.tomb = M.tomb; S.meta = Object.assign({}, META_DEF, M.meta);
    persist();
  }

  async function run(attempt) {
    const c = cfg();
    const res = await gh(c, 'GET');
    let remote = null, sha = null;
    if (res.status === 200) { const f = await readFile(res); remote = f.data; sha = f.sha; }
    else if (res.status !== 404) throw new Error(explain(res));
    const L = { items: S.items, tomb: S.tomb, meta: S.meta };
    const M = remote ? merge(L, remote) : JSON.parse(JSON.stringify(L));
    const changedLocal = !sameData(M, L);
    if (changedLocal) apply(M);
    if (!remote || !sameData(M, remote)) {
      const put = await gh(c, 'PUT', { message: 'Zyklia Sync', content: b64enc(JSON.stringify(payload(M))), sha: sha || undefined });
      if (put.status === 409 || put.status === 422) {
        if (attempt < 2) return run(attempt + 1);
        throw new Error('Konflikt beim Speichern, bitte nochmal versuchen');
      }
      if (!put.ok) throw new Error(explain(put));
    }
    return { changedLocal, pushed: !remote || !sameData(M, remote) };
  }

  /* manual = bewusst ausgelöst: nur dann gibt es eine Mitteilung */
  async function now(manual) {
    if (!enabled()) return;
    if (state.busy) { state.dirty = true; return; }
    clearTimeout(timer);
    state.busy = true; state.error = ''; ui();
    try {
      const r = await run(0);
      state.last = Date.now();
      try { localStorage.setItem('zy.synced', String(state.last)); } catch (e) { /* privat */ }
      if (r.changedLocal && typeof afterSync === 'function') afterSync();
      if (manual && typeof toast === 'function') toast(r.changedLocal ? 'Neue Daten geladen' : (r.pushed ? 'Gespeichert' : 'Alles aktuell'));
    } catch (e) {
      state.error = (e && e.message === 'Failed to fetch') ? 'Keine Verbindung' : (e && e.message) || 'Unbekannter Fehler';
      if (manual && typeof toast === 'function') toast('Sync fehlgeschlagen: ' + state.error);
    }
    state.busy = false; ui();
    if (state.dirty) { state.dirty = false; schedule(1500); }
  }
  function schedule(ms) { if (!enabled()) return; clearTimeout(timer); timer = setTimeout(() => now(false), ms || 3000); }
  function onSave() { if (enabled()) schedule(3000); }

  async function test(repo, token) {
    const c = Object.assign(cfg(), { repo, token });
    const res = await fetch('https://api.github.com/repos/' + repo.trim(), { headers: headers(c), cache: 'no-store' });
    if (!res.ok) throw new Error(explain(res));
    const j = await res.json();
    if (j.permissions && j.permissions.push === false) throw new Error('Token darf nicht schreiben (Contents: Read and write fehlt)');
    return { private: !!j.private };
  }

  /* ---- Frühere Stände ---- */
  async function backups() {
    const c = cfg();
    const url = 'https://api.github.com/repos/' + c.repo.trim() + '/commits?per_page=100&path=' + encodeURIComponent(c.file);
    const res = await fetch(url, { cache: 'no-store', headers: headers(c) });
    if (!res.ok) throw new Error(explain(res));
    const list = (await res.json()).map(x => ({ sha: x.sha, date: x.commit.committer.date }));
    const today = new Date().toDateString(), out = [], days = {};
    list.forEach(x => {
      const d = new Date(x.date).toDateString();
      if (d === today) { if (out.filter(y => new Date(y.date).toDateString() === today).length < 10) out.push(x); }
      else if (!days[d]) { days[d] = 1; out.push(x); }
    });
    return out;
  }
  async function loadAt(sha) {
    const res = await gh(cfg(), 'GET', null, sha);
    if (res.status !== 200) throw new Error(explain(res));
    return (await readFile(res)).data;
  }
  /* Stand übernehmen: genau die Einträge aus der Sicherung, alles andere gilt als gelöscht */
  async function restore(sha) {
    const b = await loadAt(sha), t = Date.now() + 1;
    const items = {}, tomb = Object.assign({}, S.tomb);
    Object.keys(b.items || {}).forEach(id => { items[id] = Object.assign({}, b.items[id], { m: t }); delete tomb[id]; });
    Object.keys(S.items).forEach(id => { if (!items[id]) tomb[id] = t; });
    apply({ items, tomb, meta: Object.assign({}, b.meta || {}, { m: t }) });
    await now(false);
    return b;
  }

  function ui() { if (typeof syncUi === 'function') syncUi(); }
  return { cfg, setCfg, enabled, state, now, schedule, onSave, test, backups, loadAt, restore, merge };
})();
