# Probo's own published image plus a start script. Probo itself is not changed.
# To update, change the tag and the digest together. Find the digest with:
#   docker buildx imagetools inspect artifact.probo.inc/probo/probo:<tag>
FROM artifact.probo.inc/probo/probo:v0.380.0@sha256:c26b019dbea408ec42a555ddfb660a9af3257cc05aaca574c930e53201e14a2c

# start.sh needs root to use the volume, which Railway mounts as root.
# It then runs Probo as the unprivileged user "probo".
USER root

# psql checks the database and closes Supabase's public data API before Probo starts.
# curl creates the first account.
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl postgresql-client \
 && rm -rf /var/lib/apt/lists/*

# Official public root certificate, linked from the Supabase documentation:
# https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt
COPY supabase-root-2021.crt /etc/ssl/supabase-root-2021.crt
COPY --chmod=755 start.sh /usr/local/bin/start.sh

ENTRYPOINT ["/usr/local/bin/start.sh"]
