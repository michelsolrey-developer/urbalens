import { NextResponse } from "next/server";
import { z } from "zod";
import { agencyById, agencyFromApiKey } from "@/lib/agency/service";
import { upsertContacts } from "@/lib/agency/crm";

const Contact = z.object({
  external_ref: z.string().trim().max(80).optional().nullable(),
  full_name: z.string().trim().min(2).max(160),
  email: z.string().trim().max(200).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(240).optional().nullable(),
  roles: z.array(z.enum(["propietario", "comprador", "inquilino", "avalista", "administrador", "otro"])).default([]),
  notes: z.string().trim().max(4000).optional().nullable(),
  marketing_consent: z.boolean().default(false),
});
const Body = z.union([Contact, z.object({ contacts: z.array(Contact).min(1).max(500) })]);

/** Sincronización de contactos desde el CRM de la agencia (alta o actualización por external_ref, email o teléfono). */
export async function POST(req: Request) {
  const agencyId = await agencyFromApiKey(req);
  if (!agencyId) return NextResponse.json({ error: "Clave de API no válida. Usa Authorization: Bearer ul_…" }, { status: 401 });
  const agency = await agencyById(agencyId);
  if (!agency) return NextResponse.json({ error: "Agencia no encontrada." }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos no válidos.", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });
  const rows = "contacts" in parsed.data ? parsed.data.contacts : [parsed.data];
  try {
    return NextResponse.json(await upsertContacts(agency, null, rows, "api"), { status: 200 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudo sincronizar." }, { status: 402 });
  }
}
