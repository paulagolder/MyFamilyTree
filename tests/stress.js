// Run in the page: for each family tree (Gramps's, or a GEDCOM file), charts about many people, opened down and with every ▲
// pressed for a few rounds; counts people drawn twice, ▲s that do nothing, and errors
(async () => {
  const report = { charts: 0, twice: [], dead: [], errors: [] };
  const name = h => data.people[h]?.name;
  let seed = 7;
  const rand = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (const t of trees.filter(t => t.people)) {
    await loadTree(t.id, null);
    const people = Object.keys(data.people);
    const tries = Math.min(PER_TREE, people.length);
    for (let i = 0; i < tries; i++) {
      const h = people[rand(people.length)];
      setRoot(h, true);
      if (rand(2)) familiesBelow().forEach(fh => open.add(fh));
      for (let round = 0; round < ROUNDS; round++) {
        let d;
        try { d = svgOf(true); } catch (e) { report.errors.push(`${t.name}: ${name(h)} round ${round}: ${e.message}`); report.state ??= { ...chartNow(), stack: e.stack.split("\n").slice(0, 6).join(" | ") }; break; }
        report.charts++;
        const doc = new DOMParser().parseFromString(d.svg, "image/svg+xml");
        const seen = new Map();
        for (const g of doc.querySelectorAll("[data-who]")) seen.set(g.dataset.who, (seen.get(g.dataset.who) ?? 0) + 1);
        for (const [w, n] of seen) if (n > 1) { report.twice.push(`${t.name}: chart of ${name(h)}: ${name(w)} ×${n}`); (report.twiceStates ??= {})[t.name] ??= { ...chartNow(), who: w }; }
        // press each ▲ that adds just parents, and see that it did something
        const adds = [...doc.querySelectorAll("[data-add]")].map(g => g.dataset.add);
        if (!adds.length) break;
        for (const a of adds) {
          const before = ups.has(a);
          ups.add(a);
          let after;
          try { after = svgOf(true); } catch (e) { report.errors.push(`${t.name}: ${name(h)}, ▲ on ${name(a)}: ${e.message}`); ups.delete(a); continue; }
          if (after.svg.includes(`data-add="${a}"`)) report.dead.push(`${t.name}: chart of ${name(h)}: ▲ on ${name(a)}`);
          if (!before && KEEP && rand(3) === 0) ups.delete(a);     // keep some, so the next round goes further
        }
        // and open some of the families now shown
        for (const m of d.svg.matchAll(/data-open="([^"]+)"/g)) if (rand(3)) open.add(m[1]);
      }
    }
  }
  const few = a => [...new Set(a)].slice(0, 15);
  return JSON.stringify({ charts: report.charts, twice: report.twice.length, dead: report.dead.length, errors: report.errors.length,
                          twiceSome: few(report.twice), deadSome: few(report.dead), errorsSome: few(report.errors), state: report.state, twiceState: report.twiceStates }, null, 1);
})()
