import { NextResponse } from "next/server";
import { member } from "@/lib/agency/api-auth";
import { exportContact } from "@/lib/agency/crm";

/** Derecho de acceso y portabilidad: descarga en JSON de todo lo que la agencia guarda del contacto. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await member("contacto.exportar");
  if (r.error) return r.error;
  const data = await exportContact(r.m, (await ctx.params).id);
  if (!data) return NextResponse.json({ error: "Contacto no encontrado." }, { status: 404 });
  return new NextResponse(JSON.stringify(data, null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="contacto-${data.contacto.id}.json"`, "Cache-Control": "no-store" } });
}
