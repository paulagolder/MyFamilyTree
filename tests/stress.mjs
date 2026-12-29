// node tests/stress.mjs [per tree] [rounds] [keep]: starts a headless Chrome, opens the page (PAGE, or localhost:9505),
// runs stress.js in the page (charts about random people in every Gramps tree, families opened and
// every ▲ pressed for some rounds), prints what it found, and stops Chrome. It only reads: nothing
// is saved, in the charts or in Gramps. Exits 1 if anyone was drawn twice, a ▲ did nothing, or a
// chart failed to draw.
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";

const [per = 40, rounds = 4, keep = "true"] = process.argv.slice(2);
const PORT = 9333, PAGE = process.env.PAGE ?? "http://localhost:9505/";

const profile = mkdtempSync(join(tmpdir(), "myfamilytree-stress-"));
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${PORT}`,
                                       `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const done = code => { chrome.kill(); setTimeout(() => { rmSync(profile, { recursive: true, force: true }); process.exit(code); }, 500); };

let page;
for (let i = 0; i < 50 && !page; i++) {
  await new Promise(r => setTimeout(r, 200));
  try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(t => t.type === "page"); } catch {}
}
if (!page) { console.error("Chrome didn't start"); done(2); }
else {
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener("open", r));
  let id = 0; const waiting = new Map();
  ws.addEventListener("message", e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.navigate", { url: PAGE });
  await new Promise(r => setTimeout(r, 2500));
  const js = readFileSync(new URL("./stress.js", import.meta.url), "utf8")
    .replace("PER_TREE", Number(per)).replace("ROUNDS", Number(rounds)).replace("KEEP", keep === "true");
  const r = await send("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true, timeout: 3600000 });
  ws.close();
  if (r.result.exceptionDetails) { console.error(JSON.stringify(r.result.exceptionDetails).slice(0, 800)); done(2); }
  else {
    const out = JSON.parse(r.result.result.value);
    console.log(JSON.stringify(out, null, 1));
    done(out.twice || out.dead || out.errors ? 1 : 0);
  }
}
