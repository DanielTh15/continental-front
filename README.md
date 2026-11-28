# pos-web

Aplicación web del POS de restaurante: Angular 22 (standalone, signals, zoneless, Signal Forms) + Tailwind CSS 4 + Angular CDK. El plan completo está en [`../PLAN.md`](../PLAN.md).

**Estado: Fase 2, bloques 1 y 2 (carta, salón y mesero).** Login, cambio de clave, una pantalla de inicio por rol, área del super administrador (restaurantes, administradores, modo soporte) y del administrador (**carta, salón, medios de pago**, usuarios y apariencia) y del mesero (**mesas y carta de consulta**, con copia en el equipo), con modo claro y oscuro.

## Arranque

```bash
npm ci
npm start        # http://localhost:4200  (necesita la API en http://localhost:3000)
```

En desarrollo, todo lo que empieza por `/api` lo reenvía `ng serve` a la API (`proxy.conf.json`), sin cambiar la ruta: `/api/health` → `http://localhost:3000/api/health`. Si cambias `proxy.conf.json`, reinicia `npm start`.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm start` | Servidor de desarrollo con recarga. |
| `npm test` | Pruebas de componentes (Vitest + axe-core para accesibilidad), una corrida. |
| `npm run lint:colors` | Falla si hay un color fijo fuera de `tokens.css` y `presets.ts`. |
| `npm run check` | Lint de colores + pruebas de scripts + formato + pruebas + build de producción. |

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
scripts/
  check-colors.mjs      lint de colores (+ prueba con node --test)
  theme-boot.test.mjs   prueba del script del tema de index.html
```
