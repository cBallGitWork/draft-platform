import { createRequire } from "node:module";
import { writeFileSync, readFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const [D, OUT] = process.argv.slice(2);
const pages = JSON.parse(readFileSync(process.argv[4], "utf8"));
const b = await chromium.launch();
// 1. fresh 2x shots of each page
for (const [L, , , f] of pages) for (const [w, n] of [[390, "phone"], [1440, "pc"]]) {
  const t = await b.newPage({ viewport: { width: w, height: w < 700 ? 844 : 900 }, deviceScaleFactor: 2 });
  await t.goto(`file://${D}/${f}/page.html`, { waitUntil: "networkidle" });
  await t.evaluate(() => document.fonts.ready);
  await t.screenshot({ path: `${L}-${n}.png`, fullPage: true });
  await t.close();
}
const css = `*{box-sizing:border-box;margin:0}body{font-family:Archivo,system-ui,sans-serif;background:#101418;color:#fff}
.card{width:1600px;padding:44px 48px 48px;background:#101418}
.top{display:flex;align-items:center;gap:26px;margin-bottom:34px}
.l{width:108px;height:108px;border-radius:50%;background:#ffd23f;color:#101418;font-size:72px;font-weight:900;display:grid;place-items:center;flex:none}
h1{font-size:58px;font-weight:900;letter-spacing:-.01em;line-height:1}.sub{font-size:28px;color:#b9c2cc;margin-top:10px;font-weight:500}
.of{margin-left:auto;font-size:22px;color:#7d8894;font-weight:600;text-align:right;line-height:1.35}
.row{display:flex;gap:40px;align-items:flex-start}
.ph{width:390px;flex:none}.pc{flex:1;min-width:0}
.cap{font-size:20px;color:#7d8894;font-weight:700;margin-bottom:10px}
.frame{border-radius:14px;overflow:hidden;background:#000;box-shadow:0 0 0 2px #2a323b;position:relative}
.ph .frame{max-height:1290px}.frame img{display:block;width:100%}
.more{position:absolute;left:0;right:0;bottom:0;height:120px;background:linear-gradient(transparent,#101418);display:flex;align-items:flex-end;justify-content:center;padding-bottom:12px;font-size:20px;font-weight:700;color:#b9c2cc}`;
const font = `<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@500;600;700;900&display=swap" rel="stylesheet">`;
for (const [L, name, idea, f] of pages) {
  const t = await b.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const html = `<!doctype html>${font}<style>${css}</style><div class="card"><div class="top"><div class="l">${L}</div><div><h1>${name}</h1><div class="sub">${idea}</div></div><div class="of">Matchup page<br>design ${L} of A to J</div></div>
  <div class="row"><div class="ph"><div class="cap">On a phone</div><div class="frame"><img id="p" src="file://${process.cwd()}/${L}-phone.png"><div class="more" id="m" hidden>scrolls on</div></div></div>
  <div class="pc"><div class="cap">On a computer</div><div class="frame"><img src="file://${process.cwd()}/${L}-pc.png"></div></div></div></div>`;
  writeFileSync(`${L}.html`, html);
  await t.goto(`file://${process.cwd()}/${L}.html`, { waitUntil: "networkidle" });
  await t.evaluate(() => document.fonts.ready);
  await t.evaluate(() => { const p = document.getElementById("p"); if (p.getBoundingClientRect().height > 1295) document.getElementById("m").hidden = false; });
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  await (await t.$(".card")).screenshot({ path: `${OUT}/${L}-${slug}.jpg`, type: "jpeg", quality: 88 });
  await t.close();
}
// 2. one overview: the ten phones' first screens
const t = await b.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
const cells = pages.map(([L, name]) => `<div class="c"><div class="h"><span>${L}</span>${name}</div><div class="f"><img src="file://${process.cwd()}/${L}-phone.png"></div></div>`).join("");
writeFileSync("all.html", `<!doctype html>${font}<style>*{box-sizing:border-box;margin:0}body{font-family:Archivo,sans-serif;background:#101418;color:#fff}
.w{width:1600px;padding:40px 44px 44px}.t{font-size:46px;font-weight:900;margin-bottom:6px}.s{font-size:24px;color:#b9c2cc;margin-bottom:30px;font-weight:500}
.g{display:grid;grid-template-columns:repeat(5,1fr);gap:26px 22px}.h{font-size:22px;font-weight:700;margin-bottom:10px;display:flex;align-items:center;gap:10px;white-space:nowrap}
.h span{width:38px;height:38px;border-radius:50%;background:#ffd23f;color:#101418;font-weight:900;display:grid;place-items:center;flex:none;font-size:24px}
.f{height:612px;overflow:hidden;border-radius:10px;box-shadow:0 0 0 2px #2a323b;background:#000}.f img{width:100%;display:block}</style>
<div class="w"><div class="t">Ten designs for the Matchup page</div><div class="s">What you see first on a phone, Saturday 4.20pm, 7 points behind. Which would you want on a Saturday?</div><div class="g">${cells}</div></div>`);
await t.goto(`file://${process.cwd()}/all.html`, { waitUntil: "networkidle" });
await t.evaluate(() => document.fonts.ready);
await (await t.$(".w")).screenshot({ path: `${OUT}/0-all-ten-at-a-glance.jpg`, type: "jpeg", quality: 88 });
await b.close();
