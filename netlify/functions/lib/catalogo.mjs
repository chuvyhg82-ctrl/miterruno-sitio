/* Precios y zonas del lado del servidor. DEBEN coincidir con PRODUCTOS y ZONAS de index.html.
   Si cambias un precio o una zona, cámbialo en los dos lugares. */
export const ENVIO_SIN_COMBO = 99;
/* Envío gratis (8-dic-2026): desde $700 en productos, gratis en zona incluida y extendida, con o sin combo.
   Zona lejana (+$100): $50 desde $700 y gratis desde $1,000. */
export const ENVIO_GRATIS = 700, LEJANA_GRATIS = 1000, LEJANA_REDUCIDA = 50;

export const PRODUCTOS = {
  mt: {nombre: "Combo Mi Terruño", precio: 549, combo: true},
  q:  {nombre: "Combo Quesadillas", precio: 319, combo: true},
  xa: {nombre: "Asadero La Vaquita 200 g", precio: 85, combo: false},
  xt: {nombre: "Docena de tortillas de harina", precio: 65, combo: false},
  xq: {nombre: "Media barra de queso Pampas", precio: 339, combo: false}
};

/* cargo: 0 incluido, 50 extendida, 100 lejana. null = se cotiza (no hay pago inmediato). */
export const ZONAS = {
  "Álvaro Obregón": 50,
  "Azcapotzalco": 50,
  "Benito Juárez": 0,
  "Coyoacán": 0,
  "Cuajimalpa (Santa Fe y centro)": 50,
  "Cuajimalpa – San Lorenzo Acopilco y pueblos altos": 100,
  "Cuauhtémoc": 0,
  "Gustavo A. Madero (excepto Cuautepec)": 0,
  "Gustavo A. Madero – Cuautepec": 100,
  "Iztacalco": 0,
  "Iztapalapa": 0,
  "La Magdalena Contreras": 50,
  "Miguel Hidalgo": 0,
  "Milpa Alta": 50,
  "Tláhuac (excepto Mixquic y pueblos del oriente)": 0,
  "Tláhuac – Mixquic y pueblos del oriente": 50,
  "Tlalpan (excepto Ajusco y pueblos del sur)": 0,
  "Tlalpan – Ajusco, Topilejo y pueblos del sur": 50,
  "Venustiano Carranza": 0,
  "Xochimilco": 50,
  "Estado de México u otra zona": null
};

/* Calcula el cobro. Devuelve {error} si el pedido no se puede cobrar en línea. */
export function cotizar(items, zona){
  if(!(zona in ZONAS)) return {error: "Elige una alcaldía válida."};
  const cargo = ZONAS[zona];
  if(cargo === null) return {error: "Para tu zona primero te cotizamos el envío por WhatsApp."};
  const lineas = [];
  let combos = 0, piezas = 0, sub = 0;
  for(const [id, p] of Object.entries(PRODUCTOS)){
    const n = Number(items?.[id]) || 0;
    if(!Number.isInteger(n) || n < 0 || n > 20) return {error: "Cantidad no válida."};
    if(!n) continue;
    lineas.push({id, titulo: p.nombre, cantidad: n, precio: p.precio});
    sub += n*p.precio; piezas += n; if(p.combo) combos += n;
  }
  if(!piezas) return {error: "Tu pedido está vacío."};
  let envio = (combos ? 0 : ENVIO_SIN_COMBO) + cargo;
  if(envio && sub >= ENVIO_GRATIS) envio = cargo > 50 ? (sub >= LEJANA_GRATIS ? 0 : LEJANA_REDUCIDA) : 0;
  if(envio) lineas.push({id: "envio", titulo: "Envío a domicilio" + (cargo ? " (" + zona + ")" : ""), cantidad: 1, precio: envio});
  return {lineas, sub, envio, total: sub + envio};
}
