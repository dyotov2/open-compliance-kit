# Builds the guide website and serves it as static files.
# Build from the repository root:  docker build -f deploy/site/Dockerfile .
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /site
ENV ASTRO_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && node deploy/site/csp.mjs dist > /csp.conf

# This image listens as an unprivileged user (uid 101).
FROM nginxinc/nginx-unprivileged:1.29-alpine@sha256:0c79d56aee561a1d81c63f00eee5fb5fe29279560cdc55e91425133104c7fbe6
ENV PORT=8080 NGINX_ENVSUBST_FILTER=^PORT$
COPY deploy/site/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /csp.conf /etc/nginx/csp.conf
COPY --from=build /site/dist /usr/share/nginx/html
