# pos-web

Aplicación web del POS de restaurante: Angular 22 (standalone, signals, zoneless, Signal Forms) + Tailwind CSS 4 + Angular CDK. El plan completo está en [`../PLAN.md`](../PLAN.md).

**Estado: Fase 2, bloques 1 y 2 (carta, salón y mesero).** Login, cambio de clave, una pantalla de inicio por rol, área del super administrador (restaurantes, administradores, modo soporte) y del administrador (**carta, salón, medios de pago**, usuarios y apariencia) y del mesero (**mesas y carta de consulta**, con copia en el equipo), con modo claro y oscuro. Además, la **carta pública** que ve el cliente (`projects/carta-qr`, demo visual).

## Arranque

```bash
npm ci
npm start            # POS:   http://localhost:4200        (necesita la API en http://localhost:3000)
npm run start:carta  # carta: http://localhost:4201/c/demo  (la misma API)
```

En desarrollo, todo lo que empieza por `/api` lo reenvía `ng serve` a la API (`proxy.conf.json`; la carta usa `projects/carta-qr/proxy.conf.json`), sin cambiar la ruta: `/api/health` → `http://localhost:3000/api/health`. Si cambias el proxy, reinicia el servidor.

## Comandos

| Comando                   | Qué hace                                                                                        |
| ------------------------- | ----------------------------------------------------------------------------------------------- |
| `npm start`               | POS (`pos-web`) en desarrollo, con recarga.                                                     |
| `npm run start:carta`     | Carta pública (`carta-qr`) en el puerto 4201.                                                   |
| `npm run start:carta:red` | Igual, pero visible desde otros equipos de la misma red (para verla en el celular).             |
| `npm run build:carta`     | Build de producción de la carta (meta: ≤ 80 KB de JS inicial comprimido).                       |
| `npm test`                | Pruebas de las dos apps (Vitest + axe-core para accesibilidad), una corrida.                    |
| `npm run lint:colors`     | Falla si hay un color fijo fuera de los archivos de temas (revisa también `projects/`).         |
| `npm run check`           | Lint de colores + pruebas de scripts + formato + pruebas + build de producción de las dos apps. |

## Carta pública (`projects/carta-qr`)

Lo que ve el cliente en su teléfono: portada con foto, categorías, platos con foto, precio y descripción, el detalle con tamaños y adicionales, y su pedido. Es la base visual de la carta QR de la Fase 8; **todavía no envía pedidos** (el botón final avisa "Pronto podrás pedir desde tu mesa").

- Dirección: `/c/<código del restaurante>` (el DEMO es `demo`). Lee `GET /api/public/carta/:codigo`, que no pide sesión y no trae costos ni datos internos.
- App aparte y liviana: sin router, sin `HttpClient` y sin formularios de Angular (~51 KB de JS inicial comprimido; Lighthouse en celular con el build de producción: rendimiento 98, accesibilidad 100).
- Tema propio ("Ají"), aparte de los del POS: [`src/shared/theme/carta-presets.ts`](src/shared/theme/carta-presets.ts) y [`projects/carta-qr/src/tokens.css`](projects/carta-qr/src/tokens.css). Una prueba verifica que ambos coincidan y que cumplan AA en claro y oscuro (el modo lo pone el teléfono del cliente).
- Letra: Bricolage Grotesque (licencia OFL), alojada en la app.
- Fotos: las que sube el administrador (Administración → Carta) o `npm run fotos:importar` en `pos-api`. Sin foto, el plato muestra el color de su categoría con un dibujo (`public/iconos.svg`).
- Nombres: los que vienen en MAYÚSCULAS se muestran con mayúscula inicial, respetando siglas y marcas (BBQ, XL, PET, Hit, Fast Food) y con las tildes que el Excel no traía (`text.ts`).
- El pedido vive solo en ese teléfono (`localStorage`) y se recalcula con la carta vigente: lo que se agotó o ya no existe se quita solo.
- Un solo momento animado: al agregar, la etiqueta del precio salta al pedido. Con "reducir movimiento" no se anima nada.
- En producción, el servidor que la publique debe comprimir (gzip o brotli) el JS, el CSS y la respuesta de la carta.

## Datos del mesero sin esperar a la red

`WaiterData` pinta la copia guardada (`localStorage`, por restaurante) y pide `GET /api/bootstrap/mesero` con `If-None-Match`: si nada cambió, la API responde `304` y no baja nada. Sin red sigue con la copia y lo dice ("Sin conexión · copia guardada"). El código de las pantallas sin red (service worker) llega en la Fase 7.

## Sesión

- El token de acceso vive **solo en memoria**; el refresh viaja en una cookie `httpOnly` que el JavaScript no ve. Al abrir la app se renueva con esa cookie (`AuthStore.restore()`).
- El interceptor pone el token en `/api/...`; ante un `401` renueva **una sola vez** (aunque fallen varias peticiones a la vez) y repite; si no puede, lleva al login.
- Los guards solo evitan pantallas que no le sirven a la persona: **la API revisa el permiso en cada petición**.

## Colores y temas: solo tokens

- Colores literales **solo** en [`src/styles/tokens.css`](src/styles/tokens.css) (tema por defecto), [`src/app/core/theme/presets.ts`](src/app/core/theme/presets.ts) (6 temas en claro y oscuro) y [`category-colors.ts`](src/app/core/theme/category-colors.ts) (los colores que el administrador da a sus categorías: son datos, nunca van detrás de un texto). La paleta de Tailwind está apagada: `bg-red-600` ni existe.
- Los componentes usan tokens semánticos: `bg-primary`, `text-on-primary`, `bg-surface`, `text-muted`, `border-line`, `bg-success-soft`, `border-danger`…
- Una prueba verifica que **todos los temas cumplen contraste WCAG AA** en los pares que usa la interfaz (`core/theme/contrast.spec.ts`).
- El tema del restaurante se aplica como variables CSS en `<html>` y se guarda en el navegador; un script en `index.html` lo pinta **antes** de que cargue Angular (sin parpadeo, también sin red). Cada equipo puede elegir claro u oscuro para sí (botón ☀/☾).
- Los estados se muestran siempre con **icono + texto + color**.

## Estructura

```
src/
  index.html            script del tema sin parpadeo
  styles.css            Tailwind + mapa de tokens (@theme) + diálogos
  styles/tokens.css     colores por defecto
  app/
    core/  api (tipos, errores) · auth (AuthStore, interceptor, guards) · theme (temas, contraste,
           colores de categoría) · format (pesos, usuarios)
    ui/    botón, campo, diálogos (marco, confirmar, motivo, clave temporal), toast, estado vacío,
           encabezado, insignia de estado
    shell/ cabecera, navegación por rol y banda de modo soporte
    features/
      auth/     login, cambiar clave, sin permiso, restaurante desactivado
      super/    restaurantes, nuevo restaurante, nuevo administrador
      admin/    resumen, carta (productos, precios, foto, adicionales, estaciones), salón, medios de pago,
                usuarios, apariencia
      waiter/   mesas y carta del mesero; WaiterData guarda la copia (carta, mesas, tema) en el equipo
                y la revalida con ETag: abre al instante y aguanta sin red
      cash/ kitchen/   pantallas de inicio de caja y cocina (contenido desde las fases 3-4)
      system-status/           estado del sistema (/estado)
  shared/theme/carta-presets.ts   tema de la carta pública
projects/carta-qr/
  src/app/              portada, categorías, tarjetas, detalle, pedido (cart.ts), texto y pesos
  src/tokens.css        colores de la carta · public/iconos.svg: dibujos de respaldo
scripts/
  check-colors.mjs      lint de colores (+ prueba con node --test)
  carta-tokens.test.mjs tokens.css de la carta = tema Ají
  theme-boot.test.mjs   prueba del script del tema de index.html
```
