"use client";
import { useActionState, useState } from "react";
import { useLRouter as useRouter, useLang, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";
import { saveContractBodyAction, saveContractDataAction, validateContractAction } from "@/app/panel/contract-actions";
import type { DepositData, RentalData } from "@/lib/contracts/model";
import { Msg, Submit } from "./Forms";

type Person = { id: string; name: string; role: string };

function People({ name, label, people, selected, prefer }: { name: string; label: string; people: Person[]; selected: string[]; prefer: string }) {
  const t = useT();
  const sorted = [...people].sort((a, b) => Number(b.role === prefer) - Number(a.role === prefer));
  return (
    <fieldset className="crm-roles"><legend>{label}</legend>
      {sorted.length ? sorted.map((p) => <label key={`${name}-${p.id}`}><input type="checkbox" name={name} value={p.id} defaultChecked={selected.includes(p.id)} /> {p.name} <span className="muted" style={{ fontSize: 12 }}>({p.role})</span></label>)
        : <span className="muted" style={{ fontSize: 13 }}>{t("Vincula primero los contactos al inmueble.", "Link the contacts to the property first.")}</span>}
    </fieldset>
  );
}

export function RentalDataForm({ id, d, people, locked }: { id: string; d: RentalData; people: Person[]; locked: boolean }) {
  const t = useT();
  const [s, action] = useActionState(saveContractDataAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <input type="hidden" name="id" value={id} />
      <fieldset disabled={locked} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <div className="form-grid">
          <People name="arrendadores" label={t("Arrendador(es)", "Landlord(s)")} people={people} selected={d.arrendadores} prefer="propietario" />
          <People name="arrendatarios" label={t("Arrendatario(s)", "Tenant(s)")} people={people} selected={d.arrendatarios} prefer="inquilino" />
        </div>
        <People name="avalistas" label={t("Avalista(s) (opcional)", "Guarantor(s) (optional)")} people={people} selected={d.avalistas} prefer="avalista" />
        <label className="crm-check"><input type="checkbox" name="arrendador_persona_juridica" defaultChecked={d.arrendador_persona_juridica} /> {t("El arrendador es una persona jurídica (sociedad)", "The landlord is a legal entity (company)")}</label>
        <div className="form-grid">
          <label className="field">{t("Renta mensual (€)", "Monthly rent (€)")}<input className="input" name="renta_mensual" inputMode="decimal" defaultValue={d.renta_mensual ?? ""} required /></label>
          <label className="field">{t("Pago dentro de los primeros (días)", "Payment within the first (days)")}<input className="input" name="dia_pago" type="number" min={1} max={10} defaultValue={d.dia_pago} /></label>
          <label className="field">{t("Fecha de inicio", "Start date")}<input className="input" name="inicio" type="date" defaultValue={d.inicio ?? ""} required /></label>
          <label className="field">{t("Duración pactada (años)", "Agreed term (years)")}<input className="input" name="duracion_anos" type="number" min={1} max={20} defaultValue={d.duracion_anos} /></label>
          <label className="field">{t("Fianza (mensualidades)", "Deposit (months)")}<input className="input" name="fianza_meses" type="number" min={1} max={1} defaultValue={d.fianza_meses} /></label>
          <label className="field">{t("Garantía adicional (mensualidades)", "Additional guarantee (months)")}<input className="input" name="garantia_adicional_meses" type="number" min={0} max={2} defaultValue={d.garantia_adicional_meses} /></label>
          <label className="field">{t("Gastos de comunidad", "Service charges")}<select className="input" name="gastos_comunidad" defaultValue={d.gastos_comunidad}><option value="arrendador">{t("Arrendador", "Landlord")}</option><option value="arrendatario">{t("Arrendatario", "Tenant")}</option></select></label>
          <label className="field">{t("IBI", "Property tax (IBI)")}<select className="input" name="ibi" defaultValue={d.ibi}><option value="arrendador">{t("Arrendador", "Landlord")}</option><option value="arrendatario">{t("Arrendatario", "Tenant")}</option></select></label>
        </div>
        <fieldset className="crm-roles"><legend>{t("Zona tensionada", "Stressed housing area")}</legend>
          <label><input type="checkbox" name="zona_tensionada" defaultChecked={d.zona_tensionada} /> {t("La vivienda está en zona tensionada", "The home is in a stressed housing area")}</label>
          <label><input type="checkbox" name="gran_tenedor" defaultChecked={d.gran_tenedor} /> {t("El arrendador es gran tenedor", "The landlord is a large holder")}</label>
          <label className="field" style={{ minWidth: 220 }}>{t("Índice de referencia (€/mes)", "Reference index (€/month)")}<input className="input" name="indice_referencia" inputMode="decimal" defaultValue={d.indice_referencia ?? ""} /></label>
        </fieldset>
        <label className="field">{t("Mobiliario y enseres (si se alquila amueblado)", "Furniture and fittings (if let furnished)")}<textarea className="input txt" name="mobiliario" rows={2} defaultValue={d.mobiliario} /></label>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <label className="crm-check"><input type="checkbox" name="mascotas" defaultChecked={d.mascotas} /> {t("Se permiten mascotas", "Pets allowed")}</label>
          <label className="crm-check"><input type="checkbox" name="obras_arrendatario" defaultChecked={d.obras_arrendatario} /> {t("El arrendatario puede hacer obras de mejora con autorización", "The tenant may make improvements with permission")}</label>
        </div>
        <label className="field">{t("Condiciones particulares (el agente las redacta)", "Special conditions (the agent drafts them)")}<textarea className="input txt" name="condiciones_particulares" rows={3} defaultValue={d.condiciones_particulares} placeholder={t("Entrega de llaves el día de inicio; el arrendador pintará la vivienda antes de la entrada…", "Keys handed over on the start date; the landlord will paint the home before move-in…")} /></label>
        {!locked && <div><Submit pending={t("Comprobando…", "Checking…")}>{t("Guardar datos y comprobar", "Save details and check")}</Submit></div>}
      </fieldset>
      <Msg s={s} />
    </form>
  );
}

export function DepositDataForm({ id, d, people, locked }: { id: string; d: DepositData; people: Person[]; locked: boolean }) {
  const t = useT();
  const [s, action] = useActionState(saveContractDataAction, {});
  const cx: [keyof DepositData["complejidad"], string][] = [["herencia", t("Herencia sin aceptar o en trámite", "Inheritance not yet accepted or in progress")], ["proindiviso", t("Copropietarios que no firman", "Co-owners who aren't signing")], ["menores", t("Menores o personas con apoyos", "Minors or people with support measures")], ["sociedad", t("Vende o compra una sociedad", "A company is selling or buying")], ["no_residente", t("Vendedor no residente", "Non-resident seller")], ["ocupado", t("Inmueble ocupado o arrendado", "Property occupied or let")]];
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <input type="hidden" name="id" value={id} />
      <fieldset disabled={locked} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <div className="form-grid">
          <People name="vendedores" label={t("Parte vendedora", "Seller")} people={people} selected={d.vendedores} prefer="propietario" />
          <People name="compradores" label={t("Parte compradora", "Buyer")} people={people} selected={d.compradores} prefer="comprador" />
        </div>
        <div className="form-grid">
          <label className="field">{t("Precio (€)", "Price (€)")}<input className="input" name="precio" inputMode="decimal" defaultValue={d.precio ?? ""} required /></label>
          <label className="field">{t("Importe de las arras (€)", "Deposit amount (€)")}<input className="input" name="importe_arras" inputMode="decimal" defaultValue={d.importe_arras ?? ""} required /></label>
          <label className="field">{t("Tipo de arras", "Deposit type")}<select className="input" name="tipo_arras" defaultValue={d.tipo_arras}><option value="penitenciales">{t("Penitenciales (se puede desistir perdiendo o devolviendo dobladas)", "Penitential (either party may withdraw by forfeiting or returning double)")}</option><option value="confirmatorias">{t("Confirmatorias (a cuenta del precio)", "Confirmatory (on account of the price)")}</option></select></label>
          <label className="field">{t("Fecha límite de la escritura", "Deadline for the deed")}<input className="input" name="fecha_limite_escritura" type="date" defaultValue={d.fecha_limite_escritura ?? ""} required /></label>
          <label className="field">{t("Notaría (opcional)", "Notary (optional)")}<input className="input" name="notaria" defaultValue={d.notaria} /></label>
        </div>
        <label className="field">{t("Cargas según la nota simple", "Charges per the registry extract")}<textarea className="input txt" name="cargas_texto" rows={2} defaultValue={d.cargas_texto} placeholder={t("Sin cargas", "No charges")} /></label>
        <label className="crm-check"><input type="checkbox" name="cancelar_cargas" defaultChecked={d.cancelar_cargas} /> {t("El vendedor cancelará las cargas antes o en la escritura", "The seller will clear the charges before or at the deed")}</label>
        <fieldset className="crm-roles"><legend>{t("¿Es un caso complejo? (si marcas alguno, debe revisarlo un abogado)", "Is it a complex case? (if you tick any, a lawyer must review it)")}</legend>
          {cx.map(([k, n]) => <label key={k}><input type="checkbox" name={`cx_${k}`} defaultChecked={d.complejidad[k]} /> {n}</label>)}
        </fieldset>
        <label className="field">{t("Condiciones particulares (el agente las redacta)", "Special conditions (the agent drafts them)")}<textarea className="input txt" name="condiciones_particulares" rows={3} defaultValue={d.condiciones_particulares} placeholder={t("Se incluyen los muebles de cocina; la compra está sujeta a la concesión de la hipoteca antes del…", "Kitchen furniture included; the purchase is subject to the mortgage being granted before…")} /></label>
        {!locked && <div><Submit pending={t("Comprobando…", "Checking…")}>{t("Guardar datos y comprobar", "Save details and check")}</Submit></div>}
      </fieldset>
      <Msg s={s} />
    </form>
  );
}

export function GenerateButton({ id, disabled, again }: { id: string; disabled: boolean; again: boolean }) {
  const t = useT();
  const router = useRouter();
  const lang = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true); setError(null);
    const res = await fetch(`/api/panel/contratos/${id}/generar`, { method: "POST" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setError(json.error ? tr(json.error, lang) : t("No se ha podido redactar.", "Couldn't draft it.")); setBusy(false); return; }
    setBusy(false);
    router.refresh();
  }
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div><button className="btn acc" type="button" disabled={disabled || busy} onClick={go}>{busy ? t("El agente está redactando… (1-2 min)", "The agent is drafting… (1-2 min)") : again ? t("Volver a redactar", "Redraft") : t("Redactar con el agente de IA", "Draft with the AI agent")}</button></div>
      {disabled && <span className="muted" style={{ fontSize: 13 }}>{t("Resuelve las comprobaciones en rojo para poder redactar.", "Resolve the red checks before drafting.")}</span>}
      {error && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
    </div>
  );
}

export function BodyEditor({ id, body, locked }: { id: string; body: string; locked: boolean }) {
  const t = useT();
  const [s, action] = useActionState(saveContractBodyAction, {});
  const [edit, setEdit] = useState(false);
  if (!edit || locked) return (
    <div className="stack" style={{ gap: 10 }}>
      <article className="contract-doc">{body.split(/\n{2,}/).map((block, i) => {
        const [first, ...rest] = block.trim().split("\n");
        const heading = /^(CONDICIONES PARTICULARES|CLÁUSULA ADICIONAL|[A-ZÁÉÍÓÚÑ]+\.\s+[A-ZÁÉÍÓÚÑ ,]+$)/.test(first.trim()) || /^(REUNIDOS|EXPONEN|INTERVIENEN|CLÁUSULAS|ESTIPULACIONES)$/.test(first.trim());
        return heading ? <div key={i}><h3>{first}</h3>{rest.length > 0 && <p>{rest.join("\n")}</p>}</div> : <p key={i}>{block}</p>;
      })}</article>
      {!locked && <div className="no-print"><button className="btn ghost" type="button" onClick={() => setEdit(true)}>{t("Editar el texto", "Edit the text")}</button></div>}
    </div>
  );
  return (
    <form action={action} className="stack no-print" style={{ gap: 10 }}>
      <input type="hidden" name="id" value={id} />
      <textarea className="input" name="body" rows={28} defaultValue={body} style={{ fontFamily: "var(--f-mono)", fontSize: 13 }} />
      <div style={{ display: "flex", gap: 8 }}><Submit pending={t("Guardando…", "Saving…")}>{t("Guardar texto", "Save text")}</Submit><button className="btn ghost" type="button" onClick={() => setEdit(false)}>{t("Cancelar", "Cancel")}</button></div>
      <Msg s={s} />
    </form>
  );
}

export function ValidateForm({ id, items }: { id: string; items: { id: string; text: string }[] }) {
  const t = useT();
  const [s, action] = useActionState(validateContractAction, {});
  const [n, setN] = useState(0);
  return (
    <form action={action} className="stack no-print" style={{ gap: 8 }}>
      <input type="hidden" name="id" value={id} />
      {items.map((i) => <label key={i.id} className="crm-check"><input type="checkbox" name="check" value={i.id} onChange={(e) => setN((x) => x + (e.target.checked ? 1 : -1))} /> {i.text}</label>)}
      <div><button className="btn acc" type="submit" disabled={n < items.length}>{t("Validar contrato", "Validate contract")}</button></div>
      <Msg s={s} />
    </form>
  );
}

export function PrintButton() {
  const t = useT();
  return <button className="btn ghost no-print" type="button" onClick={() => window.print()}>{t("Descargar PDF", "Download PDF")}</button>;
}
