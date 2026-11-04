/**
 * Textos de contenido que genera la plataforma (documentos del expediente, alertas, trámites, motivos)
 * en inglés. Se usan a través de tr() de ./dict.
 */

export const DOC_EN: Record<string, string> = {
  "Nota simple": "Land registry extract", "Cédula de habitabilidad": "Habitability certificate", "Certificado energético": "Energy certificate",
  "Inspección técnica (ITE)": "Building inspection (ITE)", "Recibo del IBI": "Property tax (IBI) bill", "Certificado de deudas con la comunidad": "Service charge arrears certificate",
  "Actas de la comunidad": "Residents' association minutes", "Otro documento": "Other document",
};
const docEn = (es: string) => DOC_EN[es] ?? DOC_EN[Object.keys(DOC_EN).find((k) => k.toLowerCase() === es.toLowerCase()) ?? ""] ?? es;

export const WHY_EN: Record<string, string> = {
  "Obligatorio para anunciar y vender (RD 390/2021).": "Required to advertise and sell (RD 390/2021).",
  "En Cataluña se exige para transmitir la vivienda, salvo excepciones.": "In Catalonia it is required to transfer a home, with some exceptions.",
  "Cargas y titularidad antes de comprometer la venta.": "Charges and ownership before committing to the sale.",
  "Valor catastral y cuota para el comprador.": "Cadastral value and annual amount for the buyer.",
  "Lo pide el notario en la firma.": "The notary asks for it at the signing.",
  "Si el edificio está obligado, el vendedor debe entregarla.": "If the building is required to have one, the seller must hand it over.",
  "Obligatorio para anunciar y alquilar (RD 390/2021).": "Required to advertise and let (RD 390/2021).",
  "En Cataluña es necesaria para alquilar como vivienda.": "In Catalonia it is needed to let a property as a home.",
  "Comprueba que quien alquila es el titular.": "Checks that the person letting is the owner.",
  "El edificio aún no está obligado a pasar la ITE.": "The building is not yet required to pass the ITE inspection.",
  "está caducado": "it has expired", "lo necesitamos para el expediente": "we need it for the file",
  "No se pudo generar el informe: revisa la dirección o la referencia catastral.": "The report couldn't be generated: check the address or the cadastral reference.",
};

export const SCOPE_EN: Record<string, string> = {
  "Recibo y datos del IBI": "Property tax (IBI) bill and details", "Duplicado de la cédula de habitabilidad": "Duplicate habitability certificate", "Certificación catastral descriptiva y gráfica": "Descriptive and graphic cadastral certificate",
  "Ajuntament de Barcelona · Institut Municipal d'Hisenda": "Barcelona City Council · Municipal Tax Institute", "Generalitat de Catalunya · Agència de l'Habitatge": "Government of Catalonia · Housing Agency", "Dirección General del Catastro": "Directorate-General for the Cadastre",
  "Trámites del Institut Municipal d'Hisenda": "Municipal Tax Institute procedures", "Agència de l'Habitatge de Catalunya": "Catalan Housing Agency", "Sede Electrónica del Catastro": "Cadastre e-office",
  "Represent@ (registro de apoderamientos de Cataluña)": "Represent@ (Catalan register of powers of attorney)", "REA (Registro Electrónico de Apoderamientos del Estado)": "REA (national electronic register of powers of attorney)", "Autorización firmada": "Signed authorisation",
  "Ajuntament de Barcelona (IBI) y Generalitat (cédula de habitabilidad)": "Barcelona City Council (property tax) and the Generalitat (habitability certificate)", "Catastro (certificación catastral)": "Cadastre (cadastral certificate)", "Alternativa para el IBI si no puedes usar Represent@": "Alternative for the property tax if you can't use Represent@",
  "Entra con idCAT Mòbil, Cl@ve o certificado digital y da de alta un apoderamiento a favor de la agencia para los trámites indicados.": "Log in with idCAT Mòbil, Cl@ve or a digital certificate and register a power of attorney in favour of the agency for the procedures listed.",
  "Entra con Cl@ve o certificado digital y da de alta un apoderamiento apud acta a favor de la agencia para los trámites del Catastro.": "Log in with Cl@ve or a digital certificate and register an apud acta power of attorney in favour of the agency for Cadastre procedures.",
  "Descarga el formulario de autorización de representación del Institut Municipal d'Hisenda, fírmalo y súbelo aquí.": "Download the Municipal Tax Institute's authorisation of representation form, sign it and upload it here.",
};

const lc = (s: string) => s.replace(/^./, (c) => c.toLowerCase());

export const CONTENT_EXACT: Record<string, string> = { ...DOC_EN, ...WHY_EN, ...SCOPE_EN };

export const CONTENT_PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Falta (.+?)\. (.+)$/, (m) => `Missing: ${lc(docEn(m[1]))}. ${WHY_EN[m[2]] ?? m[2]}`],
  [/^(.+) caducado el (\S+)\.$/, (m) => `${docEn(m[1])} expired on ${m[2]}.`],
  [/^(.+) caduca el (\S+) \(en (\d+) días\)\.$/, (m) => `${docEn(m[1])} expires on ${m[2]} (in ${m[3]} days).`],
  [/^(.+) de hace más de (\d+) días: pide uno actualizado antes de la firma\.$/, (m) => `${docEn(m[1])} is more than ${m[2]} days old: ask for an up-to-date one before the signing.`],
  [/^Deposita la fianza del alquiler en el Incasòl antes del (\S+)\.$/, (m) => `Lodge the rental deposit with Incasòl before ${m[1]}.`],
  [/^El (\S+) toca actualizar la renta del alquiler \(en (\d+) días\)\.$/, (m) => `The rent is due for its annual update on ${m[1]} (in ${m[2]} days).`],
  [/^El contrato de alquiler vence el (\S+): si el arrendador no quiere prorrogar debe avisar con 4 meses de antelación\.$/, (m) => `The rental contract ends on ${m[1]}: if the landlord doesn't want to renew, they must give 4 months' notice.`],
  [/^La escritura debe firmarse como máximo el (\S+) \(en (\d+) días\)\.$/, (m) => `The deed must be signed by ${m[1]} at the latest (in ${m[2]} days).`],
  [/^Ha vencido el plazo de la escritura \((\S+)\)\. Revisa el contrato de arras\.$/, (m) => `The deadline for the deed (${m[1]}) has passed. Review the deposit contract.`],
  [/^Consta en el registro del ICAEN: letra (\w), inscrito el (\S+)\.$/, (m) => `On the ICAEN register: rating ${m[1]}, registered on ${m[2]}.`],
  [/^Consta un informe registrado \(código (.+)\): pídelo al administrador\.$/, (m) => `A registered report exists (code ${m[1]}): ask the property manager for it.`],
  [/^(.+): presentado hace más de 15 días sin respuesta\. Revisa el estado en la sede\.$/, (m) => `${SCOPE_EN[m[1]] ?? m[1]}: submitted more than 15 days ago with no reply. Check its status on the e-office.`],
  [/^El poder de representación caducó el (\S+)\.$/, (m) => `The power of attorney expired on ${m[1]}.`],
  [/^El poder de representación caduca el (\S+)\.$/, (m) => `The power of attorney expires on ${m[1]}.`],
  [/^(Nota simple|Cédula de habitabilidad|Certificado energético|Inspección técnica \(ITE\)|Recibo del IBI|Certificado de deudas con la comunidad|Actas de la comunidad|Otro documento): (.+)$/, (m) => `${docEn(m[1])}: ${m[2]}`],
];
