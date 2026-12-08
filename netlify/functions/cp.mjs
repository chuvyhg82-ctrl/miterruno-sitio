/* /api/cp?cp=09720 → alcaldía, colonias y zona de envío de un código postal de la CDMX.
   Datos: Catálogo Nacional de Códigos Postales de Correos de México (SEPOMEX), corte 12-nov-2026,
   solo Ciudad de México (lib/cp_cdmx.json: {cp: [alcaldía, [colonias]]}). Se consulta un código a la vez. */
import CPS from "./lib/cp_cdmx.json";
import { ZONAS } from "./lib/catalogo.mjs";

const SIMPLES = ["Álvaro Obregón","Azcapotzalco","Benito Juárez","Coyoacán","Cuauhtémoc","Iztacalco","Iztapalapa",
  "La Magdalena Contreras","Miguel Hidalgo","Milpa Alta","Venustiano Carranza","Xochimilco"];
const GAM = "Gustavo A. Madero (excepto Cuautepec)", CUAUTEPEC = "Gustavo A. Madero – Cuautepec";
const CUAJI = "Cuajimalpa (Santa Fe y centro)", ACOPILCO = "Cuajimalpa – San Lorenzo Acopilco y pueblos altos";
const TLAHUAC = "Tláhuac (excepto Mixquic y pueblos del oriente)", MIXQUIC = "Tláhuac – Mixquic y pueblos del oriente";
const TLALPAN = "Tlalpan (excepto Ajusco y pueblos del sur)", AJUSCO = "Tlalpan – Ajusco, Topilejo y pueblos del sur";
const entre = (n, a, b) => n >= a && n <= b;

/* Zona de envío sugerida. Si el código postal queda en la frontera entre dos zonas, se devuelven las dos y el cliente elige. */
function zonaDe(cp, alcaldia){
  const n = Number(cp);
  if(SIMPLES.includes(alcaldia)) return [alcaldia];
  if(alcaldia === "Gustavo A. Madero") return [entre(n, 7100, 7289) ? CUAUTEPEC : GAM];
  if(alcaldia === "Cuajimalpa de Morelos"){
    if(n === 5400 || n === 5410 || entre(n, 5700, 5799)) return [ACOPILCO];
    if(n === 5050) return [CUAJI, ACOPILCO];
    return [CUAJI];
  }
  if(alcaldia === "Tláhuac"){
    if(n >= 13600) return [MIXQUIC];
    if(entre(n, 13500, 13599)) return [TLAHUAC, MIXQUIC];
    return [TLAHUAC];
  }
  if(alcaldia === "Tlalpan"){
    if([14480, 14490, 14500, 14700, 14710, 14720, 14900].includes(n)) return [AJUSCO];
    if(entre(n, 14400, 14409) || entre(n, 14456, 14479) || entre(n, 14730, 14760)) return [TLALPAN, AJUSCO];
    return [TLALPAN];
  }
  return [];
}

export default async (req) => {
  const cp = new URL(req.url).searchParams.get("cp") || "";
  const json = (cuerpo, estado = 200, cache = true) => new Response(JSON.stringify(cuerpo), {status: estado, headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": cache ? "public, max-age=86400" : "no-store",
    "Netlify-CDN-Cache-Control": cache ? "public, max-age=604800" : "no-store"}});
  if(!/^\d{5}$/.test(cp)) return json({error: "Código postal de 5 dígitos."}, 400, false);
  const d = CPS[cp];
  if(!d) return json({cp, cdmx: false});
  const [alcaldia, colonias] = d;
  const zonas = zonaDe(cp, alcaldia).filter(z => z in ZONAS);
  return json({cp, cdmx: true, alcaldia, colonias, zonas});
};

export const config = {path: "/api/cp"};
