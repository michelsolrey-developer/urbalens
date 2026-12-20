/**
 * Revisión de composición de las pantallas, además de los errores: centrado, proximidad, que quepa sin scroll,
 * jerarquía de textos, zona táctil de 44 px, desborde horizontal, errores de consola y axe.
 *
 *   npm run composicion                    → local con datos de prueba (arranca `next dev` si hace falta)
 *   npm run composicion -- --solo Acceso   → solo las pantallas cuyo nombre contiene «Acceso»
 *   npm run composicion -- --todo          → además recorre la app desde la portada, el panel y los enlaces de prueba
 *                                            y pasa las comprobaciones generales a cada pantalla que encuentra
 *
 * Las reglas de cada pantalla están en scripts/composicion.reglas.ts. Deja capturas en tests/capturas/composicion
 * y un resumen en tests/capturas/composicion/resumen.md. Sale con código 1 si hay avisos.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import { cabe, centradoH, centradoV, cerca, desborde, jerarquia, luminancia, tactil, type Aviso, type Caja, type Pantalla, type Texto } from "../src/lib/composicion";
import { PAGINAS } from "./composicion.reglas";

const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
const BASE = (arg("base") ?? "http://localhost:3005").replace(/\/$/, "");
const SOLO = arg("solo");
const TODO = args.includes("--todo");
/** Puntos de partida del recorrido: la web, el panel y los enlaces públicos de los datos de prueba. */
const SEMILLAS = ["/", "/agencias", "/panel", "/panel/ajustes", "/visita/tokendeprueba1234567890ab", "/propietario/gestiontoken1234567890abcd", "/propietario/propietariotoken1234567890", "/propuesta/propuestatoken1234567890ab", "/plan/plandepruebatoken1234567"];
/** Una ruta por patrón: /panel/inmuebles/<id> cuenta una vez. */
const patron = (ruta: string) => ruta.split("?")[0].replace(/\/[0-9a-f-]{16,}|\/[A-Za-z0-9]{20,}/g, "/:id");
const DIR = path.resolve("tests/capturas/composicion");
const VISTAS = { escritorio: { width: 1360, height: 900 }, movil: { width: 390, height: 844 } } as const;

async function up(url: string) { try { return (await fetch(url, { signal: AbortSignal.timeout(5000) })).ok; } catch { return false; } }
async function servidor(): Promise<ChildProcess | null> {
  if (await up(`${BASE}/`)) return null;
  if (!/localhost|127\.0\.0\.1/.test(BASE)) throw new Error(`${BASE} no responde`);
  console.log("Arrancando next dev con datos de prueba…");
  const child = spawn("npx", ["next", "dev", "-p", new URL(BASE).port || "3005"], { env: { ...process.env, UL_FIXTURES: "1" }, stdio: "ignore", detached: true });
  for (let i = 0; i < 90; i++) { if (await up(`${BASE}/`)) return child; await new Promise((r) => setTimeout(r, 2000)); }
  throw new Error("next dev no ha arrancado en 3 minutos");
}

// Playwright da width/height; se pasa a w/h. Sin caja (no existe o no se ve), null para avisar de la regla.
async function caja(p: Page, sel: string): Promise<Caja | null> {
  const b = await p.locator(sel).first().boundingBox({ timeout: 2000 }).catch(() => null);
  return b && b.width > 0 && b.height > 0 ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
}
async function texto(p: Page, sel: string): Promise<Texto | null> {
  const s = await p.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return { size: parseFloat(c.fontSize), weight: Number(c.fontWeight), color: c.color }; }, null, { timeout: 2000 }).catch(() => null);
  return s && { size: s.size, weight: s.weight, luminance: luminancia(s.color) };
}

async function revisar(p: Page, pagina: (typeof PAGINAS)[number], vista: keyof typeof VISTAS): Promise<Aviso[]> {
  const v = VISTAS[vista];
  const P: Pantalla = { w: v.width, h: v.height, scrollW: await p.evaluate(() => document.documentElement.scrollWidth) };
  const avisos: Aviso[] = [];
  const add = (a: Aviso | null) => { if (a) avisos.push(a); };
  const falta = (sel: string) => avisos.push({ regla: "selector", detalle: `No encuentro «${sel}» en la pantalla: revisa la regla.` });
  const R = pagina.reglas;

  add(desborde(P));
  for (const sel of R.centradoH ?? []) { const c = await caja(p, sel); if (c) add(centradoH(sel, c, P)); else falta(sel); }
  if (R.centradoV && vista === "escritorio") { const c = await caja(p, R.centradoV); if (c) add(centradoV(R.centradoV, c, P)); else falta(R.centradoV); }
  for (const [a, b, max] of R.cerca ?? []) { const ca = await caja(p, a), cb = await caja(p, b); if (ca && cb) add(cerca(a, ca, b, cb, max)); else falta(ca ? b : a); }
  for (const sel of R.cabe ?? []) { const c = await caja(p, sel); if (c) add(cabe(sel, c, P)); else falta(sel); }
  for (const [a, b] of R.jerarquia ?? []) { const ta = await texto(p, a), tb = await texto(p, b); if (ta && tb) add(jerarquia(a, ta, b, tb)); else falta(ta ? b : a); }
  if (vista === "movil") {
    const zona = pagina.tactil ?? "main";
    const objetivos = await p.$$eval(`${zona} a, ${zona} button, ${zona} input:not([type=hidden]):not([hidden]), ${zona} select`, (els) =>
      els.map((e) => {
        // Zona que de verdad se pulsa: la etiqueta de una casilla, y el área invisible (::after absoluto) que la amplía.
        const caja = (/^(checkbox|radio)$/.test((e as HTMLInputElement).type) && e.closest("label")) || e;
        const b = caja.getBoundingClientRect();
        const a = getComputedStyle(caja, "::after");
        // Sin funciones con nombre aquí: tsx les añade __name y en el navegador no existe.
        const [l, r, t, bo] = [a.left, a.right, a.top, a.bottom].map((v) => (v.endsWith("px") ? Math.max(0, -parseFloat(v)) : 0));
        const extra = a.content !== "none" && a.position === "absolute" ? { x: l + r, y: t + bo } : { x: 0, y: 0 };
        const inline = e.tagName === "A" && getComputedStyle(e).display === "inline";
        return { nombre: (e.textContent || (e as HTMLInputElement).name || e.id || e.tagName).trim().slice(0, 40), w: b.width + extra.x, h: b.height + extra.y, visible: b.width > 0 && b.height > 0, inline };
      })
        .filter((o) => o.visible && !o.inline)); // los enlaces dentro de una frase quedan fuera (WCAG 2.5.8)
    avisos.push(...tactil(objetivos));
  }
  const axe = await new AxeBuilder({ page: p as never }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  for (const x of axe.violations.filter((x) => x.impact === "serious" || x.impact === "critical")) avisos.push({ regla: "accesibilidad", detalle: `${x.help} (${x.nodes.length}) · ${x.id}` });
  return avisos;
}

/** Comprobaciones que valen para cualquier pantalla: imágenes rotas, letra demasiado pequeña y tablas descolocadas. */
async function generales(p: Page): Promise<Aviso[]> {
  const r = await p.evaluate(() => {
    const rotas = [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getBoundingClientRect().width > 0).map((i) => i.getAttribute("src")?.slice(0, 60) ?? "");
    const pequenas = new Set<string>();
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = n.textContent?.trim(); const el = n.parentElement;
      if (!t || !el) continue;
      const b = el.getBoundingClientRect(); if (!b.width || !b.height) continue;
      const c = getComputedStyle(el); if (c.visibility === "hidden" || parseFloat(c.opacity) === 0) continue;
      if (parseFloat(c.fontSize) < 12 && !el.closest("[aria-hidden=true], svg, sup, sub")) pequenas.add(`${t.slice(0, 30)} (${c.fontSize})`);
    }
    // Tablas: cada título debe quedar encima de su columna y las filas deben ocupar el ancho de la tabla.
    const tablas: string[] = [];
    for (const tb of document.querySelectorAll("table")) {
      const ths = [...tb.querySelectorAll("thead tr:first-child th")] as HTMLElement[];
      const fila = tb.querySelector("tbody tr");
      // En el móvil las tablas .stack esconden los títulos a propósito y se leen como tarjetas: ahí no hay columnas que alinear.
      if (!ths.length || !fila || (tb.tHead?.getBoundingClientRect().height ?? 0) <= 1) continue;
      const tds = [...fila.children] as HTMLElement[];
      if (tds.length !== ths.length) continue;
      const mal = ths.findIndex((th, i) => Math.abs(th.getBoundingClientRect().left - tds[i].getBoundingClientRect().left) > 2);
      const ancho = tb.getBoundingClientRect().width - (fila as HTMLElement).getBoundingClientRect().width;
      if (mal >= 0) tablas.push(`la columna «${ths[mal].textContent?.trim().slice(0, 24)}» no está debajo de su título`);
      else if (ancho > 4) tablas.push(`las filas no llenan la tabla (faltan ${Math.round(ancho)} px)`);
    }
    return { rotas, pequenas: [...pequenas].slice(0, 6), tablas };
  });
  return [...r.rotas.map((s) => ({ regla: "imagen rota", detalle: s })), ...r.pequenas.map((s) => ({ regla: "letra pequeña", detalle: `«${s}»: el mínimo legible es 12 px.` })),
    ...r.tablas.map((s) => ({ regla: "tabla", detalle: `En una tabla, ${s}. ¿Le llega un display de rejilla?` }))];
}

async function rastrear(browser: import("playwright").Browser): Promise<string[]> {
  const ctx = await browser.newContext({ viewport: VISTAS.escritorio });
  const p = await ctx.newPage();
  const vistas = new Set<string>(), rutas: string[] = [], cola = [...SEMILLAS];
  while (cola.length && rutas.length < 90) {
    const ruta = cola.shift()!; const k = patron(ruta);
    if (vistas.has(k)) continue; vistas.add(k);
    const res = await p.goto(`${BASE}${ruta}`, { waitUntil: "domcontentloaded", timeout: 120_000 }).catch(() => null);
    if (!res || res.status() >= 400 || new URL(p.url()).pathname === "/login" && !ruta.startsWith("/login")) continue;
    rutas.push(ruta);
    const enlaces = await p.$$eval("a[href^='/']", (as) => as.map((a) => a.getAttribute("href")!));
    for (const h of enlaces) { const limpio = h.split("#")[0]; if (limpio && !/^\/(api|en\/|_next|auth|r\/|backoffice)/.test(limpio) && !/\.(pdf|png|csv|xlsx)$/.test(limpio)) cola.push(limpio); }
  }
  await ctx.close();
  return rutas;
}

const main = async () => {
  rmSync(DIR, { recursive: true, force: true }); mkdirSync(DIR, { recursive: true });
  const srv = await servidor();
  const browser = await chromium.launch();
  const filas: string[] = [];
  let total = 0;
  try {
    for (const pagina of PAGINAS.filter((x) => !SOLO || x.nombre.includes(SOLO))) {
      for (const vista of Object.keys(VISTAS) as (keyof typeof VISTAS)[]) {
        const ctx = await browser.newContext({ viewport: VISTAS[vista], ...(vista === "movil" ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, reducedMotion: "reduce", locale: "es-ES" });
        const p = await ctx.newPage();
        const consola: string[] = [];
        p.on("console", (m) => { if (m.type() === "error") consola.push(m.text().slice(0, 160)); });
        p.on("pageerror", (e) => consola.push(String(e).slice(0, 160)));
        await p.goto(`${BASE}${pagina.ruta}`, { waitUntil: "networkidle", timeout: 120_000 });
        await p.waitForTimeout(400);
        const avisos = await revisar(p, pagina, vista);
        for (const c of consola) avisos.push({ regla: "consola", detalle: c });
        const png = `${pagina.nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${vista}.png`;
        await p.screenshot({ path: path.join(DIR, png), fullPage: true });
        total += avisos.length;
        filas.push(`### ${pagina.nombre} · ${vista}`, "", avisos.length ? avisos.map((a) => `- **${a.regla}** · ${a.detalle}`).join("\n") : "Sin avisos.", "", `Captura: ${png}`, "");
        await ctx.close();
      }
    }
    if (TODO) {
      const declaradas = new Set(PAGINAS.map((x) => patron(x.ruta)));
      const rutas = (await rastrear(browser)).filter((x) => !declaradas.has(patron(x)));
      console.log(`Recorridas ${rutas.length} pantallas más.`);
      for (const ruta of rutas) {
        for (const vista of Object.keys(VISTAS) as (keyof typeof VISTAS)[]) {
          const ctx = await browser.newContext({ viewport: VISTAS[vista], ...(vista === "movil" ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 1, reducedMotion: "reduce", locale: "es-ES" });
          const p = await ctx.newPage();
          const consola: string[] = [];
          p.on("console", (m) => { if (m.type() === "error") consola.push(m.text().slice(0, 160)); });
          p.on("pageerror", (e) => consola.push(String(e).slice(0, 160)));
          await p.goto(`${BASE}${ruta}`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => {});
          await p.waitForTimeout(300);
          const avisos = [...await revisar(p, { nombre: ruta, ruta, reglas: {} }, vista), ...await generales(p), ...consola.map((c) => ({ regla: "consola", detalle: c }))];
          const png = `todo${ruta.replace(/[^a-z0-9]+/gi, "-").slice(0, 60)}-${vista}.png`;
          await p.screenshot({ path: path.join(DIR, png), fullPage: true });
          total += avisos.length;
          filas.push(`### ${ruta} · ${vista}`, "", avisos.length ? avisos.map((a) => `- **${a.regla}** · ${a.detalle}`).join("\n") : "Sin avisos.", "", `Captura: ${png}`, "");
          await ctx.close();
        }
      }
    }
  } finally { await browser.close(); if (srv?.pid) process.kill(-srv.pid); }
  const md = [`# Composición · ${new Date().toISOString().slice(0, 16).replace("T", " ")}`, "", `Base: ${BASE} · ${total} avisos`, "", ...filas,
    "## Lo que la máquina no mide", "", "Repasa cada captura con la lista de «Revisión de composición» en docs/LECCIONES.md.", ""].join("\n");
  writeFileSync(path.join(DIR, "resumen.md"), md);
  console.log(md);
  process.exit(total ? 1 : 0);
};
main().catch((e) => { console.error(e); process.exit(2); });
