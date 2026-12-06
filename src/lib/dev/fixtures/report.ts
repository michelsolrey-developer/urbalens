/* Informe de prueba para revisar el informe en local: datos públicos de un informe real, ajustados. */
const ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const edificio = [
  { id: "huts", ask: "Pregunta a la comunidad cuántos pisos turísticos hay y si los estatutos los limitan.", level: "amber", title: "Pisos turísticos en el edificio", detail: "Hay 2 viviendas con licencia de uso turístico en el edificio.", source: "Open Data BCN · Registre de Turisme de Catalunya" },
  { id: "ite", ask: "Pide el certificado de aptitud y el último informe ITE: el vendedor está obligado a entregarlos.", level: "amber", title: "Inspección técnica (ITE)", detail: "Edificio de 1900: la ITE es obligatoria desde 2012 y se renueva cada 10 años. Próxima fecha estimada: 2032.", source: "Decret 67/2015 · año de Catastro" },
  { id: "uso", level: "green", title: "Uso catastral", detail: "El Catastro lo registra como vivienda (Residencial).", source: "Catastro" },
  { id: "superficie", level: "green", title: "Superficie en Catastro", detail: "82 m² construidos. El anuncio dice 90 m²: un 10 % más.", source: "Catastro" },
  { id: "inspire", level: "green", title: "El edificio en Catastro", detail: "4 plantas sobre rasante, 702 m² construidos en total, uso principal Residencial.", source: "Catastro INSPIRE · edificios" },
  { id: "calificacion", level: "green", title: "Calificación urbanística", detail: "Clave 12: Nucli antic / Sustitució edificació antiga.", source: "AMB · refós del planejament metropolità" },
  { id: "cee", ask: "El certificado es obligatorio para vender o alquilar: pide la etiqueta y el número de registro.", level: "unknown", title: "Certificado energético", detail: "No hay certificado registrado para este piso. En el edificio hay 3 (1 D, 2 E).", source: "ICAEN · Dades Obertes de Catalunya" },
];
const riesgos = [
  { id: "inundacion", ask: "Pregunta si ha habido entradas de agua en garaje o bajos.", level: "unknown", title: "Zona inundable", detail: "La cartografía estatal (SNCZI) no tiene datos en este punto: lo cartografía la Agència Catalana de l'Aigua.", source: "SNCZI · MITECO / IGN" },
  { id: "geologico", level: "green", title: "Riesgos geológicos", detail: "Sin peligrosidad geológica observada (desprendimientos, deslizamientos, hundimientos).", source: "ICGC · Mapa de prevenció de riscos geològics" },
  { id: "sismo", level: "green", title: "Peligrosidad sísmica", detail: "Barcelona: aceleración sísmica básica 0,04 g (baja).", source: "Norma NCSE-02" },
];
const entorno = [
  { id: "aire", level: "amber", title: "Calidad del aire", detail: "Estación Barcelona (Poblenou) (a 0.7 km). Media de 27 días: NO₂ 21 µg/m³, PM10 22 µg/m³. Guía OMS anual: 10 y 15; límite UE: 40.", source: "Generalitat · XVPCA" },
  { id: "seguridad", level: "green", title: "Seguridad del distrito", detail: "20.975 hechos penales conocidos en 2025 en Sant Martí (-8 % respecto a 2024). Dato de distrito, no de calle.", source: "Mossos d'Esquadra · Dades Obertes" },
];
export const REPORT = {
  id: "36bf5551-aa7e-49f4-9465-95526a04aab4", kind: "compra", user_id: "u1", unlocked_at: ago(1), created_at: ago(1), translations: null,
  input: { kind: "compra", query: "Carrer del Taulat 57", price: 389000, advertisedM2: 90 },
  summary: { red: 0, amber: 3, green: 7, unknown: 2, issues: [] },
  properties: { ref_catastral: "3534424DF3833D0005IA", address: "CL TAULAT 57 Pl:02 Pt:01 08005 BARCELONA (BARCELONA)", year_built: 1900, built_m2: "82", use: "Residencial", floor: "02", door: "01", lat: 41.3978714826056 },
  sections: {
    zona: { barri: "el Poblenou", district: "Sant Martí", region: "cataluna", municipality: "Barcelona" },
    edificio, riesgos, entorno,
    mercado: [
      { label: "Valor tasado medio de la zona (tasaciones para hipoteca) · Barcelona", value: "4.602 €/m²", source: "MIVAU · valor tasado de la vivienda", note: "Media de todo el municipio, segundo trimestre de 2026, 5.519 tasaciones; +7% interanual. Es lo que valoran los tasadores para conceder hipotecas, no el precio de venta.", eurM2: 4601.8 },
      { note: "Periodo 2023.", label: "Renta disponible de los hogares · el Poblenou", value: "27.093 €/persona·año", source: "Open Data BCN" },
      { note: "ZMRT 1.", label: "Zona de mercado residencial tensionado", value: "Sí", source: "Generalitat · àrees de política d'habitatge" },
    ],
    cerca: [
      { kind: "escuela", name: "Institut Poblenou", label: "Escuela", distanceM: 52 },
      { kind: "farmacia", name: "Farmàcia Villar Merchan", label: "Farmacia", distanceM: 116 },
      { kind: "bicing", name: "C/ del Doctor Trueta, 222", label: "Bicing", distanceM: 160 },
      { kind: "mercado", name: "Mercat Poblenou - Unió", label: "Mercado", distanceM: 387 },
    ],
    futuro: [
      { url: null, date: "2025-06-16", scope: "punto", title: "Reurbanització del carrer del Taulat entre la rambla del Poblenou i el carrer de la Llacuna", detail: "Urbanització · Finalitzada", source: "Ajuntament de Barcelona · obres", distanceM: 32 },
      { url: null, date: "2026-04-22", scope: "punto", title: "Urbanització del carrer de Badajoz", detail: "Urbanització · En execució · hasta 2027-08-27", source: "Ajuntament de Barcelona · obres", distanceM: 469 },
    ],
    energia: { eurPerKwh: 0.2326, note: "Precio de la electricidad: PVPC medio de la última semana." },
    fuentes: [{ ok: true, source: "Catastro INSPIRE" }, { ok: true, source: "ICAEN" }, { ok: true, source: "Registre de Turisme de Catalunya" }, { ok: true, source: "ICGC" }],
    consultas: [{ url: "https://www.registradores.org/", note: "Titular, cargas e hipotecas. Unos 10 €.", label: "Nota simple del Registro de la Propiedad" }],
  },
  photo_review: {
    at: ago(0.1), count: 6,
    summary: "Piso reformado hace pocos años en salón y cocina; el baño y las ventanas son antiguos.",
    findings: [
      { photo: 4, room: "baño", level: "amber", title: "Mancha oscura junto a la ducha", detail: "En la esquina del techo hay una mancha que puede ser humedad por condensación. Mírala en la visita y pregunta si hay extractor." },
      { photo: 2, room: "salón", level: "amber", title: "Gran angular", detail: "La foto está hecha con un objetivo muy abierto: el salón parece más grande de lo que es. Con 82 m² en Catastro, cuenta con unos 20 m²." },
      { photo: 5, room: "dormitorio", level: "amber", title: "Ventanas de madera antiguas", detail: "Carpintería de madera de una sola hoja: pierde calor y aísla poco del ruido. Pregunta si la comunidad permite cambiarlas." },
      { photo: 1, room: "cocina", level: "green", title: "Cocina reformada", detail: "Muebles, encimera y electrodomésticos recientes." },
      { photo: 3, room: "salón", level: "green", title: "Buena luz natural", detail: "Dos balcones a la calle con luz directa." },
    ],
  },
};
