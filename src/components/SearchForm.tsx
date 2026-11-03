"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function SearchForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = Object.fromEntries([...f.entries()].filter(([, v]) => String(v).trim() !== ""));
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "No hemos podido generar el informe.");
      router.push(`/informe/${json.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado.");
      setBusy(false);
    }
  }

  return (
    <form className="search" onSubmit={onSubmit} id="informe">
      <div className="row">
        <input className="input" name="query" required minLength={5} autoComplete="street-address"
          placeholder="Calle y número, Barcelona · o referencia catastral" aria-label="Dirección o referencia catastral" />
        <button className="btn acc" type="submit" disabled={busy}>{busy ? "Consultando fuentes…" : "Conocer este piso"}</button>
      </div>
      <details>
        <summary>Afinar: planta, puerta, precio y metros del anuncio</summary>
        <div className="extra">
          <label className="field">Planta<input className="input" name="floor" placeholder="3" /></label>
          <label className="field">Puerta<input className="input" name="door" placeholder="1" /></label>
          <label className="field">Precio (€)<input className="input" name="price" inputMode="numeric" placeholder="389000" /></label>
          <label className="field">m² del anuncio<input className="input" name="advertisedM2" inputMode="numeric" placeholder="75" /></label>
        </div>
      </details>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
