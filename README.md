> **Plan del proyecto:** el plan completo, el estado de las fases y las reglas de trabajo están en `PLAN.md` del repositorio **pos-api**. Léelo antes de hacer cambios.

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

Lo que ve el cliente en su teléfono, con el diseño aprobado "Carta clara": encabezado con logo y buscador, plato destacado, chips de categorías, cuadrícula de platos con foto, precio y "+", el detalle (tamaños, adicionales y nota para la cocina) y su pedido, con "Mostrar al mesero" (el pedido en letra grande). Es la base visual de la carta QR de la Fase 8; **todavía no envía pedidos** (el pedido avisa "Pronto podrás pedir desde tu mesa").

- Dirección: `/c/<código del restaurante>` (el DEMO es `demo`). Lee `GET /api/public/carta/:codigo`, que no pide sesión y no trae costos ni datos internos.
- App aparte y liviana: sin router, sin `HttpClient` y sin formularios de Angular (~54 KB de JS inicial comprimido; Lighthouse en celular: rendimiento 95, accesibilidad 100, CLS 0).
- Distribución: teléfono en una columna; tableta con el pedido debajo de la carta; desde 1200 px, tres columnas (categorías, platos y pedido).
- **Solo tokens**: el diseño es uno y las variantes cambian únicamente los valores. [`src/shared/theme/carta-presets.ts`](src/shared/theme/carta-presets.ts) define 4 fondos (clara, gris, vainilla, oscura) y 4 colores de botones y precios (tomate, naranja, verde, azul); [`projects/carta-qr/src/tokens.css`](projects/carta-qr/src/tokens.css) lleva el de por defecto (clara + tomate). Las pruebas verifican que coincidan y que las 16 combinaciones cumplan AA. Un **color propio** (#rrggbb) se usa tal cual en los fondos claros y aclarado (mismo tono, AA) en el oscuro.
- **La apariencia la elige el administrador** en Administración → Apariencia → «Carta del cliente» (vista previa en vivo, color propio con corrección automática). La carta la lee de la API (`theme`) y la guarda en el teléfono: el script de `index.html` la pinta **antes** de que cargue Angular en las visitas siguientes (sin destello) y ya empieza a pedir la carta.
- Solo en desarrollo: `/c/demo?fondo=oscura&color=verde` prueba una variante sin guardarla. En el build de producción esos parámetros no hacen nada.
- **Destacados**: los que marca el administrador en Administración → Carta («Destacar en la carta», hasta 5, con orden) rotan en la tarjeta grande (mismo tamaño): cada 5 s con un fundido, pausa con el mouse encima, el foco dentro, al tocarlo o con «Pausar»; puntos, flechas en escritorio y deslizar con el dedo. Con uno solo no es carrusel; sin ninguno, la carta elige uno con foto y descripción.
- Letra: Plus Jakarta Sans (licencia OFL), alojada en la app.
- Fotos: las que sube el administrador (Administración → Carta) o `npm run fotos:importar` en `pos-api`. Sin foto, un recuadro con un ícono de cámara.
- El "+" agrega directo si el plato no tiene nada que elegir (un tamaño, sin adicionales obligatorios); si no, abre el detalle.
- Nombres: los que vienen en MAYÚSCULAS se muestran con mayúscula inicial, respetando siglas y marcas (BBQ, XL, PET, Hit, Fast Food) y con las tildes que el Excel no traía (`text.ts`).
- El pedido vive solo en ese teléfono (`localStorage`) y se recalcula con la carta vigente: lo que se agotó o ya no existe se quita solo.
- Movimiento (solo CSS y JS mínimo, sin librerías): esqueleto con brillo mientras carga (mismas medidas: nada salta), tarjetas que aparecen al desplazarse (opacidad y 12 px, en cascada por fila, solo la primera vez), con mouse los botones se oscurecen y suben 1 px y las tarjetas marcan el borde y acercan la foto; en el celular el botón se hunde al tocarlo. Las pantallas entran con un desplazamiento corto y la barra del pedido late al agregar. Con "reducir movimiento" todo es instantáneo y el carrusel no avanza solo.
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
  src/app/              encabezado y buscador, destacado, tarjetas, detalle, pedido (cart.ts), vista del mesero, tema
  src/tokens.css        colores de la carta (variante por defecto)
scripts/
  check-colors.mjs      lint de colores (+ prueba con node --test)
  carta-tokens.test.mjs tokens.css de la carta = Carta clara + Rojo tomate
  theme-boot.test.mjs   prueba del script del tema de index.html
```
