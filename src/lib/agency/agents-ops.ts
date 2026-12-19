import "server-only";
/**
 * Trabajo diario de los agentes de documentación, seguimiento y anuncios.
 * Cada uno deja propuestas (o las programa si su acción es «automático») con el mismo circuito que el
 * agente de interesados: «Por aprobar», plazo para deshacer, horario de envío y botón «Parar agentes».
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { askClaude } from "@/lib/ai/claude";
import { enqueue, registerJob } from "@/lib/jobs/queue";
import { DOC_REMINDER_SYSTEM, FOLLOW_SYSTEM, followPolicy, followUpDue, reminderDue, reminderPolicy, wantsNoContact, type AgentKind } from "./agents-core";
import { agentState, getAgent, schedule, type Agent } from "./agents";
import { adminRequestMessage, docRequestMessage, docRequests } from "./automations";
import type { AgencyDoc } from "./alerts";
import type { Operation } from "./alerts";
import type { ReportSections } from "@/lib/report/types";
import { publicUrl } from "./visits";
import { canManage, type Membership } from "./service";
import { prepareListing } from "./listing";
import { CAPT_SYSTEM, captPolicy, contractEnd, endingSoon, proposalFollowDue } from "./captacion-core";
import { followUpDue as staleDue } from "./agents-core";

const db = () => createAdminClient();
const one = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? x[0] ?? null : x ?? null);
const DAY = 86_400_000;
/** Tope por agencia y día, para que un primer arranque con mucha cartera no dispare cientos de mensajes de golpe. */
const MAX_PER_RUN = 40;
const OPEN = ["propuesta", "programada"];

type NewRun = { agent_kind: AgentKind; lead_id?: string | null; contact_id: string | null; asset_id: string | null; action: string; decision: string; draft: string | null; subject: string; recipient: string };

/** Guarda la propuesta y, si la acción es automática y los agentes no están parados, la programa. */
async function propose(agencyId: string, agent: Agent, r: NewRun, trial: boolean) {
  const { data, error } = await db().from("agency_agent_runs").insert({ agency_id: agencyId, agent_version: agent.version, ...r, lead_id: r.lead_id ?? null, draft_original: r.draft, status: trial ? "ensayo" : "propuesta" }).select("id").single();
  if (error) throw new Error(error.message);
  // Captación nunca sale sola: el primer contacto con un propietario lo decide una persona.
  if (!trial && r.draft && r.agent_kind !== "captacion" && agent.autonomy[r.action] === "automatico" && !(await agentState(agencyId)).paused) {
    await schedule(agencyId, data.id, await getAgent(agencyId, "interesados")); // horario de envío común de la agencia
  }
  return data.id as string;
}

async function agencyName(agencyId: string) {
  const { data } = await db().from("agencies").select("name").eq("id", agencyId).single();
  return data?.name ?? "";
}

/* ------------------------------ Documentación ------------------------------ */

/**
 * Recordatorios al propietario y al administrador: solo a quien ya tiene un enlace de subida activo y aún no ha
 * entregado lo que falta. Cada `every` días y como mucho `max` veces (según las instrucciones).
 */
export async function docReminders(agencyId: string, o: { trial?: boolean } = {}) {
  const agent = await getAgent(agencyId, "documentacion");
  if (!o.trial && !agent.enabled) return 0;
  const p = reminderPolicy(agent.rules);
  const { data: links } = await db().from("agency_upload_links").select("token, asset_id, audience, contact_id, created_at").eq("agency_id", agencyId).is("revoked_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(500);
  if (!links?.length) return 0;
  const assetIds = [...new Set(links.map((l) => l.asset_id))];
  const [{ data: assets }, { data: docs }, { data: people }, { data: runs }, name] = await Promise.all([
    db().from("agency_assets").select("id, operation, address, title, report_id, reports(sections)").eq("agency_id", agencyId).in("id", assetIds),
    db().from("agency_documents").select("asset_id, kind, issued_at, expires_at, created_at, extracted").eq("agency_id", agencyId).in("asset_id", assetIds),
    db().from("agency_asset_contacts").select("asset_id, role, agency_contacts(id, full_name, email)").eq("agency_id", agencyId).in("asset_id", assetIds).in("role", ["propietario", "administrador"]),
    db().from("agency_agent_runs").select("asset_id, action, status, created_at").eq("agency_id", agencyId).eq("agent_kind", "documentacion").in("asset_id", assetIds).neq("status", "ensayo").order("created_at", { ascending: false }).limit(2000),
    agencyName(agencyId),
  ]);
  if (o.trial) await db().from("agency_agent_runs").delete().eq("agency_id", agencyId).eq("agent_kind", "documentacion").eq("status", "ensayo");
  const seen = new Set<string>();
  let made = 0;
  for (const l of links) {
    if (made >= (o.trial ? 10 : MAX_PER_RUN)) break;
    const key = `${l.asset_id}:${l.audience}`;
    if (seen.has(key)) continue; // un enlace activo por destinatario
    seen.add(key);
    const a = assets?.find((x) => x.id === l.asset_id);
    if (!a) continue;
    const items = docRequests(a.operation as Operation, ((docs ?? []).filter((d) => d.asset_id === a.id)) as AgencyDoc[], new Date(), (one(a.reports) as { sections: ReportSections | null } | null)?.sections ?? null)[l.audience as "propietario" | "administrador"];
    if (!items.length) continue;
    const person = (people ?? []).map((x) => ({ role: x.role, asset_id: x.asset_id, c: one(x.agency_contacts) as { id: string; full_name: string; email: string | null } | null }))
      .find((x) => x.asset_id === a.id && (l.contact_id ? x.c?.id === l.contact_id : x.role === l.audience))?.c;
    if (!person?.email) continue;
    const action = l.audience === "propietario" ? "recordar_propietario" : "recordar_administrador";
    const mine = (runs ?? []).filter((r) => r.asset_id === a.id && r.action === action);
    if (!o.trial && mine.some((r) => OPEN.includes(r.status))) continue; // ya hay uno esperando
    const sent = mine.filter((r) => r.status === "enviada");
    if (!o.trial && !reminderDue({ linkCreatedAt: l.created_at, lastReminderAt: sent[0]?.created_at ?? null, sent: sent.length }, p)) continue;
    const where = a.address || a.title || "el inmueble";
    const link = `${publicUrl()}/subir/${l.token}`;
    const fallback = l.audience === "propietario"
      ? docRequestMessage({ agency: name, owner: person.full_name, address: where, items, link })
      : adminRequestMessage({ agency: name, address: where, items, link });
    const draft = await askClaude({
      system: DOC_REMINDER_SYSTEM, effort: "low", maxTokens: 1000,
      prompt: `Agencia: ${name}\n\nInstrucciones de la agencia:\n${agent.instructions}\n\nDestinatario: ${person.full_name} (${l.audience === "propietario" ? "propietario" : "administrador de fincas"})\nInmueble: ${where}\nRecordatorio ${sent.length + 1} de ${p.max}. Enlace enviado hace ${Math.max(1, Math.round((Date.now() - new Date(l.created_at).getTime()) / DAY))} días.\nLo que falta:\n${items.map((i) => `- ${i.label}`).join("\n")}\nEnlace de subida (inclúyelo tal cual): ${link}`,
    }).then((t) => (t.includes(link) ? t.trim() : `${t.trim()}\n\n${link}`)).catch(() => fallback);
    await propose(agencyId, agent, {
      agent_kind: "documentacion", contact_id: person.id, asset_id: a.id, action, draft, recipient: person.email,
      subject: `Recordatorio: documentación de ${where}`,
      decision: `Falta: ${items.map((i) => i.label).join(", ")}. Recordatorio ${sent.length + 1} de ${p.max}${sent[0] ? `; el último, hace ${Math.round((Date.now() - new Date(sent[0].created_at).getTime()) / DAY)} días` : ""}.`,
    }, !!o.trial);
    made++;
  }
  return made;
}

/* ------------------------------ Seguimiento ------------------------------ */

type LeadRow = { id: string; status: string; updated_at: string; contact_id: string; asset_id: string | null; agency_contacts: unknown; agency_assets: unknown };

/** Seguimiento: al día siguiente de la visita y a quien lleva días sin responder, sin pasar del máximo. */
export async function followUps(agencyId: string, o: { trial?: boolean } = {}) {
  const agent = await getAgent(agencyId, "seguimiento");
  if (!o.trial && !agent.enabled) return 0;
  const p = followPolicy(agent.rules);
  const now = Date.now();
  const [{ data: visits }, { data: stale }, name] = await Promise.all([
    db().from("agency_visit_bookings").select("lead_id, starts_at").eq("agency_id", agencyId).eq("status", "reservada").lt("starts_at", new Date(now - p.afterVisitHours * 3_600_000).toISOString()).gt("starts_at", new Date(now - 7 * DAY).toISOString()).not("lead_id", "is", null).limit(300),
    db().from("agency_leads").select("id").eq("agency_id", agencyId).in("status", ["contactado", "visita"]).lt("updated_at", new Date(now - p.staleDays * DAY).toISOString()).order("updated_at", { ascending: false }).limit(300),
    agencyName(agencyId),
  ]);
  const ids = [...new Set([...(visits ?? []).map((v) => v.lead_id as string), ...(stale ?? []).map((l) => l.id)])];
  if (!ids.length) return 0;
  const [{ data: leads }, { data: acts }, { data: runs }] = await Promise.all([
    db().from("agency_leads").select("id, status, updated_at, contact_id, asset_id, agency_contacts(full_name, email), agency_assets(title, address)").eq("agency_id", agencyId).in("id", ids),
    db().from("agency_activities").select("lead_id, kind, body, created_at").eq("agency_id", agencyId).in("lead_id", ids).order("created_at", { ascending: false }).limit(3000),
    db().from("agency_agent_runs").select("lead_id, agent_kind, action, status, created_at").eq("agency_id", agencyId).in("lead_id", ids).neq("status", "ensayo").order("created_at", { ascending: false }).limit(3000),
  ]);
  if (o.trial) await db().from("agency_agent_runs").delete().eq("agency_id", agencyId).eq("agent_kind", "seguimiento").eq("status", "ensayo");
  let made = 0;
  for (const l of (leads ?? []) as LeadRow[]) {
    if (made >= (o.trial ? 10 : MAX_PER_RUN)) break;
    const c = one(l.agency_contacts) as { full_name: string; email: string | null } | null;
    if (!c?.email) continue;
    const mineActs = (acts ?? []).filter((x) => x.lead_id === l.id);
    const lastEmail = mineActs.find((x) => x.kind === "email")?.body ?? null;
    if (wantsNoContact(lastEmail)) continue; // nunca a quien pidió no ser contactado
    const mineRuns = (runs ?? []).filter((r) => r.lead_id === l.id);
    if (!o.trial && mineRuns.some((r) => OPEN.includes(r.status))) continue; // ya hay algo esperando para esta persona
    const visit = (visits ?? []).filter((v) => v.lead_id === l.id).sort((x, y) => y.starts_at.localeCompare(x.starts_at))[0];
    const follows = mineRuns.filter((r) => r.agent_kind === "seguimiento" && r.status === "enviada");
    let action: "tras_visita" | "retomar" | null = null;
    if (visit && l.status === "visita" && !mineRuns.some((r) => r.agent_kind === "seguimiento" && r.action === "tras_visita" && r.created_at > visit.starts_at)) action = "tras_visita";
    else if (followUpDue({ lastActivityAt: mineActs[0]?.created_at ?? l.updated_at, lastFollowUpAt: follows.find((r) => r.action === "retomar")?.created_at ?? null, sent: follows.filter((r) => r.action === "retomar").length }, p) || (o.trial && !visit)) action = "retomar";
    if (!action) continue;
    const asset = one(l.agency_assets) as { title: string | null; address: string | null } | null;
    const where = asset?.address || asset?.title || "el inmueble";
    const quiet = Math.round((now - new Date(mineActs[0]?.created_at ?? l.updated_at).getTime()) / DAY);
    const situation = action === "tras_visita"
      ? `Visitó ${where} el ${new Date(visit!.starts_at).toLocaleDateString("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long" })}.`
      : `Lleva ${quiet} días sin responder. Seguimiento ${follows.filter((r) => r.action === "retomar").length + 1} de ${p.max}.`;
    const draft = await askClaude({
      system: FOLLOW_SYSTEM, effort: "low", maxTokens: 900,
      prompt: `Agencia: ${name}\n\nInstrucciones de la agencia:\n${agent.instructions}\n\nInteresado: ${c.full_name}\nInmueble: ${where}\nSituación: ${situation}\nÚltimo mensaje registrado: ${lastEmail?.slice(0, 1200) ?? "(ninguno)"}`,
    }).catch(() => null);
    if (!draft) continue;
    await propose(agencyId, agent, {
      agent_kind: "seguimiento", lead_id: l.id, contact_id: l.contact_id, asset_id: l.asset_id, action, draft: draft.trim(), recipient: c.email,
      subject: action === "tras_visita" ? `Tu visita a ${where}` : `Sobre ${where}`, decision: situation,
    }, !!o.trial);
    made++;
  }
  return made;
}

/* ------------------------------ Anuncios ------------------------------ */

/** Con «Solo, cuando hay fotos»: prepara el anuncio de los inmuebles con informe listo, 3 fotos o más y sin anuncio. */
export async function autoListings(agencyId: string) {
  const agent = await getAgent(agencyId, "anuncios");
  if (!agent.enabled || agent.autonomy.preparar_anuncio !== "automatico") return 0;
  const { data: assets } = await db().from("agency_assets").select("id").eq("agency_id", agencyId).eq("report_status", "listo").is("listing", null).not("report_id", "is", null).order("updated_at", { ascending: false }).limit(50);
  if (!assets?.length) return 0;
  const { data: photos } = await db().from("agency_files").select("asset_id").eq("agency_id", agencyId).in("asset_id", assets.map((a) => a.id)).eq("category", "foto").limit(2000);
  const count = new Map<string, number>();
  for (const f of photos ?? []) count.set(f.asset_id, (count.get(f.asset_id) ?? 0) + 1);
  let made = 0;
  for (const a of assets) {
    if (made >= 5) break; // coste acotado: 5 anuncios por agencia y día
    if ((count.get(a.id) ?? 0) < 3) continue;
    try { await prepareListing(agencyId, a.id, { save: true, auto: true, prefs: agent.instructions }); made++; } catch (e) { console.error("anuncio automático", a.id, e); }
  }
  return made;
}

/* ------------------------------ Captación ------------------------------ */

type Draft = { action: "seguir_propuesta" | "retomar_propietario" | "fin_contrato"; leadId: string | null; contactId: string; assetId: string | null; email: string; name: string; where: string; situation: string; link?: string; subject: string };

/**
 * Captación: seguimiento de propuestas sin respuesta, propietarios en captación sin noticias y contratos de alquiler
 * que terminan. Nunca envía solo: deja el mensaje para que lo apruebe una persona.
 */
export async function prospecting(agencyId: string, o: { trial?: boolean } = {}) {
  const agent = await getAgent(agencyId, "captacion");
  if (!o.trial && !agent.enabled) return 0;
  const p = captPolicy(agent.rules);
  const now = Date.now();
  const [{ data: props }, { data: leads }, { data: contracts }, { data: runs }, name] = await Promise.all([
    db().from("agency_proposals").select("id, token, asset_id, lead_id, contact_id, views, response, created_at, expires_at, revoked_at, agency_contacts(full_name, email), agency_assets(title, address)").eq("agency_id", agencyId).is("response", null).is("revoked_at", null).gt("expires_at", new Date(now).toISOString()).order("created_at", { ascending: false }).limit(300),
    db().from("agency_leads").select("id, status, updated_at, contact_id, asset_id, agency_contacts(full_name, email), agency_assets(title, address)").eq("agency_id", agencyId).eq("kind", "propietario").in("status", ["nuevo", "contactado", "visita"]).lt("updated_at", new Date(now - p.staleDays * DAY).toISOString()).limit(300),
    db().from("agency_contracts").select("id, asset_id, start_date, end_date, data, agency_assets(title, address)").eq("agency_id", agencyId).eq("kind", "alquiler").eq("status", "firmado").limit(500),
    db().from("agency_agent_runs").select("lead_id, contact_id, asset_id, action, status, created_at").eq("agency_id", agencyId).eq("agent_kind", "captacion").neq("status", "ensayo").order("created_at", { ascending: false }).limit(3000),
    agencyName(agencyId),
  ]);
  const all = runs ?? [];
  const openFor = (contactId: string) => all.some((r) => r.contact_id === contactId && OPEN.includes(r.status));
  const drafts: Draft[] = [];

  for (const x of props ?? []) {
    const c = one(x.agency_contacts) as { full_name: string; email: string | null } | null;
    if (!c?.email || !x.contact_id) continue;
    const mine = all.filter((r) => r.action === "seguir_propuesta" && r.asset_id === x.asset_id && r.contact_id === x.contact_id && r.created_at > x.created_at);
    const sent = mine.filter((r) => r.status === "enviada");
    if (!proposalFollowDue({ createdAt: x.created_at, lastFollowAt: mine[0]?.created_at ?? null, sent: sent.length, responded: false, expired: false }, p) && !o.trial) continue;
    const a = one(x.agency_assets) as { title: string | null; address: string | null } | null;
    const where = a?.title || a?.address || "tu inmueble";
    const days = Math.round((now - new Date(x.created_at).getTime()) / DAY);
    drafts.push({ action: "seguir_propuesta", leadId: x.lead_id, contactId: x.contact_id, assetId: x.asset_id, email: c.email, name: c.full_name, where, link: `${publicUrl()}/propuesta/${x.token}`,
      situation: `Le enviamos la propuesta de ${where} hace ${days} días y no ha respondido${x.views ? " (la ha abierto)" : " (aún no la ha abierto)"}. Seguimiento ${sent.length + 1} de ${p.max}.`, subject: `Tu propuesta para ${where}` });
  }

  for (const l of leads ?? []) {
    const c = one(l.agency_contacts) as { full_name: string; email: string | null } | null;
    if (!c?.email) continue;
    if ((props ?? []).some((x) => x.lead_id === l.id)) continue; // ya lo cubre el seguimiento de la propuesta
    const mine = all.filter((r) => r.action === "retomar_propietario" && r.lead_id === l.id);
    const sent = mine.filter((r) => r.status === "enviada");
    if (!staleDue({ lastActivityAt: l.updated_at, lastFollowUpAt: mine[0]?.created_at ?? null, sent: sent.length }, { staleDays: p.staleDays, max: p.max }) && !o.trial) continue;
    const a = one(l.agency_assets) as { title: string | null; address: string | null } | null;
    const where = a?.title || a?.address || "su inmueble";
    const days = Math.round((now - new Date(l.updated_at).getTime()) / DAY);
    drafts.push({ action: "retomar_propietario", leadId: l.id, contactId: l.contact_id, assetId: l.asset_id, email: c.email, name: c.full_name, where,
      situation: `Propietario en captación (${l.status}) sin noticias desde hace ${days} días. Seguimiento ${sent.length + 1} de ${p.max}.`, subject: `Sobre ${where}` });
  }

  const ending = (contracts ?? []).map((k) => ({ k, end: contractEnd(k as never) })).filter((x) => endingSoon(x.end, p.contractDays));
  if (ending.length) {
    const { data: owners } = await db().from("agency_asset_contacts").select("asset_id, contact_id, agency_contacts(full_name, email)").eq("agency_id", agencyId).in("asset_id", ending.map((x) => x.k.asset_id)).eq("role", "propietario");
    for (const { k, end } of ending) {
      const ow = (owners ?? []).find((x) => x.asset_id === k.asset_id);
      const c = one(ow?.agency_contacts) as { full_name: string; email: string | null } | null;
      if (!ow || !c?.email) continue;
      if (all.some((r) => r.action === "fin_contrato" && r.asset_id === k.asset_id && r.created_at > new Date(now - 300 * DAY).toISOString())) continue;
      const a = one(k.agency_assets) as { title: string | null; address: string | null } | null;
      const where = a?.title || a?.address || "su inmueble";
      const fecha = new Date(`${end}T12:00:00Z`).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
      drafts.push({ action: "fin_contrato", leadId: null, contactId: ow.contact_id, assetId: k.asset_id, email: c.email, name: c.full_name, where,
        situation: `El contrato de alquiler de ${where} termina el ${fecha}. Ofrece renovarlo o buscar nuevo inquilino.`, subject: `El contrato de ${where} termina el ${fecha}` });
    }
  }

  if (o.trial) await db().from("agency_agent_runs").delete().eq("agency_id", agencyId).eq("agent_kind", "captacion").eq("status", "ensayo");
  let made = 0;
  const seen = new Set<string>();
  for (const d of drafts) {
    if (made >= (o.trial ? 10 : MAX_PER_RUN)) break;
    if (seen.has(d.contactId) || (!o.trial && openFor(d.contactId))) continue; // un mensaje por persona y nada si ya hay algo esperando
    const { data: acts } = await db().from("agency_activities").select("kind, body").eq("agency_id", agencyId).eq("contact_id", d.contactId).eq("kind", "email").order("created_at", { ascending: false }).limit(1);
    if (wantsNoContact(acts?.[0]?.body ?? null)) continue; // nunca a quien pidió no ser contactado
    seen.add(d.contactId);
    const draft = await askClaude({
      system: CAPT_SYSTEM, effort: "low", maxTokens: 900,
      prompt: `Agencia: ${name}\n\nInstrucciones de la agencia:\n${agent.instructions}\n\nPropietario: ${d.name}\nInmueble: ${d.where}\nSituación: ${d.situation}${d.link ? `\nEnlace de la propuesta (cópialo tal cual): ${d.link}` : ""}`,
    }).catch(() => null);
    if (!draft) continue;
    await propose(agencyId, agent, { agent_kind: "captacion", lead_id: d.leadId, contact_id: d.contactId, asset_id: d.assetId, action: d.action, draft: draft.trim(), recipient: d.email, subject: d.subject, decision: d.situation }, !!o.trial);
    made++;
  }
  return made;
}

/* ------------------------------ Ensayo, tarea diaria ------------------------------ */

/** Ensayo de un agente: qué haría hoy, sin enviar ni guardar nada en los inmuebles. */
export async function trialKind(m: Membership, kind: AgentKind) {
  if (!canManage(m)) throw new Error("Solo el propietario o un administrador puede probar el agente.");
  if (kind === "documentacion") return docReminders(m.agency.id, { trial: true });
  if (kind === "seguimiento") return followUps(m.agency.id, { trial: true });
  if (kind === "captacion") return prospecting(m.agency.id, { trial: true });
  if (kind === "anuncios") {
    const agent = await getAgent(m.agency.id, "anuncios");
    const { data: a } = await db().from("agency_assets").select("id, address, title").eq("agency_id", m.agency.id).eq("report_status", "listo").not("report_id", "is", null).order("updated_at", { ascending: false }).limit(1).maybeSingle();
    if (!a) throw new Error("Necesitas al menos un inmueble con el informe listo para probarlo.");
    const l = await prepareListing(m.agency.id, a.id, { prefs: agent.instructions });
    await db().from("agency_agent_runs").delete().eq("agency_id", m.agency.id).eq("agent_kind", "anuncios").eq("status", "ensayo");
    await db().from("agency_agent_runs").insert({ agency_id: m.agency.id, agent_kind: "anuncios", agent_version: agent.version, asset_id: a.id, action: "preparar_anuncio", decision: `Así quedaría el anuncio de ${a.address || a.title || "este inmueble"} con tus instrucciones. No se ha guardado en el inmueble.`, draft: `${l.es.title}\n\n${l.es.description}`, status: "ensayo" });
    return 1;
  }
  return 0;
}

/** Se llama desde el cron diario: un trabajo por agencia con alguno de estos agentes activo (repartido por la cola). */
export async function dailyAgents() {
  const { data } = await db().from("agency_agents").select("agency_id").in("kind", ["documentacion", "seguimiento", "anuncios", "captacion"]).eq("enabled", true).limit(10000);
  const day = new Date().toISOString().slice(0, 10);
  const ids = [...new Set((data ?? []).map((a) => a.agency_id as string))];
  for (const id of ids) await enqueue("agents.daily", {}, { agencyId: id, dedupeKey: `agents.daily:${id}:${day}` });
  return ids.length;
}

registerJob("agents.daily", async (j) => {
  if (!j.agency_id) return;
  await docReminders(j.agency_id);
  await followUps(j.agency_id);
  await autoListings(j.agency_id);
  await prospecting(j.agency_id);
});
