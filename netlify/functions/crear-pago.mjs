/* Crea el cobro con tarjeta en Mercado Pago (Checkout Pro vía API de Orders).
   La página manda el pedido; aquí se vuelve a calcular el total con los precios del servidor,
   se guarda el pedido como "pendiente de pago" y se regresa la liga de pago de Mercado Pago.
   Variable de entorno requerida en Netlify: MP_ACCESS_TOKEN (secreta). */
import { getStore } from "@netlify/blobs";
import { cotizar } from "./lib/catalogo.mjs";

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {status, headers: {"Content-Type": "application/json"}});
const texto = (s, max) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);

export default async (req) => {
  if(req.method !== "POST") return json({error: "Método no permitido."}, 405);
  const token = process.env.MP_ACCESS_TOKEN;
  if(!token) return json({error: "El pago en línea no está configurado."}, 500);

  let body;
  try { body = await req.json(); } catch { return json({error: "Solicitud no válida."}, 400); }

  const c = cotizar(body.items, body.zona);
  if(c.error) return json({error: c.error}, 400);

  const d = body.datos || {};
  const datos = {
    nombre: texto(d.nombre, 80), tel: texto(d.tel, 20), calle: texto(d.calle, 120), int: texto(d.int, 40),
    col: texto(d.col, 80), cp: texto(d.cp, 5), alc: texto(body.zona, 80), ref: texto(d.ref, 300),
    recibe: texto(d.recibe, 80), telrecibe: texto(d.telrecibe, 20), dia: texto(d.dia, 40), hora: texto(d.hora, 60),
    promos: !!d.promos
  };
  if(datos.nombre.length < 2 || datos.tel.replace(/\D/g, "").length !== 10 || !datos.calle || !datos.col || !/^\d{5}$/.test(datos.cp))
    return json({error: "Faltan datos de entrega."}, 400);

  /* Referencia corta del pedido: MT-AAAAMMDD-XXXX */
  const hoy = new Date().toLocaleDateString("en-CA", {timeZone: "America/Mexico_City"}).replace(/-/g, "");
  const ref = "MT-" + hoy + "-" + crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
  const origen = new URL(req.url).origin;   // regresa al mismo sitio desde el que se pagó (producción o pruebas)
  const vuelta = estado => `${origen}/?pago=${estado}&ref=${ref}`;

  const orden = {
    type: "online",
    processing_mode: "manual",
    total_amount: c.total.toFixed(2),
    external_reference: ref,
    expiration_time: "P1D",
    description: "Pedido Mi Terruño " + ref,
    items: c.lineas.map(l => ({external_code: l.id, title: l.titulo, quantity: l.cantidad, unit_price: l.precio.toFixed(2)})),
    config: {online: {success_url: vuelta("ok"), failure_url: vuelta("error"), pending_url: vuelta("pendiente"), auto_return: "approved"}}
  };

  let r, mp;
  try {
    r = await fetch("https://api.mercadopago.com/v1/orders", {
      method: "POST",
      headers: {"Authorization": "Bearer " + token, "Content-Type": "application/json", "X-Idempotency-Key": ref},
      body: JSON.stringify(orden)
    });
    mp = await r.json().catch(() => ({}));
  } catch (e) {
    console.error("Mercado Pago no respondió", e);
    return json({error: "Mercado Pago no respondió. Intenta de nuevo."}, 502);
  }
  if(!r.ok || !mp.checkout_url){
    console.error("Error al crear la orden", r.status, JSON.stringify(mp).slice(0, 800));
    return json({error: "No pudimos abrir el pago. Intenta de nuevo o elige transferencia."}, 502);
  }

  await getStore({name: "pedidos", consistency: "strong"}).setJSON(ref, {
    ref, orden_mp: mp.id, creado: new Date().toISOString(), estado: "pendiente",
    datos, lineas: c.lineas, envio: c.envio, total: c.total, mensaje: String(body.mensaje ?? "").replace(/\r/g, "").slice(0, 3000)
  });

  return json({url: mp.checkout_url, ref});
};

export const config = { path: "/api/crear-pago" };
