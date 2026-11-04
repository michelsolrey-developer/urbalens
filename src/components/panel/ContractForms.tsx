"use client";
import { useActionState, useState } from "react";
import { useLRouter as useRouter } from "@/i18n/client";
import { saveContractBodyAction, saveContractDataAction, validateContractAction } from "@/app/panel/contract-actions";
import type { DepositData, RentalData } from "@/lib/contracts/model";
import { Msg, Submit } from "./Forms";

type Person = { id: string; name: string; role: string };

function People({ name, label, people, selected, prefer }: { name: string; label: string; people: Person[]; selected: string[]; prefer: string }) {
  const sorted = [...people].sort((a, b) => Number(b.role === prefer) - Number(a.role === prefer));
  return (
    <fieldset className="crm-roles"><legend>{label}</legend>
      {sorted.length ? sorted.map((p) => <label key={`${name}-${p.id}`}><input type="checkbox" name={name} value={p.id} defaultChecked={selected.includes(p.id)} /> {p.name} <span className="muted" style={{ fontSize: 12 }}>({p.role})</span></label>)
        : <span className="muted" style={{ fontSize: 13 }}>Vincula primero los contactos al inmueble.</span>}
    </fieldset>
  );
}

export function RentalDataForm({ id, d, people, locked }: { id: string; d: RentalData; people: Person[]; locked: boolean }) {
  const [s, action] = useActionState(saveContractDataAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <input type="hidden" name="id" value={id} />
      <fieldset disabled={locked} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <div className="form-grid">
          <People name="arrendadores" label="Arrendador(es)" people={people} selected={d.arrendadores} prefer="propietario" />
          <People name="arrendatarios" label="Arrendatario(s)" people={people} selected={d.arrendatarios} prefer="inquilino" />
        </div>
        <People name="avalistas" label="Avalista(s) (opcional)" people={people} selected={d.avalistas} prefer="avalista" />
        <label className="crm-check"><input type="checkbox" name="arrendador_persona_juridica" defaultChecked={d.arrendador_persona_juridica} /> El arrendador es una persona jurídica (sociedad)</label>
        <div className="form-grid">
          <label className="field">Renta mensual (€)<input className="input" name="renta_mensual" inputMode="decimal" defaultValue={d.renta_mensual ?? ""} required /></label>
          <label className="field">Pago dentro de los primeros (días)<input className="input" name="dia_pago" type="number" min={1} max={10} defaultValue={d.dia_pago} /></label>
          <label className="field">Fecha de inicio<input className="input" name="inicio" type="date" defaultValue={d.inicio ?? ""} required /></label>
          <label className="field">Duración pactada (años)<input className="input" name="duracion_anos" type="number" min={1} max={20} defaultValue={d.duracion_anos} /></label>
          <label className="field">Fianza (mensualidades)<input className="input" name="fianza_meses" type="number" min={1} max={1} defaultValue={d.fianza_meses} /></label>
          <label className="field">Garantía adicional (mensualidades)<input className="input" name="garantia_adicional_meses" type="number" min={0} max={2} defaultValue={d.garantia_adicional_meses} /></label>
          <label className="field">Gastos de comunidad<select className="input" name="gastos_comunidad" defaultValue={d.gastos_comunidad}><option value="arrendador">Arrendador</option><option value="arrendatario">Arrendatario</option></select></label>
          <label className="field">IBI<select className="input" name="ibi" defaultValue={d.ibi}><option value="arrendador">Arrendador</option><option value="arrendatario">Arrendatario</option></select></label>
        </div>
        <fieldset className="crm-roles"><legend>Zona tensionada</legend>
          <label><input type="checkbox" name="zona_tensionada" defaultChecked={d.zona_tensionada} /> La vivienda está en zona tensionada</label>
          <label><input type="checkbox" name="gran_tenedor" defaultChecked={d.gran_tenedor} /> El arrendador es gran tenedor</label>
          <label className="field" style={{ minWidth: 220 }}>Índice de referencia (€/mes)<input className="input" name="indice_referencia" inputMode="decimal" defaultValue={d.indice_referencia ?? ""} /></label>
        </fieldset>
        <label className="field">Mobiliario y enseres (si se alquila amueblado)<textarea className="input txt" name="mobiliario" rows={2} defaultValue={d.mobiliario} /></label>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <label className="crm-check"><input type="checkbox" name="mascotas" defaultChecked={d.mascotas} /> Se permiten mascotas</label>
          <label className="crm-check"><input type="checkbox" name="obras_arrendatario" defaultChecked={d.obras_arrendatario} /> El arrendatario puede hacer obras de mejora con autorización</label>
        </div>
        <label className="field">Condiciones particulares (el agente las redacta)<textarea className="input txt" name="condiciones_particulares" rows={3} defaultValue={d.condiciones_particulares} placeholder="Entrega de llaves el día de inicio; el arrendador pintará la vivienda antes de la entrada…" /></label>
        {!locked && <div><Submit pending="Comprobando…">Guardar datos y comprobar</Submit></div>}
      </fieldset>
      <Msg s={s} />
    </form>
  );
}

export function DepositDataForm({ id, d, people, locked }: { id: string; d: DepositData; people: Person[]; locked: boolean }) {
  const [s, action] = useActionState(saveContractDataAction, {});
  const cx: [keyof DepositData["complejidad"], string][] = [["herencia", "Herencia sin aceptar o en trámite"], ["proindiviso", "Copropietarios que no firman"], ["menores", "Menores o personas con apoyos"], ["sociedad", "Vende o compra una sociedad"], ["no_residente", "Vendedor no residente"], ["ocupado", "Inmueble ocupado o arrendado"]];
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <input type="hidden" name="id" value={id} />
      <fieldset disabled={locked} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <div className="form-grid">
          <People name="vendedores" label="Parte vendedora" people={people} selected={d.vendedores} prefer="propietario" />
          <People name="compradores" label="Parte compradora" people={people} selected={d.compradores} prefer="comprador" />
        </div>
        <div className="form-grid">
          <label className="field">Precio (€)<input className="input" name="precio" inputMode="decimal" defaultValue={d.precio ?? ""} required /></label>
          <label className="field">Importe de las arras (€)<input className="input" name="importe_arras" inputMode="decimal" defaultValue={d.importe_arras ?? ""} required /></label>
          <label className="field">Tipo de arras<select className="input" name="tipo_arras" defaultValue={d.tipo_arras}><option value="penitenciales">Penitenciales (se puede desistir perdiendo o devolviendo dobladas)</option><option value="confirmatorias">Confirmatorias (a cuenta del precio)</option></select></label>
          <label className="field">Fecha límite de la escritura<input className="input" name="fecha_limite_escritura" type="date" defaultValue={d.fecha_limite_escritura ?? ""} required /></label>
          <label className="field">Notaría (opcional)<input className="input" name="notaria" defaultValue={d.notaria} /></label>
        </div>
        <label className="field">Cargas según la nota simple<textarea className="input txt" name="cargas_texto" rows={2} defaultValue={d.cargas_texto} placeholder="Sin cargas" /></label>
        <label className="crm-check"><input type="checkbox" name="cancelar_cargas" defaultChecked={d.cancelar_cargas} /> El vendedor cancelará las cargas antes o en la escritura</label>
        <fieldset className="crm-roles"><legend>¿Es un caso complejo? (si marcas alguno, debe revisarlo un abogado)</legend>
          {cx.map(([k, n]) => <label key={k}><input type="checkbox" name={`cx_${k}`} defaultChecked={d.complejidad[k]} /> {n}</label>)}
        </fieldset>
        <label className="field">Condiciones particulares (el agente las redacta)<textarea className="input txt" name="condiciones_particulares" rows={3} defaultValue={d.condiciones_particulares} placeholder="Se incluyen los muebles de cocina; la compra está sujeta a la concesión de la hipoteca antes del…" /></label>
        {!locked && <div><Submit pending="Comprobando…">Guardar datos y comprobar</Submit></div>}
      </fieldset>
      <Msg s={s} />
    </form>
  );
}

export function GenerateButton({ id, disabled, again }: { id: string; disabled: boolean; again: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true); setError(null);
    const res = await fetch(`/api/panel/contratos/${id}/generar`, { method: "POST" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setError(json.error ?? "No se ha podido redactar."); setBusy(false); return; }
    setBusy(false);
    router.refresh();
  }
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div><button className="btn acc" type="button" disabled={disabled || busy} onClick={go}>{busy ? "El agente está redactando… (1-2 min)" : again ? "Volver a redactar" : "Redactar con el agente de IA"}</button></div>
      {disabled && <span className="muted" style={{ fontSize: 13 }}>Resuelve las comprobaciones en rojo para poder redactar.</span>}
      {error && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
    </div>
  );
}

export function BodyEditor({ id, body, locked }: { id: string; body: string; locked: boolean }) {
  const [s, action] = useActionState(saveContractBodyAction, {});
  const [edit, setEdit] = useState(false);
  if (!edit || locked) return (
    <div className="stack" style={{ gap: 10 }}>
      <article className="contract-doc">{body.split(/\n{2,}/).map((block, i) => {
        const [first, ...rest] = block.trim().split("\n");
        const heading = /^(CONDICIONES PARTICULARES|CLÁUSULA ADICIONAL|[A-ZÁÉÍÓÚÑ]+\.\s+[A-ZÁÉÍÓÚÑ ,]+$)/.test(first.trim()) || /^(REUNIDOS|EXPONEN|INTERVIENEN|CLÁUSULAS|ESTIPULACIONES)$/.test(first.trim());
        return heading ? <div key={i}><h3>{first}</h3>{rest.length > 0 && <p>{rest.join("\n")}</p>}</div> : <p key={i}>{block}</p>;
      })}</article>
      {!locked && <div className="no-print"><button className="btn ghost" type="button" onClick={() => setEdit(true)}>Editar el texto</button></div>}
    </div>
  );
  return (
    <form action={action} className="stack no-print" style={{ gap: 10 }}>
      <input type="hidden" name="id" value={id} />
      <textarea className="input" name="body" rows={28} defaultValue={body} style={{ fontFamily: "var(--f-mono)", fontSize: 13 }} />
      <div style={{ display: "flex", gap: 8 }}><Submit pending="Guardando…">Guardar texto</Submit><button className="btn ghost" type="button" onClick={() => setEdit(false)}>Cancelar</button></div>
      <Msg s={s} />
    </form>
  );
}

export function ValidateForm({ id, items }: { id: string; items: { id: string; text: string }[] }) {
  const [s, action] = useActionState(validateContractAction, {});
  const [n, setN] = useState(0);
  return (
    <form action={action} className="stack no-print" style={{ gap: 8 }}>
      <input type="hidden" name="id" value={id} />
      {items.map((i) => <label key={i.id} className="crm-check"><input type="checkbox" name="check" value={i.id} onChange={(e) => setN((x) => x + (e.target.checked ? 1 : -1))} /> {i.text}</label>)}
      <div><button className="btn acc" type="submit" disabled={n < items.length}>Validar contrato</button></div>
      <Msg s={s} />
    </form>
  );
}

export function PrintButton() {
  return <button className="btn ghost no-print" type="button" onClick={() => window.print()}>Descargar PDF</button>;
}
