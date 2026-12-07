/* Recibe las notificaciones (webhooks) de Mercado Pago para las órdenes de Checkout Pro.
   No confía en el contenido del aviso: consulta la orden directamente a Mercado Pago con el
   Access Token y solo si está pagada ("processed" / "accredited") marca el pedido como pagado
   y manda el correo "Nuevo pedido Mi Terruño (PAGADO con tarjeta)" por el formulario de Netlify.
   Configurar en Mercado Pago: Tus integraciones → la app → Webhooks → evento "Order (Mercado Pago)"
   → URL https://miterruno.mx/api/aviso-pago (en pruebas, la URL de la rama de pruebas). */
import { getStore } from "@netlify/blobs";

const DIAS = ["dom","lun","mar","mié","jue","vie","sáb"];
const pesos = n => "$" + Math.round(n).toLocaleString("es-MX");

export default async (req, context) => {
  if(req.method !== "POST") return new Response("ok");
  const token = process.env.MP_ACCESS_TOKEN;
  const url = new URL(req.url);
  let body = {};
  try { body = await req.json(); } catch {}
  const id = body?.data?.id || url.searchParams.get("data.id");
  const tipo = body?.type || url.searchParams.get("type");
  if(!id || (tipo && tipo !== "order")) return new Response("ignorado");

  /* Consultar la orden real en Mercado Pago */
  let orden;
  try {
    const r = await fetch("https://api.mercadopago.com/v1/orders/" + encodeURIComponent(id), {headers: {"Authorization": "Bearer " + token}});
    if(!r.ok){ console.error("No se pudo leer la orden", id, r.status); return new Response("reintentar", {status: 500}); }
    orden = await r.json();
  } catch (e) { console.error(e); return new Response("reintentar", {status: 500}); }

  const pagada = orden.status === "processed" && orden.status_detail === "accredited";
  const ref = orden.external_reference;
  const store = getStore({name: "pedidos", consistency: "strong"});
  const pedido = ref ? await store.get(ref, {type: "json"}) : null;
  if(!pedido){ console.warn("Orden sin pedido guardado", id, ref); return new Response("sin pedido"); }

  pedido.estado_mp = orden.status + "/" + orden.status_detail;
  if(!pagada || pedido.estado === "pagado"){ await store.setJSON(ref, pedido); return new Response("ok"); }

  /* Monto cobrado: debe coincidir con el total calculado por el servidor */
  const cobrado = Number(orden.total_paid_amount ?? orden.total_amount);
  const coincide = Math.abs(cobrado - pedido.total) < 0.5;

  const prueba = context?.deploy?.context && context.deploy.context !== "production";
  const d = pedido.datos;
  const dia = d.dia ? new Date(d.dia + "T12:00:00") : null;
  const diaTxt = dia && !isNaN(dia) ? DIAS[dia.getDay()] + " " + String(dia.getDate()).padStart(2,"0") + "/" + String(dia.getMonth()+1).padStart(2,"0") : "";
  const subject = (prueba ? "[PRUEBA] " : "") + "Nuevo pedido Mi Terruño (PAGADO con tarjeta) – " + d.nombre + " – " + pesos(pedido.total) + (diaTxt ? " – " + diaTxt : "");
  const detalle = [
    "PAGADO con tarjeta (Mercado Pago). Pedido " + ref + ", orden " + orden.id + ".",
    "Cobrado: " + pesos(cobrado) + (coincide ? "" : " ⚠ NO coincide con el total calculado " + pesos(pedido.total) + ": revisar."),
    d.promos ? "Acepta promociones: sí" : "Acepta promociones: no",
    "",
    pedido.mensaje || ""
  ].join("\n");

  const form = new URLSearchParams({
    "form-name": "pedido", "bot-field": "", subject,
    nombre: d.nombre, email: "", telefono: d.tel, entrega: diaTxt || d.dia, total: pesos(pedido.total) + " PAGADO", pedido: detalle
  });
  const sitio = process.env.URL || url.origin;
  try {
    const r = await fetch(sitio + "/", {method: "POST", headers: {"Content-Type": "application/x-www-form-urlencoded"}, body: form.toString()});
    if(!r.ok) throw new Error("formulario " + r.status);
  } catch (e) {
    console.error("No se pudo mandar el aviso; Mercado Pago reintentará", e);
    await store.setJSON(ref, pedido);
    return new Response("reintentar", {status: 500});
  }

  pedido.estado = "pagado";
  pedido.pagado = new Date().toISOString();
  await store.setJSON(ref, pedido);
  return new Response("ok");
};

export const config = { path: "/api/aviso-pago" };
