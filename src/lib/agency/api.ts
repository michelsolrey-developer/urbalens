import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

export const ApiAsset = z.object({
  external_ref: z.string().trim().min(1).max(80),
  address: z.string().trim().max(200).optional(),
  ref_catastral: z.string().trim().max(25).optional(),
  floor: z.string().trim().max(10).optional(),
  door: z.string().trim().max(10).optional(),
  operation: z.enum(["venta", "alquiler", "alquiler_temporada"]).default("venta"),
  price: z.number().positive().max(50_000_000).optional(),
  m2: z.number().positive().max(5000).optional(),
  title: z.string().trim().max(160).optional(),
}).refine((a) => a.address || a.ref_catastral, { message: "Hace falta address o ref_catastral." });

const COLS = "id, external_ref, title, address, ref_catastral, floor, door, operation, price, m2, report_status, report_error, report_id, alert_level, alerts, updated_at";

export function origin(req: Request) {
  const u = new URL(req.url);
  return `${req.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "")}://${req.headers.get("x-forwarded-host") ?? u.host}`;
}

export function toPublic(a: Record<string, unknown>, base: string) {
  return {
    id: a.id, external_ref: a.external_ref, title: a.title, address: a.address, ref_catastral: a.ref_catastral, floor: a.floor, door: a.door,
    operation: a.operation, price: a.price, m2: a.m2,
    report_status: a.report_status, report_error: a.report_error,
    alert_level: a.alert_level, alerts: a.alerts,
    report_url: a.report_id ? `${base}/informe/${a.report_id}` : null,
    panel_url: `${base}/panel/inmuebles/${a.id}`,
    updated_at: a.updated_at,
  };
}

export async function findAsset(agencyId: string, refOrId: string) {
  const db = createAdminClient();
  const isUuid = /^[0-9a-f-]{36}$/i.test(refOrId);
  const q = db.from("agency_assets").select(COLS).eq("agency_id", agencyId);
  const { data } = await (isUuid ? q.eq("id", refOrId) : q.eq("external_ref", refOrId)).maybeSingle();
  return data as Record<string, unknown> | null;
}

export async function listAssets(agencyId: string, limit = 500) {
  const { data } = await createAdminClient().from("agency_assets").select(COLS).eq("agency_id", agencyId).order("updated_at", { ascending: false }).limit(limit);
  return (data ?? []) as Record<string, unknown>[];
}
