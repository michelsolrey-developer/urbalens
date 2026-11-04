import type { Metadata } from "next";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManage, requireMembership } from "@/lib/agency/service";
import { PanelShell } from "@/components/panel/PanelShell";
import { AgencyForm, ApiKeyForm } from "@/components/panel/Forms";
import { LegalForm } from "@/components/panel/Representation";
import { revokeApiKeyAction } from "@/app/panel/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Marca e integración", robots: { index: false } };

export default async function SettingsPage() {
  const m = await requireMembership("/panel/ajustes");
  const { data: keys } = await createAdminClient().from("agency_api_keys").select("id, name, prefix, created_at, last_used_at, revoked_at").eq("agency_id", m.agency.id).order("created_at", { ascending: false });
  const h = await headers();
  const site = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const admin = canManage(m);
  return (
    <PanelShell m={m} current="/panel/ajustes">
      <div className="stack" style={{ maxWidth: 900 }}>
        <h2 style={{ fontFamily: "var(--f-display)", margin: 0 }}>Marca</h2>
        {admin ? <AgencyForm mode="ajustes" defaults={m.agency} /> : <p className="muted">Solo los administradores pueden cambiar la marca.</p>}
        {admin && <LegalForm legalName={m.agency.legal_name} taxId={m.agency.tax_id} />}

        <h2 id="api" style={{ fontFamily: "var(--f-display)", margin: "18px 0 0" }}>Integración con tu CRM</h2>
        <p style={{ margin: 0 }}>Urbalens no sustituye a tu CRM: se conecta a él. Con una clave de API, el CRM envía cada inmueble nuevo y recibe el enlace del informe y sus alertas.</p>
        {admin && <ApiKeyForm />}
        {!!keys?.length && (
          <ul className="doclist">{keys.map((k) => (
            <li key={k.id}>
              <div><b>{k.name}</b> <span className="muted" style={{ fontFamily: "var(--f-mono)", fontSize: 12.5 }}>{k.prefix}…</span>
                <div className="muted" style={{ fontSize: 13 }}>Creada {new Date(k.created_at).toLocaleDateString("es-ES")}{k.last_used_at ? ` · último uso ${new Date(k.last_used_at).toLocaleString("es-ES")}` : " · sin usar"}{k.revoked_at ? " · revocada" : ""}</div></div>
              {admin && !k.revoked_at && <form action={revokeApiKeyAction}><input type="hidden" name="id" value={k.id} /><button className="btn ghost" type="submit" style={{ padding: "6px 10px" }}>Revocar</button></form>}
            </li>
          ))}</ul>
        )}
        <div className="card" style={{ padding: 18 }}>
          <div className="eyebrow" style={{ marginBottom: 8 }}>Referencia rápida</div>
          <pre style={{ margin: 0, overflowX: "auto", fontFamily: "var(--f-mono)", fontSize: 12.5, lineHeight: 1.6 }}>{`# Alta o actualización de un inmueble (por su referencia en el CRM)
curl -X POST ${site}/api/v1/assets \\
  -H "Authorization: Bearer ul_…" -H "Content-Type: application/json" \\
  -d '{"external_ref":"A-1024","address":"Carrer de Verdi 34, Barcelona","floor":"3","door":"1","operation":"venta","price":390000,"m2":75}'

# Estado, alertas y enlace del informe
curl ${site}/api/v1/assets/A-1024 -H "Authorization: Bearer ul_…"

# Toda la cartera
curl ${site}/api/v1/assets -H "Authorization: Bearer ul_…"`}</pre>
        </div>
      </div>
    </PanelShell>
  );
}
