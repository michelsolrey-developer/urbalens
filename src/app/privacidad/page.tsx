import type { Metadata } from "next";
import Link from "next/link";
import { COMPANY } from "@/lib/legal";

export const metadata: Metadata = { title: "Política de privacidad", description: "Cómo trata Urbalens los datos personales, conforme al RGPD y la LOPDGDD." };

/* Política de privacidad conforme al Reglamento (UE) 2016/679 (RGPD) y la Ley Orgánica 3/2018 (LOPDGDD). */
export default function PrivacyPage() {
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
      <p>Solo usamos cookies técnicas necesarias: la de sesión para mantenerte conectado y una que recuerda los informes que creaste sin cuenta en este navegador para que puedas recuperarlos. No usamos cookies publicitarias ni de terceros para perfilarte.</p>

      <h2>11. Menores</h2>
      <p>El servicio no está dirigido a menores de 14 años.</p>

      <h2>12. Cambios</h2>
      <p>Si cambiamos esta política, publicaremos la nueva versión con su fecha y, si el cambio es relevante, te avisaremos.</p>
    </div>
  );
}
