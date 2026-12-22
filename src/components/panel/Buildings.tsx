"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLang, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";
import { addUnitsAction, assignBuildingAction, createBuildingAction, findParcelAction, missingUnitsAction, splitRoomsAction, updateBuildingAction } from "@/app/panel/building-actions";
import type { ActionState } from "@/app/panel/actions";
import type { Building, Parcel, ParcelUnit } from "@/lib/agency/buildings";
import { Modal } from "./Modal";
import { Msg } from "./Forms";

/* Cierra el modal y deja el mensaje fuera cuando la acción sale bien. */
function useDone(s: ActionState, onDone: (m?: string) => void) {
  const seen = useRef<ActionState | null>(null);
  useEffect(() => { if (s.ok && seen.current !== s) { seen.current = s; onDone(s.message); } }, [s, onDone]);
}
function Flash({ text }: { text: string | null }) {
  return text ? <p className="ok-msg ed-flash" role="status">{text}</p> : null;
}

/* ------------------------------ Elegir unidades ------------------------------ */

function UnitPicker({ units, picked, setPicked }: { units: ParcelUnit[]; picked: Set<string>; setPicked: (s: Set<string>) => void }) {
  const t = useT();
  const all = picked.size === units.length;
  return (
    <fieldset className="ed-pick">
      <legend>{t("Unidades que gestionas", "Units you manage")} <button type="button" className="as-link t-13" onClick={() => setPicked(all ? new Set() : new Set(units.map((u) => u.ref)))}>{all ? t("Quitar todas", "Clear all") : t("Marcar todas", "Select all")}</button></legend>
      <ul>{units.map((u) => (
        <li key={u.ref}>
          <label>
            <input type="checkbox" name="ref" value={u.ref} checked={picked.has(u.ref)} onChange={(e) => { const n = new Set(picked); if (e.target.checked) n.add(u.ref); else n.delete(u.ref); setPicked(n); }} />
            <span className="ed-u">{u.label}</span><span className="ed-k">{u.typeName}</span><span className="ed-m">{u.m2 ? `${u.m2} m²` : "—"}</span>
          </label>
          <small className={u.assetId ? "have" : undefined}>{u.assetId ? t("Ya en Inmuebles", "Already listed") : (u.use ?? "").replace(/-Estacionamiento$/, "")}</small>
        </li>
      ))}</ul>
    </fieldset>
  );
}
const defaults = (units: ParcelUnit[]) => new Set(units.filter((u) => u.type !== "trastero").map((u) => u.ref));

/* ------------------------------ Nuevo edificio ------------------------------ */

export function NewBuildingButton({ primary = true, clients = [] }: { primary?: boolean; clients?: { id: string; name: string }[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={`btn ${primary ? "acc" : "ghost"}`} onClick={() => setOpen(true)}>{t("Nuevo edificio", "New building")}</button>
    {open && <NewBuilding clients={clients} onClose={() => setOpen(false)} />}
  </>;
}

function NewBuilding({ onClose, clients }: { onClose: () => void; clients: { id: string; name: string }[] }) {
  const t = useT();
  const lang = useLang();
  const [query, setQuery] = useState("");
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [searching, start] = useTransition();
  const [s, action, saving] = useActionState(createBuildingAction, {});
  const search = () => {
    if (query.trim().length < 3) { setErr(t("Escribe la referencia catastral de la finca (14 caracteres) o la dirección con número.", "Type the 14-character cadastral reference or the street address with number.")); return; }
    setErr(null);
    start(async () => {
      const r = await findParcelAction(query);
      if (r.error || !r.parcel) { setParcel(null); setErr(r.error ?? t("No hemos encontrado la finca.", "We couldn't find the parcel.")); return; }
      setParcel(r.parcel); setPicked(defaults(r.parcel.units));
    });
  };
  const n = picked.size;
  const blocked = !!parcel?.buildingId;
  return (
    <Modal open onClose={onClose} size="lg" title={t("Nuevo edificio", "New building")}
      description={t("Pega la referencia catastral de la finca (14 caracteres) o la dirección. Traemos del Catastro todas sus unidades.", "Paste the parcel's cadastral reference (14 characters) or the address. We bring all its units from the Cadastre.")}
      footer={<>
        <button type="button" className="btn ghost" onClick={onClose}>{t("Cancelar", "Cancel")}</button>
        {parcel && !blocked
          ? <button type="submit" form="ed-new-f" className="btn acc" disabled={!n || saving}>{saving ? t("Creando…", "Creating…") : t(`Crear ${n} ${n === 1 ? "unidad" : "unidades"}`, `Create ${n} unit${n === 1 ? "" : "s"}`)}</button>
          : <button type="button" className="btn acc" onClick={search} disabled={searching}>{searching ? t("Buscando…", "Searching…") : t("Buscar en el Catastro", "Search the Cadastre")}</button>}
      </>}>
      <form id="ed-new-f" action={action} className="stack" style={{ gap: 14 }} onSubmit={(e) => { if (!parcel) { e.preventDefault(); search(); } }}>
        <label className="field">{t("Referencia catastral o dirección", "Cadastral reference or address")}
          <span className="ed-q">
            <input className="input" name="query" value={query} autoFocus maxLength={200} autoComplete="off" placeholder={t("0928814DF2802G o Carrer de Verdi 48, Barcelona", "0928814DF2802G or Carrer de Verdi 48, Barcelona")}
              onChange={(e) => { setQuery(e.target.value); if (parcel) setParcel(null); }} onKeyDown={(e) => { if (e.key === "Enter" && !parcel) { e.preventDefault(); search(); } }} />
            {parcel && <button type="button" className="btn ghost" onClick={search} disabled={searching}>{t("Buscar otra vez", "Search again")}</button>}
          </span>
        </label>
        {err && <p className="error" role="alert">{tr(err, lang)}</p>}
        {searching && <p className="muted t-14" role="status">{t("Consultando el Catastro…", "Checking the Cadastre…")}</p>}
        {parcel && <>
          <div className="ed-found"><b>{parcel.address}</b><span>{t("Finca", "Parcel")} {parcel.parcelRef}{parcel.year ? ` · ${t("construida en", "built in")} ${parcel.year}` : ""} · {parcel.units.length} {t(parcel.units.length === 1 ? "unidad en el Catastro" : "unidades en el Catastro", parcel.units.length === 1 ? "unit in the Cadastre" : "units in the Cadastre")}</span></div>
          {blocked
            ? <p className="error" role="alert">{t(`Esta finca ya está en tu cartera como «${parcel.buildingName}». Ábrela y usa «Añadir unidades».`, `This parcel is already in your portfolio as “${parcel.buildingName}”. Open it and use “Add units”.`)} <a href={`/panel/edificios/${parcel.buildingId}`}>{t("Abrir el edificio", "Open the building")}</a></p>
            : <>
              <UnitPicker units={parcel.units} picked={picked} setPicked={setPicked} />
              {clients.length > 0 && <label className="field"><span>{t("Cliente propietario", "Owner client")} <span className="muted t-13">{t("(opcional)", "(optional)")}</span></span>
                <select className="input" name="client_id" defaultValue="">
                  <option value="">{t("Sin cliente por ahora", "No client for now")}</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select></label>}
              <p className="muted t-13" style={{ margin: 0 }}>{t("Las que ya tienes en Inmuebles se unen al edificio, sin duplicarse. Fuente: Sede Electrónica del Catastro.", "Units already in your portfolio join the building without duplicates. Source: Cadastre e-office.")}</p>
            </>}
        </>}
        <Msg s={s} />
      </form>
    </Modal>
  );
}

/* ------------------------------ Añadir unidades ------------------------------ */

export function AddUnitsButton({ buildingId, hasParcel }: { buildingId: string; hasParcel: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  if (!hasParcel) return null;
  return <>
    <button type="button" className="btn acc" onClick={() => setOpen(true)}>{t("Añadir unidades", "Add units")}</button>
    {open && <AddUnits buildingId={buildingId} onClose={(m) => { setOpen(false); if (m) setFlash(m); }} />}
    <Flash text={flash} />
  </>;
}

function AddUnits({ buildingId, onClose }: { buildingId: string; onClose: (m?: string) => void }) {
  const t = useT();
  const lang = useLang();
  const [units, setUnits] = useState<ParcelUnit[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [s, action, saving] = useActionState(addUnitsAction, {});
  useDone(s, onClose);
  useEffect(() => {
    let live = true;
    missingUnitsAction(buildingId).then((r) => { if (!live) return; if (r.error) setErr(r.error); else { setUnits(r.units ?? []); setPicked(defaults(r.units ?? [])); } });
    return () => { live = false; };
  }, [buildingId]);
  const n = picked.size;
  return (
    <Modal open onClose={() => onClose()} size="lg" title={t("Añadir unidades", "Add units")}
      description={t("Unidades de la misma finca que aún no están en el edificio, según el Catastro.", "Units of the same parcel not yet in the building, according to the Cadastre.")}
      footer={<>
        <button type="button" className="btn ghost" onClick={() => onClose()}>{t("Cancelar", "Cancel")}</button>
        {!!units?.length && <button type="submit" form="ed-add-f" className="btn acc" disabled={!n || saving}>{saving ? t("Añadiendo…", "Adding…") : t(`Añadir ${n} ${n === 1 ? "unidad" : "unidades"}`, `Add ${n} unit${n === 1 ? "" : "s"}`)}</button>}
      </>}>
      <form id="ed-add-f" action={action} className="stack" style={{ gap: 14 }}>
        <input type="hidden" name="building_id" value={buildingId} />
        {err ? <p className="error" role="alert">{tr(err, lang)}</p>
          : !units ? <p className="muted t-14" role="status">{t("Consultando el Catastro…", "Checking the Cadastre…")}</p>
          : !units.length ? <p className="muted t-14">{t("Todas las unidades de la finca ya están en el edificio.", "Every unit in the parcel is already in the building.")}</p>
          : <UnitPicker units={units} picked={picked} setPicked={setPicked} />}
        <Msg s={s} />
      </form>
    </Modal>
  );
}

/* ------------------------------ Editar datos ------------------------------ */

export function EditBuildingButton({ b }: { b: Building }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const router = useRouter();
  return <>
    <button type="button" className="btn ghost" onClick={() => setOpen(true)}>{t("Editar datos", "Edit details")}</button>
    {open && <EditBuilding b={b} onClose={(m) => { setOpen(false); if (m) { setFlash(m); router.refresh(); } }} />}
    <Flash text={flash} />
  </>;
}

function EditBuilding({ b, onClose }: { b: Building; onClose: (m?: string) => void }) {
  const t = useT();
  const [s, action, saving] = useActionState(updateBuildingAction, {});
  useDone(s, onClose);
  return (
    <Modal open onClose={() => onClose()} size="lg" title={t("Datos del edificio", "Building details")}
      description={t("Lo que es común a todas las unidades. La ITE nos sirve para avisarte antes de que caduque.", "What all units share. We use the inspection dates to warn you before it expires.")}
      footer={<>
        <button type="button" className="btn ghost" onClick={() => onClose()}>{t("Cancelar", "Cancel")}</button>
        <button type="submit" form="ed-edit-f" className="btn acc" disabled={saving}>{saving ? t("Guardando…", "Saving…") : t("Guardar", "Save")}</button>
      </>}>
      <form id="ed-edit-f" action={action} className="stack" style={{ gap: 16 }}>
        <input type="hidden" name="building_id" value={b.id} />
        <label className="field">{t("Nombre", "Name")}<input className="input" name="name" defaultValue={b.name} required maxLength={200} /></label>
        <fieldset className="ed-fs"><legend>{t("Administrador de fincas", "Property manager")}</legend>
          <div className="form-grid">
            <label className="field">{t("Empresa o persona", "Company or person")}<input className="input" name="admin_name" defaultValue={b.admin_name ?? ""} maxLength={200} /></label>
            <label className="field">{t("Teléfono", "Phone")}<input className="input" name="admin_phone" type="tel" defaultValue={b.admin_phone ?? ""} maxLength={40} inputMode="tel" /></label>
            <label className="field">{t("Correo", "Email")}<input className="input" name="admin_email" type="email" defaultValue={b.admin_email ?? ""} maxLength={200} /></label>
          </div>
        </fieldset>
        <fieldset className="ed-fs"><legend>{t("Inspección técnica (ITE)", "Building inspection")}</legend>
          <div className="form-grid">
            <label className="field">{t("Última inspección", "Last inspection")}<input className="input" name="ite_last" type="date" defaultValue={b.ite_last ?? ""} /></label>
            <label className="field">{t("Resultado", "Result")}
              <select className="input" name="ite_result" defaultValue={b.ite_result ?? ""}>
                <option value="">{t("Sin anotar", "Not recorded")}</option>
                <option value="favorable">{t("Favorable", "Passed")}</option>
                <option value="condicionada">{t("Condicionada", "Conditional")}</option>
                <option value="desfavorable">{t("Desfavorable", "Failed")}</option>
              </select></label>
            <label className="field">{t("Próxima (si la sabes)", "Next one (if known)")}<input className="input" name="ite_next" type="date" defaultValue={b.ite_next ?? ""} /></label>
          </div>
          <p className="muted t-13" style={{ margin: "8px 0 0" }}>{t("Si no pones la próxima, la calculamos: en Cataluña, 10 años después de la última (Decreto 67/2015).", "If you leave the next one empty, we work it out: in Catalonia, 10 years after the last one (Decree 67/2015).")}</p>
        </fieldset>
        <label className="field">{t("Notas", "Notes")}<textarea className="input" name="notes" rows={3} defaultValue={b.notes ?? ""} maxLength={2000} placeholder={t("Portero, llaves, horario de la comunidad…", "Concierge, keys, community hours…")} /></label>
        <Msg s={s} />
      </form>
    </Modal>
  );
}

/* ------------------------------ Habitaciones ------------------------------ */

type Room = { k: number; name: string; m2: string; rent: string };

export function SplitRoomsButton({ assetId, label, m2 }: { assetId: string; label: string; m2: number | null }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const router = useRouter();
  return <>
    <button type="button" className="btn ghost sm" onClick={() => setOpen(true)}>{t("Alquilar por habitaciones", "Rent by the room")}</button>
    {open && <SplitRooms assetId={assetId} label={label} m2={m2} onClose={(m) => { setOpen(false); if (m) { setFlash(m); router.refresh(); } }} />}
    <Flash text={flash} />
  </>;
}

function SplitRooms({ assetId, label, m2, onClose }: { assetId: string; label: string; m2: number | null; onClose: (m?: string) => void }) {
  const t = useT();
  const [rooms, setRooms] = useState<Room[]>([1, 2, 3].map((k) => ({ k, name: `${t("Habitación", "Room")} ${k}`, m2: "", rent: "" })));
  const [s, action, saving] = useActionState(splitRoomsAction, {});
  useDone(s, onClose);
  const sum = rooms.reduce((a, r) => a + (Number(r.rent.replace(",", ".")) || 0), 0);
  const set = (k: number, patch: Partial<Room>) => setRooms((rs) => rs.map((r) => (r.k === k ? { ...r, ...patch } : r)));
  return (
    <Modal open onClose={() => onClose()} title={t("Alquilar por habitaciones", "Rent by the room")}
      description={t(`${label}${m2 ? ` · ${m2} m²` : ""}. Cada habitación tendrá su contrato, sus cobros y sus impagos; el piso queda como la unidad que las agrupa.`, `${label}${m2 ? ` · ${m2} m²` : ""}. Each room gets its own lease, payments and arrears; the flat groups them.`)}
      footer={<>
        <button type="button" className="btn ghost" onClick={() => onClose()}>{t("Cancelar", "Cancel")}</button>
        <button type="submit" form="ed-rooms-f" className="btn acc" disabled={saving || rooms.length < 2}>{saving ? t("Creando…", "Creating…") : t("Crear habitaciones", "Create rooms")}</button>
      </>}>
      <form id="ed-rooms-f" action={action} className="stack" style={{ gap: 12 }}>
        <input type="hidden" name="asset_id" value={assetId} />
        <ul className="ed-rooms">
          {rooms.map((r, i) => (
            <li key={r.k}>
              <input className="input" name="room_name" value={r.name} onChange={(e) => set(r.k, { name: e.target.value })} required maxLength={60} aria-label={t(`Nombre de la habitación ${i + 1}`, `Room ${i + 1} name`)} />
              <span className="ed-in"><input className="input" name="room_m2" value={r.m2} onChange={(e) => set(r.k, { m2: e.target.value })} inputMode="decimal" aria-label={t(`Superficie de la habitación ${i + 1} en m²`, `Room ${i + 1} area in m²`)} />m²</span>
              <span className="ed-in"><input className="input" name="room_rent" value={r.rent} onChange={(e) => set(r.k, { rent: e.target.value })} inputMode="decimal" aria-label={t(`Renta de la habitación ${i + 1} al mes`, `Room ${i + 1} monthly rent`)} />{t("€/mes", "€/mo")}</span>
              {rooms.length > 2 && <button type="button" className="icon-btn ed-x" onClick={() => setRooms((rs) => rs.filter((x) => x.k !== r.k))} aria-label={t(`Quitar la habitación ${i + 1}`, `Remove room ${i + 1}`)}>×</button>}
            </li>
          ))}
        </ul>
        {rooms.length < 12 && <button type="button" className="as-link t-14 ed-more" onClick={() => setRooms((rs) => [...rs, { k: Math.max(...rs.map((x) => x.k)) + 1, name: `${t("Habitación", "Room")} ${rs.length + 1}`, m2: "", rent: "" }])}>{t("+ Añadir otra habitación", "+ Add another room")}</button>}
        <p className="muted t-13" style={{ margin: 0 }}>{t(`${rooms.length} habitaciones. `, `${rooms.length} rooms. `)}{sum ? t(`Suma de rentas: ${sum.toLocaleString("es-ES")} €/mes. `, `Total rent: €${sum.toLocaleString("en-GB")}/mo. `) : ""}{t("Las zonas comunes (cocina, salón, baños) se describen en el anuncio de cada habitación.", "Shared areas (kitchen, living room, bathrooms) go in each room's listing.")}</p>
        <Msg s={s} />
      </form>
    </Modal>
  );
}

/* ------------------------------ Unir a un edificio ------------------------------ */

export function AssignBuilding({ assetId, current, buildings }: { assetId: string; current: string | null; buildings: { id: string; name: string }[] }) {
  const t = useT();
  const [s, action, saving] = useActionState(assignBuildingAction, {});
  const [value, setValue] = useState(current ?? "");
  return (
    <form action={action} className="ed-assign">
      <input type="hidden" name="asset_id" value={assetId} />
      <label className="field">{t("Edificio", "Building")}
        <select className="input" name="building_id" value={value} onChange={(e) => setValue(e.target.value)}>
          <option value="">{t("Ninguno (inmueble suelto)", "None (standalone)")}</option>
          {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>
      <button type="submit" className="btn ghost" disabled={saving || value === (current ?? "")}>{saving ? t("Guardando…", "Saving…") : t("Guardar", "Save")}</button>
      <Msg s={s} />
    </form>
  );
}
