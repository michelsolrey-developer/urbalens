import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { COMPANY } from "@/lib/legal";
import { getLang } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return (await getLang()) === "en"
    ? { title: "Data processing agreement", description: "Data processing agreement (art. 28 GDPR) between the agency and Urbalens." }
    : { title: "Encargo de tratamiento", description: "Contrato de encargo de tratamiento (art. 28 RGPD) entre la inmobiliaria y Urbalens." };
}

/* Condiciones de encargo de tratamiento (art. 28 RGPD) que acepta la agencia al darse de alta. */
export default async function DpaPage() {
  if ((await getLang()) === "en") return <DpaEn />;
  return (
    <div className="wrap legal">
      <div className="eyebrow">Plan de agencias · versión {COMPANY.policyVersion} · {COMPANY.policyDate}</div>
      <h1>Contrato de encargo de tratamiento</h1>
      <p className="lead">Estas condiciones regulan el tratamiento de datos personales que Urbalens hace por cuenta de cada inmobiliaria, conforme al artículo 28 del RGPD y al artículo 33 de la LOPDGDD. Forman parte de las condiciones del servicio y se aceptan al dar de alta la agencia.</p>

      <h2>1. Partes</h2>
      <p><b>Responsable:</b> la inmobiliaria que se da de alta en Urbalens. <b>Encargado:</b> {COMPANY.name}, NIF {COMPANY.nif}, con domicilio en {COMPANY.address}.</p>

      <h2>2. Objeto, naturaleza y finalidad</h2>
      <p>El encargado trata los datos para prestar la plataforma: guardar contactos y su relación con los inmuebles, gestionar oportunidades y actividad, preparar con agentes de IA anuncios, mensajes y borradores de contratos de alquiler y arras, y conservar los documentos y su trazabilidad, y llevar el control de las autorizaciones de representación ante organismos públicos que el propietario otorga a la agencia y de los trámites que la agencia hace con su propio certificado digital (Urbalens no guarda certificados digitales). No los usa para fines propios.</p>

      <h2>3. Tipos de datos e interesados</h2>
      <ul>
        <li><b>Interesados:</b> propietarios, compradores, inquilinos, avalistas y otros contactos de la inmobiliaria.</li>
        <li><b>Datos:</b> identificativos (nombre, documento de identidad), de contacto (email, teléfono, domicilio), datos de la operación (inmueble, importes, fechas, condiciones), notas y actividad, y los archivos originales que sube la agencia (documentos, fotos, planos y vídeos), que pueden contener esos datos. No se tratan categorías especiales de datos.</li>
      </ul>

      <h2>4. Duración</h2>
      <p>Mientras la agencia tenga una cuenta activa. Al terminar, el encargado devolverá los datos a la agencia (exportación) o los suprimirá, salvo los que deban conservarse bloqueados por obligación legal.</p>

      <h2>5. Obligaciones del encargado</h2>
      <ol>
        <li>Tratar los datos solo siguiendo las instrucciones documentadas de la agencia, que son las que da al usar la plataforma.</li>
        <li>Garantizar que las personas autorizadas a tratarlos se han comprometido a la confidencialidad.</li>
        <li>Aplicar medidas de seguridad adecuadas (art. 32 RGPD): cifrado en tránsito y en reposo, control de acceso por agencia y usuario, registro de validaciones y copias de seguridad.</li>
        <li>No recurrir a otro encargado sin autorización. La agencia autoriza a los subencargados que figuran abajo; se le informará de cualquier cambio para que pueda oponerse.</li>
        <li>Ayudar a la agencia a atender los derechos de los interesados: la plataforma permite exportar todos los datos de un contacto y suprimirlo.</li>
        <li>Notificar a la agencia, sin dilación indebida, cualquier violación de seguridad de los datos personales, con la información necesaria para que pueda comunicarla a la autoridad en un plazo de 72 horas.</li>
        <li>Ayudar a la agencia en las evaluaciones de impacto y consultas previas cuando procedan.</li>
        <li>Poner a disposición de la agencia la información necesaria para demostrar el cumplimiento y permitir auditorías razonables.</li>
      </ol>

      <h2>6. Obligaciones de la agencia</h2>
      <ul>
        <li>Disponer de una base legal para cada contacto (queda anotada en su ficha) e informar a los interesados.</li>
        <li>Introducir solo los datos necesarios y no incluir categorías especiales en notas o documentos.</li>
        <li>Revisar, validar y aprobar los documentos que preparan los agentes de IA antes de usarlos o enviarlos.</li>
      </ul>

      <h2>7. Subencargados autorizados</h2>
      <ul>{COMPANY.processors.map((p) => <li key={p.name}><b>{p.name}</b>: {p.purpose}.</li>)}</ul>
      <p>Las transferencias fuera del Espacio Económico Europeo se amparan en el Marco de Privacidad de Datos UE-EE. UU. o en cláusulas contractuales tipo.</p>

      <p className="muted">Más información en la <Link href="/privacidad">política de privacidad</Link>. Dudas: {COMPANY.privacyEmail}.</p>
    </div>
  );
}

/** Traducción informativa: en caso de discrepancia prevalece la versión en español. */
function DpaEn() {
  return (
    <div className="wrap legal">
      <div className="eyebrow">Agency plan · version {COMPANY.policyVersion} · {COMPANY.policyDateEn}</div>
      <h1>Data processing agreement</h1>
      <p className="card legal-note">This English version is an informative translation. In case of any discrepancy, the <a href="/encargo-tratamiento" hrefLang="es">Spanish version</a> prevails.</p>
      <p className="lead">These terms govern the processing of personal data that Urbalens carries out on behalf of each agency, under article 28 of the GDPR and article 33 of the LOPDGDD. They form part of the terms of service and are accepted when the agency is registered.</p>

      <h2>1. Parties</h2>
      <p><b>Controller:</b> the agency that registers on Urbalens. <b>Processor:</b> {COMPANY.name}, tax ID {COMPANY.nif}, with registered address at {COMPANY.address}.</p>

      <h2>2. Subject matter, nature and purpose</h2>
      <p>The processor processes the data to provide the platform: storing contacts and their link to properties, managing opportunities and activity, preparing listings, messages and draft rental and deposit contracts with AI agents, keeping documents and their audit trail, and keeping track of the authorisations of representation before public bodies that the owner grants to the agency and of the procedures the agency carries out with its own digital certificate (Urbalens does not store digital certificates). It does not use the data for its own purposes.</p>

      <h2>3. Types of data and data subjects</h2>
      <ul>
        <li><b>Data subjects:</b> owners, buyers, tenants, guarantors and other contacts of the agency.</li>
        <li><b>Data:</b> identification data (name, ID document), contact data (email, phone, address), transaction data (property, amounts, dates, conditions), notes and activity, and the original files the agency uploads (documents, photos, floor plans and videos), which may contain such data. No special categories of data are processed.</li>
      </ul>

      <h2>4. Duration</h2>
      <p>For as long as the agency has an active account. At the end, the processor will return the data to the agency (export) or delete it, except for data that must be kept blocked by law.</p>

      <h2>5. Processor&apos;s obligations</h2>
      <ol>
        <li>Process the data only on the agency&apos;s documented instructions, which are those it gives when using the platform.</li>
        <li>Ensure that the people authorised to process them have committed to confidentiality.</li>
        <li>Apply appropriate security measures (art. 32 GDPR): encryption in transit and at rest, access control by agency and user, logging of approvals and backups.</li>
        <li>Not engage another processor without authorisation. The agency authorises the sub-processors listed below; it will be informed of any change so it can object.</li>
        <li>Help the agency respond to data subjects&apos; requests: the platform lets it export all of a contact&apos;s data and delete it.</li>
        <li>Notify the agency without undue delay of any personal data breach, with the information it needs to report it to the authority within 72 hours.</li>
        <li>Assist the agency with impact assessments and prior consultations where applicable.</li>
        <li>Make available to the agency the information needed to demonstrate compliance and allow reasonable audits.</li>
      </ol>

      <h2>6. Agency&apos;s obligations</h2>
      <ul>
        <li>Have a legal basis for each contact (recorded on their record) and inform the data subjects.</li>
        <li>Enter only the data needed and not include special categories in notes or documents.</li>
        <li>Review, approve and sign off the documents prepared by the AI agents before using or sending them.</li>
      </ul>

      <h2>7. Authorised sub-processors</h2>
      <ul>{COMPANY.processors.map((p) => <li key={p.name}><b>{"nameEn" in p ? p.nameEn : p.name}</b>: {p.en}.</li>)}</ul>
      <p>Transfers outside the European Economic Area rely on the EU-US Data Privacy Framework or on standard contractual clauses.</p>

      <p className="muted">More information in the <Link href="/privacidad">privacy policy</Link>. Questions: {COMPANY.privacyEmail}.</p>
    </div>
  );
}
