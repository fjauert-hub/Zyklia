'use strict';
/* Zyklia – Datenmodell und Zyklusberechnung
   Grundlagen (siehe SOURCES):
   - Ein Zyklus beginnt am ersten Tag der Blutung und endet am Tag vor der nächsten Blutung.
   - Die Lutealphase (nach dem Eisprung) ist vergleichsweise konstant, im Mittel gut 12 Tage (Bull et al. 2019);
     Unterschiede in der Zykluslänge entstehen vor allem in der Follikelphase. Zyklia schätzt den Eisprung
     deshalb 13 Tage vor der (erwarteten) nächsten Periode.
   - Das fruchtbare Fenster umfasst die 5 Tage vor dem Eisprung und den Eisprungtag (Wilcox et al. 1995).
   Alle Phasen außer den eingetragenen Blutungstagen sind Schätzungen. */

/* ---------- Datum (lokal, 'YYYY-MM-DD') ---------- */
const pad = n => String(n).padStart(2, '0');
const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
const todayStr = () => ds(new Date());
const dow = s => (pd(s).getDay() + 6) % 7;
const dayDiff = (a, b) => Math.round((pd(b) - pd(a)) / 86400000);

/* ---------- Zustand ---------- */
const STORE = 'zy.v1';
const LUTEAL = 13;           /* Tage vom Eisprung bis zur nächsten Periode (Schätzung) */
const FERTILE_BEFORE = 5;    /* fruchtbares Fenster: 5 Tage vor dem Eisprung + Eisprungtag */
const FLOWS = {
  spot: { name: 'Schmierblutung', short: 'Schmier', level: 0 },
  light: { name: 'Leicht', short: 'Leicht', level: 1 },
  medium: { name: 'Mittel', short: 'Mittel', level: 2 },
  heavy: { name: 'Stark', short: 'Stark', level: 3 },
  p: { name: 'Periode', short: 'Periode', level: 2 }          /* Stärke nicht angegeben */
};
const META_DEF = { m: 0, cycleLen: 28, periodLen: 5, fertile: true, setup: false };
let S = { items: {}, tomb: {}, meta: {} };

function load() {
  try { const j = JSON.parse(localStorage.getItem(STORE) || 'null'); if (j && j.items) S = j; } catch (e) { /* leer */ }
  S.tomb = S.tomb || {};
  S.meta = Object.assign({}, META_DEF, S.meta || {});
}
function persist() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* voll/privat */ } invalidate(); }
function setMeta(p) { Object.assign(S.meta, p, { m: Date.now() }); }

/* Ein Eintrag pro Tag: id 'd_YYYY-MM-DD' */
const dayItem = d => S.items['d_' + d] || null;
const flowOn = d => { const it = dayItem(d); return it ? it.flow : null; };
function setFlow(d, flow) {
  const id = 'd_' + d;
  if (!flow) { if (S.items[id]) { delete S.items[id]; S.tomb[id] = Date.now(); } }
  else { S.items[id] = { t: 'day', id, date: d, flow, m: Date.now() }; delete S.tomb[id]; }
}

/* ---------- Auswertung (zwischengespeichert bis zur nächsten Änderung) ---------- */
let CACHE = null;
function invalidate() { CACHE = null; }
const isBleed = f => f && f !== 'spot';

/* Perioden: zusammenhängende Blutungstage (eine Lücke von 1 Tag wird überbrückt), Schmierblutung direkt
   davor oder danach gehört dazu, beginnt aber keine eigene Periode. */
function periods() {
  const days = Object.values(S.items).filter(x => x.t === 'day' && isBleed(x.flow)).map(x => x.date).sort();
  const out = [];
  days.forEach(d => {
    const last = out[out.length - 1];
    if (last && dayDiff(last.end, d) <= 2) last.end = d;
    else out.push({ start: d, end: d });
  });
  out.forEach(p => {
    while (flowOn(addDays(p.end, 1)) === 'spot') p.end = addDays(p.end, 1);
    p.len = dayDiff(p.start, p.end) + 1;
  });
  return out;
}
function stats() {
  if (CACHE) return CACHE;
  const P = periods();
  const cycles = [];
  for (let i = 0; i < P.length - 1; i++) cycles.push({ start: P[i].start, end: addDays(P[i + 1].start, -1), len: dayDiff(P[i].start, P[i + 1].start), period: P[i] });
  /* Plausible Zyklen für die Durchschnitte (sehr kurze/lange z. B. durch vergessene Einträge ausklammern) */
  const valid = cycles.filter(c => c.len >= 15 && c.len <= 60).slice(-6);
  const avgCycle = valid.length ? Math.round(valid.reduce((s, c) => s + c.len, 0) / valid.length) : S.meta.cycleLen;
  /* Eine gerade laufende Periode ist noch nicht vollständig und zählt nicht zur Durchschnittsdauer */
  const done = P.filter(p => p.end < addDays(todayStr(), -1));
  const pl = done.slice(-6).filter(p => p.len <= 12);
  const avgPeriod = pl.length ? Math.round(pl.reduce((s, p) => s + p.len, 0) / pl.length) : S.meta.periodLen;
  const minC = valid.length ? Math.min(...valid.map(c => c.len)) : null, maxC = valid.length ? Math.max(...valid.map(c => c.len)) : null;
  const last = P[P.length - 1] || null;
  CACHE = { P, cycles, valid, avgCycle, avgPeriod, minC, maxC, last, fromData: valid.length > 0 };
  return CACHE;
}

/* Zyklus, in dem ein Tag liegt. Abgeschlossene Zyklen enden an der tatsächlichen nächsten Periode,
   der laufende und alle künftigen werden mit der durchschnittlichen Länge vorausberechnet. */
function cycleAt(d) {
  const st = stats(), P = st.P;
  if (!st.last || d < P[0].start) return null;
  let i = P.length - 1;
  while (i > 0 && P[i].start > d) i--;
  const L = st.avgCycle, today = todayStr();
  if (P[i + 1]) return { start: P[i].start, next: P[i + 1].start, expected: P[i + 1].start, period: P[i], done: true };
  let start = P[i].start, expected = addDays(start, L), next = expected, period = P[i], predicted = false;
  /* überfällig: Die nächste Periode kann jederzeit kommen, Vorhersagen verschieben sich auf morgen */
  if (next <= today) next = addDays(today, 1);
  while (d >= next) { start = next; expected = next = addDays(start, L); period = null; predicted = true; }
  return { start, next, expected, period, predicted, done: false };
}

/* Phase eines Tages */
function phaseOf(d) {
  const c = cycleAt(d);
  if (!c) return null;
  const st = stats(), today = todayStr();
  const len = dayDiff(c.start, c.next), cday = dayDiff(c.start, d) + 1;
  const ov = addDays(c.expected, -LUTEAL);
  const pLen = c.period ? c.period.len : st.avgPeriod;
  const hasOv = dayDiff(c.start, ov) >= Math.max(4, pLen);
  /* Blutungsende: eingetragen; bei einer gerade laufenden Periode mindestens bis zur üblichen Dauer erwarten */
  let bleedEnd = c.period ? c.period.end : addDays(c.start, st.avgPeriod - 1);
  if (c.period && !c.done && c.period.end >= addDays(today, -1)) {
    const exp = addDays(c.start, st.avgPeriod - 1);
    if (exp > bleedEnd) bleedEnd = exp;
  }
  const flow = flowOn(d);
  let phase;
  if (d <= bleedEnd || isBleed(flow)) phase = 'mens';
  else if (hasOv && d === ov) phase = 'ov';
  else if (hasOv && d > ov) phase = 'lut';
  else phase = 'fol';
  const fertile = hasOv && d >= addDays(ov, -FERTILE_BEFORE) && d <= ov;
  return { phase, cday, len, start: c.start, next: c.next, expected: c.expected, ov: hasOv ? ov : null, fertile, flow,
    predicted: c.predicted, done: c.done, predBleed: phase === 'mens' && !isBleed(flow) && !(c.period && d <= c.period.end && d < today) };
}

/* Überblick für heute */
function current() {
  const st = stats();
  if (!st.last) return null;
  const today = todayStr(), p = phaseOf(today);
  const exp = p.expected;
  const late = today >= exp && p.cday > 1 ? dayDiff(exp, today) : -1;     /* 0 = heute erwartet */
  const lastStart = st.last.start;
  /* Spanne der nächsten Periode aus kürzestem und längstem bisherigen Zyklus */
  let early = exp, lateEnd = exp;
  if (st.valid.length >= 2 && late < 0) { early = addDays(lastStart, st.minC); lateEnd = addDays(lastStart, st.maxC); if (early < today) early = addDays(today, 1); }
  return Object.assign(p, { today, late, early, lateEnd, inPeriod: p.phase === 'mens' && dayDiff(p.start, today) < 12 });
}

/* Kommende Ereignisse ab heute (Eisprung, fruchtbares Fenster), auch im nächsten Zyklus */
function upcoming() {
  const c = current();
  if (!c) return null;
  if (c.late >= 0) return { next: null, ov: null, fStart: null };   /* überfällig: keine Schätzungen für den Folgezyklus */
  let ov = c.ov && c.ov >= c.today ? c.ov : null;
  if (!ov) { const n = phaseOf(c.next); if (n && n.ov) ov = n.ov; }
  return { next: c.late >= 0 ? null : c.next, ov, fStart: ov ? addDays(ov, -FERTILE_BEFORE) : null };
}

const PHASES = {
  mens: { name: 'Menstruation', short: 'Periode', color: 'pink',
    text: 'Die obere Schicht der Gebärmutterschleimhaut wird abgestoßen, weil die Hormone Östrogen und Progesteron am Ende des vorigen Zyklus abgefallen sind. Der erste Blutungstag ist Tag 1 des Zyklus.' },
  fol: { name: 'Follikelphase', short: 'Follikel', color: 'blue',
    text: 'Im Eierstock reifen Follikel heran, einer wird dominant. Er bildet zunehmend Östrogen, die Gebärmutterschleimhaut baut sich wieder auf. Die Länge dieser Phase schwankt am stärksten von Zyklus zu Zyklus.' },
  ov: { name: 'Eisprung (geschätzt)', short: 'Eisprung', color: 'purple',
    text: 'Ein starker Anstieg des Hormons LH löst den Eisprung aus: Die Eizelle verlässt den Follikel und ist danach etwa einen Tag befruchtungsfähig. Der Tag ist hier aus deinen bisherigen Zyklen geschätzt.' },
  lut: { name: 'Lutealphase', short: 'Luteal', color: 'orange',
    text: 'Aus dem Follikel wird der Gelbkörper, der Progesteron bildet. Ohne Befruchtung bildet er sich nach etwa 12–14 Tagen zurück, die Hormone fallen ab und die nächste Periode beginnt.' }
};
const FERTILE_TEXT = 'Das fruchtbare Fenster umfasst die 5 Tage vor dem Eisprung und den Eisprungtag, weil Spermien einige Tage überleben können. Es ist hier geschätzt.';

const SOURCES = [
  { title: 'Bull et al. (2019): Real-world menstrual cycle characteristics of more than 600,000 menstrual cycles. npj Digital Medicine', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6710244/' },
  { title: 'Wilcox, Weinberg & Baird (1995): Timing of sexual intercourse in relation to ovulation. New England Journal of Medicine', url: 'https://www.nejm.org/doi/full/10.1056/NEJM199512073332301' },
  { title: 'Wilcox, Dunson & Baird (2000): The timing of the „fertile window“ in the menstrual cycle. BMJ', url: 'https://www.bmj.com/content/321/7271/1259' },
  { title: 'ACOG Committee Opinion 651: Menstruation in Girls and Adolescents – Using the Menstrual Cycle as a Vital Sign', url: 'https://pubmed.ncbi.nlm.nih.gov/26595586/' },
  { title: 'FIGO-Normwerte (Munro et al. 2018), MSD Manual: Normal Menstrual Parameters', url: 'https://www.msdmanuals.com/professional/multimedia/table/normal-menstrual-parameters' },
  { title: 'Thiyagarajan, Basit & Jeanmonod: Physiology, Menstrual Cycle. StatPearls', url: 'https://pubmed.ncbi.nlm.nih.gov/29763196/' }
];
const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const DAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
