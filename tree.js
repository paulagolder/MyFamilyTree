// tree.js - MyFamilyTree-Browser: choose a family tree (Gramps's, or a GEDCOM file) and the root person, and it draws a
// selection of their family, upwards, sideways and downwards: a box each with their name and dates,
// a husband or wife beside them, lines down to their children. A new chart shows the root, their
// husbands or wives, and a box for each family's children; a click on that box shows the children
// (each with their own families' boxes), and the − on the line folds them up again. A little
// cross on a box leaves out that person and their descendants (or that husband or wife and the
// children they had together); a small box with a number stands where people were left out, and
// a click on it lists them to bring back. Printable, or saved as a picture (without the crosses and
// small boxes), with its title, a commentary below it (in a little Markdown) and the source as a
// footnote, if wanted. A chart can be saved by name (in charts.json) to come back to; the
// chart as it is now is remembered in this browser.

const PAD = 8, LINE = 16;                          // a box's padding and line height
// A box's width: wide, with the name and the dates of birth and death in full; or, when the chart
// would be wider than about 8 of those, narrow, with the forenames above the surname and just the
// years
const WIDE = 180, NARROW = 120, COMPACT_AT = 8;
let W = WIDE, compact = false;
const GAP_SPOUSE = 14, GAP_SIBLING = 22, GAP_GEN = 56, MARGIN = 20, TITLE = 40;
const FOOT = 28;                                   // room for the footnote below the chart
const MW = 40, MH = 24;                            // the small box standing for those left out
const LW = 84;                                     // the box for a family's children not yet shown
const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";
const NAME_FONT = `600 13px ${FONT}`, DATE_FONT = `12px ${FONT}`;
const COLOURS = { line: "#55524c", box: "#ffffff", smallBox: "#f3efe6", border: "#55524c",
                  name: "#111111", date: "#4a4843", paper: "#ffffff", foot: "#9a968e",
                  root: "#2f5d50", crossing: "#c0392b" };
// The colours a box can be picked out in, each a border and a pale shading: the key person's in
// green unless chosen otherwise
const HIGHLIGHTS = { green: ["Green", "#2f5d50", "#e2eee8"], blue: ["Blue", "#2b5c8a", "#e1ebf5"],
                     red: ["Red", "#a33a2f", "#f6e2df"], gold: ["Gold", "#a87a12", "#f8eed2"],
                     purple: ["Purple", "#6b4a8f", "#ece4f4"], grey: ["Grey", "#5f5b54", "#e9e7e2"] };

const $ = id => document.getElementById(id);
let trees = [], data = null, treeId = null;
let root = null;                 // the person the chart is about: never left out
let start = null;                // who the layout starts from, at the top: the root, or one of their ancestors
let scale = null;                // null: fit, but not too small to read
let excluded = new Set();        // handles: people left out, and families (a husband or wife left out)
let open = new Set();            // the families whose children are shown
let single = new Set();          // families on the way down to the root shown with one parent, the other left out
let ups = new Set();             // people with their parents added above them (from their ▲)
let swapped = new Set();         // couples the other way round from usual, by family handle
let moves = {};                  // couples dragged sideways: how far from where they were put, by the person's handle
let marks = {};                  // boxes picked out in a colour (or the key person's in "none"), by the person's handle
const markOf = h => { const m = marks[h] ?? (h === root ? "green" : null); return HIGHLIGHTS[m] ? m : null; };
// How the chart is presented: its title (empty: "The family of" the key person), the commentary
// below it (none at first), each in a little Markdown, at a size and on the left or centred, and
// whether the footnote names the source
const LOOK = { title: "", titleSize: "normal", titleAlign: "left", text: "", textSize: "normal", textAlign: "left", source: true };
const SIZES = { title: { small: 14, normal: 18, large: 24 }, text: { small: 11, normal: 13, large: 16 } };
const ALIGNS = ["left", "centre"];
let look = { ...LOOK };
// a chart's presentation as saved (perhaps before there was any): just what's known, the rest as at first
const lookOf = l => Object.fromEntries(Object.entries(LOOK).map(([k, v]) => [k,
  typeof l?.[k] !== typeof v || k.endsWith("Size") && !(l[k] in SIZES.text) || k.endsWith("Align") && !ALIGNS.includes(l[k]) ? v : l[k]]));
let charts = [], chartName = "";     // the saved charts, and the one this is (if it has a name)
let saved = {};
let beside = new Map();          // while building: the husbands and wives with a box, by handle
let facing = new Map();          // cousins who married: which side the other family is on, by handle
// kept under the name it had before MyFamilyTree, so the chart on the screen is remembered
try { saved = JSON.parse(localStorage.getItem("familytree")) || {}; } catch {}

// The chart as it is now, as saved by name, and remembered in this browser for the next visit
function chartNow() {
  return { tree: treeId, root, start, excluded: [...excluded].sort(), open: [...open].sort(), single: [...single].sort(), ups: [...ups].sort(),
           swapped: [...swapped].sort(), moves: Object.fromEntries(Object.entries(moves).sort()),
           marks: Object.fromEntries(Object.entries(marks).sort()), look: { ...look } };
}

function remember() {
  saved = { tree: treeId, now: { ...chartNow(), name: chartName } };
  try { localStorage.setItem("familytree", JSON.stringify(saved)); } catch {}
  $("resetMoves").disabled = !Object.keys(moves).length;
  showSaved();
}

// The side's fields for the title and the commentary, by what each sets
const LOOK_FIELDS = { title: "lookTitle", titleSize: "titleSize", titleAlign: "titleAlign", text: "lookText",
                      textSize: "textSize", textAlign: "textAlign", source: "lookSource" };
function showLook() {
  for (const [k, id] of Object.entries(LOOK_FIELDS)) $(id)[k === "source" ? "checked" : "value"] = look[k];
  if (look.title || look.text) $("look").open = true;
}

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else e[k] = v;
  }
  e.append(...children);
  return e;
}

const year = event => event?.date.match(/\d{3,4}(?!.*\d{3,4})/)?.[0] ?? "";
function years(p) {
  const b = year(p.born), d = year(p.died);
  return b || d ? `${b}–${d}` : "";
}
const plain = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// What a request to tree.py gives if it has stopped (its window closed): null, and this said
const STOPPED = "MyFamilyTree-Browser isn't answering: is it still running? Start it again and reload this page.";
const ask = (url, options) => fetch(url, options).catch(() => null);

// ---- choosing ----

async function loadTrees() {
  [trees, charts] = await Promise.all([fetch("/api/trees"), fetch("/api/charts")].map(async r => (await r).json()));
  $("trees").replaceChildren(...trees.filter(t => t.people).map(t =>
    el("option", { value: t.id, textContent: `${t.name} (${t.people} people, changed ${t.changed})` })));
  if (!trees.some(t => t.people)) {          // none yet: say where they go, and nothing to choose
    $("empty").textContent = "No family trees found yet. Put a GEDCOM file in Documents/MyFamilyTree/GEDCOM " +
      "(royal-cousins.ged, in the program's docs folder, is one to try) and reload this page; " +
      "Info ▸ About shows where Gramps's trees are looked for.";
    $("find").disabled = true;
    showCharts();
    return;
  }
  const wanted = trees.find(t => t.id === saved.tree && t.people) ? saved.tree : $("trees").value;
  $("trees").value = wanted;
  showCharts();
  await loadTree(wanted, saved.now?.tree === wanted ? saved.now : null);
}

// A family tree, with a chart in it (saved by name, or as it was at the last visit), or none
async function loadTree(id, chart) {
  const r = await ask("/api/tree?id=" + encodeURIComponent(id));
  if (!r) { alert(STOPPED); if (treeId) $("trees").value = treeId; return; }
  if (!r.ok) {                               // say so, and leave the chart that was there
    const why = (await r.json().catch(() => ({}))).error ?? "it couldn't be read";
    alert(`That family tree couldn't be opened: ${why}.`);
    if (treeId) $("trees").value = treeId;
    return;
  }
  treeId = id;
  $("trees").value = id;
  data = await r.json();
  data.read = new Date();                    // when it was read, for the footnote
  const known = h => data.people[h] || data.families[h];
  excluded = new Set((chart?.excluded ?? []).filter(known));
  open = new Set((chart?.open ?? []).filter(known));
  single = new Set((chart?.single ?? []).filter(known));
  ups = new Set((chart?.ups ?? []).filter(known));
  swapped = new Set((chart?.swapped ?? []).filter(known));
  moves = Object.fromEntries(Object.entries(chart?.moves ?? {}).filter(([h]) => data.people[h]));
  marks = Object.fromEntries(Object.entries(chart?.marks ?? {}).filter(([h, m]) => data.people[h] && (HIGHLIGHTS[m] || m === "none")));
  look = lookOf(chart?.look);
  showLook();
  chartName = chart?.name ?? "";
  $("chartName").value = chartName;
  // the address can name the root person by their Gramps ID: localhost:9505/#I0094
  const asked = location.hash.slice(1);
  const byId = Object.keys(data.people).find(h => asked && data.people[h].id === asked);
  if (byId && byId !== chart?.root) setRoot(byId, true);
  else setRoot(data.people[chart?.root] ? chart.root : null, false, data.people[chart?.start] ? chart.start : null);
}

// A chart about someone: afresh (just them, their husbands or wives and a box for each family's
// children), or as a chart had it (from one of their ancestors, perhaps)
function setRoot(h, fresh, from) {
  root = h;
  start = from ?? h;
  if (fresh) {
    excluded.clear();
    open.clear();
    single.clear();
    ups.clear();
    swapped.clear();
    moves = {};
    marks = {};
    look = { ...LOOK };
    showLook();
    chartName = "";
    $("chartName").value = "";
  }
  $("find").value = h ? data.people[h].name : "";
  $("found").hidden = true;
  $("choosing").hidden = !h;
  $("empty").hidden = !!h;
  scale = null;
  remember();
  draw();
}

function find() {
  const words = plain($("find").value).split(/\s+/).filter(Boolean);
  if (!words.length) { $("found").hidden = true; return; }
  const matches = Object.entries(data.people)
    .filter(([, p]) => words.every(w => plain(p.name).includes(w)))
    .sort(([, a], [, b]) => a.name.localeCompare(b.name) || year(a.born).localeCompare(year(b.born)))
    .slice(0, 50);
  $("found").replaceChildren(...matches.map(([h, p]) => {
    const b = el("button", { type: "button" }, p.name, " ", el("small", { textContent: years(p) }));
    b.addEventListener("click", () => setRoot(h, true));
    return b;
  }));
  if (!matches.length) $("found").append(el("button", { type: "button", disabled: true, textContent: "Nobody of that name" }));
  $("found").hidden = false;
}

// Each person's children, through each of their families, in Gramps's order
function childrenOf(h) {
  return data.people[h].families.flatMap(fh => data.families[fh]?.children ?? []);
}

// Someone's parents, as Gramps has them first (their birth family, usually), if either is known
function parentsOf(h) {
  for (const fh of data.people[h].parents) {
    const f = data.families[fh];
    const father = data.people[f?.father] ? f.father : null, mother = data.people[f?.mother] ? f.mother : null;
    if (father || mother) return { fh, father, mother };
  }
  return null;
}

// Add someone's parents above them (the father, with the mother beside him, or the one known),
// their family open, with their brothers and sisters
function goUp(h) {
  const { fh, father, mother } = parentsOf(h);
  open.add(fh);
  excluded.delete(fh);
  start = father ?? mother;
  scale = null;
  remember();
  draw();
}

// Add someone's parents above them, wherever they are on the chart (and bring back any of the two
// left out before)
// Cut a family's line (`p` from the chart, as its ⌄ or ⌃ has it): the chart starts lower down if
// what it started from goes, the family's children fold up, or added parents go
function prune(p) {
  if (!p) return;
  if (p.start) start = p.start;
  if (p.fold) open.delete(p.fold);
  for (const h of p.exclude ?? []) excluded.add(h);
  if (p.single) single.add(p.single);
  for (const h of p.unup ?? []) ups.delete(h);
  remember(); draw(true);
}

function addUp(h) {
  const { father, mother } = parentsOf(h);
  ups.add(h);
  [father, mother].forEach(p => excluded.delete(p));
  remember();
  draw(true);
}

// Someone else on the chart becomes the root (the chart still starts where it did)
function makeRoot(h) {
  root = h;
  excluded.delete(h);
  $("find").value = data.people[h].name;
  remember();
  draw(true);
}

// Leaving out an ancestor of the root (or the other parent in their family): the chart starts
// further down, from the next on the way to the root
// If they're one of two parents there, only they go: the chart starts from the other parent, and
// the line comes down from their box alone. The other parent's cross on a family on the way leaves
// out just them.
function cut(key) {
  const way = drawn.way ?? [];
  if (data.families[key]) {                  // a husband's or wife's cross: their family
    if (!way.some(e => e.via === key)) return false;
    single.add(key);
  } else {
    const i = way.findIndex(e => e.h === key);
    if (i < 0 || i >= way.length - 1) return false;
    const next = way[i + 1], f = data.families[next.via];
    const other = f.father === key ? f.mother : f.father;
    if (f.children.includes(next.h) && other && data.people[other] && !single.has(next.via)) {
      start = other;
      single.add(next.via);
    } else start = next.h;
  }
  remember();
  draw(true);
  return true;
}

// The root's descendants: every family down from them (their own, and their children's, and so on;
// not a husband's or wife's other families), to show them all
function familiesBelow() {
  const fams = [], seen = new Set();
  (function down(h) {
    seen.add(h);
    for (const fh of data.people[h].families.filter(fh => data.families[fh])) {
      fams.push(fh);
      data.families[fh].children.filter(c => !seen.has(c) && data.people[c]).forEach(down);
    }
  })(root);
  return fams;
}

// ---- saved charts ----

function showCharts() {
  const names = trees.reduce((m, t) => m.set(t.id, t.name), new Map());
  $("charts").replaceChildren(el("option", { value: "", textContent: charts.length ? "Choose a saved chart" : "No charts saved yet" }),
    ...charts.map(c => el("option", { value: c.name,
      textContent: c.tree === treeId || !treeId ? c.name : `${c.name} (in ${names.get(c.tree) ?? "another tree"})` })));
  showSaved();
}

// Which saved chart this is, and whether it has changed since it was saved
function showSaved() {
  const chart = charts.find(c => c.name === chartName);
  $("charts").value = chart ? chart.name : "";
  $("deleteChart").hidden = !chart;
  const plainly = c => JSON.stringify([c.tree, c.root, c.start ?? c.root, [...c.excluded].sort(), [...c.open].sort(), [...(c.single ?? [])].sort(), [...(c.ups ?? [])].sort(), [...(c.swapped ?? [])].sort(),
                                       Object.entries(c.moves ?? {}).sort(), Object.entries(c.marks ?? {}).sort(), lookOf(c.look)]);
  const same = chart && plainly(chart) === plainly(chartNow());
  $("chartNote").textContent = !chart ? "" : same ? `Saved ${chart.saved}` : "Changed since it was saved";
}

async function saveChart() {
  const name = $("chartName").value.trim();
  if (!name) { $("chartName").focus(); $("chartNote").textContent = "Give the chart a name first"; return; }
  if (name !== chartName && charts.some(c => c.name === name) && !confirm(`Replace the saved chart “${name}”?`)) return;
  const r = await ask("/api/charts", { method: "POST", headers: { "Content-Type": "application/json" },
                                          body: JSON.stringify({ ...chartNow(), name }) });
  if (!r?.ok) { $("chartNote").textContent = r ? "It couldn't be saved" : STOPPED; return; }
  const chart = await r.json();
  charts = [...charts.filter(c => c.name !== name), chart].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  chartName = name;
  showCharts();
  remember();
}

async function deleteChart() {
  if (!chartName || !confirm(`Delete the saved chart “${chartName}”? The chart stays on the screen until you change it.`)) return;
  const r = await ask("/api/charts?name=" + encodeURIComponent(chartName), { method: "DELETE" });
  if (!r?.ok) { $("chartNote").textContent = r ? "It couldn't be deleted" : STOPPED; return; }
  charts = charts.filter(c => c.name !== chartName);
  chartName = "";
  showCharts();
  remember();
}

async function openChart(name) {
  const chart = charts.find(c => c.name === name);
  if (!chart) return;
  if (!trees.find(t => t.id === chart.tree)) { $("chartNote").textContent = "Its family tree isn't there any more"; return; }
  location.hash = "";
  await loadTree(chart.tree, chart);
  showCharts();
}

// ---- drawing ----

// In order of date (each with a number from `order`, 0 if unknown), keeping Gramps's order
// otherwise: one without a date stays after the one before it
function inOrder(items, order) {
  let last = 0;
  const keyed = items.map((item, i) => [last = order(item) || last, i, item]);
  return keyed.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , item]) => item);
}
const bornOrder = h => data.people[h].born?.order ?? 0;
// a family by its eldest child's birth, or if it has none known, its marriage
function familyOrder(fh) {
  const f = data.families[fh], known = f.children.map(bornOrder).filter(Boolean);
  return known.length ? Math.min(...known) : f.married?.order ?? 0;
}

// Who goes on the chart: from the first person down, each with their families (a husband or
// wife, if shown, and the children, if the family is open), and a husband's or wife's other
// families beside them (with the other partner, if known, and those children). On the screen
// (ui), a closed family has a box for its children, and those left out are gathered into small
// boxes: a family's children at the end of its children, husbands or wives beside the couple.
// The families are in order across the page, so the children are in order of birth, and `slots`
// holds the couple's row left to right: the person, and the families whose husband, wife or
// other partner has a box.
function build(h, seen) {
  seen.add(h);
  const node = { h, fams: [], hidden: [] };
  const own = data.people[h].families.filter(fh => data.families[fh]);
  for (const fh of inOrder(own, familyOrder)) {
    const f = data.families[fh];
    const other = f.father === h ? f.mother : f.father;
    if (excluded.has(fh)) { node.hidden.push({ fh, of: h }); continue; }
    const one = single.has(fh) && other && data.people[other];      // the other parent left out
    if (one) node.hidden.push({ fh, of: h });
    // (a husband or wife, or another partner of theirs, already on the chart doesn't get a second box)
    const spouse = other && data.people[other] && !one && !seen.has(other) && !beside.has(other) ? other : null;
    const fam = { fh, spouse, open: open.has(fh), others: [] };
    if (spouse) beside.set(spouse, fam);
    const kids = kidsOf(fam, seen);
    for (const oh of spouse ? inOrder(data.people[spouse].families.filter(oh => data.families[oh]), familyOrder) : []) {
      const o = data.families[oh];
      if (own.includes(oh)) continue;
      if (excluded.has(oh)) { node.hidden.push({ fh: oh, of: spouse }); continue; }
      const p = o.father === spouse ? o.mother : o.father;
      const partner = p && data.people[p] && p !== h && !seen.has(p) && !beside.has(p) ? p : null;
      const theirs = { fh: oh, from: fam, partner, open: open.has(oh) };
      if (partner) beside.set(partner, theirs);
      const okids = kidsOf(theirs, seen);
      if (partner || okids.length || theirs.shut || theirs.out.length) fam.others.push(theirs);
      // and that partner's own families with no one else known: their line from the partner's box
      for (const ph of partner ? inOrder(data.people[partner].families.filter(ph => data.families[ph]), familyOrder) : []) {
        const q = data.families[ph];
        if (ph === oh || (q.father !== partner ? q.father : q.mother) && data.people[q.father !== partner ? q.father : q.mother]) continue;
        if (excluded.has(ph)) { node.hidden.push({ fh: ph, of: partner }); continue; }
        const lone = { fh: ph, from: theirs, open: open.has(ph), others: [] };
        const lkids = kidsOf(lone, seen);
        if (lkids.length || lone.shut || lone.out.length) fam.others.push(lone);
      }
    }
    if (spouse || kids.length || fam.shut || fam.out.length) node.fams.push(fam);
  }
  // Which side each husband or wife goes. Those they had children with, so the children stay in
  // order: the families before a child with someone unknown (whose line drops from the person's
  // own box) on the left, the rest on the right; with none of those, one husband or wife: him on
  // the left; more: the first on the left, the rest on the right. Those without children, on the
  // side with fewer. A cousin who married someone shown elsewhere has them on the side their
  // family is on. Their other families go further out.
  const withSpouse = node.fams.filter(f => f.spouse), alone = node.fams.filter(f => !f.spouse);
  const hasKids = f => data.families[f.fh].children.length > 0;
  const bearing = node.fams.filter(f => !f.spouse || hasKids(f)), childless = withSpouse.filter(f => !hasKids(f));
  const usual = fams => fams.length === 1 ? (data.people[h].gender === "F" ? fams : []) : fams.slice(0, 1);
  const first = bearing.findIndex(f => !f.spouse);
  let left = first >= 0 ? bearing.slice(0, first) : usual(bearing.length ? bearing : childless);
  let right = bearing.filter(f => f.spouse && !left.includes(f));
  if (bearing.length) for (const f of childless) left.length < right.length ? left.unshift(f) : right.push(f);
  else right = childless.filter(f => !left.includes(f));
  const face = facing.get(h), turned = withSpouse.find(f => f.fh === face?.fh);
  if (turned) {
    [left, right] = [left.filter(f => f !== turned), right.filter(f => f !== turned)];
    if (face.side === "L") left.unshift(turned); else right.push(turned);
  }
  for (const f of withSpouse.filter(f => swapped.has(f.fh)))        // turned round by hand
    if (left.includes(f)) { left = left.filter(g => g !== f); right.unshift(f); }
    else { right = right.filter(g => g !== f); left.push(f); }
  const partners = f => f.others.filter(o => o.partner);
  node.fams = [...left.flatMap(f => [...f.others.toReversed(), f]), ...alone, ...right.flatMap(f => [f, ...f.others])];
  node.slots = [...left.flatMap(f => [...partners(f).toReversed(), f]), node, ...right.flatMap(f => [f, ...partners(f)])];
  return node;
}

// A family's children for the chart, if it's open, each with their own; with how many aren't shown
// (`shut`, if it isn't open) and who was left out (`out`), for the controls on the screen. A child
// already on the chart as someone's husband or wife (cousins who married) isn't drawn again: the
// line runs to their box (`to`), even if they were met before (their husband's or wife's family
// built first). In order of birth, but a cousin who married goes to the end nearest the other family.
function kidsOf(fam, seen) {
  const fh = fam.fh;
  const below = inOrder(data.families[fh].children.filter(c => !seen.has(c) || beside.has(c)), bornOrder);
  for (const c of below.filter(c => facing.has(c))) {
    below.splice(below.indexOf(c), 1);
    if (facing.get(c).side === "L") below.unshift(c); else below.push(c);
  }
  fam.shut = open.has(fh) ? 0 : below.length;
  fam.out = open.has(fh) ? below.filter(c => excluded.has(c)) : [];
  return fam.kids = open.has(fh) ? below.filter(c => !excluded.has(c))
    .map(c => beside.has(c) ? { to: beside.get(c), h: c, fams: [] } : build(c, seen)) : [];
}

// What a small box lists: each left out, with who they are
function leftOut(key, of) {
  const f = data.families[key];
  if (!f) return { key, label: data.people[key].name, sub: years(data.people[key]) };
  const other = f.father === of ? f.mother : f.father;
  const n = single.has(key) ? 0 : f.children.length, kids = n ? ` and ${n} ${n === 1 ? "child" : "children"}` : "";
  return other && data.people[other]
    ? { key, label: data.people[other].name, sub: years(data.people[other]) + kids }
    : { key, label: "No partner recorded", sub: kids.trim() };
}

const measurer = document.createElement("canvas").getContext("2d");
function wrap(text, font, width, most) {
  measurer.font = font;
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const tried = line ? line + " " + word : word;
    if (measurer.measureText(tried).width <= width || !line) line = tried;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  if (lines.length > most) {
    lines.length = most;
    while (measurer.measureText(lines[most - 1] + "…").width > width && lines[most - 1].length > 1)
      lines[most - 1] = lines[most - 1].slice(0, -1);
    lines[most - 1] += "…";
  }
  return lines;
}

function boxLines(h) {
  const p = data.people[h];
  if (compact) {
    const name = p.given === undefined ? [p.name, ""] : [p.given, p.surname];
    const lines = [...wrap(name[0], NAME_FONT, W - 2 * PAD, 2), ...wrap(name[1], NAME_FONT, W - 2 * PAD, 2)]
      .filter(Boolean).map(text => ({ text, name: true }));
    if (!lines.length) lines.push({ text: "(no name)", name: true });
    if (years(p)) lines.push({ text: years(p), name: false });
    return lines;
  }
  const lines = wrap(p.name, NAME_FONT, W - 2 * PAD, 2).map(text => ({ text, name: true }));
  for (const e of [p.born, p.died]) if (e) lines.push({ text: `${e.kind} ${e.date}`, name: false });
  return lines;
}

// The children that take room on their row: not those drawn elsewhere as a husband or wife
const laid = n => n.fams.flatMap(f => f.kids).filter(k => !k.to);

function measure(n) {
  const kids = laid(n);
  kids.forEach(measure);
  n.coupleW = n.slots.length * (W + GAP_SPOUSE) - GAP_SPOUSE;
  n.kidsW = kids.reduce((sum, k) => sum + k.w, 0) + Math.max(0, kids.length - 1) * GAP_SIBLING;
  n.w = Math.max(n.coupleW, n.kidsW);
}

// Place a person's subtree with its left edge at `left`: children first, then the couple over them
function place(n, left, y, H) {
  n.y = y;
  const kids = laid(n);
  let x = left + (n.w - n.kidsW) / 2;
  for (const k of kids) { place(k, x, y + H + GAP_GEN, H); x += k.w + GAP_SIBLING; }
  let centre = kids.length ? (kids[0].cx + kids.at(-1).cx) / 2 : left + n.w / 2;
  centre = Math.min(Math.max(centre, left + n.coupleW / 2), left + n.w - n.coupleW / 2);
  const coupleLeft = centre - n.coupleW / 2;
  n.slots.forEach((s, i) => { s.x = coupleLeft + i * (W + GAP_SPOUSE); s.y = y; });
  n.cx = n.x + W / 2;
}

// Where a family's line leaves the couple: between the two boxes, or from the one box if the other
// parent isn't shown
// (or, from a husband or wife further out, from below their box)
const partnerOf = (n, f) => f.from ? f.from.x : n.x;    // the box beside the partner: the person, or a husband or wife
const nextTo = (n, f) => Math.abs(f.x - partnerOf(n, f)) < W + GAP_SPOUSE + 1;
function dropOf(n, f) {
  if (f.spouse || f.partner) {
    if (!nextTo(n, f)) return f.x + W / 2;
    const with_ = partnerOf(n, f);
    const [a, b] = f.x < with_ ? [f.x + W, with_] : [with_ + W, f.x];
    return (a + b) / 2;
  }
  return partnerOf(n, f) + W / 2;
}
// Where a child's line reaches them: the middle of their box (or of the box they're drawn in)
const reach = k => (k.to ?? k).x + W / 2;

// The placing above puts each family's children together under it; then each couple's row (and each
// small box) slides sideways, keeping its order on its row and its distance from its neighbours,
// to make the lines across shorter: each in turn moves to where the squares of its lines' lengths
// add up least (the lines up to its parents, and down to its children), over and over until it
// settles. That puts cousins who married between their two families.
function relax(tops) {
  const blocks = [], holder = new Map();
  for (const top of tops) (function walk(n, up) {
    const b = { n, up, terms: [], l: n.slots[0].x, r: n.slots.at(-1).x + W };
    b.shift = t => { n.slots.forEach(s => { s.x += t; }); n.cx = n.x + W / 2; };
    n.slots.forEach(s => holder.set(s, b));
    n.fams.forEach(f => f.kids.forEach(k => { if (!k.to) walk(k, { n, f }); }));
    blocks.push(b);
  })(top, null);
  // each line across, as how far the block's end of it is from the other end
  for (const b of blocks) {
    if (b.up) b.terms.push(() => reach(b.n) - dropOf(b.up.n, b.up.f));
    for (const f of b.n.fams) for (const k of f.kids) {
      b.terms.push(() => dropOf(b.n, f) - reach(k));
      if (k.to) holder.get(k.to).terms.push(() => reach(k) - dropOf(b.n, f));
    }
  }
  const rows = new Map();
  for (const b of blocks) rows.set(b.n.y, [...(rows.get(b.n.y) ?? []), b]);
  for (const row of rows.values()) {
    row.sort((a, b) => a.l - b.l);
    row.forEach((b, i) => {          // added parents may land on others: push those to the right along
      const t = i && row[i - 1].r + GAP_SIBLING - b.l;
      if (t > 0) { b.shift(t); b.l += t; b.r += t; }
    });
    row.forEach((b, i) => { b.prev = row[i - 1]; b.next = row[i + 1]; });
    row.forEach(b => { b.gap = b.next ? Math.min(GAP_SIBLING, b.next.l - b.r) : 0; });
  }
  for (let sweep = 0; sweep < 100; sweep++) {
    let moved = 0;
    for (const b of sweep % 2 ? blocks.toReversed() : blocks) {
      if (!b.terms.length) continue;
      let t = -b.terms.reduce((sum, d) => sum + d(), 0) / b.terms.length;
      if (b.prev) t = Math.max(t, b.prev.r + b.prev.gap - b.l);
      if (b.next) t = Math.min(t, b.next.l - b.gap - b.r);
      if (Math.abs(t) < 0.05) continue;
      b.shift(t); b.l += t; b.r += t;
      moved += Math.abs(t);
    }
    if (moved < 0.5) break;
  }
  // then the couples dragged sideways, as far as their neighbours let them (on each row, those
  // going right from the right, those going left from the left, so they don't block each other);
  // dragged more than halfway past a neighbour from another family, they go the other side of them
  // (but brothers and sisters stay in order)
  const kin = (a, b) => a && b && a.up && b.up && a.up.f === b.up.f;
  const mid = b => (b.l + b.r) / 2;
  const hop = (b, t) => {
    for (;;) {
      const o = t > 0 ? b.next : b.prev;
      if (!o || kin(b, o) || (t > 0 ? mid(b) + t <= mid(o) : mid(b) + t >= mid(o))) return;
      const [a, c] = t > 0 ? [b.prev, o.next] : [o.prev, b.next];      // the row was a b o c, or a o b c
      const [x, y] = t > 0 ? [o, b] : [b, o];                           // now a x y c
      if (a) a.next = x; x.prev = a; x.next = y; y.prev = x; y.next = c; if (c) c.prev = y;
      if (a) a.gap = Math.min(GAP_SIBLING, x.l - a.r);
      x.gap = GAP_SIBLING; y.gap = c ? GAP_SIBLING : 0;
    }
  };
  for (const row of rows.values()) for (const b of [...row.toReversed().filter(b => moves[b.n.h] > 0),
                                                   ...row.filter(b => moves[b.n.h] < 0)]) {
    let t = moves[b.n.h];
    hop(b, t);
    if (b.prev) t = Math.max(t, b.prev.r + b.prev.gap - b.l);
    if (b.next) t = Math.min(t, b.next.l - b.gap - b.r);
    b.shift(t); b.l += t; b.r += t;
  }
  const t = MARGIN - Math.min(...blocks.map(b => b.l));     // back to the margin
  blocks.forEach(b => b.shift(t));
}

// Cousins who married, as laid out: for the one drawn among their brothers and sisters, which
// side the other's family is on, to lay out again with them facing it
function facings(top) {
  const ups = new Map(), refs = [], faced = new Map();
  (function walk(n, upX) {
    n.slots.forEach(s => ups.set(s, { h: n.h, upX }));
    n.fams.forEach(f => f.kids.forEach(k => k.to ? refs.push([k, dropOf(n, f)]) : walk(k, dropOf(n, f))));
  })(top, null);
  for (const [k, x] of refs) {
    const u = ups.get(k.to);
    if (k.to.spouse === k.h && u.upX !== null) faced.set(u.h, { fh: k.to.fh, side: x < u.upX ? "L" : "R" });
  }
  return faced;
}

// The way down from the top of the chart to the root: each with the family they're reached through
// (as a child, or as a husband or wife), or null if the root isn't on the chart
function wayTo(top) {
  return (function walk(n, trail) {
    if (n.h === root) return trail;
    for (const f of n.fams) {
      const across = f.from ? [{ h: f.from.spouse, via: f.from.fh }] : [];
      if ((f.spouse ?? f.partner) === root) return [...trail, ...across, { h: root, via: f.fh }];
      for (const k of f.kids) {
        const found = !k.to && walk(k, [...trail, ...across, { h: k.h, via: f.fh }]);
        if (found) return found;
      }
    }
    return null;
  })(top, [{ h: top.h, via: null }]);
}

// The parents added above people (`ups`), each a couple of their own, or one of them if the other
// is left out (or not known), with the line down to the child's box: `boxOf` has each person's box
// on the chart, and grows as parents are added, so their parents can be added too; `onChart` has
// each family on the chart. Their other children have a box to show them, as any family's
// (`collect` takes in those shown).
// A person has one box, wherever they are on the chart. So a child whose parents' family is already
// on the chart joins it, the line running to their box; and a family with a parent already added
// above someone else goes with them: beside them, the other parent beside them in turn, or, if they
// were added as a husband or wife, hanging from their box, with the other parent (if known) further
// out beside them.
function upsOf(boxOf, collect, onChart) {
  const made = [], joined = new Set();
  // the family, with the child's line to their box (if a child of theirs is why it's here), and
  // their other children, if shown: one married to someone already added goes beside them there
  const familyOf = (fh, c, more) => {
    const fam = { fh, child: c, spouse: null, open: open.has(fh), others: [], ...more };
    onChart.set(fh, fam);
    const rest = data.families[fh].children.filter(k => k !== c && data.people[k] && !boxOf.has(k));
    fam.shut = fam.open ? 0 : rest.length;
    fam.out = fam.open ? rest.filter(k => excluded.has(k)) : [];
    const shown = fam.open ? rest.filter(k => !excluded.has(k)) : [];
    for (const k of shown) for (const kf of data.people[k].families) if (!boxOf.has(k) && data.families[kf] && !onChart.has(kf)) attach(kf, null);
    // (one at a time, as kidsOf: one placed beside a brother's or sister's husband or wife meanwhile has a box)
    const seen = new Set(boxOf.keys()), kin = new Map();
    for (const k of shown) if (!boxOf.has(k) && !beside.has(k)) kin.set(k, build(k, seen));
    // (and those on the chart already, elsewhere: the line to their box)
    const boxed = k => { const b = boxOf.get(k); return b && (b.h !== undefined || b.fh !== undefined); };    // (not just taken)
    const there = data.families[fh].children.filter(k => k !== c && !rest.includes(k) && boxed(k) && parentsOf(k)?.fh === fh);
    fam.kids = inOrder([...(c ? [c] : []), ...shown, ...there], bornOrder).map(k => kin.get(k) ?? { to: boxOf.get(k) ?? beside.get(k), h: k, fams: [] });
    kin.forEach(collect);
    return fam;
  };
  // a family with a parent already added above someone, as the person (`host`) or as their husband
  // or wife (`as`): it goes with them, the other parent beside them (further out, beside a husband
  // or wife); false if there's no one
  const attach = (fh, c) => {
    const f = data.families[fh], parents = [f.father, f.mother].filter(p => p && data.people[p]);
    if (excluded.has(fh)) return false;
    const shown = parents.filter(p => !excluded.has(p) && !boxOf.has(p)), gone = parents.filter(p => excluded.has(p));
    const host = made.find(n => parents.includes(n.h));
    const as = !host && made.flatMap(n => n.fams.filter(g => g.spouse && parents.includes(g.spouse)).map(g => [n, g]))[0];
    if (as) {
      const [n, from] = as, partner = shown[0] ?? null;
      if (partner) boxOf.set(partner, {});                // (taken, while the family is made)
      const fam = familyOf(fh, c, { from, partner });
      n.fams.push(fam);
      n.hidden.push(...gone.map(p => ({ fh: p, of: from.spouse })));
      if (partner) boxOf.set(partner, fam);
      return true;
    }
    if (!host) return false;
    const other = shown[0] ?? null;
    if (other) boxOf.set(other, {});
    const fam = familyOf(fh, c, { spouse: other });
    host.fams.push(fam);
    host.hidden.push(...gone.map(p => ({ fh: p, of: host.h })));
    if (other) { host.slots.push(fam); boxOf.set(other, fam); }
    return true;
  };
  for (let more = true; more;) {
    more = false;
    for (const c of ups) {
      if (made.some(n => n.child === c) || joined.has(c) || !boxOf.has(c)) continue;
      const { fh, father, mother } = parentsOf(c) ?? {};
      if (!fh) continue;
      // their parents' family already on the chart: one more child of theirs
      const theirs = onChart.get(fh);
      if (theirs) {
        joined.add(c);
        if (!theirs.kids.some(k => k.h === c))
          theirs.kids = inOrder([...theirs.kids, { to: boxOf.get(c), h: c, fams: [] }], k => bornOrder(k.h));
        if (!theirs.open) theirs.shut = data.families[fh].children.filter(k => data.people[k] && !boxOf.has(k)).length;
        more = true;
        continue;
      }
      if (attach(fh, c)) { joined.add(c); more = true; continue; }
      // else a couple of their own (or one of them)
      const parents = [father, mother].filter(p => p && data.people[p]);
      const shown = parents.filter(p => !excluded.has(p) && !boxOf.has(p));
      if (!shown.length) continue;
      const [h, other] = shown;
      const node = { h, child: c, fams: [], up: true, slots: [], hidden: parents.filter(p => excluded.has(p)).map(p => ({ fh: p, of: h })) };
      node.slots = [node];
      boxOf.set(h, node);
      if (other) boxOf.set(other, {});
      made.push(node);
      const fam = familyOf(fh, c, { spouse: other ?? null });
      node.fams.push(fam);
      if (other) { node.slots.push(fam); boxOf.set(other, fam); }
      more = true;
    }
  }
  return made;
}

// Put the added parents above their child, the couple's line straight above them (and over their
// other children, if shown, older ones to the left and younger to the right); a row above the top
// one if need be
function placeUps(made, H) {
  // each after those their children are added as (or beside, or below), once they're placed
  const owner = new Map(), placed = new Set(), order = [];
  for (const n of made) (function own(m) {
    m.slots.forEach(s => owner.set(s, n));
    m.fams.forEach(f => f.kids.forEach(k => { if (!k.to) own(k); }));
  })(n);
  for (let left = [...made]; left.length;) {
    const ready = left.filter(n => n.fams.every(f => f.kids.every(k => !k.to || !owner.has(k.to) || owner.get(k.to) === n || placed.has(owner.get(k.to)))));
    for (const n of ready.length ? ready : left) { order.push(n); placed.add(n); }
    left = left.filter(n => !placed.has(n));
  }
  for (const n of order) {
    // a child whose box is placed already (not one among their own, beside a brother's or sister's
    // husband or wife, say), to place the family by
    const anchor = k => k.to && owner.get(k.to) !== n;
    const anchored = f => f.kids.some(anchor);
    const mid = f => { const xs = f.kids.filter(k => !k.to || anchor(k)).map(reach); return (Math.min(...xs) + Math.max(...xs)) / 2; };
    // the brothers and sisters already on the chart stay put; the others go either side of the first
    let below = null;
    for (const f of n.fams.filter(anchored)) {
      const kids = f.kids, at = kids.findIndex(anchor), to = kids[at].to;
      if (!below || to.y > below.y) below = to;
      let x = to.x;
      for (const k of kids.slice(0, at).toReversed()) if (!k.to) { measure(k); x -= GAP_SIBLING + k.w; place(k, x, to.y, H); }
      x = Math.max(...kids.filter(k => anchor(k) && k.to.y === to.y).map(k => k.to.x)) + W;
      for (const k of kids.slice(at + 1)) if (!k.to) { measure(k); place(k, x + GAP_SIBLING, to.y, H); x += GAP_SIBLING + k.w; }
    }
    const xs = n.fams.filter(anchored).flatMap(f => f.kids.filter(k => !k.to || anchor(k)).map(reach)), cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    n.y = below.y - H - GAP_GEN;
    // with more than one family, a husband or wife on the side of their children (each the other
    // way round if turned round by hand); with one, as made
    if (n.fams.length > 1) {
      // (a husband's or wife's own family hanging from their box counts as theirs; only children
      // placed so far count: those of a family new to the chart are placed after)
      const side = f => { const fams = [f, ...n.fams.filter(g => g.from === f)].filter(anchored);
                          return fams.length ? fams.map(mid).reduce((a, b) => a + b) / fams.length : cx + 1; };
      const lone = n.fams.filter(f => !f.spouse && !f.from && anchored(f)), paired = n.fams.filter(f => f.spouse && anchored(f));
      const base = lone.length ? lone.map(mid).reduce((a, b) => a + b) / lone.length
                 : paired.length ? paired.map(mid).reduce((a, b) => a + b) / paired.length : cx;
      const mates = n.fams.filter(f => f.spouse).sort((a, b) => side(a) - side(b));
      const leftward = f => (side(f) < base) !== swapped.has(f.fh);
      const outer = f => n.fams.filter(g => g.from === f && g.partner);
      n.slots = [...mates.filter(leftward).flatMap(f => [...outer(f).toReversed(), f]), n,
                 ...mates.filter(f => !leftward(f)).flatMap(f => [f, ...outer(f)])];
    } else if (n.slots.length === 2 && swapped.has(n.fams[0].fh)) n.slots = [n.fams[0], n];
    const left = cx - (n.slots.length * (W + GAP_SPOUSE) - GAP_SPOUSE) / 2;
    n.slots.forEach((s, i) => { s.x = left + i * (W + GAP_SPOUSE); s.y = n.y; });
    n.cx = n.x + W / 2;
    // a family of theirs with none of its children on the chart before: them below it
    for (const f of n.fams.filter(f => !anchored(f))) {
      const laidKids = f.kids.filter(k => !k.to);
      if (!laidKids.length) continue;
      laidKids.forEach(measure);
      let x = dropOf(n, f) - (laidKids.reduce((sum, k) => sum + k.w, 0) + (laidKids.length - 1) * GAP_SIBLING) / 2;
      for (const k of laidKids) { place(k, x, n.y + H + GAP_GEN, H); x += k.w + GAP_SIBLING; }
    }
  }
}

const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// ---- the title and the commentary, in a little Markdown ----

const TEXT_MOST = 600;           // the commentary's longest line, so it reads easily below a wide chart
const defaultTitle = () => `The family of ${data.people[root].name}`;

// Markdown's marks within a line, as runs of text: **bold** (or __bold__) and *italic* (or _italic_);
// any other mark stays as it was typed
function runs(s, b = false, i = false) {
  const m = s.match(/\*\*(.+?)\*\*|(?<!\w)__(.+?)__(?!\w)|\*(?!\s)(.+?)(?<!\s)\*|(?<!\w)_(?!\s)(.+?)(?<!\s)_(?!\w)/);
  if (!m) return s ? [{ text: s, b, i }] : [];
  const bold = m[1] !== undefined || m[2] !== undefined;
  return [...(m.index ? [{ text: s.slice(0, m.index), b, i }] : []),
          ...runs(m[1] ?? m[2] ?? m[3] ?? m[4], b || bold, i || !bold),
          ...runs(s.slice(m.index + m[0].length), b, i)];
}

// Markdown's blocks: paragraphs (lines run together, with a blank line between them), # headings
// and - lists
function blocks(md) {
  const out = [];
  let last = null;                   // the paragraph or list item a next line would carry on
  for (const line of md.split("\n").map(l => l.trim())) {
    const head = line.match(/^#{1,6}\s+(.*)/), item = line.match(/^[-*+]\s+(.*)/);
    if (!line) last = null;
    else if (head) { out.push({ kind: "head", text: head[1] }); last = null; }
    else if (item) out.push(last = { kind: "item", text: item[1] });
    else if (last) last.text += " " + line;
    else out.push(last = { kind: "para", text: line });
  }
  return out;
}

// Runs of text as lines no wider than `width` (broken only between words), each a list of words
const fontOf = (w, size, bold) => `${w.i ? "italic " : ""}${w.b || bold ? 600 : 400} ${size}px ${FONT}`;
function wrapRuns(rs, size, width, bold) {
  const words = [];
  let gap = false;
  for (const r of rs) for (const part of r.text.split(/(\s+)/)) {
    if (/^\s/.test(part)) gap = true;
    else if (part) { words.push({ text: part, b: r.b, i: r.i, gap: gap && words.length > 0 }); gap = false; }
  }
  const lines = [];
  let line = [], wide = 0;
  for (const word of words) {
    measurer.font = fontOf(word, size, bold);
    const w = measurer.measureText(word.text).width;
    measurer.font = fontOf({}, size, bold);
    const space = word.gap ? measurer.measureText(" ").width : 0;
    if (line.length && word.gap && wide + space + w > width) { lines.push(line); line = [{ ...word, gap: false }]; wide = w; }
    else { line.push(word); wide += space + w; }
  }
  if (line.length) lines.push(line);
  return lines;
}

// One line of words as SVG text, each change of bold or italic a tspan of its own
function lineSvg(words, x, y, size, anchor, colour, bold) {
  const spans = [];
  for (const w of words) {
    const last = spans.at(-1), text = (w.gap ? " " : "") + w.text;
    if (last && last.b === w.b && last.i === w.i) last.text += text;
    else spans.push({ text, b: w.b, i: w.i });
  }
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${esc(FONT)}" font-size="${size}" font-weight="${bold ? 600 : 400}" fill="${colour}" xml:space="preserve">` +
         spans.map(sp => sp.b || sp.i ? `<tspan${sp.b && !bold ? ' font-weight="600"' : ""}${sp.i ? ' font-style="italic"' : ""}>${esc(sp.text)}</tspan>` : esc(sp.text)).join("") + "</text>";
}

// Blocks of text laid out from `top` down, `width` wide from `left` (or centred in it): their SVG
// and how tall they are
function writing(bs, size, align, left, width, top, bold) {
  const out = [], centred = align === "centre", lh = Math.round(size * 1.35);
  let y = top, prev = null;
  for (const b of bs) {
    const big = b.kind === "head" ? Math.round(size * 1.2) : size, blh = Math.round(big * 1.35);
    if (prev) y += prev.kind === "item" && b.kind === "item" ? Math.round(size * 0.2) : Math.round(size * 0.6);
    const indent = b.kind === "item" && !centred ? Math.round(size * 1.1) : 0;
    const rs = b.runs ?? runs(b.text);
    const lines = wrapRuns(b.kind === "item" && centred ? [{ text: "• ", b: false, i: false }, ...rs] : rs,
                           big, width - indent, bold || b.kind === "head");
    lines.forEach((words, n) => {
      const base = y + n * blh + Math.round(big * 0.95);
      if (indent && !n) out.push(lineSvg([{ text: "•" }], left, base, big, "start", COLOURS.name, false));
      out.push(lineSvg(words, centred ? left + width / 2 : left + indent, base, big, centred ? "middle" : "start",
                       COLOURS.name, bold || b.kind === "head"));
    });
    y += lines.length * blh;
    prev = b;
  }
  return { svg: out.join(""), height: y - top, lh };
}

// The chart as SVG; on the screen (ui) with a cross on each box but the first person's, and the
// small boxes for those left out (`lists` holds what each small box lists)
function svgOf(ui) {
  beside = new Map(); facing = new Map();
  let top, added, all, nodes, asChild, via;
  const lists = [];
  // who's on the chart, each person's box, and who is drawn as someone's child
  const gather = () => {
    top = build(start, new Set());
    all = []; nodes = new Map(); asChild = new Set(); via = new Map();
    const boxOf = new Map(), onChart = new Map();
    // (`via`: who each person is on the chart because of, and the family, if as their child)
    const collect = n => {
      all.push(n.h); nodes.set(n.h, n); boxOf.set(n.h, n);
      n.fams.forEach(f => {
        onChart.set(f.fh, f);
        const owner = f.from ? f.from.partner ?? f.from.spouse : n.h;     // a husband's or wife's other family hangs on them
        for (const p of [f.spouse, f.partner]) if (p) { all.push(p); boxOf.set(p, f); via.set(p, { from: owner }); }
        f.kids.forEach(k => { asChild.add(k.h); if (!k.to) { via.set(k.h, { from: owner, fh: f.fh }); collect(k); } });
      });
    };
    collect(top);
    added = upsOf(boxOf, collect, onChart);
    for (const n of added) {
      via.set(n.h, { from: n.child, up: n.fams[0].fh });
      all.push(n.h); nodes.set(n.h, n);
      for (const f of n.fams) {
        f.kids.forEach(k => { asChild.add(k.h); if (!k.to) via.set(k.h, { from: f.from?.spouse ?? n.h, fh: f.fh }); });
        for (const p of [f.spouse, f.partner]) if (p) { via.set(p, { from: f.child, up: f.fh }); all.push(p); }
      }
    }
    for (const f of onChart.values()) f.kids.forEach(k => asChild.add(k.h));    // (with those joined to a family)
  };
  W = WIDE; compact = false;
  gather();
  let lines, H;
  const sized = () => {
    lines = new Map(all.map(h => [h, boxLines(h)]));
    H = 2 * PAD + LINE * Math.max(...[...lines.values()].map(l => l.length));
  };
  sized();
  const lay = () => {
    measure(top); place(top, MARGIN, MARGIN + TITLE, H);
    placeUps(added, H);
    const dy = MARGIN + TITLE - Math.min(top.y, ...added.map(n => n.y));    // rows added above the top
    if (dy > 0) for (const n of nodes.values()) { n.y += dy; n.slots.forEach(s => { s.y = n.y; }); }
    relax([top, ...added]);
  };
  lay();
  const faced = facings(top);
  if (faced.size) {                      // again, with cousins who married facing each other
    facing = faced; beside = new Map();
    gather();
    lay();
  }
  // too wide: again with the narrow boxes
  const xs = [...nodes.values()].flatMap(n => n.slots.map(s => s.x));
  if (Math.max(...xs) + W - Math.min(...xs) > COMPACT_AT * (WIDE + GAP_SIBLING)) {
    W = NARROW; compact = true;
    sized();
    lay();
  }

  const way = wayTo(top), onWay = new Set((way ?? []).map(e => e.h));
  // when the key person isn't a descendant of the top couple (they're on the chart as a husband or
  // wife, or as added parents), what they hang from: no cross or − there, so they stay on the chart
  // The way from the top to the key person, step by step: down to a child (`down`: the family, the
  // child), across to a husband or wife, up to added parents (`upTo`: the family, the parent)
  const lifeline = new Set(), down = new Map(), upTo = new Map();
  for (let h = root, steps = 0; via.has(h) && steps < all.length; steps++) {
    const v = via.get(h);
    if (!way) { lifeline.add(v.from); if (v.fh) lifeline.add(v.fh); }
    if (v.fh) down.set(v.fh, h);
    if (v.up) upTo.set(v.up, h);
    h = v.from;
  }
  // A family's line can be cut, and what's then cut off from the key person goes: their children
  // (⌄), or, if the key person is down through one of the children, the parents and the rest of
  // their family (⌃). Each family's: which way, and what it does
  const prunes = new Map();
  const pruneOf = (n, f) => {
    const names = hs => hs.filter(Boolean).map(h => data.people[h].name).join(" and ");
    if (!n.up) return down.has(f.fh)
      ? { dir: "up", tip: `Leave out ${names([n.h, f.spouse ?? f.partner])} and the rest of their family`, start: down.get(f.fh) }
      : f.open && (f.kids.length || f.out.length) ? { dir: "down", tip: "Fold up the children", fold: f.fh } : null;
    if (down.has(f.fh)) return null;           // the key person is a brother or sister: nothing comes away
    const below = f.kids.filter(k => k.to).map(k => k.h);
    return upTo.has(f.fh)
      ? { dir: "down", tip: `Leave out ${names(below)} and everyone on the chart through them`, start: upTo.get(f.fh), exclude: below,
          single: n.hidden.length ? f.fh : null }         // (a parent left out stays out)
      : { dir: "up", tip: `Leave out ${names(f.from ? [f.from.spouse, f.partner] : [n.h, f.spouse])}${f.open ? " and their other children" : ""}`, unup: below };
  };
  const parts = [], boxes = [];
  let right = 0, bottom = 0;
  function box(h, x, y, hide, block) {
    right = Math.max(right, x + W); bottom = Math.max(bottom, y + H);
    obstacles.push({ x, y, w: W, h: H });
    const l = lines.get(h);
    let ty = y + (H - l.length * LINE) / 2 + LINE - 4;
    if (ui) boxes.push(`<g class="who" data-block="${esc(block)}" data-who="${esc(h)}">`);    // to drag the couple by
    // a box picked out in a colour (the key person's, at first) has its border and a pale shading;
    // the key person's not picked out still has a dashed green border on the screen, to know them by
    const m = HIGHLIGHTS[markOf(h)], plainKey = ui && h === root && !m;
    boxes.push(`<rect x="${x}" y="${y}" width="${W}" height="${H}" rx="5" fill="${m ? m[2] : COLOURS.box}" stroke="${m ? m[1] : plainKey ? COLOURS.root : COLOURS.border}" stroke-width="${m ? 2.4 : plainKey ? 2 : 1.2}"${plainKey ? ' stroke-dasharray="5 3"' : ""}/>`);
    for (const line of l) {
      boxes.push(`<text x="${x + W / 2}" y="${ty}" text-anchor="middle" font-family="${esc(FONT)}" font-size="${line.name ? 13 : 12}" font-weight="${line.name ? 600 : 400}" fill="${line.name ? COLOURS.name : COLOURS.date}">${esc(line.text)}</text>`);
      ty += LINE;
    }
    if (ui) boxes.push("</g>");
    if (ui && hide && !lifeline.has(h) && !lifeline.has(hide)) {
      const cx = x + W - 1, cy = y + 1, d = 3.5;
      boxes.push(`<g class="x" data-hide="${esc(hide)}"><title>Leave out</title><circle cx="${cx}" cy="${cy}" r="8" stroke-width="1.2"/>` +
                 `<path d="M${cx - d} ${cy - d}L${cx + d} ${cy + d}M${cx + d} ${cy - d}L${cx - d} ${cy + d}" stroke-width="1.6" stroke-linecap="round"/></g>`);
    }
    // the ▲ to add their parents, if they aren't on the chart: on the top couple, with their
    // brothers and sisters (`up`); on anyone else, just the parents (`add`)
    const parents = ui && !asChild.has(h) && parentsOf(h);
    if (parents) {
      const cx = x + W / 2, cy = y + 1, how = block === start && y === top.y ? "up" : "add";
      const who = [parents.father, parents.mother].filter(Boolean).map(p => data.people[p].name).join(" and ");
      boxes.push(`<g class="up" data-${how}="${esc(h)}"><title>Show their parents: ${esc(who)}</title><circle cx="${cx}" cy="${cy}" r="8" stroke-width="1.2"/>` +
                 `<path d="M${cx - 3.5} ${cy + 1.5}L${cx} ${cy - 2.5}L${cx + 3.5} ${cy + 1.5}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g>`);
    }
  }
  // a small box with how many are left out there
  function more(x, y, items, what) {
    right = Math.max(right, x + MW); bottom = Math.max(bottom, y + MH);
    lists.push(items);
    const tip = `${items.length} ${what} left out: ${items.map(i => i.label).join(", ")}`;
    boxes.push(`<g class="more" data-more="${lists.length - 1}"><title>${esc(tip)}</title>` +
               `<rect x="${x}" y="${y}" width="${MW}" height="${MH}" rx="4" fill="${COLOURS.smallBox}" stroke="${COLOURS.border}" stroke-width="1.1" stroke-dasharray="3 2"/>` +
               `<text x="${x + MW / 2}" y="${y + MH / 2 + 4.5}" text-anchor="middle" font-family="${esc(FONT)}" font-size="13" font-weight="600" fill="${COLOURS.date}">+${items.length}</text></g>`);
  }
  const path = d => parts.push(`<path d="${d}" fill="none" stroke="${COLOURS.line}" stroke-width="1.4"/>`);
  // Each family's line to its children, kept until the chart is laid out (famLines, as segments
  // [x1, y1, x2, y2]), and what no such line should pass: the boxes, and the line joining a couple
  // (obstacles; a couple's own, by family, not for their own line)
  const famLines = [], obstacles = [];
  // families whose lines to their children would run along each other's (the line under one
  // reaching the next's) take turns lower and higher: added parents first, as they come, then the
  // rest along each row from the left; an added parents' line runs lower than the others
  const barOf = n => n.y + H + (n.up ? GAP_GEN * 3 / 4 : GAP_GEN / 2);
  const lane = new Map(), spans = [];
  const rest = [...nodes.values()].filter(n => !n.to && !added.includes(n)).sort((a, b) => a.y - b.y || a.x - b.x);
  for (const n of [...added, ...rest]) for (const f of n.fams.filter(f => f.kids?.length)) {
    const xs = [dropOf(n, f), ...f.kids.map(reach)], span = [Math.min(...xs), Math.max(...xs)];
    const taken = spans.filter(s => s.y === barOf(n) && s.span[0] <= span[1] + 4 && span[0] <= s.span[1] + 4).map(s => s.lane);
    let l = 0; while (taken.includes(l)) l++;
    lane.set(f, l); spans.push({ y: barOf(n), span, lane: l });
  }
  const LANES = [0, -9, 7, -18];
  [top, ...added].forEach(function draw(n) {
    if (n.to) return;                    // drawn as a husband or wife; only the line comes here
    box(n.h, n.x, n.y, n.h !== root && n.h, n.h);
    if (ui && n.hidden.length) {         // on the box's top left corner: husbands or wives left out
      more(n.x - 10, n.y - MH / 2, n.hidden.map(({ fh, of }) => leftOut(fh, of)),
           n.hidden.length === 1 ? "husband, wife or partner" : "husbands, wives or partners");
    }
    n.fams.forEach(f => {
      const dropX = dropOf(n, f);
      let dropY = n.y + H;                        // their child with someone unknown: from their box
      if (f.spouse || f.partner) {
        const mate = f.spouse ?? f.partner;     // (an added parent's cross leaves out just them)
        box(mate, f.x, n.y, mate !== root && (n.up ? mate : f.fh), n.h);
        if (nextTo(n, f)) {
          path(`M${dropX - GAP_SPOUSE / 2} ${n.y + H / 2}H${dropX + GAP_SPOUSE / 2}`);
          obstacles.push({ x: dropX - GAP_SPOUSE / 2, y: n.y, w: GAP_SPOUSE, h: H, fh: f.fh });
          dropY = n.y + H / 2;
        } else {                           // further out: a line over the top of the boxes between
          const with_ = partnerOf(n, f), steps = Math.round(Math.abs(f.x - with_) / (W + GAP_SPOUSE));
          const from = f.x > with_ ? with_ + W - 12 * steps : with_ + 12 * steps, rise = 6 * steps;
          path(`M${from} ${n.y}V${n.y - rise}H${f.x + W / 2}V${n.y}`);
        }
      }
      // the controls, on the screen, in the space under the couple, so the chart is laid out just as
      // the picture: a box to show the children, or the − to fold them up and a small box for those
      // left out
      const fy = n.y + H + GAP_GEN / 2 - 8;
      if (ui && (f.shut || f.open && !f.kids.length && f.out.length)) path(`M${dropX} ${dropY}V${n.y + H + 6}`);
      if (ui && f.shut) {
        const tip = f.shut === 1 ? "Show the child" : `Show the ${f.shut} children`, x = dropX - LW / 2, y = n.y + H + 6;
        bottom = Math.max(bottom, y + MH);
        boxes.push(`<g class="link" data-open="${esc(f.fh)}"><title>${tip}</title>` +
                   `<rect x="${x}" y="${y}" width="${LW}" height="${MH}" rx="4" fill="${COLOURS.box}" stroke="${COLOURS.border}" stroke-width="1.1"/>` +
                   `<text x="${x + LW / 2}" y="${y + MH / 2 + 4.5}" text-anchor="middle" font-family="${esc(FONT)}" font-size="12" fill="${COLOURS.date}">▾ ${f.shut} ${f.shut === 1 ? "child" : "children"}</text></g>`);
      }
      const prune = ui && pruneOf(n, f);
      if (prune) {                          // the ⌄ or ⌃ that cuts the line, pointing the way that goes
        prunes.set(f.fh, prune);
        const cx = f.shut ? dropX - LW / 2 - 11 : dropX, cy = f.shut ? n.y + H + 6 + MH / 2 : fy, d = prune.dir === "up" ? -1 : 1;
        boxes.push(`<g class="fold" data-fold="${esc(f.fh)}"><title>${esc(prune.tip)}</title>` +
                   `<circle cx="${cx}" cy="${cy}" r="7" fill="${COLOURS.box}" stroke="${COLOURS.line}" stroke-width="1.2"/>` +
                   `<path d="M${cx - 3.5} ${cy - 1.75 * d}L${cx} ${cy + 1.75 * d}L${cx + 3.5} ${cy - 1.75 * d}" fill="none" stroke="${COLOURS.line}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g>`);
      }
      if (ui && f.open && f.out.length) more(dropX + 11, fy - MH / 2, f.out.map(h => leftOut(h)), f.out.length === 1 ? "child" : "children");
      if (!f.kids.length) return;
      // (an added parents' line runs lower, so where it has to cross others it doesn't run along them)
      const barY = barOf(n) + (LANES[lane.get(f)] ?? 0);
      const xs = f.kids.map(reach);
      famLines.push({ fh: f.fh, segs: [[dropX, dropY, dropX, barY], [Math.min(dropX, ...xs), barY, Math.max(dropX, ...xs), barY],
                                       ...f.kids.map(k => [reach(k), barY, reach(k), k.to ? k.to.y : k.y])] });
      f.kids.forEach(draw);
    });
  });
  // On the screen, a family's line that runs through someone's box, through another couple's line,
  // or along another family's line (where it could be taken for theirs) is dashed in red, to move a
  // couple out of its way; lines crossing each other are left as they are, and the picture and the
  // print draw them all alike
  const overlap = (a1, a2, b1, b2) => Math.min(Math.max(a1, a2), Math.max(b1, b2)) - Math.max(Math.min(a1, a2), Math.min(b1, b2)) > 1;
  const within = (a, lo, hi) => a > lo + 0.5 && a < hi - 0.5;
  const through = ([x1, y1, x2, y2], o) => x1 === x2
    ? within(x1, o.x, o.x + o.w) && overlap(y1, y2, o.y, o.y + o.h)
    : within(y1, o.y, o.y + o.h) && overlap(x1, x2, o.x, o.x + o.w);
  const along = ([ax1, ay1, ax2, ay2], [bx1, by1, bx2, by2]) => ax1 === ax2
    ? bx1 === bx2 && Math.abs(ax1 - bx1) < 1 && overlap(ay1, ay2, by1, by2)
    : by1 === by2 && Math.abs(ay1 - by1) < 1 && overlap(ax1, ax2, bx1, bx2);
  let crossings = 0;
  for (const { fh, segs } of famLines) {
    const crossing = ui && (segs.some(s => obstacles.some(o => o.fh !== fh && through(s, o))) ||
                            famLines.some(g => g.fh !== fh && g.segs.some(t => segs.some(s => along(s, t)))));
    const d = segs.map(([x1, y1, x2, y2]) => `M${x1} ${y1}${x1 === x2 ? `V${y2}` : `H${x2}`}`).join("");
    if (crossing) crossings++;
    parts.push(crossing
      ? `<path class="crossing" d="${d}" fill="none" stroke="${COLOURS.crossing}" stroke-width="1.8" stroke-dasharray="6 4">` +
        `<title>This line runs through a box, a couple or another family's line: move a couple sideways to clear it</title></path>`
      : `<path d="${d}" fill="none" stroke="${COLOURS.line}" stroke-width="1.4"/>`);
  }

  const width = Math.max(right, 400) + MARGIN;
  // the title, as wide as the chart (the chart lower down if it takes more than a line)
  const title = writing([look.title.trim() ? { kind: "para", text: look.title.trim() } : { kind: "para", runs: [{ text: defaultTitle() }] }],
                        SIZES.title[look.titleSize], look.titleAlign, MARGIN, width - 2 * MARGIN, MARGIN, true);
  const dy = Math.max(0, Math.round(title.height + 16 - TITLE));
  // the commentary below, no wider than reads easily (centred under the chart if it's centred)
  let y = bottom + dy, commentary = "";
  const said = blocks(look.text);
  if (said.length) {
    const wide = Math.min(width - 2 * MARGIN, TEXT_MOST), left = look.textAlign === "centre" ? (width - wide) / 2 : MARGIN;
    const w = writing(said, SIZES.text[look.textSize], look.textAlign, left, wide, y + 24, false);
    commentary = w.svg;
    y += 24 + w.height;
  }
  const height = y + (look.source ? FOOT : 0) + MARGIN;
  // where it came from: the Gramps family tree or GEDCOM file, and the day it was read from it
  const read = data.read.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const foot = !look.source ? "" : `<text x="${MARGIN}" y="${height - MARGIN}" font-family="${esc(FONT)}" font-size="10" fill="${COLOURS.foot}">` +
               `Source: ${data.kind === "GEDCOM" ? "GEDCOM file" : "Gramps family tree"} “${esc(data.name)}”, extracted ${read}</text>`;
  return {
    couples: [...nodes.values()].flatMap(n => n.fams.filter(f => f.spouse).map(f => [n.h, f.spouse, f.fh])),
    count: all.length, crossings, compact, width, height, rootX: top.x + W / 2, lists, nodes, way, prunes,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">` +
         `<rect width="100%" height="100%" fill="${COLOURS.paper}"/>${title.svg}` +
         `<g${dy ? ` transform="translate(0 ${dy})"` : ""}>${parts.join("")}${boxes.join("")}</g>${commentary}${foot}</svg>`,
  };
}

let drawn = null;
// Draw the chart afresh: with the first person in view, at the top in the middle, or (stay)
// where the chart was scrolled to
function draw(stay) {
  closePicker();
  if (!root) { $("chart").replaceChildren(); $("count").textContent = ""; drawn = null; return; }
  const chart = $("chart"), at = [chart.scrollLeft, chart.scrollTop];
  drawn = svgOf(true);
  chart.innerHTML = drawn.svg;
  $("lookTitle").placeholder = defaultTitle();
  $("count").textContent = `${drawn.count} ${drawn.count === 1 ? "person" : "people"} on the chart` +
                          (drawn.compact ? ", in narrow boxes as it's wide" : "") +
                          (drawn.crossings ? `; ${drawn.crossings === 1 ? "a line runs" : `${drawn.crossings} lines run`} through others (dashed red)` : "");
  zoom();
  if (stay) [chart.scrollLeft, chart.scrollTop] = at;
  else {
    chart.scrollTop = 0;
    chart.scrollLeft = drawn.rootX * shown() - chart.clientWidth / 2;
  }
}

// The list from a small box: click someone to bring them back
let picker = null;
function closePicker() { picker?.remove(); picker = null; }
// What can be done with someone on the chart (from a double-click): make them the root
function options(h, x, y) {
  closePicker();
  const b = el("button", { type: "button", textContent: h === root ? "They're the key person" : "Make them the key person",
                           disabled: h === root });
  b.addEventListener("click", () => { closePicker(); makeRoot(h); });
  // husbands and wives side by side: swap them round
  const swaps = drawn.couples.filter(c => c[0] === h || c[1] === h).map(([a, w, fh]) => {
    const s = el("button", { type: "button", textContent: `Swap places with ${data.people[a === h ? w : a].name}` });
    s.addEventListener("click", () => { closePicker(); swapped.has(fh) ? swapped.delete(fh) : swapped.add(fh); remember(); draw(true); });
    return s;
  });
  // picking them out in a colour, or none
  const now = markOf(h);
  const swatches = el("div", { class: "swatches" }, ...[...Object.entries(HIGHLIGHTS), ["none", ["None"]]].map(([key, [label, line, fill]]) => {
    const s = el("button", { type: "button", class: "swatch" + (key === (now ?? "none") ? " on" : ""), title: label,
                             ariaLabel: `Highlight: ${label}` });
    if (line) Object.assign(s.style, { background: line, borderColor: line }); else s.textContent = "×";
    s.addEventListener("click", () => {
      closePicker();
      if (key === (h === root ? "green" : "none")) delete marks[h]; else marks[h] = key;
      remember(); draw(true);
    });
    return s;
  }));
  picker = el("div", { class: "picker" }, el("p", { textContent: data.people[h].name }), b, ...swaps,
              el("p", { class: "label", textContent: "Highlight" }), swatches);
  showPicker(x, y);
}

function showPicker(x, y) {
  document.body.append(picker);
  picker.style.left = Math.max(8, Math.min(x, innerWidth - picker.offsetWidth - 8)) + "px";
  picker.style.top = Math.max(8, Math.min(y + 8, innerHeight - picker.offsetHeight - 8)) + "px";
}

function pick(items, x, y) {
  closePicker();
  const back = keys => { keys.forEach(k => { excluded.delete(k); single.delete(k); }); remember(); draw(true); };
  picker = el("div", { class: "picker" }, el("p", { textContent: "Left out: click to bring back" }),
    ...items.map(i => {
      const b = el("button", { type: "button" }, i.label, " ", el("small", { textContent: i.sub }));
      b.addEventListener("click", () => back([i.key]));
      return b;
    }));
  if (items.length > 1) {
    const b = el("button", { type: "button", class: "all", textContent: "Bring them all back" });
    b.addEventListener("click", () => back(items.map(i => i.key)));
    picker.append(b);
  }
  showPicker(x, y);
}

$("chart").addEventListener("click", e => {
  const hide = e.target.closest("[data-hide]"), list = e.target.closest("[data-more]");
  const opening = e.target.closest("[data-open]"), folding = e.target.closest("[data-fold]");
  const up = e.target.closest("[data-up], [data-add]");
  if (up) return up.dataset.up ? goUp(up.dataset.up) : addUp(up.dataset.add);
  if (hide) { if (!cut(hide.dataset.hide)) { excluded.add(hide.dataset.hide); remember(); draw(true); } }
  else if (opening) { open.add(opening.dataset.open); remember(); draw(true); }
  else if (folding) prune(drawn.prunes.get(folding.dataset.fold));
  else if (list) { e.stopPropagation(); pick(drawn.lists[list.dataset.more], e.clientX, e.clientY); }
});
// double-click or right-click someone for what can be done with them
for (const how of ["dblclick", "contextmenu"])
  $("chart").addEventListener(how, e => {
    const who = e.target.closest("[data-who]");
    if (who) { e.preventDefault(); e.stopPropagation(); options(who.dataset.who, e.clientX, e.clientY); }
  });
document.addEventListener("click", e => { if (picker && !picker.contains(e.target)) closePicker(); });

// Dragging a box sideways moves that couple (with Shift, everyone below them too), kept with the
// chart as how far each was moved from where it was put
let dragging = null;
function branchOf(n) {
  return [n.h, ...n.fams.flatMap(f => f.kids.filter(k => !k.to).flatMap(branchOf))];
}
$("chart").addEventListener("pointerdown", e => {
  const g = e.target.closest("[data-block]");
  if (!g || e.button !== 0) return;
  const h = g.dataset.block, who = e.shiftKey ? branchOf(drawn.nodes.get(h)) : [h];
  dragging = { x: e.clientX, who, from: Object.fromEntries(who.map(w => [w, moves[w] ?? 0])), moved: false };
  e.preventDefault();
});
document.addEventListener("pointermove", e => {
  if (!dragging) return;
  const dx = (e.clientX - dragging.x) / shown();
  if (!dragging.moved && Math.abs(dx) < 3) return;
  dragging.moved = true;
  $("chart").classList.add("dragging");
  for (const w of dragging.who) {
    const to = Math.round(dragging.from[w] + dx);
    if (to) moves[w] = to; else delete moves[w];
  }
  draw(true);
});
document.addEventListener("pointerup", () => {
  if (dragging?.moved) remember();
  dragging = null;
  $("chart").classList.remove("dragging");
});
document.addEventListener("keydown", e => { if (e.key === "Escape") closePicker(); });

function zoom() {
  const svg = $("chart").querySelector("svg");
  if (!svg) return;
  const s = scale ?? Math.max(fitScale(), 0.6);
  svg.setAttribute("width", Math.round(drawn.width * s));
  svg.setAttribute("height", Math.round(drawn.height * s));
}

function fitScale() {
  return Math.min(1, ($("chart").clientWidth - 40) / drawn.width);
}

// A PNG of the chart at twice its size (less if it would be too big for the browser), without
// the crosses and small boxes, kept in ~/Documents/MyFamilyTree/pictures under the chart's name
function savePicture() {
  if (!drawn) return;
  const clean = svgOf(false);
  const s = Math.min(2, 16000 / Math.max(clean.width, clean.height));
  const name = chartName || `Family of ${data.people[root].name}`;
  const image = new Image();
  image.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(clean.width * s);
    canvas.height = Math.round(clean.height * s);
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(async blob => {
      const r = await ask("/api/picture?name=" + encodeURIComponent(name), { method: "POST", body: blob });
      alert(r?.ok ? `The picture is saved as\n${(await r.json()).path}` : r ? "The picture couldn't be saved." : STOPPED);
    }, "image/png");
  };
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(clean.svg);
}

$("trees").addEventListener("change", async () => { location.hash = ""; await loadTree($("trees").value); showCharts(); });
$("charts").addEventListener("change", () => openChart($("charts").value));
$("saveChart").addEventListener("click", saveChart);
$("chartName").addEventListener("keydown", e => { if (e.key === "Enter") saveChart(); });
$("deleteChart").addEventListener("click", deleteChart);
$("openAll").addEventListener("click", () => { familiesBelow().forEach(fh => open.add(fh)); remember(); draw(); });
$("resetMoves").addEventListener("click", () => { moves = {}; remember(); draw(true); });
// Back to the key person alone, as a new chart has them: nothing opened, added or left out, and
// nothing remembered of what was (the title, commentary and colours stay)
$("clearChart").addEventListener("click", () => {
  for (const s of [excluded, open, single, ups, swapped]) s.clear();
  moves = {};
  setRoot(root, false);
});
$("find").addEventListener("input", find);
for (const [k, id] of Object.entries(LOOK_FIELDS))
  $(id).addEventListener("input", () => { look[k] = k === "source" ? $(id).checked : $(id).value; remember(); draw(true); });
$("find").addEventListener("focus", () => { if ($("find").value && root && $("find").value === data.people[root].name) $("find").select(); });
const shown = () => Number($("chart").querySelector("svg")?.getAttribute("width")) / drawn.width;
$("fit").addEventListener("click", () => { if (drawn) { scale = fitScale(); zoom(); } });
$("smaller").addEventListener("click", () => { if (drawn) { scale = shown() / 1.25; zoom(); } });
$("bigger").addEventListener("click", () => { if (drawn) { scale = Math.min(4, shown() * 1.25); zoom(); } });
$("save").addEventListener("click", savePicture);
$("print").addEventListener("click", () => window.print());
// ---- Info: Help and About ----

function infoMenu(show) {
  $("infoMenu").hidden = !show;
  $("infoButton").setAttribute("aria-expanded", show);
}

// help.txt: "# " starts a heading, "- " an item in a list, anything else a paragraph; opened at
// the heading named, if any
async function showHelp(at) {
  infoMenu(false);
  const r = await ask("/help.txt");
  if (!r) return alert(STOPPED);
  const text = await r.text();
  const parts = [];
  let list = null;
  for (const line of text.split("\n")) {
    if (!line.startsWith("- ") && !line.startsWith("  ")) list = null;
    if (line.startsWith("# ")) parts.push(el("h3", { textContent: line.slice(2) }));
    else if (line.startsWith("- ")) {
      if (!list) parts.push(list = el("ul"));
      list.append(el("li", { textContent: line.slice(2) }));
    } else if (line.startsWith("  ") && (list || parts.at(-1)?.tagName === "P")) {
      const last = list ? list.lastChild : parts.at(-1);
      last.textContent += " " + line.trim();
    } else if (line.trim()) {
      const last = parts.at(-1);
      if (last?.tagName === "P" && !last.dataset.done) last.textContent += " " + line.trim();
      else parts.push(el("p", { textContent: line.trim() }));
    } else if (parts.at(-1)?.tagName === "P") parts.at(-1).dataset.done = "1";
  }
  $("helpText").replaceChildren(...parts);
  $("help").showModal();
  $("help").scrollTop = 0;
  const head = typeof at === "string" && parts.find(p => p.tagName === "H3" && p.textContent === at);
  if (head) $("help").scrollTop = head.offsetTop - 16;
}

let aboutText = "";
async function showAbout() {
  infoMenu(false);
  const r = await ask("/api/about");
  if (!r) return alert(STOPPED);
  const facts = await r.json();
  const [version, released] = facts.map(f => f[1]);
  $("aboutTitle").textContent = `MyFamilyTree-Browser ${version} (${released})`;
  $("aboutFacts").replaceChildren(...facts.map(([name, value]) =>
    el("tr", {}, el("th", { textContent: name }), el("td", { textContent: value }))));
  aboutText = `MyFamilyTree-Browser ${version} (${released})\n` + facts.map(([n, v]) => `${n}: ${v}`).join("\n");
  $("copyAbout").textContent = "Copy";
  $("about").showModal();
}

// Stopping tree.py, as Ctrl+C in its terminal would (there may be none): the page then says so
async function stopProgram() {
  infoMenu(false);
  if (!confirm("Stop MyFamilyTree-Browser? Your saved charts are kept, and the chart you're working on is remembered.")) return;
  const r = await ask("/api/stop", { method: "POST", headers: { "X-MyFamilyTree": "stop" } });
  if (r && !r.ok) return alert("It couldn't be stopped.");
  document.body.replaceChildren(el("p", { className: "stopped",
    textContent: "MyFamilyTree-Browser has stopped. To use it again, start it from your menu of programs, then reload this page." }));
}

$("infoButton").addEventListener("click", e => { e.stopPropagation(); infoMenu($("infoMenu").hidden); });
$("helpButton").addEventListener("click", () => showHelp());
for (const a of document.querySelectorAll("[data-help]"))
  a.addEventListener("click", e => { e.preventDefault(); showHelp(a.dataset.help); });
$("aboutButton").addEventListener("click", showAbout);
$("stopButton").addEventListener("click", stopProgram);
document.addEventListener("click", e => { if (!$("infoMenu").hidden && !e.target.closest(".info")) infoMenu(false); });
document.addEventListener("keydown", e => {
  if (e.key === "F1") { e.preventDefault(); showHelp(); }
  if (e.key === "Escape") infoMenu(false);
});
for (const d of document.querySelectorAll(".window")) {
  d.querySelector(".close").addEventListener("click", () => d.close());
  d.addEventListener("click", e => { if (e.target === d) d.close(); });     // outside the window
}
$("copyAbout").addEventListener("click", async () => {      // to send with a question or a problem
  try { await navigator.clipboard.writeText(aboutText); $("copyAbout").textContent = "Copied"; }
  catch { $("copyAbout").textContent = "Couldn't copy"; }
});

// printed without the crosses and small boxes
window.addEventListener("beforeprint", () => { if (drawn) $("chart").innerHTML = svgOf(false).svg; });
window.addEventListener("afterprint", () => draw(true));
window.addEventListener("resize", () => { if (scale === null) zoom(); });
loadTrees();
