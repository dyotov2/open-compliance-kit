#!/bin/bash
# Turns one DATABASE_URL into Probo's settings, checks them, then starts Probo.
# It never prints a password, a key or the connection string.
set -euo pipefail

SUPABASE_CA=/etc/ssl/supabase-root-2021.crt
KEY=/data/oauth2-signing-key.pem
MIN_POSTGRES=${MIN_POSTGRES:-18}   # the oldest version this Probo release can use

# Bash as the first process ignores a stop signal unless told otherwise.
trap 'exit 143' TERM INT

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
# Probo listens only inside this container. nginx stands in front of it, see section 8.
# Probo takes the visitor's address from nginx and from nobody else.
export PROBOD_API_ADDR=127.0.0.1:18080 PROBOD_API_PROXY_PROTOCOL_TRUSTED_PROXIES=127.0.0.1
export PROBOD_TRACING_ENABLED="${PROBOD_TRACING_ENABLED:-false}"
# Railway provides https. Otherwise Probo opens a new Let's Encrypt account at every
# start, and it cannot start at all once Let's Encrypt refuses more accounts.
export PROBOD_TRUST_CENTER_TLS_MODE="${PROBOD_TRUST_CENTER_TLS_MODE:-external}"

# --- 4. Values the template must provide -------------------------------------
for name in PROBOD_ENCRYPTION_KEY PROBOD_AUTH_COOKIE_SECRET PROBOD_AUTH_PASSWORD_PEPPER \
  PROBOD_AWS_BUCKET PROBOD_AWS_ENDPOINT PROBOD_AWS_ACCESS_KEY_ID PROBOD_AWS_SECRET_ACCESS_KEY; do
  [ -n "${!name:-}" ] || stop "$name is empty. Restore the value you saved in your password manager. If this is a new installation, deploy again from the template."
done
export PROBOD_AWS_REGION="${PROBOD_AWS_REGION:-auto}"

# Probo refuses to start without an AI provider. When none is set, it gets one that
# leads nowhere (a closed port inside this container), so no data can leave.
if [ -z "${PROBOD_OPENAI_API_KEY:-}" ] && [ "${PROBOD_AGENT_DEFAULT_PROVIDER:-openai}" = openai ]; then
  export PROBOD_OPENAI_API_KEY=not-set PROBOD_OPENAI_BASE_URL=https://127.0.0.1:9/
fi

# Claude on the web and Claude Code introduce themselves with these addresses.
# Set the variable to none to refuse Claude too. People can still make their own access tokens in Probo.
claude=https://claude.ai/oauth
export PROBOD_OAUTH2_SERVER_CIMD_ALLOWED_CLIENT_IDS="${PROBOD_OAUTH2_SERVER_CIMD_ALLOWED_CLIENT_IDS-$claude/mcp-oauth-client-metadata,$claude/claude-code-client-metadata}"

# The accounts to create: the owner, and one colleague at a time.
check_email() { [[ ${!1} =~ ^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]+$ ]] || stop "$1 is not an email address."; }
[ -n "${OWNER_EMAIL:-}" ] || stop "OWNER_EMAIL is empty. Set it to your own email address. It becomes the first account."
check_email OWNER_EMAIL
[ -z "${NEW_USER_EMAIL:-}" ] || check_email NEW_USER_EMAIL
# Nobody can register from the internet, not even in the first minutes.
export PROBOD_AUTH_DISABLE_SIGNUP="${PROBOD_AUTH_DISABLE_SIGNUP:-true}"

# --- 5. Signing key, made once and kept on the volume ------------------------
if [ -z "${PROBOD_OAUTH2_SERVER_SIGNING_KEY:-}" ]; then
  [ -z "${RAILWAY_ENVIRONMENT_ID:-}" ] || [ "${RAILWAY_VOLUME_MOUNT_PATH:-}" = /data ] || stop "No volume is attached at /data, so the signing key would be lost at every update. Attach a volume with the mount path /data."
  [ -d /data ] && [ -w /data ] || stop "The folder /data is missing or read only. Attach a volume with the mount path /data."
  if [ -e "$KEY" ] && ! openssl pkey -in "$KEY" -noout 2>/dev/null; then
    mv "$KEY" "$KEY.damaged"
    echo "The signing key on the volume was damaged and gets replaced. Claude has to be connected again." >&2
  fi
  if [ ! -e "$KEY" ]; then
    (umask 077; openssl genpkey -quiet -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$KEY.new") || stop "The signing key could not be written to /data."
    mv "$KEY.new" "$KEY"
    echo "Created a new signing key on the volume."
  fi
  chmod 600 "$KEY"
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

# --- 7. Create the accounts and the company ----------------------------------
# Probo has no command for this, and its open registration would let a stranger take
# the owner's address first. So Probo first runs where only this container can reach
# it, what is missing is created there, and then it starts for everyone.
run_probo() { # as the unprivileged user, and never with the account passwords
  unset DATABASE_URL OWNER_EMAIL OWNER_PASSWORD NEW_USER_EMAIL NEW_USER_PASSWORD PGSSLROOTCERT
  [ "$(id -u)" = 0 ] || exec /usr/local/bin/entrypoint.sh "$@"
  export HOME=/home/probo
  exec setpriv --reuid=probo --regid=probo --init-groups /usr/local/bin/entrypoint.sh "$@"
}
exists() { # exists TABLE CONDITION
  [ "$(sql "SELECT to_regclass('public.$1') IS NOT NULL")" = t ] && [ "$(sql "SELECT count(*) FROM $1 WHERE $2")" != 0 ]
}
json() { local v=${1//\\/\\\\}; v=${v//\"/\\\"}; printf '"%s"' "$(tr -d '\000-\037' <<<"$v")"; }
# The owner of this Railway project typed the address, so no emailed link is needed.
confirm() { # confirm VARIABLE
  sql "UPDATE identities SET email_address_verified = true, updated_at = now() WHERE email_address = '${!1}'::citext AND NOT email_address_verified" \
    || stop "The account in $1 could not be confirmed. Reason given: $(tail -n1 /tmp/db-error)"
}
# With another key or pepper Probo starts as usual, but nobody can sign in or some data
# cannot be read. The volume keeps a fingerprint of both, which does not give them away.
if [ -d /data ] && [ -w /data ]; then
  prints=/data/secret-fingerprints
  for name in PROBOD_ENCRYPTION_KEY PROBOD_AUTH_PASSWORD_PEPPER; do
    print="$name $(printf 'ock:%s:%s' "$name" "${!name}" | sha256sum | cut -d' ' -f1)"
    ! grep -qx "$print" "$prints" 2>/dev/null || continue
    if grep -q "^$name " "$prints" 2>/dev/null && exists identities true; then
      stop "$name is not the value this installation was made with. Restore the value you saved in your password manager and deploy again."
    fi
    (umask 077; { grep -v "^$name " "$prints" 2>/dev/null || true; echo "$print"; } > "$prints.new") && mv "$prints.new" "$prints" \
      || stop "The folder /data cannot be written to."
  done
fi
missing=()
for who in OWNER NEW_USER; do
  email=${who}_EMAIL
  [ -n "${!email:-}" ] || continue
  # An interrupted first start can leave an account that is not confirmed yet.
  if exists identities "email_address = '${!email}'::citext"; then confirm "$email"
  elif [ $who = OWNER ] && exists organizations true; then
    echo "The company belongs to another account, so no account was made for OWNER_EMAIL. Set OWNER_EMAIL back to the first address and sign in with it. To add another person, use NEW_USER_EMAIL as the guide shows." >&2
  else
    # A password is needed only to make the account. Later it may be gone from here.
    password=${who}_PASSWORD
    [[ ${!password:-} =~ ^[A-Za-z0-9._-]{16,}$ ]] || stop "$password must have at least 16 letters and digits."
    missing+=("$who")
  fi
done
company=; exists organizations true || company=${COMPANY_NAME:-My company}
if [ ${#missing[@]} -gt 0 ] || [ -n "$company" ]; then
  # The real host name, so cookies fit, but the connection stays inside this container.
  name=${PROBOD_BASE_URL#*://}; name=${name%%:*}
  ask() { curl -s --resolve "$name:18080:127.0.0.1" -b /tmp/jar -c /tmp/jar -H "Origin: $PROBOD_BASE_URL" \
    -H 'Content-Type: application/json' -d @- "http://$name:18080/api/connect/v1/graphql"; }
  done_ok() { [[ $answer == *'"id"'* && $answer != *'"errors"'* ]]; }
  (export PROBOD_AUTH_DISABLE_SIGNUP=false PROBOD_AUTH_COOKIE_SECURE=false; run_probo) &
  probo=$!
  up=
  for _ in $(seq 240); do
    ! curl -fs -o /dev/null http://127.0.0.1:18080/auth/login || { up=yes; break; }
    kill -0 $probo 2>/dev/null || stop "Probo stopped while it was preparing the database. The lines above say why."
    sleep 1
  done
  [ -n "$up" ] || stop "Probo needed more than four minutes to prepare the database. Deploy again. It carries on from where it stopped."
  for who in ${missing[@]+"${missing[@]}"}; do
    email=${who}_EMAIL password=${who}_PASSWORD
    answer=$(ask <<<"{\"query\":\"mutation(\$i:SignUpInput!){signUp(input:\$i){identity{id}}}\",\"variables\":{\"i\":{\"email\":$(json "${!email}"),\"password\":$(json "${!password}"),\"fullName\":$(json "${!email%%@*}")}}}") || answer=
    done_ok || stop "The account in $email could not be created."
    confirm "$email"
    echo "Created the account in $email. Its password is in $password."
  done
  if [ -n "$company" ]; then # Probo refuses this once registration is closed.
    rm -f /tmp/jar
    answer=$(ask <<<"{\"query\":\"mutation(\$i:SignInInput!){signIn(input:\$i){session{id}}}\",\"variables\":{\"i\":{\"email\":$(json "$OWNER_EMAIL"),\"password\":$(json "${OWNER_PASSWORD:-}")}}}") || answer=
    if done_ok; then
      answer=$(ask <<<"{\"query\":\"mutation(\$i:CreateOrganizationInput!){createOrganization(input:\$i){organization{id}}}\",\"variables\":{\"i\":{\"name\":$(json "$company")}}}") || answer=
      done_ok || stop "The company in COMPANY_NAME could not be created."
      echo "Created the company."
    else # The password was changed later, which is no reason to keep Probo closed.
      echo "There is no company and OWNER_PASSWORD is not the owner's password today. To get a new company, set it to the present password and deploy again." >&2
    fi
  fi
  rm -f /tmp/jar
  kill -TERM $probo; wait $probo || true
fi

# --- 8. Open the address and hand over to Probo ------------------------------
# nginx shows our start page under /start/ and passes everything else to Probo.
# It starts only now, when registration is closed, and it is given no settings or keys.
[[ ${PORT:-8080} =~ ^[0-9]+$ ]] || stop "PORT must be a number."
sed "s/PORT/${PORT:-8080}/" /etc/ock/nginx.conf > /tmp/nginx.conf
[ -n "${RAILWAY_ENVIRONMENT_ID:-}" ] || sed -i '/ \$http_x_real_ip;$/d' /tmp/nginx.conf
as_probo=(); [ "$(id -u)" != 0 ] || as_probo=(setpriv --reuid=probo --regid=probo --init-groups)
web=(env -i PATH="$PATH" ${as_probo[@]+"${as_probo[@]}"})
"${web[@]}" nginx -t -q -e stderr -c /tmp/nginx.conf || stop "The web server could not start."
# Without it nobody reaches Probo, so it is started again if it ever stops alone.
"${web[@]}" bash -c 'while :; do
  nginx -e stderr -c /tmp/nginx.conf -g "daemon off;" || true
  echo "The web server stopped. Starting it again." >&2
  sleep 1
done' &
echo "Settings are complete. Starting Probo at $PROBOD_BASE_URL"
run_probo "$@"
