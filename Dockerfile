# Web de Continental para producción: app del personal (pos-web) + carta pública (carta-qr) servidas
# por Caddy, que además pasa /api a la API. Ver despliegue/Caddyfile.
FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx ng build pos-web --output-path /tmp/web \
 && npx ng build carta-qr --output-path /tmp/carta \
 && mkdir -p /srv/web \
 && cp -r /tmp/web/browser/. /srv/web/ \
 && cp /tmp/carta/browser/index.html /srv/web/carta.html \
 && rm /tmp/carta/browser/index.html \
 && cp -rn /tmp/carta/browser/. /srv/web/

FROM caddy:2-alpine
COPY despliegue/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /srv/web /srv/web
ENV SITE_ADDRESS=:8080 API_URL=api:3000
EXPOSE 8080
