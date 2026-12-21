/* Genera lista-de-precios-mi-terruno.pdf (una página, tamaño carta) cada vez que Netlify publica.
   Productos, precios y WhatsApp salen de index.html; el envío, de netlify/functions/lib/catalogo.mjs.
   Para cambiar un precio no se toca este archivo. Para verla en tu computadora: npm install && npm run build */
import {readFile, writeFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";
import {PDFDocument, PDFString, rgb} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import {PRODUCTOS as COBRO, ZONAS, ENVIO_SIN_COMBO, ENVIO_GRATIS, LEJANA_GRATIS, LEJANA_REDUCIDA} from "../functions/lib/catalogo.mjs";

const RAIZ = new URL("../../", import.meta.url);
const SALIDA = "lista-de-precios-mi-terruno.pdf";
const leer = ruta => readFile(new URL(ruta, RAIZ));

/* ---------- Datos del sitio ---------- */
const html = String(await leer("index.html"));
const sacar = (regex, que) => { const m = html.match(regex); if(!m) throw new Error(`No encontré ${que} en index.html`); return m[1]; };
const productos = runInNewContext("(" + sacar(/const PRODUCTOS = (\[[\s\S]*?\n\]);/, "PRODUCTOS") + ")");
const fotos = runInNewContext("(" + sacar(/const FOTOS = (\{.*?\});/, "FOTOS") + ")");
const whatsapp = sacar(/const WHATSAPP = "(\d+)"/, "WHATSAPP");

/* La lista no debe anunciar un precio distinto del que se cobra con tarjeta */
for(const id of new Set([...productos.map(p => p.id), ...Object.keys(COBRO)])){
  const enPagina = productos.find(p => p.id === id)?.precio, enCobro = COBRO[id]?.precio;
  if(enPagina !== enCobro) throw new Error(`El precio de "${id}" no coincide: index.html ${enPagina}, catalogo.mjs ${enCobro}`);
}
const combos = productos.filter(p => p.tipo === "combo"), extras = productos.filter(p => p.tipo === "extra");
const pesos = n => "$" + n.toLocaleString("es-MX");
const cargos = [...new Set(Object.values(ZONAS).filter(Boolean))].sort((a, b) => a - b);
const fecha = new Intl.DateTimeFormat("es-MX", {timeZone: "America/Mexico_City", day: "numeric", month: "long", year: "numeric"}).format(new Date());
const telefono = whatsapp.slice(-10).replace(/(\d{2})(\d{4})(\d{4})/, "$1 $2 $3");

/* ---------- Documento ---------- */
const color = hex => rgb(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));
const C = {crema: color("#FEF7E4"), tarjeta: color("#FFFCF4"), tinta: color("#2b1d14"), suave: color("#6b5a4c"), linea: color("#eadcbd"),
  bosque: color("#294828"), olivo: color("#6A7E39"), terracota: color("#C14A2A"), naranja: color("#E6963F"), cafe: color("#713829")};
const ANCHO = 612, ALTO = 792, M = 40, UTIL = ANCHO - 2*M, HUECO = 16;

const pdf = await PDFDocument.create();
pdf.registerFontkit(fontkit);
pdf.setTitle("Lista de precios · Mi Terruño", {showInWindowTitleBar: true});
pdf.setAuthor("Mi Terruño");
pdf.setLanguage("es-MX");
/* Titulos-ExtraBold.ttf es Playfair Display fija en peso 800 (renombrada porque su licencia OFL lo pide) */
const fuente = async f => pdf.embedFont(await leer("netlify/build/fonts/" + f), {subset: true});
const titulo = await fuente("Titulos-ExtraBold.ttf"), texto = await fuente("Montserrat-Medium.ttf"), negrita = await fuente("Montserrat-Bold.ttf");
const pag = pdf.addPage([ANCHO, ALTO]);

/* Coordenadas desde arriba: y crece hacia abajo, como en la página web */
const caja = (x, y, w, h, relleno, borde) => pag.drawRectangle({x, y: ALTO - y - h, width: w, height: h, color: relleno, ...(borde && {borderColor: borde, borderWidth: 1})});
const poner = (s, x, y, size, font, col) => pag.drawText(s, {x, y: ALTO - y, size, font, color: col});
const centrar = (s, cx, y, size, font, col) => poner(s, cx - font.widthOfTextAtSize(s, size)/2, y, size, font, col);
const vineta = (x, y) => pag.drawCircle({x, y: ALTO - y + 3.4, size: 2.6, color: C.olivo});
function renglones(s, ancho, size, font){
  const out = [""];
  for(const palabra of s.split(" ")){
    const junto = (out.at(-1) + " " + palabra).trim();
    if(font.widthOfTextAtSize(junto, size) <= ancho) out[out.length - 1] = junto; else out.push(palabra);
  }
  return out;
}
function parrafo(s, x, y, ancho, size, font, col){
  for(const r of renglones(s, ancho, size, font)){ poner(r, x, y, size, font, col); y += size*1.4; }
  return y;
}
const foto = async (id, x, y, w, h) => pag.drawImage(await pdf.embedJpg(await leer(fotos[id])), {x, y: ALTO - y - h, width: w, height: h});
const circulos = (x, y, r) => [C.bosque, C.olivo, C.terracota, C.naranja].forEach((c, i) =>
  pag.drawCircle({x: x + r + i*r*3, y: ALTO - y, size: r, color: c, borderColor: C.crema, borderWidth: 1}));
function enlace(url, x, y, w, h){
  pag.node.addAnnot(pdf.context.register(pdf.context.obj({Type: "Annot", Subtype: "Link", Rect: [x, ALTO - y - h, x + w, ALTO - y], Border: [0, 0, 0],
    A: {Type: "Action", S: "URI", URI: PDFString.of(url)}})));
}
function etiqueta(s, derecha, y, size){
  const w = negrita.widthOfTextAtSize(s, size) + size*.8;
  caja(derecha - w, y, w, size*1.5, C.terracota);
  poner(s, derecha - w + size*.4, y + size*1.1, size, negrita, C.crema);
}

caja(0, 0, ANCHO, ALTO, C.crema);

/* Encabezado */
caja(0, 0, ANCHO, 96, C.bosque);
pag.drawCircle({x: M + 36, y: ALTO - 48, size: 36, color: C.crema});
pag.drawImage(await pdf.embedPng(await leer("logo.png")), {x: M + 4, y: ALTO - 80, width: 64, height: 64});
poner("MI TERRUÑO", M + 90, 44, 30, titulo, C.crema);
poner("El sabor que extrañas, en tu puerta · CDMX", M + 90, 65, 11.5, texto, C.crema);
circulos(M + 90, 81, 5);

let y = 130;
poner("Lista de precios", M, y, 25, titulo, C.cafe);
const alDia = "Actualizada el " + fecha;
poner(alDia, ANCHO - M - texto.widthOfTextAtSize(alDia, 10), y, 10, texto, C.suave);
y += 16;

/* Combos */
const wCombo = (UTIL - HUECO*(combos.length - 1))/combos.length, hFoto = wCombo/2, hCombo = hFoto + 116;
for(const [i, p] of combos.entries()){
  const x = M + i*(wCombo + HUECO);
  caja(x, y, wCombo, hCombo, C.tarjeta, C.linea);
  await foto(p.id, x, y, wCombo, hFoto);
  poner(p.nombre, x + 14, y + hFoto + 28, 16, titulo, C.cafe);
  etiqueta(pesos(p.precio), x + wCombo - 12, y + hFoto + 10, 17);
  let r = y + hFoto + 54;
  for(const c of p.contenido){
    vineta(x + 17, r);
    r = parrafo(c, x + 26, r, wCombo - 38, 9.5, texto, C.tinta) + 3;
  }
}
y += hCombo + 30;

/* Extras */
poner("Agrega a tu caja", M, y, 17, titulo, C.cafe);
y += 12;
const hExtra = 38;
caja(M, y, UTIL, hExtra*extras.length, C.tarjeta, C.linea);
for(const [i, p] of extras.entries()){
  const arriba = y + i*hExtra;
  if(i) caja(M, arriba, UTIL, .8, C.linea);
  await foto(p.id, M + 5, arriba + 4, 30, 30);
  poner(p.nombre, M + 46, arriba + 23, 12, texto, C.tinta);
  const precio = pesos(p.precio);
  poner(precio, ANCHO - M - 14 - negrita.widthOfTextAtSize(precio, 16), arriba + 25, 16, negrita, C.terracota);
}
y += hExtra*extras.length + 30;

/* Envío */
poner("Envío a domicilio en la Ciudad de México", M, y, 17, titulo, C.cafe);
y += 19;
for(const s of [
  `Combos: envío incluido en la mayor parte de la ciudad; en algunas zonas se suman ${cargos.map(pesos).join(" o ")}.`,
  `Sin combo: ${pesos(ENVIO_SIN_COMBO)}, más el cargo de tu zona si aplica.`,
  `Envío gratis en compras desde ${pesos(ENVIO_GRATIS)}. En las zonas con cargo de ${pesos(cargos.at(-1))}: ${pesos(LEJANA_REDUCIDA)} desde ${pesos(ENVIO_GRATIS)} y gratis desde ${pesos(LEJANA_GRATIS)}.`,
  "Entregamos de martes a viernes."
]){
  vineta(M + 4, y);
  y = parrafo(s, M + 14, y, UTIL - 14, 10, texto, C.tinta) + 2;
}

/* Cómo pedir: siempre al pie */
const yPie = ALTO - 92, wBoton = (UTIL - HUECO)/2;
if(y > yPie) throw new Error("La lista de precios ya no cabe en una página: hay que ajustar el diseño");
for(const [i, [s, url, fondo, letra]] of [
  ["Pide en miterruno.mx", "https://miterruno.mx", C.bosque, C.crema],
  ["WhatsApp " + telefono, "https://wa.me/" + whatsapp, C.naranja, C.tinta]
].entries()){
  const x = M + i*(wBoton + HUECO);
  caja(x, yPie, wBoton, 38, fondo);
  centrar(s, x + wBoton/2, yPie + 24, 14, negrita, letra);
  enlace(url, x, yPie, wBoton, 38);
}
centrar("Precios en pesos mexicanos, impuestos incluidos. Sujetos a cambio y a disponibilidad. Fotos ilustrativas.", ANCHO/2, ALTO - 34, 8.5, texto, C.suave);
circulos(ANCHO/2 - 3.5*5.5, ALTO - 18, 3.5);

await writeFile(new URL(SALIDA, RAIZ), await pdf.save());
console.log(`${SALIDA}: ${productos.length} productos, ${fecha}`);
