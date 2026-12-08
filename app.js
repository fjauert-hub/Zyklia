'use strict';
/* Zyklia – Oberfläche */
const $ = s => document.querySelector(s);
const ic = n => Icons.svg(n);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VERSION = 'Zyklia v3';

const UI = { tab: 'today', month: null, day: null, setup: null, lastTab: null };
try { const t = localStorage.getItem('zy.ui.tab'); if (['today', 'cal', 'hist', 'more'].includes(t)) UI.tab = t; } catch (e) { /* privat */ }

const mqWide = matchMedia('(min-width: 1000px)');
const wide = () => mqWide.matches;

/* ---------- Format ---------- */
const fmtShort = d => { const x = pd(d); return x.getDate() + '.' + (x.getMonth() + 1) + '.'; };
const fmtDate = d => { const x = pd(d); return x.getDate() + '. ' + MONTHS[x.getMonth()] + (x.getFullYear() !== new Date().getFullYear() ? ' ' + x.getFullYear() : ''); };
const fmtDay = d => DAYS[dow(d)] + ', ' + fmtDate(d);
const tage = n => n + (n === 1 ? ' Tag' : ' Tage');
function rel(d) {
  const n = dayDiff(todayStr(), d);
  if (n === 0) return 'heute';
  if (n === 1) return 'morgen';
  if (n === -1) return 'gestern';
  return n > 0 ? 'in ' + n + ' Tagen' : 'vor ' + (-n) + ' Tagen';
}
const range = (a, b) => { const x = pd(a), y = pd(b); return x.getMonth() === y.getMonth() ? x.getDate() + '.–' + fmtDate(b) : fmtShort(a) + ' – ' + fmtDate(b); };

/* Anzeigephase: Ist „Eisprung & fruchtbares Fenster“ ausgeblendet, gehört der Eisprungtag optisch zur Follikelphase */
const showFert = () => S.meta.fertile !== false;
const dispPhase = p => (p.phase === 'ov' && !showFert()) ? 'fol' : p.phase;
function phCls(p) {
  if (!p) return '';
  if (p.phase === 'mens') return 'ph-mens';
  if (showFert() && p.phase === 'ov') return 'ph-ov';
  if (showFert() && p.fertile) return 'ph-fert';
  return 'ph-' + dispPhase(p);
}

/* ---------- Hinweis ---------- */
let toastTimer = null;
function toast(msg, label, fn) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  const hide = () => { clearTimeout(toastTimer); t.classList.remove('show'); toastTimer = setTimeout(() => { t.hidden = true; }, 350); };
  if (label && fn) {
    const b = document.createElement('button');
    b.className = 'toast-act'; b.textContent = label;
    b.addEventListener('click', e => { e.stopPropagation(); hide(); fn(); });
    t.appendChild(b);
  }
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hide, label ? 5000 : 2600);
}

/* ---------- Sheet ---------- */
function openSheet(html, cls) {
  const sh = $('#sheet');
  $('#sheetBody').innerHTML = html;
  sh.className = (cls || '') + (wide() ? ' modal' : '');
  sh.hidden = false;
  $('#sheet .panel').scrollTop = 0;
  requestAnimationFrame(() => sh.classList.add('open'));
}
function updateSheet(html) { const p = $('#sheet .panel'), y = p.scrollTop; $('#sheetBody').innerHTML = html; p.scrollTop = y; }
function closeSheet() {
  const sh = $('#sheet');
  if (sh.hidden) return;
  sh.classList.remove('open');
  UI.day = null; UI.setup = null;
  setTimeout(() => { if (!sh.classList.contains('open')) { sh.hidden = true; $('#sheetBody').innerHTML = ''; } }, 380);
}
const sheetOpen = () => !$('#sheet').hidden && $('#sheet').classList.contains('open');
const closeBtn = () => '<button class="close" data-act="close" aria-label="Schließen">' + ic('xmark') + '</button>';

/* ---------- Speichern ---------- */
function save() { persist(); Sync.onSave(); }
function afterSync() {
  if (UI.day && sheetOpen()) updateSheet(dayHtml(UI.day));
  if (!(document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))) render(true);
}

/* ---------- Sync-Hinweise (wie in Kochkompass, Chronika, Lingora, Rhythmo) ---------- */
const ago = t => {
  if (!t) return 'noch nie';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'gerade eben';
  if (s < 3600) return 'vor ' + Math.round(s / 60) + ' Min.';
  if (s < 86400) return 'vor ' + Math.round(s / 3600) + ' Std.';
  return new Date(t).toLocaleDateString('de-DE');
};
function syncWarn() {
  if (!Sync.enabled()) return '<button class="card warnbar" data-act="syncsetup">' + ic('warn') + '<span class="grow">Daten nicht gesichert<small>Nur auf diesem Gerät gespeichert. Tippen, um den Sync einzurichten.</small></span>' + ic('chevRight') + '</button>';
  if (Sync.state.error && Date.now() - Sync.state.last > 2 * 864e5) return '<button class="card warnbar" data-act="syncsetup">' + ic('warn') + '<span class="grow">' + (Sync.state.last ? 'Seit ' + Math.max(2, Math.floor((Date.now() - Sync.state.last) / 864e5)) + ' Tagen nicht gesichert' : 'Noch nie gesichert') + '<small>' + esc(Sync.state.error) + '. Tippen für Details.</small></span>' + ic('chevRight') + '</button>';
  return '';
}
function syncUi() {
  const b = $('#syncBtn');
  if (b) {
    const on = Sync.enabled();
    b.dataset.act = on ? 'syncnow' : 'syncsetup';
    b.innerHTML = ic(!on || (Sync.state.error && !Sync.state.busy) ? 'warn' : 'sync');
    b.classList.toggle('err', !on || (!!Sync.state.error && !Sync.state.busy));
    b.classList.toggle('spin', !!Sync.state.busy);
    b.title = !on ? 'Nicht gesichert – Sync einrichten' : Sync.state.error ? 'Sync-Fehler: ' + Sync.state.error : 'Synchronisieren (zuletzt ' + ago(Sync.state.last) + ')';
  }
  const st = $('#syStatus');
  if (st) st.textContent = Sync.state.busy ? 'Synchronisiere …' : Sync.state.error ? 'Fehler: ' + Sync.state.error : 'Zuletzt: ' + ago(Sync.state.last);
}

/* ---------- Bausteine ---------- */
const FLOW_BTNS = [['', 'Keine', 'dropOff', ''], ['spot', 'Schmier', 'dropSmall', 'fl-spot'], ['light', 'Leicht', 'drop', 'fl-light'], ['medium', 'Mittel', 'drop', 'fl-medium'], ['heavy', 'Stark', 'drop', 'fl-heavy']];
function flowPick(d) {
  const f = flowOn(d);
  return '<div class="flowpick" role="group" aria-label="Blutung">' + FLOW_BTNS.map(([v, name, icon, cls]) =>
    '<button class="' + cls + (f && f === v ? ' on' : '') + '" data-act="flow" data-d="' + d + '" data-v="' + v + '" aria-pressed="' + (f === v) + '">' + ic(icon) + name + '</button>').join('') + '</div>' +
    (f === 'p' ? '<p class="hint">Blutung eingetragen, Stärke offen. Tippe an, wie stark sie war.</p>' : '');
}
const PH_ICON = { mens: 'dropFill', fol: 'circle', ov: 'egg', lut: 'circle' };
function phaseCard(p, d) {
  const k = dispPhase(p), P = PHASES[k];
  const est = !(k === 'mens' && isBleed(p.flow));
  let h = '<div class="phase-card"><span class="sw ph-' + k + '">' + ic(PH_ICON[k]) + '</span><span class="grow"><b>' + P.name + '</b>' + (est && k !== 'ov' ? '<span class="pill ph-' + k + '">geschätzt</span>' : '') + '<p>' + P.text + '</p></span></div>';
  if (showFert() && p.fertile) h += '<div class="phase-card"><span class="sw ph-fert">' + ic('sparkles') + '</span><span class="grow"><b>Fruchtbares Fenster</b><span class="pill ph-fert">geschätzt</span><p>' + FERTILE_TEXT + '</p></span></div>';
  return h;
}

const LATE_CARD = '<div class="phase-card"><span class="sw c-orange">' + Icons.svg('today') + '</span><span class="grow"><b>Periode später als erwartet</b><p>Die Phasen lassen sich gerade nicht sinnvoll schätzen, weil die Periode später kommt als nach deinen bisherigen Zyklen erwartet. Sobald du den ersten Blutungstag einträgst, beginnt ein neuer Zyklus und alle Vorhersagen passen sich an.</p></span></div>';

/* Zyklus-Ring: ein Segment pro Tag, eingefärbt nach Phase */
function dialSvg(c) {
  const len = c.len, R = 104, C = 130, gap = len > 45 ? 0.6 : 1.4;
  const pt = a => { const r = a * Math.PI / 180; return (C + R * Math.sin(r)).toFixed(2) + ' ' + (C - R * Math.cos(r)).toFixed(2); };
  let s = '<svg viewBox="0 0 260 260" role="img" aria-label="Zyklustag ' + c.cday + ' von etwa ' + len + '"><circle class="track" cx="130" cy="130" r="' + R + '"/>';
  for (let i = 0; i < len; i++) {
    const d = addDays(c.start, i), p = phaseOf(d);
    const a0 = i / len * 360 + gap / 2, a1 = (i + 1) / len * 360 - gap / 2;
    s += '<path class="seg ' + phCls(p) + (d > c.today ? ' fut' : '') + '" style="animation-delay:' + Math.round(i * 600 / len) + 'ms" d="M' + pt(a0) + ' A' + R + ' ' + R + ' 0 0 1 ' + pt(a1) + '"/>';
  }
  const at = (c.cday - 0.5) / len * 360 * Math.PI / 180;
  s += '<circle class="now" cx="' + (C + R * Math.sin(at)).toFixed(2) + '" cy="' + (C - R * Math.cos(at)).toFixed(2) + '" r="13"/></svg>';
  return s;
}

/* ---------- Heute ---------- */
function todayHtml() {
  let h = syncWarn();
  const c = current();
  if (!c) {
    return h + '<div class="card empty-card welcome">' + '<span class="big">' + ic('drop') + '</span><h3>Willkommen bei Zyklia</h3>' +
      '<p class="muted">Trag den Beginn deiner letzten Periode ein. Zyklia zeigt dir dann, in welcher Phase deines Zyklus du bist und wann die nächste Periode zu erwarten ist.</p>' +
      '<button class="btn primary" data-act="setup">' + ic('plus') + 'Letzte Periode eintragen</button></div>' +
      '<p class="note center">' + ic('lock') + ' Deine Daten bleiben auf diesem Gerät und, wenn du willst, in deinem eigenen privaten GitHub-Repo.</p>';
  }
  const k = dispPhase(c);
  let head, sub;
  if (c.late >= 0) {
    head = '<h3 class="late">' + (c.late === 0 ? 'Periode heute erwartet' : 'Periode ' + tage(c.late) + ' später als erwartet') + '</h3>';
    sub = c.late === 0 ? 'Voraussichtlich heute, ' + fmtDate(c.today) : 'Erwartet war der ' + fmtDate(c.expected);
  } else if (c.inPeriod) {
    head = '<h3>Periode · Tag ' + c.cday + '</h3>';
    sub = 'Nächste voraussichtlich am ' + fmtDate(c.next);
  } else {
    const n = dayDiff(c.today, c.next);
    head = '<h3>' + (n === 1 ? 'Periode morgen' : 'Periode in ' + n + ' Tagen') + '</h3>';
    sub = 'Voraussichtlich am ' + fmtDate(c.next) + (c.early !== c.lateEnd ? '<br>bisher zwischen ' + fmtShort(c.early) + ' und ' + fmtShort(c.lateEnd) : '');
  }
  h += '<div class="card hero"><div class="dial">' + dialSvg(c) + '<div class="center"><small class="muted">Zyklustag</small><b>' + c.cday + '</b>' + (c.late >= 1 ? '<span class="ph late">verspätet</span>' : '<span class="ph ph-' + k + '">' + PHASES[k].short + '</span>') + (showFert() && c.late < 0 && c.fertile && k !== 'ov' ? '<span class="ph ph-fert fz">fruchtbar</span>' : '') + '</div></div>' + head + '<p>' + sub + '</p></div>';
  h += '<div class="card"><div class="cardhead">Blutung heute<small>' + fmtDate(c.today) + '</small></div>' + flowPick(c.today) + '</div>';
  h += '<h2>Aktuelle Phase</h2><div class="card">' + (c.late >= 1 ? LATE_CARD : phaseCard(c, c.today)) + '</div>';
  /* Als Nächstes */
  const u = upcoming(), rows = [];
  if (u.next) rows.push([u.next, '<span class="sw ph-mens">' + ic('dropFill') + '</span>', 'Nächste Periode', fmtDay(u.next)]);
  if (showFert() && u.ov) {
    const fRun = u.fStart <= c.today;
    rows.push([fRun ? c.today : u.fStart, '<span class="sw ph-fert">' + ic('sparkles') + '</span>', 'Fruchtbares Fenster', fRun ? 'noch bis ' + fmtDay(u.ov) : range(u.fStart, u.ov), fRun ? 'jetzt' : null]);
    rows.push([u.ov, '<span class="sw ph-ov">' + ic('egg') + '</span>', 'Eisprung (geschätzt)', fmtDay(u.ov)]);
  }
  rows.sort((a, b) => a[0] < b[0] ? -1 : 1);
  if (rows.length) {
    h += '<h2>Als Nächstes</h2><div class="list">' + rows.map(r => '<button class="irow" data-act="day" data-v="' + r[0] + '">' + r[1] + '<span class="grow"><b>' + r[2] + '</b><small>' + r[3] + '</small></span><span class="rel">' + (r[4] || rel(r[0])) + '</span>' + ic('chevRight') + '</button>').join('') + '</div>';
  }
  h += '<p class="note center dim">Vorhersagen sind Schätzungen aus deinen bisherigen Zyklen.</p>';
  return h;
}

/* ---------- Kalender ---------- */
function calCell(d, today) {
  const p = phaseOf(d), f = flowOn(d), cls = ['d'];
  if (d > today) cls.push('fut');
  if (d === today) cls.push('today');
  let st = '';
  if (isBleed(f)) { cls.push('bleed'); const lv = { light: 0.4, medium: 0.72, heavy: 1, p: 0.72 }[f]; st = ' style="--fo:' + lv + '"'; if (f === 'light') cls.push('lo'); }
  else if (f === 'spot') cls.push('spot');
  else if (p && p.predBleed) cls.push('pred');
  if (p && showFert() && !isBleed(f)) {
    if (p.phase === 'ov') cls.push('ov');
    if (p.fertile) { cls.push('fert'); if (d === addDays(p.ov, -FERTILE_BEFORE) || dow(d) === 0) cls.push('fs'); if (d === p.ov || dow(d) === 6) cls.push('fe'); }
  }
  const lbl = fmtDay(d) + (f ? ', ' + FLOWS[f].name : '') + (p ? ', ' + PHASES[dispPhase(p)].name : '');
  return '<button class="' + cls.join(' ') + '" data-act="day" data-v="' + d + '"' + st + ' aria-label="' + esc(lbl) + '"><em></em><i></i>' + (f === 'spot' ? '<b class="sp"></b>' : '') + '<span>' + pd(d).getDate() + '</span></button>';
}
function calHtml() {
  const today = todayStr();
  if (!UI.month) UI.month = today.slice(0, 7);
  const [y, m] = UI.month.split('-').map(Number), first = ds(new Date(y, m - 1, 1)), days = new Date(y, m, 0).getDate();
  let h = '<div class="cal-nav"><b>' + MONTHS[m - 1] + ' ' + y + '</b>' + (UI.month !== today.slice(0, 7) ? '<button class="btn small" data-act="mtoday">Heute</button>' : '') +
    '<button class="ibtn" data-act="mprev" aria-label="Voriger Monat">' + ic('chevLeft') + '</button><button class="ibtn" data-act="mnext" aria-label="Nächster Monat">' + ic('chevRight') + '</button></div>';
  h += '<div class="card cal">' + DAYS_SHORT.map(x => '<span class="wd">' + x + '</span>').join('');
  for (let i = 0; i < dow(first); i++) h += '<span class="d out"></span>';
  for (let i = 0; i < days; i++) h += calCell(addDays(first, i), today);
  h += '</div>';
  h += '<div class="card legend"><span><i class="l-bleed"></i>Periode</span><span><i class="l-pred"></i>Periode erwartet</span>' +
    (showFert() ? '<span><i class="l-fert"></i>Fruchtbares Fenster</span><span><i class="l-ov"></i>Eisprung (geschätzt)</span>' : '') + '</div>';
  h += '<p class="note center">Tippe auf einen Tag, um die Blutung einzutragen.</p>';
  return h;
}
function shiftMonth(n) { const [y, m] = UI.month.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); UI.month = d.getFullYear() + '-' + pad(d.getMonth() + 1); render(true); }

/* Tag ansehen und eintragen */
function dayHtml(d) {
  const today = todayStr(), p = phaseOf(d);
  let info;
  if (!p) info = 'Vor deinem ersten Eintrag';
  else {
    const k = dispPhase(p);
    info = 'Zyklustag ' + p.cday + ' · ' + PHASES[k].name.replace(' (geschätzt)', '') + (showFert() && p.fertile && k !== 'ov' ? ' · fruchtbares Fenster' : '');
  }
  let h = closeBtn() + '<div class="daynav"><button class="ibtn" data-act="dayprev" aria-label="Vortag">' + ic('chevLeft') + '</button><span class="grow"><b>' +
    (Math.abs(dayDiff(today, d)) <= 1 ? rel(d).replace(/^./, c => c.toUpperCase()) : DAYS[dow(d)]) + '</b><small class="muted">' + fmtDate(d) + '</small></span>' +
    '<button class="ibtn" data-act="daynext" aria-label="Nächster Tag">' + ic('chevRight') + '</button></div>';
  if (d <= today) h += '<div class="card"><div class="cardhead">Blutung</div>' + flowPick(d) + '</div>';
  else h += '<p class="note">Vorhersage aus deinen bisherigen Zyklen. Eintragen kannst du ab dem Tag selbst.</p>';
  h += '<h2>' + esc(info) + '</h2>';
  if (p) h += '<div class="card">' + phaseCard(p, d) + '</div>';
  return h;
}
function daySheet(d) { UI.day = d; openSheet(dayHtml(d)); }

/* ---------- Verlauf ---------- */
function histHtml() {
  const st = stats(), c = current();
  let h = '';
  h += '<div class="stats">' +
    '<div class="stat ph-mens">' + ic('cycle') + '<b>' + st.avgCycle + '<small>Tage</small></b><small>Ø Zykluslänge' + (st.fromData ? '' : ' (Ausgangswert)') + '</small></div>' +
    '<div class="stat ph-mens">' + ic('dropFill') + '<b>' + st.avgPeriod + '<small>Tage</small></b><small>Ø Periodendauer</small></div>' +
    '<div class="stat ph-fol">' + ic('chart') + '<b>' + (st.valid.length >= 2 ? st.minC + '–' + st.maxC : '–') + '</b><small>Kürzester bis längster Zyklus</small></div>' +
    '<div class="stat ph-lut">' + ic('history') + '<b>' + st.cycles.length + '</b><small>Vollständige Zyklen eingetragen</small></div></div>';
  if (st.valid.length < 2) h += '<p class="note">Ab zwei vollständigen Zyklen rechnet Zyklia mit deinen eigenen Werten statt mit den Ausgangswerten.</p>';
  if (!c) return h + '<button class="btn add-wide" data-act="setup">' + ic('plus') + 'Letzte Periode eintragen</button>';
  const maxL = Math.max(35, c.cday, ...st.cycles.map(x => x.len));
  h += '<h2>Zyklen</h2><div class="list">';
  const pl = st.last.len, now = c.cday;
  h += '<button class="cyc" data-act="cyc" data-v="' + st.last.start + '"><span class="top"><b>Aktueller Zyklus</b><small class="muted">seit ' + fmtDate(st.last.start) + '</small><span>Tag ' + now + '</span></span>' +
    '<span class="cbar" style="width:' + (now / maxL * 100).toFixed(1) + '%"><i class="m" style="width:' + (Math.min(pl, now) / now * 100).toFixed(1) + '%"></i><i class="run" style="flex:1"></i></span></button>';
  st.cycles.slice().reverse().forEach((x, i) => {
    const ok = x.len >= 15 && x.len <= 60;
    h += '<button class="cyc" data-act="cyc" data-v="' + x.start + '"><span class="top"><b>' + range(x.start, x.end) + '</b><span>' + tage(x.len) + '</span></span>' +
      '<span class="cbar" style="width:' + (Math.min(x.len, maxL) / maxL * 100).toFixed(1) + '%;animation-delay:' + Math.min(i * 0.04, 0.4) + 's"><i class="m" style="width:' + (Math.min(x.period.len, x.len) / x.len * 100).toFixed(1) + '%"></i><i class="r" style="flex:1"></i></span>' +
      '<small class="muted">Periode ' + tage(x.period.len) + (ok ? '' : ' · nicht im Durchschnitt (ungewöhnlich lang oder kurz, evtl. fehlt ein Eintrag)') + '</small></button>';
  });
  h += '</div><button class="btn add-wide" data-act="addpast">' + ic('plus') + 'Frühere Periode nachtragen</button>';
  return h;
}

/* ---------- Mehr ---------- */
function stepper(k, unit) {
  return '<span class="stepper"><button data-act="step" data-k="' + k + '" data-v="-1" aria-label="Weniger">' + ic('minus') + '</button><b>' + S.meta[k] + ' ' + unit + '</b><button data-act="step" data-k="' + k + '" data-v="1" aria-label="Mehr">' + ic('plus') + '</button></span>';
}
function moreHtml() {
  const st = stats();
  let h = '<h2>Ausgangswerte</h2><div class="list">' +
    '<div class="lrow"><span class="grow"><b>Zykluslänge</b></span>' + stepper('cycleLen', 'Tage') + '</div>' +
    '<div class="lrow"><span class="grow"><b>Periodendauer</b></span>' + stepper('periodLen', 'Tage') + '</div></div>' +
    '<p class="note">' + (st.fromData ? 'Zyklia rechnet gerade mit deinem Durchschnitt aus ' + (st.valid.length === 1 ? 'einem Zyklus' : st.valid.length + ' Zyklen') + ': ' + tage(st.avgCycle) + '. ' : '') +
    'Die Ausgangswerte gelten, solange noch kein vollständiger Zyklus eingetragen ist.</p>';
  h += '<h2>Anzeige</h2><div class="list"><div class="lrow"><span class="grow"><b>Eisprung & fruchtbares Fenster</b><small>Geschätzt aus deinen Zyklen</small></span><label class="switch"><input type="checkbox" data-metab="fertile"' + (showFert() ? ' checked' : '') + '><i></i></label></div></div>';
  /* Sync */
  const c = Sync.cfg(), on = Sync.enabled();
  h += '<h2>Synchronisierung</h2>';
  if (on) {
    h += '<div class="list">' +
      '<div class="lrow"><span class="grow">Repo<small>' + esc(c.repo) + ' · ' + esc(c.file) + '</small></span><span class="badge ok">' + ic('check') + 'Verbunden</span></div>' +
      '<div class="lrow"><span class="grow">Status<small id="syStatus"></small></span></div>' +
      '<button class="lrow act" data-act="syncnow">' + ic('sync') + '<span class="grow">Jetzt synchronisieren</span></button>' +
      '<button class="lrow act" data-act="backups">' + ic('history') + '<span class="grow">Frühere Stände</span>' + ic('chevRight') + '</button>' +
      '<button class="lrow act danger" data-act="syncoff">' + ic('xmark') + '<span class="grow">Verbindung trennen</span></button></div>' +
      '<p class="note">Alles wird automatisch in deinem privaten Repo gespeichert. Jede Änderung ist dort ein Commit, du kannst also jeden früheren Stand zurückholen.</p>';
  } else {
    h += '<div class="card form">' +
      '<label class="field-label" for="syRepo">Privates Repo</label><input id="syRepo" type="text" placeholder="name/zyklia-daten" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(c.repo) + '">' +
      '<label class="field-label" for="syTok">Token</label><input id="syTok" type="password" placeholder="github_pat_…" autocomplete="off" value="">' +
      '<button class="btn primary full" data-act="syncon">' + ic('link') + 'Verbinden</button></div>' +
      '<p class="note">Fine-grained Token mit Zugriff nur auf das Daten-Repo und „Contents: Read and write“. Der Token bleibt nur auf diesem Gerät gespeichert. Öffentliche Repos lehnt Zyklia ab.</p>';
  }
  h += '<h2>Sicherung</h2><div class="list">' +
    '<button class="lrow act" data-act="export">' + ic('download') + '<span class="grow">Als Datei sichern</span></button>' +
    '<label class="lrow act">' + ic('upload') + '<span class="grow">Aus Datei ergänzen</span><input id="importFile" type="file" accept="application/json,.json" hidden></label>' +
    '<button class="lrow act danger" data-act="wipe">' + ic('trash') + '<span class="grow">Alle Einträge löschen</span></button></div>';
  h += '<h2>Grundlagen</h2><div class="list"><button class="lrow act" data-act="how">' + ic('book') + '<span class="grow">So rechnet Zyklia · Quellen</span>' + ic('chevRight') + '</button></div>' +
    '<p class="note">Eisprung, fruchtbares Fenster und Vorhersagen sind Schätzungen. Sie sind nicht zur Verhütung geeignet.</p>';
  return h + '<p class="note center">' + VERSION + '</p>';
}
function howSheet() {
  const h = closeBtn() + '<h2 class="stitle">So rechnet Zyklia</h2><div class="card help">' +
    '<h4>Zyklus</h4><p>Ein Zyklus beginnt am ersten Tag der Blutung (Zyklustag 1) und endet am Tag vor der nächsten Periode. Schmierblutung allein beginnt keine neue Periode; ein einzelner Tag ohne Eintrag innerhalb einer Periode wird überbrückt.</p>' +
    '<p>In einer Auswertung von über 600.000 Zyklen lag die durchschnittliche Länge bei etwa 29 Tagen, mit deutlichen Unterschieden zwischen Personen und von Zyklus zu Zyklus. Als typisch gelten nach FIGO Zyklen von 24 bis 38 Tagen und Blutungen bis 8 Tage.</p>' +
    '<h4>Vorhersage</h4><p>Die nächste Periode berechnet Zyklia aus dem Durchschnitt deiner letzten bis zu sechs Zyklen (Zyklen unter 15 oder über 60 Tagen bleiben außen vor, meist fehlt dann ein Eintrag). Die Spanne zeigt deinen kürzesten und längsten Zyklus. Solange noch kein vollständiger Zyklus eingetragen ist, gelten deine Ausgangswerte.</p>' +
    '<h4>Eisprung</h4><p>Die Phase nach dem Eisprung (Lutealphase) ist vergleichsweise konstant und dauert meist 12 bis 14 Tage; Unterschiede in der Zykluslänge entstehen vor allem in der Phase davor (Follikelphase). Zyklia schätzt den Eisprung deshalb 13 Tage vor der erwarteten nächsten Periode. Ohne Messungen (z. B. LH-Test oder Temperatur) bleibt das eine Schätzung.</p>' +
    '<h4>Fruchtbares Fenster</h4><p>' + FERTILE_TEXT.replace(' Es ist hier geschätzt.', '') + ' Auch bei regelmäßigen Zyklen schwankt sein Zeitpunkt deutlich.</p>' +
    '<h4>Phasen</h4>' + ['mens', 'fol', 'ov', 'lut'].map(k => '<p><b>' + PHASES[k].name.replace(' (geschätzt)', '') + ':</b> ' + PHASES[k].text.replace(' Der Tag ist hier aus deinen bisherigen Zyklen geschätzt.', '') + '</p>').join('') +
    '</div><h2>Quellen</h2><div class="card src">' + SOURCES.map(s => '<p><a href="' + s.url + '" target="_blank" rel="noopener">' + esc(s.title) + '</a></p>').join('') + '</div>' +
    '<p class="note">Zyklia ist ein Tagebuch zur Übersicht, kein Medizinprodukt. Vorhersagen sind nicht zur Verhütung geeignet.</p>';
  openSheet(h, 'tall');
}

/* ---------- Periode eintragen (Start und frühere Perioden) ---------- */
function setupSheet(past) {
  UI.setup = { past: !!past, start: '', plen: S.meta.periodLen, clen: S.meta.cycleLen };
  drawSetup(true);
}
function drawSetup(first) {
  const u = UI.setup, today = todayStr();
  const step = (k, min, max) => '<span class="stepper"><button data-act="sstep" data-k="' + k + '" data-v="-1" aria-label="Weniger"' + (u[k] <= min ? ' disabled' : '') + '>' + ic('minus') + '</button><b>' + tage(u[k]) + '</b><button data-act="sstep" data-k="' + k + '" data-v="1" aria-label="Mehr"' + (u[k] >= max ? ' disabled' : '') + '>' + ic('plus') + '</button></span>';
  let h = closeBtn() + '<h2 class="stitle">' + (u.past ? 'Frühere Periode nachtragen' : 'Letzte Periode') + '</h2><div class="card form">' +
    '<label class="field-label" for="suStart">' + (u.past ? 'Erster Tag der Blutung' : 'Wann hat deine letzte Periode begonnen?') + '</label>' +
    '<input id="suStart" type="date" max="' + today + '" value="' + u.start + '"></div>' +
    '<div class="list"><div class="lrow"><span class="grow"><b>Dauer der Blutung</b><small>ungefähr</small></span>' + step('plen', 1, 12) + '</div>' +
    (u.past ? '' : '<div class="lrow"><span class="grow"><b>Übliche Zykluslänge</b><small>Unsicher? Dann bei 28 lassen</small></span>' + step('clen', 18, 60) + '</div>') + '</div>' +
    '<div class="sheet-acts"><button class="btn primary" data-act="setupsave"' + (u.start ? '' : ' disabled') + '>' + ic('check') + 'Eintragen</button></div>' +
    '<p class="note">Die Tage werden als Blutung ohne Stärke eingetragen. Im Kalender kannst du jeden Tag einzeln ändern.</p>';
  if (first) openSheet(h); else updateSheet(h);
}
function saveSetup() {
  const u = UI.setup, today = todayStr();
  if (!u.start || u.start > today) return;
  for (let i = 0; i < u.plen; i++) { const d = addDays(u.start, i); if (d > today) break; if (!flowOn(d)) setFlow(d, 'p'); }
  if (!u.past) setMeta({ cycleLen: u.clen, periodLen: u.plen, setup: true });
  save();
  const st = u.start;
  closeSheet(); UI.month = st.slice(0, 7); render(true);
  toast(u.past ? 'Periode eingetragen' : 'Los geht\'s – Zyklustag ' + (dayDiff(st, today) + 1));
}

/* ---------- Frühere Stände (wie in Kochkompass, Chronika, Lingora, Rhythmo) ---------- */
function openBackups() {
  openSheet(closeBtn() + '<h2 class="stitle">Frühere Stände</h2><p class="note">Lade …</p>');
  Sync.backups().then(list => {
    updateSheet(closeBtn() + '<h2 class="stitle">Frühere Stände</h2>' +
      '<p class="note">Ein Stand ersetzt alle Einträge durch die aus der Sicherung. Auch das wird wieder gespeichert, du kannst es also rückgängig machen.</p>' +
      '<div class="list">' + list.map((x, i) => '<button class="lrow act" data-act="restore" data-v="' + x.sha + '"><span class="grow">' + new Date(x.date).toLocaleString('de-DE', { dateStyle: 'full', timeStyle: 'short' }) + (i === 0 ? '<small>aktueller Stand</small>' : '') + '</span>' + ic('chevRight') + '</button>').join('') + '</div>');
  }).catch(e => { updateSheet(closeBtn() + '<h2 class="stitle">Frühere Stände</h2><p class="note">Fehler: ' + esc(e.message) + '</p>'); });
}

/* ---------- Render ---------- */
const TITLES = { today: 'Heute', cal: 'Kalender', hist: 'Verlauf', more: 'Mehr' };
function render(keep) {
  const tab = UI.tab, main = $('#main');
  document.body.dataset.screen = tab;
  document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  $('#title').textContent = TITLES[tab];
  $('#sub').textContent = tab === 'today' ? fmtDay(todayStr()) : '';
  const y = main.scrollTop;
  const html = tab === 'today' ? todayHtml() : tab === 'cal' ? calHtml() : tab === 'hist' ? histHtml() : moreHtml();
  main.innerHTML = '<div class="view' + (UI.lastTab !== tab ? ' rise' : '') + '">' + html + '</div>';
  if (keep && UI.lastTab === tab) main.scrollTop = y; else main.scrollTop = 0;
  UI.lastTab = tab;
  Icons.hydrate(main);
  syncUi();
}
function go(tab) { UI.tab = tab; if (tab === 'cal') UI.month = UI.month || todayStr().slice(0, 7); try { localStorage.setItem('zy.ui.tab', tab); } catch (e) { /* privat */ } render(); }

/* ---------- Klicks ---------- */
document.addEventListener('click', e => {
  const tabBtn = e.target.closest('[data-tab]');
  if (tabBtn) { if (tabBtn.dataset.tab === 'cal') UI.month = todayStr().slice(0, 7); go(tabBtn.dataset.tab); return; }
  if (e.target.classList.contains('backdrop')) { closeSheet(); return; }
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const act = el.dataset.act, v = el.dataset.v;
  switch (act) {
    case 'close': closeSheet(); break;
    case 'setup': setupSheet(false); break;
    case 'addpast': setupSheet(true); break;
    case 'sstep': { const u = UI.setup, k = el.dataset.k; u[k] = Math.max(k === 'clen' ? 18 : 1, Math.min(k === 'clen' ? 60 : 12, u[k] + +v)); drawSetup(); break; }
    case 'setupsave': saveSetup(); break;
    case 'addtoday': daySheet(todayStr()); break;
    case 'day': daySheet(v); break;
    case 'dayprev': case 'daynext': UI.day = addDays(UI.day, act === 'dayprev' ? -1 : 1); updateSheet(dayHtml(UI.day)); break;
    case 'flow': {
      const d = el.dataset.d, was = flowOn(d), startsNew = isBleed(v) && !isBleed(was) && !periods().some(p => d >= p.start && d <= addDays(p.end, 2));
      if (was === v || (!was && !v)) break;
      setFlow(d, v || null); save();
      if (UI.day && sheetOpen()) updateSheet(dayHtml(UI.day));
      render(true);
      if (startsNew && d === todayStr()) toast('Periode eingetragen · Zyklustag 1');
      break;
    }
    case 'mprev': shiftMonth(-1); break;
    case 'mnext': shiftMonth(1); break;
    case 'mtoday': UI.month = todayStr().slice(0, 7); render(true); break;
    case 'cyc': UI.month = v.slice(0, 7); go('cal'); break;
    case 'step': { const k = el.dataset.k, lim = k === 'cycleLen' ? [18, 60] : [1, 12]; setMeta({ [k]: Math.max(lim[0], Math.min(lim[1], S.meta[k] + +v)) }); save(); render(true); break; }
    case 'how': howSheet(); break;
    case 'wipe':
      if (!Object.keys(S.items).length) { toast('Keine Einträge vorhanden'); break; }
      if (confirm('Alle ' + Object.keys(S.items).length + ' Einträge löschen?' + (Sync.enabled() ? ' Das gilt auch für den Sync; über „Frühere Stände“ lassen sie sich zurückholen.' : ' Ohne Sicherung lässt sich das nicht rückgängig machen.'))) {
        Object.keys(S.items).forEach(id => setFlow(S.items[id].date, null));
        setMeta({ setup: false }); save(); render(true); toast('Alle Einträge gelöscht');
      }
      break;

    /* Sync */
    case 'syncnow': Sync.now(true); break;
    case 'syncsetup': go('more'); setTimeout(() => { const r = $('#syRepo'); if (r) { r.scrollIntoView({ block: 'center' }); r.focus(); } else { const s = $('#syStatus'); if (s) s.scrollIntoView({ block: 'center' }); } }, 30); break;
    case 'syncon': {
      const repo = $('#syRepo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, ''), tok = $('#syTok').value.trim();
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !tok) { toast('Bitte Repo (name/repo) und Token eingeben'); break; }
      el.disabled = true;
      Sync.test(repo, tok).then(r => {
        if (!r.private) { el.disabled = false; toast('Das Repo ist öffentlich. Bitte ein privates Repo verwenden.'); return; }
        Sync.setCfg(Object.assign(Sync.cfg(), { repo, token: tok }));
        render(true); syncUi(); Sync.now(true);
      }).catch(err => { el.disabled = false; toast(err.message); });
      break;
    }
    case 'backups': openBackups(); break;
    case 'restore':
      Sync.loadAt(v).then(b => {
        const n = Object.values(b.items || {}).filter(x => x.t === 'day').length;
        if (!confirm('Diesen Stand übernehmen? Er enthält ' + n + ' Einträge. Deine aktuellen Daten werden ersetzt.')) return;
        return Sync.restore(v).then(() => { closeSheet(); render(true); toast('Früherer Stand wiederhergestellt'); });
      }).catch(err => toast(err.message));
      break;
    case 'syncoff': if (confirm('Verbindung trennen? Die Daten auf diesem Gerät bleiben erhalten.')) { Sync.setCfg(Object.assign(Sync.cfg(), { repo: '', token: '' })); syncUi(); render(true); } break;
    case 'export': {
      const blob = new Blob([JSON.stringify({ format: 'zyklia-sync', v: 1, saved: Date.now(), items: S.items, tomb: S.tomb, meta: S.meta }, null, 1)], { type: 'application/json' });
      const url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = 'zyklia-' + todayStr() + '.json';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      break;
    }
  }
});

/* Eingaben */
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'suStart' && UI.setup) { UI.setup.start = t.value && t.value <= todayStr() ? t.value : ''; const b = $('[data-act="setupsave"]'); if (b) b.disabled = !UI.setup.start; }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.metab) { setMeta({ [t.dataset.metab]: t.checked }); save(); render(true); return; }
  if (t.id === 'importFile' && t.files[0]) {
    const f = t.files[0], rd = new FileReader();
    rd.onload = () => {
      try {
        const d = JSON.parse(rd.result);
        if (!d || d.format !== 'zyklia-sync') throw new Error('Keine Zyklia-Datei');
        const M = Sync.merge({ items: S.items, tomb: S.tomb, meta: S.meta }, d);
        S.items = M.items; S.tomb = M.tomb; S.meta = Object.assign({}, META_DEF, M.meta);
        save(); render(true); toast('Daten ergänzt');
      } catch (err) { toast(err.message); }
    };
    rd.readAsText(f);
    t.value = '';
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeSheet();
  if (UI.day && sheetOpen() && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { UI.day = addDays(UI.day, e.key === 'ArrowLeft' ? -1 : 1); updateSheet(dayHtml(UI.day)); }
});
$('#main').addEventListener('scroll', e => { $('#top').classList.toggle('scrolled', e.target.scrollTop > 4); }, { passive: true });

/* Sheet wie bei iOS mit dem Finger nach unten wegziehen */
(function sheetDrag() {
  const sh = $('#sheet'), panel = sh.querySelector('.panel');
  let y0 = 0, dy = 0, on = false, live = false, t0 = 0;
  panel.addEventListener('touchstart', e => {
    on = false;
    if (sh.classList.contains('modal') || e.touches.length > 1) return;
    if (!e.target.closest('.grab-zone') && (panel.scrollTop > 0 || e.target.closest('input, textarea, select'))) return;
    on = true; live = false; y0 = e.touches[0].clientY; dy = 0; t0 = Date.now();
  }, { passive: true });
  panel.addEventListener('touchmove', e => {
    if (!on) return;
    dy = e.touches[0].clientY - y0;
    if (!live) { if (dy < -4 || panel.scrollTop > 0) { on = false; return; } if (dy < 6) return; live = true; panel.style.transition = 'none'; }
    e.preventDefault();
    panel.style.transform = 'translateY(' + Math.max(0, dy - 6) + 'px)';
  }, { passive: false });
  const end = () => {
    if (!on) return; on = false;
    if (!live) return;
    panel.style.transition = '';
    const go2 = dy > Math.min(150, panel.offsetHeight * 0.28) || (dy > 50 && Date.now() - t0 < 260);
    panel.style.transform = '';
    if (go2) closeSheet();
  };
  panel.addEventListener('touchend', end);
  panel.addEventListener('touchcancel', end);
})();

/* ---------- Start ---------- */
load();
Icons.hydrate();
render();
if (Sync.enabled()) Sync.now(false);
let lastDay = todayStr();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (Sync.enabled()) Sync.now(false);
  if (todayStr() !== lastDay) { lastDay = todayStr(); invalidate(); if (!sheetOpen()) render(true); }
});
window.addEventListener('online', () => { if (Sync.enabled()) Sync.now(false); });
setInterval(syncUi, 30000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* egal */ });

/* Neue Version: Sobald der Service Worker eine neue Fassung übernommen hat, einen Hinweis zeigen. */
(function () {
  if (!('serviceWorker' in navigator) || location.protocol.indexOf('http') !== 0) return;
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had || document.getElementById('updBar')) return;
    const b = document.createElement('button');
    b.id = 'updBar'; b.className = 'glass'; b.setAttribute('role', 'status');
    b.innerHTML = Icons.svg('sync') + '<span>Neue Version verfügbar</span><b>Neu laden</b>';
    b.addEventListener('click', () => location.reload());
    document.body.appendChild(b);
  });
  const check = () => navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => { /* offline */ });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  setInterval(check, 30 * 60 * 1000);
})();

/* Kein Zoom per Doppeltipp (iOS): touch-action allein greift nicht überall. Beim zweiten schnellen Tippen
   wird das Standardverhalten (Zoom) unterdrückt und der Klick selbst ausgelöst, damit schnelles Tippen weiter funktioniert. */
(function noDoubleTapZoom() {
  let start = null, last = 0;
  document.addEventListener('touchstart', e => {
    start = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp } : null;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    const t = e.changedTouches[0];
    if (!start || e.touches.length || !t || Math.abs(t.clientX - start.x) > 10 || Math.abs(t.clientY - start.y) > 10 || e.timeStamp - start.t > 400) { start = null; return; }
    start = null;
    const quick = e.timeStamp - last < 350;
    last = e.timeStamp;
    if (!quick || !e.cancelable || e.target.closest('input, textarea, select, [contenteditable], .leaflet-container')) return;
    e.preventDefault();
    e.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: t.clientX, clientY: t.clientY, screenX: t.screenX, screenY: t.screenY }));
  }, { passive: false });
})();
