#!/bin/bash
# Turns one DATABASE_URL into Probo's settings, checks them, then starts Probo.
# It never prints a password, a key or the connection string.
set -euo pipefail

SUPABASE_CA=/etc/ssl/supabase-root-2021.crt
KEY=/data/oauth2-signing-key.pem
MIN_POSTGRES=${MIN_POSTGRES:-18}   # the oldest version this Probo release can use

stop() { echo "SETUP PROBLEM: $*" >&2; exit 1; }
decode() { printf '%s' "$1" | perl -0pe 's/%([0-9A-Fa-f]{2})/chr hex $1/ge'; }

# --- 1. Database address -----------------------------------------------------
url=$(printf '%s' "${DATABASE_URL:-}" | tr -d '[:space:]"')
[ -n "$url" ] || stop "DATABASE_URL is empty. In the Railway template it is filled in from the Postgres service."
[[ $url =~ ^postgres(ql)?://[^:]+:.+@[^@]+$ ]] || stop "DATABASE_URL is not a full connection string. It must look like postgresql://user:password@host:5432/postgres."
[[ $url != *"[YOUR-PASSWORD]"* ]] || stop "DATABASE_URL still contains [YOUR-PASSWORD]. Replace it, including the brackets, with your database password."

# Split at the last @, so a password that itself contains @ or / still works.
login=${url#*://}; login=${login%@*}
place=${url##*@}; place=${place%%\?*}
hostport=${place%%/*}; host=${hostport%%:*}; port=5432; db=postgres
[[ $hostport != *:* ]] || port=${hostport##*:}
[[ $place != */?* ]] || db=${place#*/}
[[ $host =~ ^[A-Za-z0-9._-]+$ && $port =~ ^[0-9]+$ ]] || stop "The host or port in DATABASE_URL is not valid. Copy the connection string again."
[ "$port" != 6543 ] || stop "DATABASE_URL uses port 6543, the Transaction pooler, which does not work with Probo. Use the Session pooler string, which has port 5432."

export PROBOD_PG_ADDR="$host:$port"
PROBOD_PG_USERNAME=$(decode "${login%%:*}"); PROBOD_PG_PASSWORD=$(decode "${login#*:}"); PROBOD_PG_DATABASE=$(decode "$db")
export PROBOD_PG_USERNAME PROBOD_PG_PASSWORD PROBOD_PG_DATABASE
# A few connections are enough for a small company. Small Supabase projects allow about 15.
export PROBOD_PG_POOL_SIZE="${PROBOD_PG_POOL_SIZE:-8}" PROBOD_PG_MIN_POOL_SIZE="${PROBOD_PG_MIN_POOL_SIZE:-1}"

# --- 2. Encryption to the database -------------------------------------------
# Without a valid CA certificate Probo silently connects with no encryption.
[ -z "${PROBOD_PG_CA_BUNDLE_PATH:-}" ] || PROBOD_PG_CA_BUNDLE=$(cat "$PROBOD_PG_CA_BUNDLE_PATH") || stop "The file in PROBOD_PG_CA_BUNDLE_PATH cannot be read."
unset PROBOD_PG_CA_BUNDLE_PATH
ca=${PROBOD_PG_CA_BUNDLE:-}; ca=${ca//\\n/$'\n'}
if [ -z "$ca" ] && [[ $host =~ \.supabase\.(com|co)$ ]]; then ca=$(cat "$SUPABASE_CA"); fi
private='^[^.]+$|\.railway\.internal$|^(127|10)(\.[0-9]+){3}$|^192\.168(\.[0-9]+){2}$|^172\.(1[6-9]|2[0-9]|3[01])(\.[0-9]+){2}$'
export PGSSLMODE=prefer
if [ -n "$ca" ]; then
  openssl x509 -noout <<<"$ca" 2>/dev/null || stop "PROBOD_PG_CA_BUNDLE is not a valid PEM certificate."
  printf '%s\n' "$ca" > /tmp/db-ca.pem
  export PROBOD_PG_CA_BUNDLE="$ca" PGSSLMODE=verify-full PGSSLROOTCERT=/tmp/db-ca.pem
elif [[ ! $host =~ $private ]]; then
  stop "The database is on a public address and there is no CA certificate, so the connection would not be encrypted. Set PROBOD_PG_CA_BUNDLE to your database provider's CA certificate."
fi

# --- 3. Web address ----------------------------------------------------------
[ -n "${PROBOD_BASE_URL:-}" ] || [ -z "${RAILWAY_PUBLIC_DOMAIN:-}" ] || PROBOD_BASE_URL="https://$RAILWAY_PUBLIC_DOMAIN"
[[ ${PROBOD_BASE_URL:-} =~ ^(https?://[^/]+)/?$ ]] || stop "There is no public web address. Generate a domain for this service in Railway under Settings, Networking."
export PROBOD_BASE_URL="${BASH_REMATCH[1]}"
export PROBOD_API_CORS_ALLOWED_ORIGINS="${PROBOD_API_CORS_ALLOWED_ORIGINS:-$PROBOD_BASE_URL}"
export PROBOD_API_ADDR="${PROBOD_API_ADDR:-:${PORT:-8080}}" PROBOD_TRACING_ENABLED="${PROBOD_TRACING_ENABLED:-false}"
# Railway provides https. Otherwise Probo opens a new Let's Encrypt account at every
# start, and it cannot start at all once Let's Encrypt refuses more accounts.
export PROBOD_TRUST_CENTER_TLS_MODE="${PROBOD_TRUST_CENTER_TLS_MODE:-external}"

# --- 4. Values the template must provide -------------------------------------
for name in PROBOD_ENCRYPTION_KEY PROBOD_AUTH_COOKIE_SECRET PROBOD_AUTH_PASSWORD_PEPPER \
  PROBOD_AWS_BUCKET PROBOD_AWS_ENDPOINT PROBOD_AWS_ACCESS_KEY_ID PROBOD_AWS_SECRET_ACCESS_KEY; do
  [ -n "${!name:-}" ] || stop "$name is empty. Deploy again from the template, or restore the saved value."
done
export PROBOD_AWS_REGION="${PROBOD_AWS_REGION:-auto}"

# Probo refuses to start without an AI provider. When none is set, it gets one that
# leads nowhere (a closed port inside this container), so no data can leave.
if [ -z "${PROBOD_OPENAI_API_KEY:-}" ] && [ "${PROBOD_AGENT_DEFAULT_PROVIDER:-openai}" = openai ]; then
  export PROBOD_OPENAI_API_KEY=not-set PROBOD_OPENAI_BASE_URL=https://127.0.0.1:9/
fi

# --- 5. Signing key, made once and kept on the volume ------------------------
if [ -z "${PROBOD_OAUTH2_SERVER_SIGNING_KEY:-}" ]; then
  [ -z "${RAILWAY_ENVIRONMENT_ID:-}" ] || [ "${RAILWAY_VOLUME_MOUNT_PATH:-}" = /data ] || stop "No volume is attached at /data, so the signing key would be lost at every update. Attach a volume with the mount path /data."
  [ -d /data ] && [ -w /data ] || stop "The folder /data is missing or read only. Attach a volume with the mount path /data."
  if [ ! -e "$KEY" ]; then
    (umask 077; openssl genpkey -quiet -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$KEY.new") || stop "The signing key could not be written to /data."
    mv "$KEY.new" "$KEY"
    echo "Created a new signing key on the volume."
  fi
  chmod 600 "$KEY"
  openssl pkey -in "$KEY" -noout 2>/dev/null || stop "The signing key on the volume is damaged. Restore $KEY from a backup, or delete it to get a new one."
  PROBOD_OAUTH2_SERVER_SIGNING_KEY=$(cat "$KEY")
fi
export PROBOD_OAUTH2_SERVER_SIGNING_KEY

# --- 6. Check the database and close Supabase's public data API --------------
# Supabase can publish every table in the "public" schema through a web API.
# Probo keeps its tables there and does not use that API, so access is removed.
sql() {
  PGPASSWORD=$PROBOD_PG_PASSWORD PGCONNECT_TIMEOUT=15 psql -XqAt -v ON_ERROR_STOP=1 \
    -h "$host" -p "$port" -U "$PROBOD_PG_USERNAME" -d "$PROBOD_PG_DATABASE" -c "$1" 2>/tmp/db-error
}
# On the first deploy the database can need a minute longer than Probo.
for _ in $(seq "${DB_WAIT_TRIES:-30}"); do
  sql "SELECT 1" >/dev/null && break
  grep -qiE 'refused|starting up|translate host|timeout|no route|unreachable' /tmp/db-error || break
  sleep 2
done
state=$(sql "SELECT to_regclass('public.schema_versions') IS NULL AND EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public')") \
  || stop "Cannot connect to the database. Check that it is running and that the password in DATABASE_URL is right. Reason given: $(tail -n1 /tmp/db-error)"
version=$(sql "SELECT current_setting('server_version_num')::int / 10000")
[ "$version" -ge "$MIN_POSTGRES" ] || stop "This database runs Postgres $version and this Probo release needs Postgres $MIN_POSTGRES or newer. Supabase offers up to 17 today, so use the Postgres service from the template."
[ "$state" = f ] || stop "This database already holds tables from another application. Give Probo a new, empty database of its own."
sql "DO \$\$ BEGIN IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
  REVOKE ALL ON SCHEMA public FROM PUBLIC, anon, authenticated;
  REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
  REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
  END IF; END \$\$" || stop "Could not close Supabase's public data API. Reason given: $(tail -n1 /tmp/db-error)"
open=$(sql "SELECT count(*) FROM pg_roles WHERE rolname IN ('anon', 'authenticated') AND has_schema_privilege(oid, 'public', 'USAGE')") || open=unknown
[ "$open" = 0 ] || stop "Supabase's public data API can still read the database. Turn off Enable Data API in your Supabase project and deploy again."

# --- 7. First sign-in without an email server --------------------------------
# Probo lets nobody sign in before they click a link sent by email. Without an
# email server that link never arrives. The addresses in CONFIRMED_EMAILS, which
# only the owner of this Railway project can set, are confirmed here instead.
if [ -z "${PROBOD_SMTP_ADDR:-}" ]; then
  [ -n "${CONFIRMED_EMAILS:-}" ] || stop "CONFIRMED_EMAILS is empty and there is no email server, so nobody could sign in. Set it to your own email address."
  [[ $CONFIRMED_EMAILS =~ ^[A-Za-z0-9@.,_+\ -]+$ ]] || stop "CONFIRMED_EMAILS must be one or more email addresses with commas between them."
  confirm="UPDATE identities SET email_address_verified = true, updated_at = now()
    WHERE NOT email_address_verified AND email_address = ANY (string_to_array(replace('$CONFIRMED_EMAILS', ' ', ''), ',')::citext[])"
  (while sleep 5; do sql "$confirm" || true; done) &
fi

# --- 8. Hand over to Probo, not as root --------------------------------------
echo "Settings are complete. Starting Probo at $PROBOD_BASE_URL"
unset DATABASE_URL
[ "$(id -u)" = 0 ] || exec /usr/local/bin/entrypoint.sh "$@"
export HOME=/home/probo
exec setpriv --reuid=probo --regid=probo --init-groups /usr/local/bin/entrypoint.sh "$@"
