#!/usr/bin/env node
/**
 * Capturas de la web para revisar cambios visuales en un minuto.
 *
 *   npm run capturas                       → local con datos de prueba (arranca `next dev` si no está en marcha)
 *   npm run capturas -- --actualizar       → guarda las capturas actuales como referencia
 *   npm run capturas -- --base https://urbalens.com --informe <id>   → producción, con un informe real
 *
 * Hace capturas de portada, buscador, informe y la página de peores casos en escritorio y móvil, con el movimiento
 * reducido para que salgan siempre iguales. Las compara píxel a píxel con tests/capturas/referencia, pasa axe
 * (accesibilidad WCAG 2.1 AA) y escribe tests/capturas/resumen.md. Sale con código 1 si hay errores de axe graves.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes(`--${k}`);
const BASE = arg("base", "http://localhost:3005").replace(/\/$/, "");
const LOCAL = /localhost|127\.0\.0\.1/.test(BASE);
const INFORME = arg("informe", "36bf5551-aa7e-49f4-9465-95526a04aab4"); // el de los datos de prueba
const DIR = path.resolve("tests/capturas");
const ACT = path.join(DIR, "actual"), REF = path.join(DIR, "referencia"), DIFF = path.join(DIR, "diferencias");

// Respuestas simuladas del buscador: así la captura no depende del Catastro.
const LOCATE = { address: "CL TAULAT 57 08005 BARCELONA (BARCELONA)", parcelRef: "9822403DF3892D", suggestedRef: "9822403DF3892D0004LL", candidates: [
  { ref: "9822403DF3892D0001DD", label: "Planta BJ, puerta 01", use: "Comercial", builtM2: 120, yearBuilt: 1900 },
  { ref: "9822403DF3892D0004LL", label: "Planta 02, puerta 01", use: "Residencial", builtM2: 82, yearBuilt: 1900 },
  { ref: "9822403DF3892D0005BB", label: "Planta 02, puerta 02", use: "Residencial", builtM2: 78, yearBuilt: 1900 }] };
const FACADE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8sPfffwAH7gNHM7l8swAAAABJRU5ErkJggg==", "base64");

const VIEWPORTS = { escritorio: { width: 1366, height: 900 }, movil: { width: 390, height: 844 } };

async function up(url) { try { return (await fetch(url, { signal: AbortSignal.timeout(5000) })).ok; } catch { return false; } }
async function ensureServer() {
  if (await up(`${BASE}/`)) return null;
  if (!LOCAL) throw new Error(`${BASE} no responde`);
  const port = new URL(BASE).port || "3005";
  console.log(`Arrancando next dev en el puerto ${port} con datos de prueba…`);
  const child = spawn("npx", ["next", "dev", "-p", port], { env: { ...process.env, UL_FIXTURES: "1" }, stdio: "ignore", detached: true });
  for (let i = 0; i < 90; i++) { if (await up(`${BASE}/`)) return child; await new Promise((r) => setTimeout(r, 2000)); }
  throw new Error("next dev no ha arrancado en 3 minutos");
}
const unstick = (p) => p.evaluate(() => { const b = document.querySelector(".bar"); if (b) b.style.position = "static"; });

async function shots(browser) {
  const files = [];
  const a11y = [];
  const save = async (el, name) => { if (!el) return; const f = path.join(ACT, `${name}.png`); await el.screenshot({ path: f }); files.push(f); };
  for (const [dev, viewport] of Object.entries(VIEWPORTS)) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: "reduce", locale: "es-ES" });
    const p = await ctx.newPage();
    await p.route("**/api/reports/locate", (r) => r.fulfill({ json: LOCATE }));
    await p.route("**/api/reports/understand", (r) => r.fulfill({ json: {} }));
    await p.route("**/api/fachada**", (r) => r.fulfill({ body: FACADE, contentType: "image/png" }));

    await p.goto(`${BASE}/`, { waitUntil: "networkidle", timeout: 120_000 });
    await save(p, `portada-${dev}`);
    if (dev === "escritorio") a11y.push(["portada", await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()]);
    await unstick(p);
    await save(await p.$('section[aria-labelledby="h-preg"]'), `portada-preguntas-${dev}`);

    await p.fill('.search-form input:not([type]), .search-form input[type="text"]', "Taulat 57, 2º 1ª, 389000 €");
    await p.click('.search-form button[type="submit"]');
    await p.waitForSelector(".sf-verify", { timeout: 30_000 });
    await unstick(p);
    await save(await p.$(".search"), `buscador-${dev}`);

    await p.goto(`${BASE}/informe/${INFORME}`, { waitUntil: "networkidle", timeout: 120_000 });
    await save(p, `informe-inicio-${dev}`);
    if (dev === "escritorio") a11y.push(["informe", await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()]);
    await unstick(p);
    for (const id of ["veredicto", "precio", "coste", "preguntar", "vivir", "firmar"]) {
      const el = await p.$(`#${id}`);
      if (el) { await el.scrollIntoViewIfNeeded(); await save(el, `informe-${id}-${dev}`); }
    }
    if (dev === "escritorio") {
      await p.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
      await p.pdf({ path: path.join(ACT, "informe.pdf"), format: "A4", printBackground: true });
    }
    await ctx.close();
  }
  if (LOCAL) {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 800 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/dev/peores-casos`, { waitUntil: "networkidle", timeout: 120_000 });
    const wide = await p.evaluate(() => document.documentElement.scrollWidth);
    if (wide > 320) console.log(`⚠ peores-casos se sale del ancho: ${wide}px en una pantalla de 320px`);
    await unstick(p);
    await save(await p.$(".rp"), "peores-casos-320");
    a11y.push(["peores-casos", await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()]);
    await ctx.close();
  }
  return { files, a11y };
}

function compare(files) {
  const rows = [];
  for (const f of files) {
    const name = path.basename(f);
    const ref = path.join(REF, name);
    if (!existsSync(ref)) { rows.push([name, "nueva", null]); continue; }
    const a = PNG.sync.read(readFileSync(ref)), b = PNG.sync.read(readFileSync(f));
    if (a.width !== b.width || a.height !== b.height) { rows.push([name, `cambia de tamaño (${a.width}×${a.height} → ${b.width}×${b.height})`, null]); continue; }
    const out = new PNG({ width: a.width, height: a.height });
    const n = pixelmatch(a.data, b.data, out.data, a.width, a.height, { threshold: 0.1 });
    const pct = (n / (a.width * a.height)) * 100;
    if (n > 0) writeFileSync(path.join(DIFF, name), PNG.sync.write(out));
    rows.push([name, n === 0 ? "igual" : `${pct.toFixed(2)} % de píxeles distintos`, pct]);
  }
  return rows;
}

const main = async () => {
  rmSync(ACT, { recursive: true, force: true }); rmSync(DIFF, { recursive: true, force: true });
  mkdirSync(ACT, { recursive: true }); mkdirSync(DIFF, { recursive: true }); mkdirSync(REF, { recursive: true });
  const server = await ensureServer();
  const browser = await chromium.launch();
  let result;
  try { result = await shots(browser); } finally { await browser.close(); if (server) process.kill(-server.pid); }

  if (flag("actualizar")) {
    for (const f of readdirSync(REF)) rmSync(path.join(REF, f));
    for (const f of result.files) copyFileSync(f, path.join(REF, path.basename(f)));
    console.log(`Referencia actualizada con ${result.files.length} capturas.`);
  }
  const rows = compare(result.files);
  const serious = result.a11y.flatMap(([page, r]) => r.violations.filter((v) => ["serious", "critical"].includes(v.impact)).map((v) => ({ page, ...v })));
  const minor = result.a11y.flatMap(([page, r]) => r.violations.filter((v) => !["serious", "critical"].includes(v.impact)).map((v) => ({ page, ...v })));
  const md = [
    `# Capturas · ${new Date().toISOString().slice(0, 16).replace("T", " ")}`, "", `Base: ${BASE}`, "",
    "## Cambios visuales", "", "| Captura | Resultado |", "|---|---|", ...rows.map(([n, r]) => `| ${n} | ${r} |`), "",
    "## Accesibilidad (axe, WCAG 2.1 AA)", "",
    serious.length ? serious.map((v) => `- **${v.impact}** · ${v.page} · ${v.help} (${v.nodes.length}) · ${v.id}`).join("\n") : "Sin errores graves.",
    minor.length ? `\nMenores:\n${minor.map((v) => `- ${v.page} · ${v.help} (${v.nodes.length}) · ${v.id}`).join("\n")}` : "", "",
  ].join("\n");
  writeFileSync(path.join(DIR, "resumen.md"), md);
  console.log(md);
  process.exit(serious.length ? 1 : 0);
};
main().catch((e) => { console.error(e); process.exit(2); });
