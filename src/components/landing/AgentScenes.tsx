"use client";
import Image from "next/image";
import { useT } from "@/i18n/client";

/**
 * Tres escenas de los agentes: foto con barrido de movimiento y, encima, una tarjeta con un momento
 * real del producto (trabajando, respondiendo, pidiendo aprobación). Se animan al entrar en pantalla
 * (data-reveal) y, con movimiento reducido, se ven directamente en su estado final.
 */
export function AgentScenes() {
  const t = useT();
  return (
    <div className="sc-wrap">
      <section className="sc">
        <div className="sc-txt" data-reveal>
          <h3>{t("Los agentes preparan cada expediente", "The agents prepare every file")}</h3>
          <p>{t("Leen los documentos que te pasa el propietario, los cruzan con el Catastro y el Registro y te avisan de lo que falta o caduca.", "They read the documents the owner gives you, cross-check them with the Cadastre and the Land Registry and tell you what's missing or expiring.")}</p>
        </div>
        <div className="sc-art" data-reveal>
          <Image src="/landing/escena-1.jpg" alt="" fill sizes="(max-width: 860px) 100vw, 60vw" />
          <div className="sc-stage">
            <div className="sc-card sc-work">
              <div className="sc-row"><span className="sc-av" aria-hidden="true">U</span><b className="sc-shimmer">{t("Agente trabajando…", "Agent working…")}</b><span className="sc-ref">Verdi 34 · 3º 1ª</span></div>
              <div>{t("Comprobando la nota simple con el Catastro", "Checking the land registry extract against the Cadastre")}</div>
              <ul className="sc-steps">
                <li className="ok"><b aria-hidden="true">✓</b>{t("Certificado energético: válido hasta 2034", "Energy certificate: valid until 2034")}</li>
                <li className="ok"><b aria-hidden="true">✓</b>{t("Cédula de habitabilidad: vigente", "Habitability certificate: in force")}</li>
                <li className="now"><b aria-hidden="true" />{t("Nota simple: titular y cargas", "Land registry extract: owner and charges")}</li>
                <li className="todo"><b aria-hidden="true" />{t("Recibo del IBI", "Property tax receipt")}</li>
              </ul>
              <div className="sc-prog"><span className="sc-bar"><i /></span>{t("3 de 4 documentos", "3 of 4 documents")}</div>
            </div>
          </div>
        </div>
      </section>

      <section className="sc">
        <div className="sc-txt" data-reveal>
          <h3>{t("Y responden a tu equipo", "And they answer your team")}</h3>
          <p>{t("Pregunta qué caduca esta semana o por qué un piso no se puede publicar. Cada respuesta dice de dónde sale el dato.", "Ask what expires this week or why a flat can't be listed. Every answer says where the data comes from.")}</p>
        </div>
        <div className="sc-art" data-reveal>
          <Image src="/landing/escena-2.jpg" alt="" fill sizes="(max-width: 860px) 100vw, 60vw" />
          <div className="sc-stage">
            <div className="sc-stack">
              <span className="sc-q">{t("¿Qué caduca esta semana?", "What expires this week?")}</span>
              <span className="sc-typing" aria-hidden="true"><i /><i /><i /></span>
              <div className="sc-card sc-answer">
                <div className="sc-row sc-top"><span className="sc-av" aria-hidden="true">U</span><span>{t("6 documentos en 4 inmuebles. 2 bloquean una firma: la nota simple de Verdi 34 y el certificado energético de Bonavista 15.", "6 documents across 4 properties. 2 block a signing: the registry extract for Verdi 34 and the energy certificate for Bonavista 15.")}</span></div>
                <div className="sc-foot">{t("De 42 inmuebles · notas simples y certificados", "From 42 properties · registry extracts and certificates")}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="sc">
        <div className="sc-txt" data-reveal>
          <h3>{t("Tú decides lo importante", "You decide what matters")}</h3>
          <p>{t("Lo que publica o firma tu agencia pasa siempre por una persona, con los datos comprobados y el borrador ya preparado.", "Whatever your agency publishes or signs always goes through a person, with the data checked and the draft ready.")}</p>
        </div>
        <div className="sc-art" data-reveal>
          <Image src="/landing/escena-3.jpg" alt="" fill sizes="(max-width: 860px) 100vw, 60vw" />
          <div className="sc-stage">
            <div className="sc-card sc-approve">
              <div className="sc-row"><span className="sc-dot" aria-hidden="true" /><b>{t("Revisión necesaria", "Review needed")}</b><span className="sc-ref">{t("Anuncio", "Listing")}</span></div>
              <div>{t("El anuncio de Carrer de Verdi 34 está listo, pero la superficie anunciada no coincide con el Catastro.", "The listing for Carrer de Verdi 34 is ready, but the advertised floor area doesn't match the Cadastre.")}</div>
              <dl className="sc-kv"><dt>{t("Anunciado", "Advertised")}</dt><dd className="bad">82 m²</dd><dt>{t("Catastro", "Cadastre")}</dt><dd>{t("75 m² construidos", "75 m² built")}</dd></dl>
              <div className="sc-actions" aria-hidden="true"><span className="sc-btn">{t("Revisar", "Review")}</span><span className="sc-btn dark">{t("Aprobar", "Approve")}</span></div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
