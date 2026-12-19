import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { madridDay, madridDayStartIso, madridParts } from "@/lib/time";
import { tr } from "@/i18n/dict";
import type { Lang } from "@/i18n/core";
import { pushToUser } from "@/lib/push";
import { emailEnabled, sendEmail } from "@/lib/email";
import { DOC_LABEL, type Alert, type DocKind } from "./alerts";
import { ALL_KINDS, NOTIF_KINDS, candidates, defaultScope, isQuietHour, recipients, type Member, type NotifKind, type NotifLevel, type Prefs } from "./notify-core";

export type Notification = { id: string; kind: NotifKind | "prueba"; level: NotifLevel; title: string; body: string; href: string | null; created_at: string; read_at: string | null };
export type NotifPrefs = { scope: "mios" | "agencia"; kinds: NotifKind[]; email: "nunca" | "diario" | "semanal"; quiet: boolean; custom: boolean };

const db = () => createAdminClient();

/* ------------------------------ Generar ------------------------------ */

/**
 * Revisa la agencia y crea los avisos nuevos para cada persona (cada situación se avisa una vez).
 * La primera vez que alguien recibe avisos se crean sin push, para no enviarle de golpe todo lo antiguo.
 */
export async function syncAgency(agencyId: string, opts: { push?: boolean } = {}): Promise<number> {
  const d = db();
  const today = madridDay();
  const tomorrow = madridDay(new Date(Date.now() + 36 * 3600_000));
  const [{ data: members }, { data: assets }, { data: contracts }, { data: docs }, { data: rejections }, { data: agenda }] = await Promise.all([
    d.from("agency_members").select("user_id, role").eq("agency_id", agencyId),
    d.from("agency_assets").select("id, title, address, ref_catastral, agent_id, alerts, listing_generated:listing->>generated_at, listing_approved:listing->>approved_at").eq("agency_id", agencyId).limit(5000),
    d.from("agency_contracts").select("id, asset_id, kind, generated_at").eq("agency_id", agencyId).eq("status", "borrador").not("body", "is", null).limit(1000),
    d.from("agency_documents").select("id, asset_id, kind").eq("agency_id", agencyId).eq("needs_review", true).is("reviewed_at", null).limit(1000),
    d.from("agency_activities").select("id, asset_id, body, created_by").eq("agency_id", agencyId).like("body", "Documento rechazado%").gte("created_at", new Date(Date.now() - 7 * 86_400_000).toISOString()).limit(500),
    d.from("agency_activities").select("id, asset_id, kind, body, due_at, created_by").eq("agency_id", agencyId).in("kind", ["visita", "tarea"]).is("done_at", null).gte("due_at", madridDayStartIso(today)).lt("due_at", madridDayStartIso(tomorrow)).limit(500),
  ]);
  if (!members?.length) return 0;

  const label = (a: { title: string | null; address: string | null; ref_catastral: string | null }) => a.title || a.address || a.ref_catastral || "Inmueble";
  const cands = candidates({
    assets: (assets ?? []).map((a) => ({ id: a.id, label: label(a), agent_id: a.agent_id, alerts: (a.alerts ?? []) as Alert[], listing_generated_at: a.listing_generated as string | null, listing_approved_at: a.listing_approved as string | null })),
    contracts: (contracts ?? []).map((c) => ({ id: c.id, asset_id: c.asset_id, kind: c.kind, generated_at: c.generated_at })),
    reviewDocs: (docs ?? []).map((x) => ({ id: x.id, asset_id: x.asset_id, label: DOC_LABEL[x.kind as DocKind] ?? x.kind })),
    rejections: (rejections ?? []).map((r) => ({ id: r.id, asset_id: r.asset_id, body: r.body, created_by: r.created_by })),
    agenda: (agenda ?? []).filter((g) => madridDay(g.due_at) === today).map((g) => {
      const p = madridParts(new Date(g.due_at));
      return { id: g.id, asset_id: g.asset_id, kind: g.kind, body: g.body, time: `${String(p.h).padStart(2, "0")}:${String(p.mi).padStart(2, "0")}`, created_by: g.created_by };
    }),
  });
  if (!cands.length) return 0;

  const ms = members as Member[];
  const ids = ms.map((m) => m.user_id);
  const [{ data: prefRows }, { data: seen }] = await Promise.all([
    d.from("notification_prefs").select("user_id, scope, kinds").in("user_id", ids),
    d.from("agency_notifications").select("user_id").eq("agency_id", agencyId).in("user_id", ids).limit(1000),
  ]);
  const prefs = new Map<string, Prefs>((prefRows ?? []).map((p) => [p.user_id, { scope: p.scope, kinds: p.kinds }]));
  const known = new Set((seen ?? []).map((s) => s.user_id));
  const now = new Date().toISOString();

  const rows = cands.flatMap((c) => recipients(c, ms, prefs).map((uid) => ({
    agency_id: agencyId, user_id: uid, asset_id: c.assetId, kind: c.kind, level: c.level, title: c.title.slice(0, 200), body: c.body.slice(0, 600), href: c.href, dedupe_key: c.key,
    // Primera vez: sin push (es la foto de lo que ya había).
    pushed_at: known.has(uid) ? null : now,
  })));
  let created = 0;
  const fresh: { id: string; user_id: string }[] = [];
  for (let i = 0; i < rows.length; i += 500) {
    // aislado: cada aviso se construye arriba con agency_id: agencyId
    const { data, error } = await d.from("agency_notifications").upsert(rows.slice(i, i + 500), { onConflict: "user_id,dedupe_key", ignoreDuplicates: true }).select("id, user_id");
    if (error) { console.error("avisos", error.message); continue; }
    created += data?.length ?? 0;
    fresh.push(...(data ?? []));
  }
  if (opts.push !== false && fresh.length) await deliverPending({ userIds: [...new Set(fresh.map((f) => f.user_id))] });
  return created;
}

/** Desde el panel: como mucho una revisión cada 5 minutos por agencia. */
export async function maybeSyncAgency(agencyId: string) {
  const { data } = await db().rpc("rate_hit", { p_key: `notify-sync:${agencyId}`, p_window_seconds: 300, p_limit: 1 });
  if (data === false) return;
  await syncAgency(agencyId).catch((e) => console.error("avisos", e));
}

/* ------------------------------ Entregar (push) ------------------------------ */

/**
 * Envía por push los avisos pendientes (de las últimas 24 h). De 21:00 a 8:00 se guardan para la
 * mañana, salvo que la persona lo haya desactivado. Varios avisos juntos van en una sola notificación.
 */
export async function deliverPending(opts: { userIds?: string[]; morning?: boolean } = {}) {
  const d = db();
  // aislado: reparto global de avisos pendientes (reloj); cada aviso va a su persona
  let q = d.from("agency_notifications").select("id, user_id, kind, title, body, href").is("pushed_at", null).gte("created_at", new Date(Date.now() - 86_400_000).toISOString()).order("created_at").limit(2000);
  if (opts.userIds) q = q.in("user_id", opts.userIds);
  const { data: pending } = await q;
  if (!pending?.length) return 0;
  const users = [...new Set(pending.map((p) => p.user_id))];
  const [{ data: prefRows }, { data: profiles }] = await Promise.all([
    d.from("notification_prefs").select("user_id, quiet").in("user_id", users),
    d.from("profiles").select("id, locale").in("id", users),
  ]);
  const quietOff = new Set((prefRows ?? []).filter((p) => p.quiet === false).map((p) => p.user_id));
  const langOf = new Map((profiles ?? []).map((p) => [p.id, (p.locale === "en" ? "en" : "es") as Lang]));
  const quietNow = !opts.morning && isQuietHour(madridParts().h);
  let sent = 0;
  for (const uid of users) {
    if (quietNow && !quietOff.has(uid)) continue;
    const mine = pending.filter((p) => p.user_id === uid);
    const lang = langOf.get(uid) ?? "es";
    const first = mine[mine.length - 1];
    const payload = mine.length === 1
      ? { title: first.title, body: tr(first.body, lang), url: first.href ?? "/panel/avisos", tag: first.kind }
      : { title: lang === "en" ? `${mine.length} new alerts in Urbalens` : `${mine.length} avisos nuevos en Urbalens`, body: mine.slice(-3).reverse().map((m) => `${m.title}: ${tr(m.body, lang)}`).join("\n"), url: "/panel/avisos", tag: "resumen" };
    sent += await pushToUser(uid, payload).catch(() => 0);
    // aislado: marca enviados los avisos encontrados justo arriba
    await d.from("agency_notifications").update({ pushed_at: new Date().toISOString() }).in("id", mine.map((m) => m.id));
  }
  return sent;
}

/* ------------------------------ Leer ------------------------------ */

export async function listNotifications(userId: string, opts: { limit?: number; unread?: boolean } = {}): Promise<Notification[]> {
  // aislado: avisos de la propia persona (user_id)
  let q = db().from("agency_notifications").select("id, kind, level, title, body, href, created_at, read_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(opts.limit ?? 50);
  if (opts.unread) q = q.is("read_at", null);
  const { data } = await q;
  return (data ?? []) as Notification[];
}

export async function unreadCount(userId: string): Promise<number> {
  // aislado: avisos de la propia persona (user_id)
  const { count } = await db().from("agency_notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null);
  return count ?? 0;
}

export async function markRead(userId: string, ids: string[] | "todos") {
  // aislado: avisos de la propia persona (user_id)
  let q = db().from("agency_notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).is("read_at", null);
  if (ids !== "todos") q = q.in("id", ids.slice(0, 200));
  await q;
}

/* ------------------------------ Preferencias ------------------------------ */

export async function getPrefs(userId: string, role: Member["role"]): Promise<NotifPrefs> {
  const { data } = await db().from("notification_prefs").select("scope, kinds, email, quiet").eq("user_id", userId).maybeSingle();
  return {
    scope: data?.scope ?? defaultScope(role), kinds: ((data?.kinds ?? ALL_KINDS) as NotifKind[]).filter((k) => k in NOTIF_KINDS),
    email: data?.email ?? "diario", quiet: data?.quiet ?? true, custom: !!data,
  };
}

export async function savePrefs(userId: string, p: Omit<NotifPrefs, "custom">) {
  const { error } = await db().from("notification_prefs").upsert({ user_id: userId, scope: p.scope, kinds: p.kinds, email: p.email, quiet: p.quiet, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

/* ------------------------------ Resumen por correo ------------------------------ */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Correo con los avisos sin leer desde el último resumen. Solo se envía si el correo está configurado. */
export async function runDigests(site: string): Promise<{ sent: number; status: "desactivado" | "ok" }> {
  if (!emailEnabled()) return { sent: 0, status: "desactivado" };
  const d = db();
  const monday = new Date().getDay() === 1;
  // aislado: resumen diario global (reloj); cada aviso va a su persona
  const { data: unread } = await d.from("agency_notifications").select("user_id, kind, title, body, href, created_at").is("read_at", null).gte("created_at", new Date(Date.now() - 7 * 86_400_000).toISOString()).order("created_at", { ascending: false }).limit(5000);
  const users = [...new Set((unread ?? []).map((u) => u.user_id))];
  if (!users.length) return { sent: 0, status: "ok" };
  const [{ data: prefRows }, { data: profiles }] = await Promise.all([
    d.from("notification_prefs").select("user_id, email, last_digest_at").in("user_id", users),
    d.from("profiles").select("id, locale").in("id", users),
  ]);
  const prefs = new Map((prefRows ?? []).map((p) => [p.user_id, p]));
  const langOf = new Map((profiles ?? []).map((p) => [p.id, (p.locale === "en" ? "en" : "es") as Lang]));
  let sent = 0;
  for (const uid of users) {
    const p = prefs.get(uid);
    const freq = p?.email ?? "diario";
    if (freq === "nunca" || (freq === "semanal" && !monday)) continue;
    const since = p?.last_digest_at ?? new Date(Date.now() - (freq === "semanal" ? 7 : 1) * 86_400_000).toISOString();
    const items = (unread ?? []).filter((u) => u.user_id === uid && u.created_at > since).slice(0, 30);
    if (!items.length) continue;
    const { data: u } = await d.auth.admin.getUserById(uid);
    const to = u.user?.email;
    if (!to) continue;
    const lang = langOf.get(uid) ?? "es";
    const en = lang === "en";
    const subject = en ? `Urbalens: ${items.length} alert${items.length === 1 ? "" : "s"} to review` : `Urbalens: ${items.length} aviso${items.length === 1 ? "" : "s"} por revisar`;
    const lines = items.map((i) => ({ kind: en ? NOTIF_KINDS[i.kind as NotifKind]?.en : NOTIF_KINDS[i.kind as NotifKind]?.es, title: i.title, body: tr(i.body, lang), url: `${site}${i.href ?? "/panel/avisos"}` }));
    const html = `<div style="font-family:system-ui,sans-serif;color:#111413;max-width:560px"><h2 style="font-weight:600">${esc(subject)}</h2><ul style="padding:0;list-style:none">${lines.map((l) => `<li style="margin:0 0 14px"><small style="color:#5E6461">${esc(l.kind ?? "")}</small><br><a href="${esc(l.url)}" style="color:#0F5B57;font-weight:600">${esc(l.title)}</a><br>${esc(l.body)}</li>`).join("")}</ul><p><a href="${site}/panel/avisos" style="color:#0F5B57">${en ? "Open the alert centre" : "Abrir el centro de avisos"}</a> · <a href="${site}/panel/ajustes/avisos" style="color:#5E6461">${en ? "Alert settings" : "Ajustes de avisos"}</a></p></div>`;
    const text = `${subject}\n\n${lines.map((l) => `${l.kind} · ${l.title}\n${l.body}\n${l.url}`).join("\n\n")}`;
    if ((await sendEmail(to, subject, html, text)) === "enviado") {
      sent++;
      await d.from("notification_prefs").upsert({ user_id: uid, last_digest_at: new Date().toISOString() }, { onConflict: "user_id" });
    }
  }
  return { sent, status: "ok" };
}
