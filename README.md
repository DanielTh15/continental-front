# pos-web

Aplicación web del POS de restaurante: Angular 22 (standalone, signals, zoneless) + Tailwind CSS 4. El plan completo está en [`../PLAN.md`](../PLAN.md).

**Estado: Fase 0.** Una sola página, **Estado del sistema**, que comprueba que la web, la API y la base de datos se comunican. En la Fase 1 esa ruta pasa a ser el login.

## Arranque

```bash
npm ci
npm start        # http://localhost:4200  (necesita la API en http://localhost:3000)
```

En desarrollo, todo lo que empieza por `/api` lo reenvía `ng serve` a la API (`proxy.conf.json`): `/api/health` → `http://localhost:3000/health`.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm start` | Servidor de desarrollo con recarga. |
| `npm test` | Pruebas de componentes (Vitest), una corrida. |
| `npm run lint:colors` | Falla si hay un color fijo fuera de `src/styles/tokens.css`. |
| `npm run check` | Lint de colores + pruebas del lint + formato + pruebas + build de producción. |

## Colores: solo tokens

- Los colores literales viven **solo** en [`src/styles/tokens.css`](src/styles/tokens.css) (modo claro y oscuro).
- La paleta por defecto de Tailwind está **apagada** (`--color-*: initial` en `src/styles.css`): `bg-red-600` ni existe. Se usan los tokens semánticos: `bg-primary`, `text-on-primary`, `bg-surface`, `text-muted`, `border-line`, `bg-success-soft`, `border-danger`…
- `npm run lint:colors` revisa `src/` y rechaza hexadecimales, `rgb()`/`hsl()`/`oklch()`, clases de la paleta de Tailwind y colores con nombre en CSS. Una excepción justificada lleva `color-lint-ignore` en la misma línea.
- Los estados se muestran siempre con **icono + texto + color**, nunca solo con color.
- En la Fase 1 la paleta de cada restaurante reemplaza estas variables (presets, claro/oscuro, caché sin parpadeo).

## Estructura

```
src/
  styles.css            Tailwind + mapa de tokens (@theme)
  styles/tokens.css     ÚNICO archivo con colores
  app/
    core/api/           tipos y base de la API
    features/
      system-status/    página de estado (Fase 0)
scripts/
  check-colors.mjs      lint de colores (+ su prueba con node --test)
```
