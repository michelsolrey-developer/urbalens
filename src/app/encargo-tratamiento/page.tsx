import type { Metadata } from "next";
import Link from "next/link";
import { COMPANY } from "@/lib/legal";

export const metadata: Metadata = { title: "Encargo de tratamiento", description: "Contrato de encargo de tratamiento (art. 28 RGPD) entre la inmobiliaria y Urbalens." };

/* Condiciones de encargo de tratamiento (art. 28 RGPD) que acepta la agencia al darse de alta. */
export default function DpaPage() {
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
