"use client";
import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

function LoginForm() {
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const next = params.get("next") ?? "/";
    // Volver al mismo sitio desde el que se pidió el enlace (vercel.app, preview o dominio propio).
    const site = window.location.origin;
    const { error } = await createClient().auth.signInWithOtp({ email, options: { emailRedirectTo: `${site}/auth/callback?next=${encodeURIComponent(next)}` } });
    if (error) { setState("error"); setMsg(error.message); } else setState("sent");
  }

  return (
    <form onSubmit={send} className="card" style={{ padding: 22, display: "grid", gap: 12, maxWidth: 440 }}>
      <label className="field" htmlFor="email">Tu email<input id="email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
      <button className="btn acc" type="submit" disabled={state === "sending"}>{state === "sending" ? "Enviando…" : "Enviarme el enlace"}</button>
      {state === "sent" && <p style={{ margin: 0 }}>Te hemos enviado un enlace a {email}. Ábrelo en este dispositivo.</p>}
      {state === "error" && <p className="error" role="alert">No se ha podido enviar: {msg}</p>}
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="wrap">
      <section className="hero" style={{ paddingBlock: "44px 22px" }}>
        <div className="eyebrow">Sin contraseña</div>
        <h1 style={{ fontSize: "clamp(36px,5.5vw,56px)" }}>Entra con tu email.</h1>
        <p>Te enviamos un enlace para entrar. Así guardas tus informes y usas el lector de actas.</p>
      </section>
      <Suspense><LoginForm /></Suspense>
    </div>
  );
}
