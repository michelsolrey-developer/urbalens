"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useLang, useT } from "@/i18n/client";
import { authErrorText, MIN_PASSWORD, passwordProblem } from "@/lib/auth-core";
import { PasswordField } from "@/components/PasswordField";

export function NewPasswordForm({ email, next }: { email: string; next: string }) {
  const t = useT();
  const lang = useLang();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const bad = passwordProblem(pw);
    if (bad) return setErr(bad[lang]);
    if (pw !== pw2) return setErr(t("Las dos contraseñas no coinciden.", "The two passwords don't match."));
    setBusy(true); setErr(null);
    const { error } = await createClient().auth.updateUser({ password: pw });
    if (error) { setBusy(false); return setErr(authErrorText(error.message)[lang]); }
    window.location.assign(next);
  }

  return (
    <div className="login-grid plain">
      <section className="hero login-head">
        <div className="eyebrow">{t("Tu cuenta", "Your account")}</div>
        <h1>{t("Elige una contraseña nueva.", "Choose a new password.")}</h1>
        <p>{t(`Para ${email}. A partir de ahora podrás entrar con ella.`, `For ${email}. From now on you can log in with it.`)}</p>
      </section>
      <div className="login-side">
      <form onSubmit={save} className="card login-card" noValidate>
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <PasswordField id="pw" label={t("Contraseña nueva", "New password")} value={pw} onChange={setPw} autoComplete="new-password" hint={t(`Al menos ${MIN_PASSWORD} caracteres.`, `At least ${MIN_PASSWORD} characters.`)} />
        <PasswordField id="pw2" label={t("Repítela", "Repeat it")} value={pw2} onChange={setPw2} autoComplete="new-password" />
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn acc login-main" type="submit" disabled={busy}>{busy ? t("Guardando…", "Saving…") : t("Guardar y entrar", "Save and continue")}</button>
      </form>
      </div>
    </div>
  );
}
