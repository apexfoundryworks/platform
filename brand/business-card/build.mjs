// Builds the business card from card.html:
//   business-card.pdf               trim size 3.5 x 2 in, page 1 front, page 2 back
//   business-card-bleed.pdf         print-shop file: 3.75 x 2.25 in (1/8 in bleed all round), page 1 front, page 2 back
//   business-card-avery-8371.pdf    Letter, 10 cards per page (Avery 8371 layout), page 1 fronts, page 2 backs
//   business-card-front.png         2100 x 1200 (600 dpi)
//   business-card-back.png          2100 x 1200 (600 dpi)
// Run from anywhere:  node brand/business-card/build.mjs   (needs Playwright + Chromium)
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

// createRequire honours NODE_PATH, so a globally installed Playwright works too:
//   NODE_PATH=$(npm root -g) node brand/business-card/build.mjs
// If only playwright-core is installed (no bundled Chromium), it uses the Google Chrome app instead.
const req = createRequire(import.meta.url);
let pw, launchOpts = {};
try { pw = req("playwright"); } catch { pw = req("playwright-core"); launchOpts = { channel: "chrome" }; }
const { chromium } = pw;

const dir = path.dirname(fileURLToPath(import.meta.url));
const url = pathToFileURL(path.join(dir, "card.html")).href;
const out = (f) => path.join(dir, f);

const browser = await chromium.launch(launchOpts);
try {
  // 3.5 x 2 in = 336 x 192 CSS px; scale 6.25 gives 600 dpi.
  const page = await browser.newPage({ viewport: { width: 336, height: 192 }, deviceScaleFactor: 6.25 });
  const load = async () => { await page.goto(url); await page.evaluate(() => document.fonts.ready); };

  // Trim size
  await load();
  await page.locator(".front").screenshot({ path: out("business-card-front.png") });
  await page.locator(".back").screenshot({ path: out("business-card-back.png") });
  await page.pdf({ path: out("business-card.pdf"), preferCSSPageSize: true, printBackground: true });

  // 1/8 in bleed: backgrounds, stripe and band run past the trim; text keeps the same distance from the trim.
  await load();
  await page.evaluate(() => document.documentElement.style.setProperty("--b", "0.125in"));
  await page.addStyleTag({ content: "@page { size: 3.75in 2.25in; margin: 0; }" });
  await page.pdf({ path: out("business-card-bleed.pdf"), preferCSSPageSize: true, printBackground: true });

  // Avery 8371: two Letter sheets, 10 fronts then 10 backs. The layout is left-right symmetric,
  // so the backs line up when printed double-sided (flip on long edge).
  await load();
  await page.evaluate(() => {
    for (const side of ["front", "back"]) {
      const card = document.querySelector(`body > .card.${side}`);
      const sheet = document.createElement("div");
      sheet.className = "sheet";
      for (let i = 0; i < 10; i++) sheet.appendChild(card.cloneNode(true));
      document.body.appendChild(sheet);
      card.remove();
    }
  });
  await page.addStyleTag({ content: "@page { size: 8.5in 11in; margin: 0; }" });
  await page.pdf({ path: out("business-card-avery-8371.pdf"), preferCSSPageSize: true, printBackground: true });

  console.log("Wrote business-card.pdf, business-card-bleed.pdf, business-card-avery-8371.pdf and the PNGs");
} finally {
  await browser.close();
}
