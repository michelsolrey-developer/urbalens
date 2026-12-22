import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { addActivity, createContact, createLead, setLeadStatus, type LeadStatus } from "./crm";
import { assertWritable, type Membership } from "./service";
import { fullAnalytics, parseFilters } from "./analytics";
import { startChat } from "./assistant";
import { clip, dueIso, matchedTerms, matches, parseInput, toolJson, type AgentAction, type ToolName } from "./agent-core";
import { STAGE_LABEL, type LeadStage } from "./analytics-core";
import { parseRejection, REJECT_PREFIX } from "./doc-verify";
import { allowed } from "./audit";
import { addParticipant, advanceOrder, approveMessage, askOwnerForQuote, caseBoard, createWorkOrder, discardMessage, inbox, listSuppliers, ordersForSupplier, postMessage, renewLink, revokeParticipant, setControl, setThreadStatus, undoMessage, threadView, saveSupplier, setSupplierActive } from "@/lib/messaging/service";
import { suggestSuppliers, TRADES, type Trade } from "@/lib/messaging/messaging-core";
import { actionsFor, nextStep, WO_LABEL, type WOAction } from "@/lib/messaging/workorder-core";
import type { ActionKey } from "./audit-core";
import { rulesView, saveRule } from "./decision";
import { runGestor } from "@/lib/messaging/gestor";
import { reviewOrderStep } from "@/lib/messaging/gestor-orders";
import { MOVE_LABEL } from "@/lib/messaging/gestor-orders-core";
import { MODE_LABEL, RISK_LABEL, type Scope } from "./decision-core";
import { approveArrearsStep, arrearsDemand, arrearsList, arrearsMetrics, arrearsSettings, arrearsViewById, cancelPlan, pauseArrears, proposePlan, recordPromise, saveArrearsSettings } from "./arrears";
import { STEP_LABEL } from "./arrears-core";
import { assignAsset, assignBuilding, clientView, createClient, draftClientReport, listClients, prevMonth, sendClientPortal, sendClientReport, updateClient } from "./clients";
import { addUnits, assignToBuilding, buildingView, createBuilding, findParcel, listBuildings, splitRooms, updateBuilding } from "./buildings";

/*
 * Herramientas del agente. Todas las consultas se filtran por la agencia del usuario (el modelo nunca
 * elige la agencia) y las altas solo ocurren en executeAction, cuando una persona confirma.
 */

const DAY = 86_400_000;
const ACTIVE: LeadStage[] = ["nuevo", "contactado", "visita", "oferta"];
const one = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? x[0] ?? null : x ?? null);
const days = (iso: string | null | undefined) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / DAY) : null);
const madrid = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(0, 16) : null);

type Contact = { id: string; full_name: string; email: string | null; phone: string | null; notes: string | null };
type AssetRef = { id: string; address: string | null; title: string | null };

async function owned(m: Membership, table: "agency_contacts" | "agency_assets" | "agency_leads", id: string | null | undefined) {
  if (!id) return true;
  const { data } = await createAdminClient().from(table).select("id").eq("id", id).eq("agency_id", m.agency.id).maybeSingle();
  return !!data;
}

/** Ejecuta una herramienta de consulta y devuelve el texto (JSON) para el modelo. */
export async function runReadTool(m: Membership, name: ToolName, raw: unknown): Promise<{ content: string; isError?: boolean }> {
  const p = parseInput(name, raw);
  if (!p.ok) return { content: `Entrada no válida: ${p.error}`, isError: true };
  const db = createAdminClient();
  const id = m.agency.id;
  try {
    switch (name) {
      case "buscar_oportunidades": {
        const i = p.data as { terminos?: string[]; tipo?: string; etapas?: LeadStage[]; presupuesto_min?: number | null; presupuesto_max?: number | null; limite?: number };
        const { data } = await db.from("agency_leads").select("id, kind, status, budget, zone, needs, source, lost_reason, stage_changed_at, created_at, updated_at, agency_contacts(id, full_name, email, phone, notes), agency_assets(id, address, title)").eq("agency_id", id).order("updated_at", { ascending: false }).limit(3000);
        const stages = i.etapas?.length ? i.etapas : ACTIVE;
        const rows = (data ?? []).filter((l) => {
          const c = one(l.agency_contacts) as Contact | null, a = one(l.agency_assets) as AssetRef | null;
          if (!stages.includes(l.status as LeadStage)) return false;
          if (i.tipo && l.kind !== i.tipo) return false;
          if (i.presupuesto_min && (!l.budget || Number(l.budget) < i.presupuesto_min)) return false;
          if (i.presupuesto_max && l.budget && Number(l.budget) > i.presupuesto_max) return false;
          return matches([l.needs, l.zone, l.lost_reason, c?.full_name, c?.notes, a?.address, a?.title], i.terminos);
        });
        const out = rows.slice(0, i.limite ?? 60).map((l) => {
          const c = one(l.agency_contacts) as Contact | null, a = one(l.agency_assets) as AssetRef | null;
          return {
            id: l.id, tipo: l.kind, etapa: STAGE_LABEL[l.status as LeadStage] ?? l.status, dias_en_etapa: days(l.stage_changed_at ?? l.updated_at),
            contacto: c ? { id: c.id, nombre: c.full_name, telefono: c.phone, email: c.email } : null,
            presupuesto_eur: l.budget ? Number(l.budget) : null, zona: l.zone, necesidades: clip(l.needs, 600), origen: l.source,
            inmueble: a ? { id: a.id, nombre: a.title || a.address } : null, motivo_perdida: l.lost_reason, creada: madrid(l.created_at),
            coincide_con: i.terminos?.length ? matchedTerms([l.needs, l.zone, l.lost_reason, c?.full_name, c?.notes, a?.address, a?.title], i.terminos) : undefined,
          };
        });
        return { content: toolJson({ total: rows.length, mostradas: out.length, etapas_buscadas: stages, oportunidades: out }) };
      }
      case "buscar_contactos": {
        const i = p.data as { terminos?: string[]; rol?: string; limite?: number };
        const { data } = await db.from("agency_contacts").select("id, full_name, email, phone, roles, notes, source, created_at").eq("agency_id", id).order("created_at", { ascending: false }).limit(5000);
        const digits = (s: string) => s.replace(/\D/g, "");
        const rows = (data ?? []).filter((c) => (!i.rol || (c.roles ?? []).includes(i.rol)) && (matches([c.full_name, c.email, c.notes], i.terminos) || (i.terminos ?? []).some((t) => digits(t).length >= 6 && digits(c.phone ?? "").endsWith(digits(t).slice(-9)))));
        return { content: toolJson({ total: rows.length, contactos: rows.slice(0, i.limite ?? 40).map((c) => ({ id: c.id, nombre: c.full_name, email: c.email, telefono: c.phone, roles: c.roles, notas: clip(c.notes, 300), origen: c.source, alta: madrid(c.created_at) })) }) };
      }
      case "ver_contacto": {
        const cid = (p.data as { id: string }).id;
        const [{ data: c }, { data: leads }, { data: links }, { data: acts }] = await Promise.all([
          db.from("agency_contacts").select("id, full_name, email, phone, address, roles, notes, source, legal_basis, marketing_consent, created_at").eq("id", cid).eq("agency_id", id).maybeSingle(),
          db.from("agency_leads").select("id, kind, status, budget, zone, needs, stage_changed_at, lost_reason, asset_id").eq("contact_id", cid).eq("agency_id", id).order("updated_at", { ascending: false }),
          db.from("agency_asset_contacts").select("role, agency_assets(id, address, title)").eq("contact_id", cid).eq("agency_id", id),
          db.from("agency_activities").select("kind, body, due_at, done_at, created_at, actor").eq("contact_id", cid).eq("agency_id", id).order("created_at", { ascending: false }).limit(15),
        ]);
        if (!c) return { content: "No existe ese contacto en la agencia.", isError: true };
        return { content: toolJson({
          contacto: { ...c, notes: clip(c.notes, 1500), alta: madrid(c.created_at), enlace: `/panel/contactos/${c.id}` },
          oportunidades: (leads ?? []).map((l) => ({ id: l.id, tipo: l.kind, etapa: l.status, dias_en_etapa: days(l.stage_changed_at), presupuesto_eur: l.budget ? Number(l.budget) : null, zona: l.zone, necesidades: clip(l.needs, 500), motivo_perdida: l.lost_reason, inmueble_id: l.asset_id })),
          inmuebles: (links ?? []).map((x) => { const a = one(x.agency_assets) as AssetRef | null; return a ? { id: a.id, nombre: a.title || a.address, rol: x.role } : null; }).filter(Boolean),
          actividad: (acts ?? []).map((a) => ({ tipo: a.kind, texto: clip(a.body, 400), fecha: madrid(a.due_at ?? a.created_at), hecha: !!a.done_at, autor: a.actor })),
        }) };
      }
      case "buscar_inmuebles": {
        const i = p.data as { terminos?: string[]; operacion?: string; estado?: string; limite?: number };
        let q = db.from("agency_assets").select("id, title, address, ref_catastral, operation, price, m2, floor, door, alert_level, alerts, report_status, created_at, listing_es:listing->es").eq("agency_id", id).order("created_at", { ascending: false }).limit(3000);
        if (i.estado) q = q.eq("alert_level", i.estado);
        const { data } = await q;
        const rows = (data ?? []).filter((a) => {
          if (i.operacion && (i.operacion === "alquiler") !== (a.operation ?? "").startsWith("alquiler")) return false;
          const l = a.listing_es as { title?: string; description?: string } | null;
          return matches([a.title, a.address, a.ref_catastral, l?.title, l?.description], i.terminos);
        });
        return { content: toolJson({ total: rows.length, inmuebles: rows.slice(0, i.limite ?? 40).map((a) => ({
          id: a.id, nombre: a.title || a.address, direccion: a.address, ref_catastral: a.ref_catastral, operacion: a.operation, precio_eur: a.price ? Number(a.price) : null, m2: a.m2 ? Number(a.m2) : null,
          estado_expediente: a.alert_level, informe: a.report_status, alertas: ((a.alerts ?? []) as { text: string; level: string }[]).slice(0, 3).map((x) => `${x.level}: ${clip(x.text, 140)}`), alta: madrid(a.created_at),
        })) }) };
      }
      case "ver_inmueble": {
        const aid = (p.data as { id: string }).id;
        const [{ data: a }, { data: docs }, { data: contacts }, { data: leads }, { data: rejected }] = await Promise.all([
          db.from("agency_assets").select("id, title, address, ref_catastral, operation, price, m2, floor, door, alert_level, alerts, report_status, created_at, listing").eq("id", aid).eq("agency_id", id).maybeSingle(),
          db.from("agency_documents").select("kind, expires_at, needs_review, created_at").eq("asset_id", aid).eq("agency_id", id).order("created_at", { ascending: false }).limit(30),
          db.from("agency_asset_contacts").select("role, agency_contacts(id, full_name, phone, email)").eq("asset_id", aid).eq("agency_id", id),
          db.from("agency_leads").select("id, kind, status, budget, agency_contacts(id, full_name)").eq("asset_id", aid).eq("agency_id", id),
          db.from("agency_activities").select("body, created_at").eq("asset_id", aid).eq("agency_id", id).eq("section", "documentacion").like("body", "Documento rechazado%").order("created_at", { ascending: false }).limit(10),
        ]);
        if (!a) return { content: "No existe ese inmueble en la cartera.", isError: true };
        const listing = a.listing as { approved_at?: string | null; es?: { title?: string; description?: string } } | null;
        return { content: toolJson({
          inmueble: { id: a.id, nombre: a.title || a.address, direccion: a.address, ref_catastral: a.ref_catastral, operacion: a.operation, precio_eur: a.price ? Number(a.price) : null, m2: a.m2 ? Number(a.m2) : null, planta: a.floor, puerta: a.door, estado_expediente: a.alert_level, informe: a.report_status, enlace: `/panel/inmuebles/${a.id}` },
          alertas: ((a.alerts ?? []) as { text: string; level: string }[]).map((x) => ({ nivel: x.level, texto: clip(x.text, 300) })),
          documentos: (docs ?? []).map((d) => ({ tipo: d.kind, caduca: d.expires_at, pendiente_de_revisar: d.needs_review })),
          documentos_rechazados: (rejected ?? []).map((r) => { const x = parseRejection(String(r.body)); return x ? { tipo: x.label, archivo: x.fileName, motivos: x.reasons, fecha: madrid(r.created_at as string) } : null; }).filter(Boolean),
          anuncio: listing?.es ? { titulo: listing.es.title, descripcion: clip(listing.es.description, 1200), aprobado: !!listing.approved_at } : null,
          contactos: (contacts ?? []).map((x) => { const c = one(x.agency_contacts) as Contact | null; return c ? { id: c.id, nombre: c.full_name, rol: x.role, telefono: c.phone, email: c.email } : null; }).filter(Boolean),
          oportunidades: (leads ?? []).map((l) => { const c = one(l.agency_contacts) as Contact | null; return { id: l.id, tipo: l.kind, etapa: l.status, presupuesto_eur: l.budget ? Number(l.budget) : null, contacto: c ? { id: c.id, nombre: c.full_name } : null }; }),
        }) };
      }
      case "buscar_actividad": {
        const i = p.data as { terminos?: string[]; desde?: string | null; limite?: number };
        let q = db.from("agency_activities").select("id, kind, body, actor, due_at, done_at, created_at, contact_id, asset_id, lead_id, agency_contacts(full_name)").eq("agency_id", id).neq("kind", "sistema").order("created_at", { ascending: false }).limit(4000);
        if (i.desde) q = q.gte("created_at", dueIso(i.desde) ?? i.desde);
        const { data } = await q;
        const rows = (data ?? []).filter((a) => matches([a.body], i.terminos));
        return { content: toolJson({ total: rows.length, actividad: rows.slice(0, i.limite ?? 40).map((a) => ({
          tipo: a.kind, texto: clip(a.body, 700), fecha: madrid(a.due_at ?? a.created_at), contacto: a.contact_id ? { id: a.contact_id, nombre: (one(a.agency_contacts) as { full_name: string } | null)?.full_name ?? null } : null, inmueble_id: a.asset_id, oportunidad_id: a.lead_id,
        })) }) };
      }
      case "agenda": {
        const i = p.data as { desde?: string | null; hasta?: string | null };
        const from = dueIso(i.desde) ?? new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
        const to = dueIso(i.hasta) ?? new Date(Date.now() + 7 * DAY).toISOString();
        const { data } = await db.from("agency_activities").select("kind, body, due_at, contact_id, asset_id, agency_contacts(full_name), agency_assets(address, title)").eq("agency_id", id).is("done_at", null).not("due_at", "is", null).lt("due_at", to).order("due_at").limit(300);
        const item = (a: NonNullable<typeof data>[number]) => ({ tipo: a.kind, cuando: madrid(a.due_at), texto: clip(a.body, 300), contacto: a.contact_id ? { id: a.contact_id, nombre: (one(a.agency_contacts) as { full_name: string } | null)?.full_name } : null, inmueble: a.asset_id ? { id: a.asset_id, nombre: ((x) => x?.title || x?.address)(one(a.agency_assets) as AssetRef | null) } : null });
        return { content: toolJson({ desde: madrid(from), hasta: madrid(to), pendientes: (data ?? []).filter((a) => a.due_at! >= from).map(item), vencidas_sin_hacer: (data ?? []).filter((a) => a.due_at! < from).map(item) }) };
      }
      case "analitica": {
        const i = p.data as { meses?: 3 | 6 | 12; operacion?: string };
        const a = await fullAnalytics(m, parseFilters({ periodo: String(i.meses ?? 6), op: i.operacion }));
        return { content: toolJson({
          periodo_meses: i.meses ?? 6, operacion: i.operacion ?? "todas", ...a.kpis,
          embudo: a.funnel.map((s) => ({ etapa: s.label, oportunidades: s.value, conversion_desde_anterior: s.rate === null ? null : Math.round(s.rate * 100) / 100 })),
          motivos_perdida: a.lost, antiguedad_pipeline: a.aging.rows.map((r) => ({ tramo: r.label, oportunidades: r.value })), paradas_mas_de_un_mes: a.aging.stale,
          clientes_nuevos_por_mes: a.clients.rows.map((r) => ({ mes: r.key, ...r.values })), altas_cartera_por_mes: a.assetsPerMonth.rows.map((r) => ({ mes: r.key, ...r.values })),
          expedientes: a.ready, dias_hasta_anuncio_aprobado: a.toListing, trabajo_ia: { tareas: a.ai.total, horas_estimadas: a.ai.hours, detalle: a.ai.rows.map((r) => ({ tarea: r.label, n: r.value })) },
          equipo: a.team.map((t) => ({ agente: t.name, hechas: t.hechas, visitas: t.visitas, vencidas: t.vencidas, notas: t.notas })),
          enlace: "/panel/analitica",
        }) };
      }
      case "buscar_proveedores": {
        const i = p.data as { terminos?: string[]; oficio?: Trade; zona?: string | null; incluir_pausados?: boolean };
        let rows = await listSuppliers(id, { activeOnly: !i.incluir_pausados });
        rows = rows.filter((r) => matches([r.name, r.company, r.notes, ...r.zones], i.terminos));
        if (i.oficio) {
          const order = suggestSuppliers(rows, { trade: i.oficio, zone: i.zona ?? null }, 50).map((x) => x.id);
          rows = [...order.map((x) => rows.find((r) => r.id === x)!), ...(i.incluir_pausados ? rows.filter((r) => !r.active && r.trades.includes(i.oficio!)) : [])];
        }
        return { content: toolJson({ total: rows.length, proveedores: rows.slice(0, 60).map((r) => ({
          id: r.id, nombre: r.name, empresa: r.company, oficios: r.trades.map((t) => TRADES[t as Trade] ?? t), zonas: r.zones.length ? r.zones : "cualquiera",
          telefono: r.phone, email: r.email, aviso_por: r.preferred_channel, precio_salida_eur: r.callout_fee, valoracion: r.rating, trabajos_hechos: r.jobs_done,
          estado: r.active ? "activo" : "pausado", enlace: "/panel/proveedores",
        })) }) };
      }
      case "ver_proveedor": {
        const i = p.data as { id: string };
        const r = (await listSuppliers(id)).find((x) => x.id === i.id);
        if (!r) return { content: "No hay ningún proveedor con ese id en la agencia.", isError: true };
        const orders = await ordersForSupplier(id, r.id);
        return { content: toolJson({
          id: r.id, nombre: r.name, empresa: r.company, oficios: r.trades, oficios_texto: r.trades.map((t) => TRADES[t as Trade] ?? t), zonas: r.zones,
          telefono: r.phone, email: r.email, canal: r.preferred_channel, precio_salida: r.callout_fee, notas: r.notes, valoracion: r.rating,
          trabajos_hechos: r.jobs_done, estado: r.active ? "activo" : "pausado", actualizado: madrid(r.updated_at),
          ordenes: orders.slice(0, 20).map((o) => ({ id: o.id, estado: o.status, trabajo: clip(o.description as string | null, 200), presupuesto_eur: o.quote_amount, importe_final_eur: o.final_amount, fecha: madrid(o.scheduled_start as string | null), valoracion: o.rating, actualizada: madrid(o.updated_at as string) })),
        }) };
      }
      case "ver_bandeja": {
        const i = p.data as { vista?: "te_necesita" | "esperando" | "en_marcha" | "todos" | "cerrados"; terminos?: string[] };
        const vista = i.vista ?? "te_necesita";
        const board = await caseBoard(id);
        const base = vista === "cerrados"
          ? (await inbox(id, "cerradas")).map((r) => ({ ...r, state: { bucket: "cerrado", label: "Cerrado", tone: "" } }))
          : vista === "todos" ? board.rows : board.rows.filter((r) => r.state.bucket === vista);
        const rows = base.filter((r) => matches([r.ref, r.subject, r.address, ...r.people.map((x) => x.name)], i.terminos));
        return { content: toolJson({ vista, contadores: board.counts, total: rows.length, casos: rows.slice(0, 40).map((r) => ({
          id: r.id, referencia: r.ref, asunto: r.subject, inmueble: r.address, estado: r.state.label, grupo: r.state.bucket,
          personas: r.people.map((x) => `${x.name} (${x.role})`), ultimo_mensaje: r.last ? clip(r.last.body, 160) : null, ultimo_de: r.last ? (r.last.direction === "saliente" ? "Gestor IA" : r.last.who) : null,
          actualizado: madrid(r.lastAt), enlace: `/panel/bandeja/${r.id}`,
        })) }) };
      }
      case "ver_reglas": {
        const ia = (p.data as { ia?: Scope }).ia;
        const blocks = (await rulesView(m.agency.id)).filter((b) => !ia || b.scope === ia);
        return { content: toolJson({ ias: blocks.map((b) => ({
          ia: b.scope, nombre: b.title[0], activo: b.enabled,
          acciones: b.rows.map((r) => ({
            accion: r.key, nombre: r.label[0], riesgo: RISK_LABEL[r.risk][0], modo: MODE_LABEL[r.mode][0], modos_posibles: r.modes,
            importe_max_eur: r.values.max_eur, horario: r.values.from && r.values.to ? `${r.values.from}–${r.values.to}` : null,
            suelo_fijo: r.floor?.[0] ?? null, aprobadas_tal_cual: `${r.stats.ok} de ${r.stats.n}`, se_puede_pasar_a_automatico: r.promote, conviene_volver_a_propuesta: r.demote,
          })),
        })), enlace: "/panel/ajustes/reglas" }) };
      }
      case "ver_caso": {
        const v = await threadView(m, (p.data as { id: string }).id);
        if (!v) return { content: "No hay ningún caso con ese id en la agencia.", isError: true };
        const who = new Map(v.participants.map((x) => [x.id, x.display_name]));
        const o = v.orders[0] ?? null;
        return { content: toolJson({
          id: v.thread.id, referencia: v.thread.ref, asunto: v.thread.subject, estado: v.thread.status, pendiente_de_respuesta: v.thread.needsReply, inmueble: v.thread.where,
          lo_lleva: v.thread.aiPaused ? "una persona (control tomado)" : "el Gestor IA",
          incidencia: v.incident ? { id: v.incident.id, titulo: v.incident.title, descripcion: clip(v.incident.description, 400), urgencia: v.incident.urgency } : null,
          umbral_propietario_eur: v.threshold,
          personas: v.participants.map((x) => ({ id: x.id, nombre: x.display_name, papel: x.role, canal: x.channel, con_acceso: !x.revoked_at })),
          mensajes: v.messages.slice(-60).map((x) => ({
            id: x.id, conversacion_con: x.lane_participant_id ? who.get(x.lane_participant_id) ?? null : "equipo (nota interna o aviso)", tipo: x.direction,
            de: x.direction === "entrante" ? who.get(x.author_participant_id ?? "") ?? null : x.ai_generated ? "Gestor IA" : x.direction === "sistema" ? "Urbalens" : "equipo",
            texto: clip(x.body, 600), estado: x.status, fecha: madrid(x.created_at),
          })),
          orden: o ? { id: o.id, proveedor: o.supplier?.name ?? null, estado: WO_LABEL[o.status], presupuesto_eur: o.quote_amount, cita: madrid(o.scheduled_start), siguiente_paso: nextStep(o).text, pasos_posibles: [...actionsFor(o, "gestor").filter((a) => !["presupuestar", "proponer_franjas", "programar", "hecha"].includes(a)), ...(o.status === "presupuestada" ? ["propietario"] : [])] } : null,
          paso_del_gestor_ia: o?.ai_pending ? { orden_id: o.id, paso: MOVE_LABEL[o.ai_pending.move][0], motivos: o.ai_pending.reasons.map((r) => r[0]), se_aplica_solo: o.ai_pending.apply_after ? madrid(o.ai_pending.apply_after) : "no: espera confirmación" } : null,
          enlace: `/panel/bandeja/${v.thread.id}`,
        }) };
      }
      case "ver_edificios": {
        const i = p.data as { edificio_id?: string | null; buscar?: string | null; finca?: string | null };
        if (i.finca) {
          const f = await findParcel(m.agency.id, i.finca);
          return { content: toolJson({ finca: f.parcelRef, direccion: f.address, construido: f.year, ya_es_edificio: f.buildingId ? { id: f.buildingId, nombre: f.buildingName } : null, fuente: "Sede Electrónica del Catastro",
            unidades: f.units.map((u) => ({ referencia: u.ref, unidad: u.label, tipo: u.typeName, m2: u.m2, uso_catastro: u.use, ya_en_inmuebles: !!u.assetId })) }) };
        }
        if (i.edificio_id) {
          const v = await buildingView(m.agency.id, i.edificio_id);
          const b = v.building;
          return { content: toolJson({ id: b.id, nombre: b.name, direccion: b.address, finca: b.parcel_ref, construido: b.year_built, administrador: { nombre: b.admin_name, telefono: b.admin_phone, correo: b.admin_email },
            ite: { ultima: b.ite_last, resultado: b.ite_result, proxima: v.ite.due, estado: v.ite.text }, notas: clip(b.notes, 600),
            resumen: { unidades: v.stats.units, alquiladas: v.stats.rented, renta_mes_eur: v.stats.rent, sin_cobrar_eur: v.stats.unpaid, incidencias_abiertas: v.stats.incidents, en_venta: v.stats.forSale, m2: v.stats.m2 },
            unidades: v.units.map((u) => ({ inmueble_id: u.id, unidad: u.label, es_habitacion: u.room, tipo: u.type, m2: u.m2, estado: u.status.text, inquilino: u.tenant, importe_eur: u.amount, contrato_id: u.contractId })),
            enlace: `/panel/edificios/${b.id}` }) };
        }
        const list = await listBuildings(m.agency.id, i.buscar ?? undefined);
        return { content: toolJson({ total: list.length, edificios: list.map((b) => ({ id: b.id, nombre: b.name, finca: b.parcel_ref, unidades: b.stats.units, mezcla: b.stats.mix.join(" · "), alquiladas: b.stats.rented, renta_mes_eur: b.stats.rent, ite: b.ite.text, enlace: `/panel/edificios/${b.id}` })) }) };
      }
      case "ver_clientes": {
        const i = p.data as { cliente_id?: string | null; buscar?: string | null };
        if (i.cliente_id) {
          const v = await clientView(m.agency.id, i.cliente_id);
          const c = v.client;
          return { content: toolJson({ id: c.id, nombre: c.name, tipo: c.kind, nif_cif: c.tax_id, contacto: v.contact ? { id: v.contact.id, nombre: v.contact.full_name, correo: v.contact.email, telefono: v.contact.phone } : null,
            correo: c.email, telefono: c.phone, honorarios: v.feeText, notas: clip(c.notes, 600),
            resumen: { unidades: v.stats.units, alquiladas: v.stats.rented, renta_mes_eur: v.stats.rent, sin_cobrar_eur: v.stats.unpaid, incidencias_abiertas: v.stats.incidents, esperan_visto_bueno: v.stats.awaiting, honorarios_mes_eur: v.stats.fee, cartera: v.stats.mix },
            portal: v.portal ? { enviado: true, visitas: v.portal.views, ultima_visita: v.portal.viewedAt } : { enviado: false },
            grupos: v.groups.map((g) => ({ edificio: g.building, unidades: g.units.map((u) => ({ inmueble_id: u.id, unidad: u.label, es_habitacion: u.room, tipo: u.type, estado: u.status.text, inquilino: u.tenant, importe_eur: u.amount, contrato_id: u.contractId })) })),
            informes: v.reports.map((r) => ({ id: r.id, mes: r.period.slice(0, 7), estado: r.status, enviado: r.sent_at, via: r.sent_via })),
            enlace: `/panel/clientes/${c.id}` }) };
        }
        const list = await listClients(m.agency.id, i.buscar ?? undefined);
        return { content: toolJson({ total: list.length, clientes: list.map((c) => ({ id: c.id, nombre: c.name, tipo: c.kind, nif_cif: c.taxShown, cartera: c.stats.mix, unidades: c.stats.units, alquiladas: c.stats.rented, renta_mes_eur: c.stats.rent, sin_cobrar_eur: c.stats.unpaid, honorarios_mes_eur: c.stats.fee, informe: c.report ? `${c.report.period.slice(0, 7)} ${c.report.status}` : null, enlace: `/panel/clientes/${c.id}` })) }) };
      }
      case "ver_impagos": {
        const i = p.data as { contrato_id?: string | null };
        if (!i.contrato_id) {
          const [rows, mx, cfg] = await Promise.all([arrearsList(m), arrearsMetrics(m.agency.id), arrearsSettings(m.agency.id)]);
          return { content: toolJson({ total: rows.length, ultimos_90_dias: { cerrados: mx.closed, cobrado_en_30_dias_pct: mx.within30, recuperado_eur: mx.recovered, mediana_dias: mx.medianDays, deuda_abierta_eur: mx.openDebt }, escalera: { dias: cfg.days, recordatorios_solos: cfg.auto }, impagos: rows.map((x) => ({
            contrato_id: x.contractId, inmueble: x.where, inquilino: x.tenant, deuda_eur: x.debt.total, dias_de_retraso: x.debt.daysLate,
            meses: x.debt.months.map((d) => d.period.slice(0, 7)), estado: x.arrears.status, paso: x.arrears.step ? STEP_LABEL[x.arrears.step] : "sin recordatorios aún",
            espera_aprobacion: x.arrears.pending_step ? STEP_LABEL[x.arrears.pending_step] : null, promesa: x.arrears.promise_date, plan: x.plan,
            enlace: `/panel/alquileres/${x.contractId}`,
          })) }) };
        }
        const { where: w, view: v } = await arrearsViewById(m, i.contrato_id);
        return { content: toolJson({
          inmueble: w, deuda_eur: v.debt.total, dias_de_retraso: v.debt.daysLate, meses: v.debt.months.map((d) => ({ mes: d.period.slice(0, 7), debe_eur: d.owed, vencio: d.dueDate })),
          expediente: v.arrears ? { estado: v.arrears.status, paso: v.arrears.step, espera_aprobacion: v.arrears.pending_step, promesa: v.arrears.promise_date, promesa_eur: v.arrears.promise_amount, pausado_hasta: v.arrears.paused_until } : null,
          siguiente: v.next ? { paso: STEP_LABEL[v.next.step], fecha: v.next.date } : null, dias_escalera: v.days,
          plan: v.plan ? { estado: v.plan.status, total_eur: v.plan.total, cuotas: v.plan.installments, enlace: v.plan.link } : null,
          tiene_avalista: v.hasGuarantor, tiene_propietario: v.hasOwner,
          historial: v.events.slice(0, 20).map((e) => ({ tipo: e.kind, paso: e.step, canal: e.channel, importe_eur: e.amount, fecha: e.due_date, nota: e.note, quien: e.actor, cuando: madrid(e.created_at) })),
          enlace: `/panel/alquileres/${i.contrato_id}`,
        }) };
      }
      case "consultar_vivienda": {
        const chat = await startChat(m, (p.data as { direccion: string }).direccion);
        return { content: toolJson({ finca: chat.address ?? chat.query, viviendas_en_la_finca: chat.candidates.length, enlace: `/panel/asistente?c=${chat.id}`, nota: "La persona tiene que abrir el enlace y validar la vivienda (referencia catastral) para generar el informe." }) };
      }
      default:
        return { content: `«${name}» no es una herramienta de consulta.`, isError: true };
    }
  } catch (e) {
    console.error("agent tool", name, e);
    return { content: `No se ha podido consultar: ${e instanceof Error ? e.message : "error"}`, isError: true };
  }
}

/* ------------------------------ Ejecutar una propuesta confirmada ------------------------------ */

type Done = { status: "hecha" | "error" | "pendiente"; result: NonNullable<AgentAction["result"]> };
type Opts = { force?: boolean; useContactId?: string | null };

const contactLink = (c: { id: string; full_name: string }) => ({ label: c.full_name, href: `/panel/contactos/${c.id}` });

async function ensureContact(m: Membership, existingId: string | null | undefined, nuevo: { nombre: string; email?: string | null; telefono?: string | null; roles: string[]; notas?: string | null } | null | undefined, opts: Opts) {
  const pick = opts.useContactId ?? existingId;
  if (pick) {
    const { data } = await createAdminClient().from("agency_contacts").select("id, full_name").eq("id", pick).eq("agency_id", m.agency.id).maybeSingle();
    if (!data) throw new Error("El contacto no existe en la agencia.");
    return { contact: data, created: false, duplicates: [] as { id: string; full_name: string }[] };
  }
  if (!nuevo) throw new Error("Falta el contacto.");
  const r = await createContact(m, { full_name: nuevo.nombre, email: nuevo.email || null, phone: nuevo.telefono || null, roles: nuevo.roles, notes: nuevo.notas || null, source: "asistente", legal_basis: "precontractual" }, { allowDuplicate: !!opts.force });
  return { contact: r.contact as { id: string; full_name: string } | null, created: !!r.contact, duplicates: (r.duplicates ?? []) as { id: string; full_name: string }[] };
}

const dupResult = (dups: { id: string; full_name: string }[]): Done => ({ status: "pendiente", result: { text: `Ya hay ${dups.length === 1 ? "un contacto" : "contactos"} con ese email o teléfono. Elige uno o crea otro igualmente.`, duplicates: dups } });

/** Guarda lo que la persona ha confirmado (con sus ediciones). */
export async function executeAction(m: Membership, a: AgentAction, input: unknown, opts: Opts = {}): Promise<Done> {
  assertWritable(m.agency);
  const p = parseInput(a.type, input);
  if (!p.ok) return { status: "pendiente", result: { text: `Revisa los datos: ${p.error}` } };
  try {
    switch (a.type) {
      case "proponer_contacto": {
        const i = p.data as { nombre: string; email?: string | null; telefono?: string | null; roles: string[]; notas?: string | null };
        const r = await ensureContact(m, null, i, opts);
        if (!r.contact) return dupResult(r.duplicates);
        return { status: "hecha", result: { text: `contacto «${r.contact.full_name}» (id ${r.contact.id})`, links: [contactLink(r.contact)] } };
      }
      case "proponer_oportunidad": {
        const i = p.data as { contacto_id: string; tipo: "comprador"; presupuesto?: number | null; zona?: string | null; necesidades?: string | null; inmueble_id?: string | null; origen?: string | null };
        if (!(await owned(m, "agency_contacts", i.contacto_id)) || !(await owned(m, "agency_assets", i.inmueble_id))) throw new Error("El contacto o el inmueble no son de la agencia.");
        const leadId = await createLead(m, { contact_id: i.contacto_id, asset_id: i.inmueble_id ?? null, kind: i.tipo, budget: i.presupuesto ?? null, zone: i.zona ?? null, needs: i.necesidades ?? null, source: i.origen || "asistente" });
        return { status: "hecha", result: { text: `oportunidad creada (id ${leadId}) en «Nuevo»`, links: [{ label: "Ver oportunidades", href: "/panel/leads" }] } };
      }
      case "registrar_solicitud": {
        const i = p.data as { contacto_id?: string | null; contacto_nuevo?: { nombre: string; email?: string | null; telefono?: string | null; roles: string[]; notas?: string | null } | null; oportunidad?: { tipo: "comprador"; presupuesto?: number | null; zona?: string | null; necesidades?: string | null; inmueble_id?: string | null; origen?: string | null } | null; nota?: string | null; canal?: string | null };
        if (i.oportunidad?.inmueble_id && !(await owned(m, "agency_assets", i.oportunidad.inmueble_id))) throw new Error("El inmueble no es de la agencia.");
        const nuevo = i.contacto_nuevo ? { ...i.contacto_nuevo, roles: i.contacto_nuevo.roles.length ? i.contacto_nuevo.roles : i.oportunidad ? [i.oportunidad.tipo] : [] } : null;
        const r = await ensureContact(m, i.contacto_id, nuevo, opts);
        if (!r.contact) return dupResult(r.duplicates);
        const parts = [r.created ? `contacto «${r.contact.full_name}» creado (id ${r.contact.id})` : `contacto «${r.contact.full_name}» (id ${r.contact.id})`];
        let leadId: string | null = null;
        if (i.oportunidad) {
          const o = i.oportunidad;
          leadId = await createLead(m, { contact_id: r.contact.id, asset_id: o.inmueble_id ?? null, kind: o.tipo, budget: o.presupuesto ?? null, zone: o.zona ?? null, needs: o.necesidades ?? null, source: o.origen || i.canal || "asistente" });
          parts.push(`oportunidad creada (id ${leadId})`);
        }
        if (i.nota) {
          const kind = i.canal === "whatsapp" ? "whatsapp" : i.canal === "email" ? "email" : i.canal === "llamada" ? "llamada" : "nota";
          await addActivity(m, { contact_id: r.contact.id, lead_id: leadId, asset_id: i.oportunidad?.inmueble_id ?? null, kind, body: i.nota });
          parts.push("nota guardada en la actividad");
        }
        return { status: "hecha", result: { text: parts.join(", "), links: [contactLink(r.contact), ...(leadId ? [{ label: "Ver oportunidades", href: "/panel/leads" }] : [])] } };
      }
      case "mover_oportunidad": {
        const i = p.data as { id: string; etapa: LeadStatus; motivo?: string | null };
        await setLeadStatus(m, i.id, i.etapa, i.motivo ?? null);
        return { status: "hecha", result: { text: `oportunidad movida a «${STAGE_LABEL[i.etapa as LeadStage]}»${i.motivo ? ` (motivo: ${i.motivo})` : ""}`, links: [{ label: "Ver oportunidades", href: "/panel/leads" }] } };
      }
      case "proponer_nota": {
        const i = p.data as { tipo: string; texto: string; fecha?: string | null; contacto_id?: string | null; inmueble_id?: string | null; oportunidad_id?: string | null };
        if (!(await owned(m, "agency_contacts", i.contacto_id)) || !(await owned(m, "agency_assets", i.inmueble_id)) || !(await owned(m, "agency_leads", i.oportunidad_id))) throw new Error("El contacto, el inmueble o la oportunidad no son de la agencia.");
        if (!i.contacto_id && !i.inmueble_id && !i.oportunidad_id) throw new Error("Vincula la nota a un contacto, un inmueble o una oportunidad.");
        const due = i.tipo === "tarea" || i.tipo === "visita" ? dueIso(i.fecha) : null;
        await addActivity(m, { contact_id: i.contacto_id ?? null, asset_id: i.inmueble_id ?? null, lead_id: i.oportunidad_id ?? null, kind: i.tipo, body: i.texto, due_at: due });
        const href = i.inmueble_id ? `/panel/inmuebles/${i.inmueble_id}` : i.contacto_id ? `/panel/contactos/${i.contacto_id}` : "/panel/leads";
        return { status: "hecha", result: { text: due ? `${i.tipo} programada para el ${madrid(due)}` : `${i.tipo} guardada en la actividad`, links: [{ label: "Abrir", href }] } };
      }
      case "proponer_proveedor": {
        const i = p.data as { id?: string | null; nombre: string; empresa?: string | null; oficios: string[]; zonas: string[]; telefono?: string | null; email?: string | null; canal?: "enlace" | "whatsapp" | "email" | null; precio_salida?: number | null; notas?: string | null };
        if (!(await allowed(m, i.id ? "proveedor.editar" : "proveedor.crear", "agente"))) throw new Error("No tienes permiso para guardar proveedores.");
        if (i.id && !(await listSuppliers(m.agency.id)).some((x) => x.id === i.id)) throw new Error("Ese proveedor no es de la agencia.");
        const sid = await saveSupplier(m, { name: i.nombre, company: i.empresa ?? null, trades: i.oficios, zones: i.zonas, phone: i.telefono ?? null, email: i.email ?? null, channel: i.canal ?? "enlace", fee: i.precio_salida ?? null, notes: i.notas ?? null }, i.id ?? undefined);
        return { status: "hecha", result: { text: `proveedor «${i.nombre}» ${i.id ? "actualizado" : "dado de alta"} (id ${sid})`, links: [{ label: "Ver proveedores", href: "/panel/proveedores" }] } };
      }
      case "activar_proveedor": {
        const i = p.data as { id: string; estado: "activo" | "pausado"; nombre?: string | null };
        if (!(await allowed(m, "proveedor.editar", "agente"))) throw new Error("No tienes permiso para editar proveedores.");
        const r = (await listSuppliers(m.agency.id)).find((x) => x.id === i.id);
        if (!r) throw new Error("Ese proveedor no es de la agencia.");
        await setSupplierActive(m, r.id, i.estado === "activo");
        return { status: "hecha", result: { text: `proveedor «${r.name}» ${i.estado === "activo" ? "reactivado" : "pausado"}`, links: [{ label: "Ver proveedores", href: "/panel/proveedores" }] } };
      }
      case "escribir_en_caso": {
        const i = p.data as { caso_id: string; persona_id?: string | null; texto: string };
        const key: ActionKey = i.persona_id ? "conversacion.mensaje" : "conversacion.nota";
        if (!(await allowed(m, key, "agente"))) throw new Error("No tienes permiso para escribir en los casos.");
        const r = await postMessage(m, i.caso_id, { lane: i.persona_id ?? null, body: i.texto });
        return { status: "hecha", result: { text: i.persona_id ? (r.status === "en_cola" ? "mensaje en camino" : "mensaje enviado") : "nota interna guardada", links: [{ label: "Abrir el caso", href: `/panel/bandeja/${i.caso_id}` }] } };
      }
      case "revisar_mensaje": {
        const i = p.data as { caso_id: string; mensaje_id: string; decision: "aprobar" | "descartar"; texto?: string | null };
        if (!(await allowed(m, "mensaje.aprobar", "agente"))) throw new Error("No tienes permiso para aprobar mensajes.");
        if (i.decision === "descartar") await discardMessage(m, i.mensaje_id); else await approveMessage(m, i.mensaje_id, i.texto ?? undefined);
        return { status: "hecha", result: { text: i.decision === "descartar" ? "borrador descartado" : "mensaje aprobado y enviado", links: [{ label: "Abrir el caso", href: `/panel/bandeja/${i.caso_id}` }] } };
      }
      case "anadir_persona_caso": {
        const i = p.data as { caso_id: string; papel: "inquilino" | "propietario" | "residente" | "otro"; nombre: string; telefono?: string | null; email?: string | null };
        if (!(await allowed(m, "conversacion.participante", "agente"))) throw new Error("No tienes permiso para añadir personas a los casos.");
        const r = await addParticipant(m, i.caso_id, { role: i.papel, name: i.nombre, phone: i.telefono ?? null, email: i.email ?? null });
        return { status: "hecha", result: { text: r.link ? `${r.participant.display_name} añadido al caso. Enlace seguro (compártelo solo con esa persona): ${r.link}` : `${r.participant.display_name} ya estaba en el caso`, links: [{ label: "Abrir el caso", href: `/panel/bandeja/${i.caso_id}` }] } };
      }
      case "acceso_persona_caso": {
        const i = p.data as { caso_id: string; persona_id: string; accion: "nuevo_enlace" | "quitar" };
        const key: ActionKey = i.accion === "quitar" ? "conversacion.quitar" : "conversacion.participante";
        if (!(await allowed(m, key, "agente"))) throw new Error("No tienes permiso para cambiar el acceso a los casos.");
        const v = await threadView(m, i.caso_id);
        if (!v?.participants.some((x) => x.id === i.persona_id)) throw new Error("Esa persona no está en el caso.");
        if (i.accion === "quitar") { await revokeParticipant(m, i.persona_id); return { status: "hecha", result: { text: "acceso quitado", links: [{ label: "Abrir el caso", href: `/panel/bandeja/${i.caso_id}` }] } }; }
        const link = await renewLink(m, i.persona_id);
        return { status: "hecha", result: { text: `enlace nuevo (el anterior ya no funciona): ${link}`, links: [{ label: "Abrir el caso", href: `/panel/bandeja/${i.caso_id}` }] } };
      }
      case "preparar_respuesta_caso": {
        const i = p.data as { caso_id: string };
        if (!(await allowed(m, "conversacion.gestor", "agente"))) throw new Error("No tienes permiso para pedir respuestas al Gestor IA.");
        if (!(await threadView(m, i.caso_id))) throw new Error("No hay ningún caso con ese id en la agencia.");
        const r = await runGestor(m.agency.id, i.caso_id, { manual: true, actor: m.userId });
        const text = r.order ? { aplicado: "el Gestor IA ha movido la orden de trabajo", persona: "el mensaje pide un paso del trabajo, pero lo decide una persona; hay una nota con el motivo" }[r.result as "aplicado" | "persona"] ?? "el Gestor IA propone un paso en la orden de trabajo; se confirma en el caso" : { aplicado: "hecho", propuesta: "respuesta preparada, por aprobar en el caso", persona: "el Gestor IA no responde a esto; ha dejado una nota con el motivo", nada: "no hacía falta responder", ya_respondido: "ese mensaje ya tenía respuesta", sin_mensaje: "no hay mensaje al que responder", parado: "el caso está cerrado", programado: "respuesta programada" }[r.result];
        return { status: "hecha", result: { text, links: [{ label: "Abrir el caso", href: `/panel/bandeja/${i.caso_id}` }] } };
      }
      case "deshacer_mensaje": {
        const i = p.data as { caso_id: string; mensaje_id: string };
        if (!(await allowed(m, "mensaje.deshacer", "agente"))) throw new Error("No tienes permiso para deshacer mensajes.");
        await undoMessage(m, i.mensaje_id);
        return { status: "hecha", result: { text: "deshecho: ha vuelto a borrador", links: [{ label: "Abrir el caso", href: `/panel/bandeja/${i.caso_id}` }] } };
      }
      case "revisar_paso_orden": {
        const i = p.data as { caso_id: string; orden_id: string; decision: "confirmar" | "descartar" | "deshacer" };
        if (!(await allowed(m, "orden.paso_ia", "agente"))) throw new Error("No tienes permiso para revisar los pasos del Gestor IA.");
        const v = await threadView(m, i.caso_id);
        if (!v?.orders.some((x) => x.id === i.orden_id)) throw new Error("Esa orden no es de este caso.");
        const text = await reviewOrderStep(m, i.orden_id, i.decision);
        return { status: "hecha", result: { text, links: [{ label: "Abrir el caso", href: `/panel/bandeja/${i.caso_id}` }] } };
      }
      case "control_caso": {
        const i = p.data as { caso_id: string; accion: "tomar" | "devolver" };
        if (!(await allowed(m, "conversacion.control", "agente"))) throw new Error("No tienes permiso para tomar el control de los casos.");
        await setControl(m, i.caso_id, i.accion === "tomar");
        return { status: "hecha", result: { text: i.accion === "tomar" ? "control tomado: el Gestor IA no actuará en el caso" : "caso devuelto al Gestor IA", links: [{ label: "Abrir el caso", href: `/panel/bandeja/${i.caso_id}` }] } };
      }
      case "cambiar_regla": {
        const i = p.data as { ia: Scope; accion: string; riesgo?: string | null; modo?: string | null; max_eur?: number | null; desde?: string | null; hasta?: string | null; volver_a_defecto?: boolean };
        if (!(await allowed(m, "reglas.editar", "agente"))) throw new Error("Solo quien administra la agencia puede cambiar las reglas de la IA.");
        await saveRule(m, i.ia, i.accion, { risk: i.riesgo, mode: i.modo, max_eur: i.max_eur, from: i.desde, to: i.hasta, reset: i.volver_a_defecto });
        return { status: "hecha", result: { text: i.volver_a_defecto ? "regla devuelta a lo que propone Urbalens" : "regla cambiada", links: [{ label: "Ver las reglas", href: "/panel/ajustes/reglas" }] } };
      }
      case "estado_caso": {
        const i = p.data as { caso_id: string; estado: "abierta" | "cerrada" };
        if (!(await allowed(m, "conversacion.estado", "agente"))) throw new Error("No tienes permiso para cerrar o reabrir casos.");
        await setThreadStatus(m, i.caso_id, i.estado);
        return { status: "hecha", result: { text: i.estado === "cerrada" ? "caso cerrado" : "caso reabierto", links: [{ label: "Abrir el caso", href: `/panel/bandeja/${i.caso_id}` }] } };
      }
      case "encargar_trabajo": {
        const i = p.data as { caso_id: string; proveedor_id: string; descripcion: string; acceso?: string | null; pedir_presupuesto: "si" | "no" };
        if (!(await allowed(m, "orden.crear", "agente"))) throw new Error("No tienes permiso para encargar trabajos.");
        const v = await threadView(m, i.caso_id);
        if (!v?.incident) throw new Error("Este caso no tiene una incidencia a la que encargar el trabajo.");
        const r = await createWorkOrder(m, v.incident.id, { supplierId: i.proveedor_id, description: i.descripcion, accessNotes: i.acceso ?? null, needsQuote: i.pedir_presupuesto !== "no", send: true });
        return { status: "hecha", result: { text: `trabajo encargado y enviado al proveedor (orden ${r.orderId})${r.supplierLink ? `. Enlace del proveedor: ${r.supplierLink}` : ""}`, links: [{ label: "Abrir el caso", href: `/panel/bandeja/${i.caso_id}` }] } };
      }
      case "gestionar_impago": {
        const i = p.data as { contrato_id: string; accion: "aprobar_paso" | "promesa" | "pausar" | "reanudar" | "plan" | "anular_plan" | "requerimiento"; fecha?: string | null; importe?: number | null; cuotas?: number | null; nota?: string | null };
        const key: ActionKey = ({ aprobar_paso: "impago.aprobar", promesa: "impago.promesa", pausar: "impago.pausar", reanudar: "impago.pausar", plan: "impago.plan", anular_plan: "impago.anular_plan", requerimiento: "impago.requerimiento" } as const)[i.accion];
        if (!(await allowed(m, key, "agente"))) throw new Error("No tienes permiso para ese paso del impago.");
        const links = [{ label: "Abrir el alquiler", href: `/panel/alquileres/${i.contrato_id}` }];
        let text: string;
        if (i.accion === "aprobar_paso") { const r = await approveArrearsStep(m, i.contrato_id); text = `enviado: ${r.text.toLowerCase()}`; }
        else if (i.accion === "promesa") { await recordPromise(m, i.contrato_id, { date: i.fecha!, amount: i.importe ?? null, note: i.nota ?? null, actor: "ia" }); text = `promesa registrada para el ${i.fecha}; los recordatorios se paran hasta entonces`; }
        else if (i.accion === "pausar") { await pauseArrears(m, i.contrato_id, i.fecha!); text = `recordatorios pausados hasta el ${i.fecha}`; }
        else if (i.accion === "reanudar") { await pauseArrears(m, i.contrato_id, null); text = "recordatorios reanudados"; }
        else if (i.accion === "plan") { const r = await proposePlan(m, i.contrato_id, { n: i.cuotas!, first: i.fecha! }); text = `plan de ${r.installments.length} cuotas ${r.sent ? "enviado al inquilino por correo" : "creado; envía tú el enlace al inquilino"}: ${r.link}`; }
        else if (i.accion === "anular_plan") { await cancelPlan(m, i.contrato_id); text = "plan anulado; vuelven los recordatorios"; }
        else { const r = await arrearsDemand(m, i.contrato_id); text = `borrador del requerimiento preparado (no se ha enviado; revísalo y mándalo por burofax):\n\n${r.text}`; }
        return { status: "hecha", result: { text, links } };
      }
      case "gestionar_edificio": {
        const i = p.data as { accion: "crear" | "anadir_unidades" | "editar" | "asignar" | "habitaciones"; edificio_id?: string | null; inmueble_id?: string | null; finca?: string | null; nombre?: string | null; unidades?: string[] | null;
          administrador?: string | null; telefono_admin?: string | null; correo_admin?: string | null; ite_ultima?: string | null; ite_resultado?: string | null; ite_proxima?: string | null; notas?: string | null; habitaciones?: { nombre: string; m2?: number | null; renta?: number | null }[] | null };
        const key: ActionKey = i.accion === "crear" || i.accion === "anadir_unidades" ? "edificio.crear" : i.accion === "habitaciones" ? "edificio.habitaciones" : "edificio.editar";
        if (!(await allowed(m, key, "agente"))) throw new Error("No tienes permiso para cambiar los edificios.");
        if (i.accion === "crear") {
          const refs = i.unidades?.length ? i.unidades : (await findParcel(m.agency.id, i.finca!)).units.map((u) => u.ref);
          const r = await createBuilding(m, { query: i.finca!, refs, name: i.nombre });
          return { status: "hecha", result: { text: `edificio creado con ${r.created} unidades nuevas${r.joined ? ` y ${r.joined} que ya estaban en Inmuebles` : ""}`, links: [{ label: "Abrir el edificio", href: `/panel/edificios/${r.id}` }] } };
        }
        if (i.accion === "anadir_unidades") {
          if (!i.unidades?.length) throw new Error("Indica qué unidades añadir.");
          const r = await addUnits(m, i.edificio_id!, i.unidades);
          return { status: "hecha", result: { text: `${r.created + r.joined} unidades añadidas al edificio`, links: [{ label: "Abrir el edificio", href: `/panel/edificios/${i.edificio_id}` }] } };
        }
        if (i.accion === "editar") {
          const b = await updateBuilding(m, i.edificio_id!, { name: i.nombre || undefined, admin_name: i.administrador ?? undefined, admin_phone: i.telefono_admin ?? undefined, admin_email: i.correo_admin ?? undefined, ite_last: i.ite_ultima ?? undefined, ite_result: i.ite_resultado ?? undefined, ite_next: i.ite_proxima ?? undefined, notes: i.notas ?? undefined });
          return { status: "hecha", result: { text: `datos de ${b.name} guardados`, links: [{ label: "Abrir el edificio", href: `/panel/edificios/${b.id}` }] } };
        }
        if (i.accion === "asignar") {
          const r = await assignToBuilding(m, i.inmueble_id!, i.edificio_id ?? null);
          return { status: "hecha", result: { text: r.building ? `inmueble unido a ${r.building.name}` : "inmueble sacado del edificio", links: [{ label: "Abrir el inmueble", href: `/panel/inmuebles/${i.inmueble_id}` }] } };
        }
        const r = await splitRooms(m, i.inmueble_id!, (i.habitaciones ?? []).map((h) => ({ name: h.nombre, m2: h.m2 ?? null, rent: h.renta ?? null })));
        return { status: "hecha", result: { text: `${r.ids.length} habitaciones creadas; cada una tendrá su contrato y sus cobros`, links: [{ label: "Abrir el piso", href: `/panel/inmuebles/${i.inmueble_id}` }] } };
      }
      case "gestionar_cliente": {
        const i = p.data as { accion: "crear" | "editar" | "asignar" | "portal" | "preparar_informe" | "enviar_informe"; cliente_id?: string | null; tipo?: string | null; nombre?: string | null; nif?: string | null; contacto_id?: string | null;
          correo?: string | null; telefono?: string | null; honorarios?: string | null; honorarios_valor?: number | null; notas?: string | null; inmuebles?: string[] | null; edificios?: string[] | null; mes?: string | null };
        const KEY: Record<typeof i.accion, ActionKey> = { crear: "cliente.crear", editar: "cliente.editar", asignar: "cliente.asignar", portal: "cliente.portal", preparar_informe: "cliente.informe", enviar_informe: "cliente.enviar_informe" };
        if (!(await allowed(m, KEY[i.accion], "agente"))) throw new Error(i.accion === "enviar_informe" ? "Enviar el informe al cliente necesita permiso de aprobar." : "No tienes permiso para cambiar los clientes.");
        const data = { kind: i.tipo ?? undefined, name: i.nombre ?? undefined, taxId: i.nif ?? undefined, contactId: i.contacto_id ?? undefined, email: i.correo ?? undefined, phone: i.telefono ?? undefined, feeType: i.honorarios ?? undefined, feeValue: i.honorarios_valor ?? undefined, notes: i.notas ?? undefined };
        const open = (id: string) => [{ label: "Abrir el cliente", href: `/panel/clientes/${id}` }];
        if (i.accion === "crear") {
          const r = await createClient(m, { ...data, assetIds: i.inmuebles ?? [], buildingIds: i.edificios ?? [] });
          return { status: "hecha", result: { text: `cliente ${r.name} creado${r.buildings ? `, con ${r.buildings} ${r.buildings === 1 ? "edificio" : "edificios"}` : ""}${r.assets ? `${r.buildings ? " y" : ", con"} ${r.assets} ${r.assets === 1 ? "inmueble" : "inmuebles"}` : ""}`, links: open(r.id) } };
        }
        if (i.accion === "editar") { const c = await updateClient(m, i.cliente_id!, data); return { status: "hecha", result: { text: `datos de ${c.name} guardados`, links: open(c.id) } }; }
        if (i.accion === "asignar") {
          const to = i.cliente_id ?? null;
          for (const b of i.edificios ?? []) await assignBuilding(m, b, to);
          for (const a of i.inmuebles ?? []) await assignAsset(m, a, to);
          const n = (i.edificios?.length ?? 0) + (i.inmuebles?.length ?? 0);
          return { status: "hecha", result: { text: to ? `${n} ${n === 1 ? "elemento pasa" : "elementos pasan"} al cliente` : `${n} ${n === 1 ? "elemento queda" : "elementos quedan"} sin cliente`, links: to ? open(to) : [{ label: "Abrir clientes", href: "/panel/clientes" }] } };
        }
        if (i.accion === "portal") {
          const r = await sendClientPortal(m, i.cliente_id!);
          return { status: "hecha", result: { text: r.sent ? `enlace del portal enviado a ${r.email}` : `no se ha enviado por correo; mándale tú este enlace: ${r.link}`, links: open(i.cliente_id!) } };
        }
        const period = i.mes ? `${i.mes}-01` : prevMonth();
        if (i.accion === "preparar_informe") {
          assertWritable(m.agency);
          const r = await draftClientReport(m.agency, i.cliente_id!, period);
          return { status: "hecha", result: { text: `borrador del informe preparado (no se ha enviado):\n\n${r.draft}`, links: open(i.cliente_id!) } };
        }
        const { data: rep } = await createAdminClient().from("agency_client_reports").select("id").eq("agency_id", m.agency.id).eq("client_id", i.cliente_id!).eq("period", period).maybeSingle();
        if (!rep) throw new Error("Ese mes aún no tiene borrador. Prepáralo primero.");
        const r = await sendClientReport(m, rep.id as string);
        return { status: "hecha", result: { text: r.sent ? `informe enviado a ${r.email}` : `informe aprobado; no hay correo conectado, mándalo tú:\n\n${r.text}`, links: open(i.cliente_id!) } };
      }
      case "ajustar_impagos": {
        const i = p.data as { dia_1: number; dia_2: number; dia_3: number; dia_4: number; automatico: "si" | "no" };
        if (!(await allowed(m, "impago.ajustes", "agente"))) throw new Error("Solo quien administra la agencia puede cambiar la escalera de impagos.");
        const r = await saveArrearsSettings(m, [i.dia_1, i.dia_2, i.dia_3, i.dia_4], i.automatico === "si");
        return { status: "hecha", result: { text: `escalera guardada: recordatorios los días ${r.days.slice(0, 3).join(", ")} y aviso al propietario el día ${r.days[3]} después del vencimiento; los recordatorios ${r.auto ? "salen solos" : "esperan aprobación"}`, links: [{ label: "Abrir alquileres", href: "/panel/alquileres" }] } };
      }
      case "mover_orden": {
        const i = p.data as { caso_id: string; orden_id: string; accion: WOAction | "propietario"; nota?: string | null };
        const key: ActionKey = i.accion === "propietario" ? "orden.propietario" : i.accion === "aprobar" ? "orden.aprobar" : i.accion === "cancelar" ? "orden.cancelar" : "orden.avanzar";
        if (!(await allowed(m, key, "agente"))) throw new Error("No tienes permiso para ese paso del trabajo.");
        if (i.accion === "propietario") await askOwnerForQuote(m, i.orden_id);
        else await advanceOrder({ kind: "equipo", m }, i.orden_id, i.accion, { note: i.nota ?? null });
        return { status: "hecha", result: { text: i.accion === "propietario" ? "presupuesto enviado al propietario para que decida" : "paso del trabajo hecho", links: [{ label: "Abrir el caso", href: `/panel/bandeja/${i.caso_id}` }] } };
      }
      case "archivar_archivos": {
        const i = p.data as { inmueble_id: string; subidos?: { file_id: string; nombre: string; seccion: "multimedia" | "documentos"; detalle?: string | null }[] };
        const db = createAdminClient();
        const { data: asset } = await db.from("agency_assets").select("id, title, address, ref_catastral").eq("id", i.inmueble_id).eq("agency_id", m.agency.id).maybeSingle();
        if (!asset) throw new Error("El inmueble no es de la agencia.");
        const ups = i.subidos ?? [];
        if (!ups.length) return { status: "pendiente", result: { text: "Aún no se ha subido ningún archivo. Vuelve a adjuntarlos y confirma." } };
        // Solo cuenta lo que de verdad está en el expediente de ese inmueble.
        const { data: rows } = await db.from("agency_files").select("id, name, status, error").eq("agency_id", m.agency.id).eq("asset_id", asset.id).in("id", ups.map((u) => u.file_id));
        const byId = new Map((rows ?? []).map((r) => [r.id as string, r]));
        // Los documentos rechazados ya no existen: el rechazo se toma de la actividad que escribió el servidor
        // al leerlos (no de lo que diga el navegador).
        const since = new Date(Date.now() - 6 * 3600_000).toISOString();
        const { data: logs } = await db.from("agency_activities").select("body").eq("agency_id", m.agency.id).eq("asset_id", asset.id).eq("section", "documentacion").like("body", "Documento rechazado%").gte("created_at", since).order("created_at", { ascending: false }).limit(60);
        const rejections = (logs ?? []).map((l) => parseRejection(String(l.body))).filter((x): x is NonNullable<ReturnType<typeof parseRejection>> => !!x);
        const rejected: { name: string; reasons: string }[] = [];
        const saved: typeof ups = [];
        for (const u of ups) {
          const row = byId.get(u.file_id);
          if (row && row.status === "error" && String(row.error ?? "").startsWith(REJECT_PREFIX)) rejected.push({ name: u.nombre, reasons: String(row.error).slice(REJECT_PREFIX.length) });
          else if (row) saved.push(u);
          else { const r = rejections.find((x) => x.fileName === u.nombre); if (r) rejected.push({ name: u.nombre, reasons: r.reasons }); }
        }
        if (!saved.length && !rejected.length) throw new Error("No se ha encontrado ningún archivo subido en ese inmueble.");
        const media = saved.filter((u) => u.seccion === "multimedia").length, docs = saved.length - media;
        const label = asset.title || asset.address || asset.ref_catastral || "inmueble";
        const what = [media && `${media} a fotos y multimedia`, docs && `${docs} a documentos`].filter(Boolean).join(" y ");
        const parts = [saved.length ? `${saved.length} archivo${saved.length === 1 ? "" : "s"} archivado${saved.length === 1 ? "" : "s"} en «${label}» (${what})` : `ningún archivo archivado en «${label}»`];
        if (rejected.length) parts.push(`${rejected.length} documento${rejected.length === 1 ? "" : "s"} rechazado${rejected.length === 1 ? "" : "s"} y no guardado${rejected.length === 1 ? "" : "s"}: ${rejected.map((r) => `«${r.name}» (${r.reasons})`).join("; ")}`);
        return { status: "hecha", result: { text: parts.join(". "), links: [{ label: String(label), href: `/panel/inmuebles/${asset.id}${media && !docs && !rejected.length ? "#multimedia" : "#documento"}` }], ...(rejected.length ? { rejected } : {}) } };
      }
    }
  } catch (e) {
    return { status: "error", result: { text: e instanceof Error ? e.message : "No se pudo guardar." } };
  }
}
