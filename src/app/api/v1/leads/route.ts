import { NextResponse } from "next/server";
import { z } from "zod";
import { agencyById, agencyFromApiKey } from "@/lib/agency/service";
import { leadFromApi } from "@/lib/agency/crm";

const Body = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(200).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  message: z.string().trim().max(4000).optional().nullable(),
  asset_ref: z.string().trim().max(80).optional().nullable(),
  kind: z.enum(["comprador", "inquilino", "propietario"]).default("comprador"),
  source: z.string().trim().max(40).default("web"),
  marketing_consent: z.boolean().default(false),
}).refine((b) => b.email || b.phone, { message: "Indica email o teléfono." });

/**
 * Oportunidades que llegan de la web de la agencia, de portales o de campañas. Crea el contacto (sin duplicar
 * por email o teléfono), la oportunidad vinculada al inmueble (asset_ref = external_ref) y una nota.
 */
export async function POST(req: Request) {
  const agencyId = await agencyFromApiKey(req);
  if (!agencyId) return NextResponse.json({ error: "Clave de API no válida. Usa Authorization: Bearer ul_…" }, { status: 401 });
  const agency = await agencyById(agencyId);
  if (!agency) return NextResponse.json({ error: "Agencia no encontrada." }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos no válidos.", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });
  try {
    const r = await leadFromApi(agency, parsed.data);
    return NextResponse.json({ lead_id: r.leadId, contact_id: r.contactId, existing_contact: r.duplicate }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudo registrar la oportunidad." }, { status: 402 });
  }
}
