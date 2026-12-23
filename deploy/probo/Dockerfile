# Probo's own published image plus a start script and a start page. Probo itself is not changed.
# Build from the repository root:  docker build -f deploy/probo/Dockerfile .
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS start
WORKDIR /site
ENV ASTRO_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build:start && node deploy/site/csp.mjs dist-start > /csp.conf

# To update, change the tag and the digest together. Find the digest with:
#   docker buildx imagetools inspect artifact.probo.inc/probo/probo:<tag>
FROM artifact.probo.inc/probo/probo:v0.380.0@sha256:c26b019dbea408ec42a555ddfb660a9af3257cc05aaca574c930e53201e14a2c

# start.sh needs root to use the volume, which Railway mounts as root.
# It then runs Probo as the unprivileged user "probo".
USER root

# psql checks the database and closes Supabase's public data API before Probo starts.
# curl creates the first account. nginx serves the start page in front of Probo.
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl nginx-light postgresql-client \
 && rm -rf /var/lib/apt/lists/*

# Official public root certificate, linked from the Supabase documentation:
# https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt
COPY deploy/probo/supabase-root-2021.crt /etc/ssl/supabase-root-2021.crt
COPY --chmod=755 deploy/probo/start.sh /usr/local/bin/start.sh
COPY deploy/probo/nginx.conf deploy/probo/to-probo.conf /etc/ock/
COPY --from=start /csp.conf /etc/ock/csp.conf
COPY --from=start /site/dist-start /srv/start

ENTRYPOINT ["/usr/local/bin/start.sh"]
