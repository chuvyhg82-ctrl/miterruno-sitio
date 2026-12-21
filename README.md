# miterruno-sitio

Página de pedidos de Mi Terruño (miterruno.mx): queso menonita, asadero y tortillas de harina de Cuauhtémoc, Chihuahua, con entrega en CDMX.

- `index.html`: la página completa (precios, combos, formulario y preguntas frecuentes).
- `lista-de-precios-mi-terruno.pdf`: se genera sola en cada publicación con `netlify/build/lista-precios.mjs`, a partir de los precios de `index.html` y `netlify/functions/lib/catalogo.mjs`. Si los precios de esos dos archivos no coinciden, la publicación se detiene y el sitio se queda como estaba.
- `logo.png` y las fotos `.jpg`: imágenes de la página.

Los pedidos se envían por WhatsApp. El hosting publica automáticamente cada cambio que se sube a la rama `main`.
