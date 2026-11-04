import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { COMPANY } from "@/lib/legal";
import { getLang } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return (await getLang()) === "en"
    ? { title: "Privacy policy", description: "How Urbalens processes personal data, under the GDPR and the Spanish LOPDGDD." }
    : { title: "Política de privacidad", description: "Cómo trata Urbalens los datos personales, conforme al RGPD y la LOPDGDD." };
}

/* Política de privacidad conforme al Reglamento (UE) 2016/679 (RGPD) y la Ley Orgánica 3/2018 (LOPDGDD). */
export default async function PrivacyPage() {
  if ((await getLang()) === "en") return <PrivacyEn />;
  return (
    <div className="wrap legal">
      <div className="eyebrow">Versión {COMPANY.policyVersion} · última actualización {COMPANY.policyDate}</div>
      <h1>Política de privacidad</h1>
      <p className="lead">Explicamos qué datos personales tratamos, para qué, con qué base legal, durante cuánto tiempo y cómo puedes ejercer tus derechos. Aplicamos el Reglamento (UE) 2016/679 (RGPD) y la Ley Orgánica 3/2018 de Protección de Datos Personales y garantía de los derechos digitales (LOPDGDD).</p>

      <h2>1. Responsable del tratamiento</h2>
      <ul>
        <li><b>Titular:</b> {COMPANY.name}</li>
        <li><b>NIF:</b> {COMPANY.nif}</li>
        <li><b>Domicilio:</b> {COMPANY.address}</li>
        <li><b>Contacto de privacidad:</b> {COMPANY.privacyEmail}</li>
      </ul>
      <p>Para los datos que las inmobiliarias introducen en la plataforma sobre sus clientes (propietarios, compradores, inquilinos, avalistas), <b>la responsable es la inmobiliaria</b> y Urbalens actúa como <b>encargado del tratamiento</b> según el <Link href="/encargo-tratamiento">contrato de encargo</Link>.</p>

      <h2>2. Qué datos tratamos</h2>
      <h3>Particulares</h3>
      <ul>
        <li>Email de la cuenta y datos de acceso (sesión).</li>
        <li>Las direcciones o referencias catastrales que consultas y los informes que generas.</li>
        <li>Las preguntas que haces al asistente de IA sobre tus informes y sus respuestas.</li>
        <li>El texto de los documentos que pegas en el lector (actas, ITE, nota simple…). De ellos solo guardamos los datos del inmueble que extraemos y un fragmento; <b>no guardamos nombres, DNI ni datos de contacto</b> de las personas que aparecen.</li>
      </ul>
      <h3>Inmobiliarias (plan de agencias)</h3>
      <ul>
        <li>Datos de la agencia y de las personas de su equipo: nombre de la agencia, email, rol, marca y datos de contacto.</li>
        <li>Como encargado, los datos que la agencia introduce de sus clientes: nombre, email, teléfono, documento de identidad, domicilio, papel en la operación, notas, oportunidades, actividad y los contratos que se preparan, y los <b>archivos originales</b> que sube (documentos, fotos, planos y vídeos), guardados en un almacén privado.</li>
      </ul>
      <p>No tratamos categorías especiales de datos (salud, ideología, etc.). Pedimos que no se introduzcan en notas ni documentos.</p>

      <h2>3. Finalidades y base legal</h2>
      <table className="legal-table">
        <thead><tr><th>Finalidad</th><th>Base legal (art. 6 RGPD)</th></tr></thead>
        <tbody>
          <tr><td>Crear tu cuenta y prestarte el servicio (informes, asistente, plataforma de agencias)</td><td>Ejecución de un contrato (6.1.b)</td></tr>
          <tr><td>Facturación y obligaciones contables y fiscales</td><td>Obligación legal (6.1.c)</td></tr>
          <tr><td>Seguridad, prevención del fraude y mejora técnica del servicio</td><td>Interés legítimo (6.1.f)</td></tr>
          <tr><td>Enviarte comunicaciones comerciales</td><td>Consentimiento (6.1.a), que puedes retirar en cualquier momento</td></tr>
          <tr><td>Datos de clientes de las agencias</td><td>La base legal la determina la agencia responsable (precontractual, contrato, consentimiento o interés legítimo) y queda anotada en cada contacto</td></tr>
        </tbody>
      </table>

      <h2>4. Inteligencia artificial y decisiones automatizadas</h2>
      <p>Los agentes de IA de Urbalens preparan informes, anuncios, mensajes y borradores de contratos a partir de datos oficiales y de lo que aporta la agencia. <b>No toman decisiones con efectos jurídicos sobre las personas</b> (art. 22 RGPD): todo documento lo revisa, valida y aprueba una persona de la agencia, y queda registrado quién y cuándo. Urbalens no presta asesoramiento jurídico.</p>

      <h2>5. Conservación</h2>
      <ul>
        <li>Datos de la cuenta: mientras esté activa y, después, el tiempo necesario para atender responsabilidades legales (en general, hasta 6 años para la documentación mercantil y contable).</li>
        <li>Informes y conversaciones con el asistente: mientras tengas la cuenta o hasta que los borres.</li>
        <li>Datos de clientes de agencias y archivos originales: no se borran de forma automática mientras la agencia tenga cuenta; la agencia, como responsable, decide su conservación. Al terminar el servicio se le entregan y después se suprimen. Los que forman parte de contratos validados se conservan bloqueados mientras puedan exigirse responsabilidades (art. 32 LOPDGDD).</li>
      </ul>

      <h2>6. Destinatarios y encargados</h2>
      <p>No vendemos datos ni los cedemos a terceros, salvo obligación legal. Usamos proveedores que tratan datos por cuenta nuestra con contrato de encargo:</p>
      <ul>
        {COMPANY.processors.map((p) => <li key={p.name}><b>{p.name}</b>: {p.purpose}.</li>)}
      </ul>
      <p>Las consultas a fuentes públicas (Catastro, Ajuntament, Generalitat y otras) se hacen con la dirección o la referencia catastral, sin datos personales.</p>

      <h2>7. Transferencias internacionales</h2>
      <p>Algunos proveedores pueden tratar datos fuera del Espacio Económico Europeo. En ese caso se amparan en el Marco de Privacidad de Datos UE-EE. UU. o en las cláusulas contractuales tipo aprobadas por la Comisión Europea, con medidas adicionales cuando son necesarias.</p>

      <h2>8. Tus derechos</h2>
      <p>Puedes ejercer los derechos de <b>acceso, rectificación, supresión, oposición, limitación del tratamiento y portabilidad</b>, y retirar el consentimiento, escribiendo a {COMPANY.privacyEmail} e indicando qué derecho ejerces. Si eres cliente de una inmobiliaria que usa Urbalens, dirígete a esa inmobiliaria; la plataforma le permite exportar y suprimir tus datos. Si no estás de acuerdo con la respuesta, puedes reclamar ante la Agencia Española de Protección de Datos (<a href="https://www.aepd.es" target="_blank" rel="noreferrer">www.aepd.es</a>).</p>

      <h2>9. Seguridad</h2>
      <p>Cifrado en tránsito (HTTPS) y en reposo en la base de datos, control de acceso por agencia y por usuario, registro de las validaciones de documentos y contratos, y acceso del personal limitado a lo imprescindible.</p>

      <h2>10. Cookies</h2>
      <p>Solo usamos cookies técnicas necesarias: la de sesión para mantenerte conectado, una que recuerda el idioma elegido y otra que recuerda los informes que creaste sin cuenta en este navegador para que puedas recuperarlos. No usamos cookies publicitarias ni de terceros para perfilarte.</p>

      <h2>11. Menores</h2>
      <p>El servicio no está dirigido a menores de 14 años.</p>

      <h2>12. Cambios</h2>
      <p>Si cambiamos esta política, publicaremos la nueva versión con su fecha y, si el cambio es relevante, te avisaremos.</p>
    </div>
  );
}

/** Traducción informativa: en caso de discrepancia prevalece la versión en español. */
function PrivacyEn() {
  return (
    <div className="wrap legal">
      <div className="eyebrow">Version {COMPANY.policyVersion} · last updated {COMPANY.policyDateEn}</div>
      <h1>Privacy policy</h1>
      <p className="card legal-note">This English version is an informative translation. In case of any discrepancy, the <a href="/privacidad" hrefLang="es">Spanish version</a> prevails.</p>
      <p className="lead">We explain what personal data we process, why, on what legal basis, for how long and how you can exercise your rights. We apply Regulation (EU) 2016/679 (GDPR) and Spanish Organic Law 3/2018 on Personal Data Protection and the guarantee of digital rights (LOPDGDD).</p>

      <h2>1. Controller</h2>
      <ul>
        <li><b>Owner:</b> {COMPANY.name}</li>
        <li><b>Tax ID (NIF):</b> {COMPANY.nif}</li>
        <li><b>Address:</b> {COMPANY.address}</li>
        <li><b>Privacy contact:</b> {COMPANY.privacyEmail}</li>
      </ul>
      <p>For the data that agencies enter on the platform about their clients (owners, buyers, tenants, guarantors), <b>the agency is the controller</b> and Urbalens acts as <b>processor</b> under the <Link href="/encargo-tratamiento">data processing agreement</Link>.</p>

      <h2>2. What data we process</h2>
      <h3>Individuals</h3>
      <ul>
        <li>Account email and access data (session).</li>
        <li>The addresses or cadastral references you look up and the reports you generate.</li>
        <li>The questions you ask the AI assistant about your reports and its answers.</li>
        <li>The text of documents you paste into the reader (minutes, building inspections, registry extracts…). From them we only keep the property data we extract and an excerpt; <b>we do not keep the names, ID numbers or contact details</b> of the people who appear in them.</li>
      </ul>
      <h3>Agencies (agency plan)</h3>
      <ul>
        <li>Data on the agency and its team: agency name, email, role, branding and contact details.</li>
        <li>As processor, the data the agency enters about its clients: name, email, phone, ID document, address, role in the transaction, notes, opportunities, activity and the contracts prepared, and the <b>original files</b> it uploads (documents, photos, floor plans and videos), stored in private storage.</li>
      </ul>
      <p>We do not process special categories of data (health, beliefs, etc.). Please do not enter them in notes or documents.</p>

      <h2>3. Purposes and legal basis</h2>
      <table className="legal-table">
        <thead><tr><th>Purpose</th><th>Legal basis (art. 6 GDPR)</th></tr></thead>
        <tbody>
          <tr><td>Creating your account and providing the service (reports, assistant, agency platform)</td><td>Performance of a contract (6.1.b)</td></tr>
          <tr><td>Invoicing and accounting and tax obligations</td><td>Legal obligation (6.1.c)</td></tr>
          <tr><td>Security, fraud prevention and technical improvement of the service</td><td>Legitimate interest (6.1.f)</td></tr>
          <tr><td>Sending you commercial communications</td><td>Consent (6.1.a), which you can withdraw at any time</td></tr>
          <tr><td>Agencies&apos; client data</td><td>The legal basis is determined by the controlling agency (pre-contractual steps, contract, consent or legitimate interest) and is recorded on each contact</td></tr>
        </tbody>
      </table>

      <h2>4. Artificial intelligence and automated decisions</h2>
      <p>Urbalens&apos;s AI agents prepare reports, listings, messages and draft contracts from official data and what the agency provides. <b>They do not take decisions with legal effects on people</b> (art. 22 GDPR): every document is reviewed, approved and signed off by a person at the agency, and who did it and when is recorded. Urbalens does not provide legal advice.</p>

      <h2>5. Retention</h2>
      <ul>
        <li>Account data: while the account is active and, afterwards, for as long as needed to meet legal liabilities (generally up to 6 years for commercial and accounting records).</li>
        <li>Reports and assistant conversations: while you have the account or until you delete them.</li>
        <li>Agencies&apos; client data and original files: they are not deleted automatically while the agency has an account; the agency, as controller, decides how long to keep them. When the service ends they are handed over and then deleted. Those that form part of approved contracts are kept blocked while liabilities may be claimed (art. 32 LOPDGDD).</li>
      </ul>

      <h2>6. Recipients and processors</h2>
      <p>We do not sell data or pass it on to third parties, except where required by law. We use providers that process data on our behalf under a processing agreement:</p>
      <ul>
        {COMPANY.processors.map((p) => <li key={p.name}><b>{"nameEn" in p ? p.nameEn : p.name}</b>: {p.en}.</li>)}
      </ul>
      <p>Queries to public sources (Cadastre, City Council, Generalitat and others) are made with the address or cadastral reference, without personal data.</p>

      <h2>7. International transfers</h2>
      <p>Some providers may process data outside the European Economic Area. In that case they rely on the EU-US Data Privacy Framework or on the standard contractual clauses approved by the European Commission, with additional measures where needed.</p>

      <h2>8. Your rights</h2>
      <p>You can exercise your rights of <b>access, rectification, erasure, objection, restriction of processing and portability</b>, and withdraw consent, by writing to {COMPANY.privacyEmail} and stating which right you are exercising. If you are a client of an agency that uses Urbalens, contact that agency; the platform lets it export and delete your data. If you disagree with the reply, you can lodge a complaint with the Spanish Data Protection Agency (<a href="https://www.aepd.es" target="_blank" rel="noreferrer">www.aepd.es</a>).</p>

      <h2>9. Security</h2>
      <p>Encryption in transit (HTTPS) and at rest in the database, access control by agency and by user, logging of document and contract approvals, and staff access limited to what is strictly necessary.</p>

      <h2>10. Cookies</h2>
      <p>We only use strictly necessary technical cookies: the session cookie to keep you logged in, one that remembers your chosen language and one that remembers the reports you created without an account in this browser so you can get them back. We do not use advertising or third-party cookies to profile you.</p>

      <h2>11. Children</h2>
      <p>The service is not aimed at children under 14.</p>

      <h2>12. Changes</h2>
      <p>If we change this policy we will publish the new version with its date and, if the change is significant, we will let you know.</p>
    </div>
  );
}
