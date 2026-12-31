#!/bin/bash
# Proves the Probo wrapper on this computer. Needs Docker, curl, openssl and python3.
#   ./test.sh                      run every check with the duties that the start page serves
#   ./test.sh my-framework.json    use your own framework file for the import check
#   KEEP=1 ./test.sh               leave Probo running afterwards, to look at it in a browser
# Everything it creates is named ock-test-... and is removed at the end.
set -euo pipefail
cd "$(dirname "$0")"
framework=${1:-}
[ -z "$framework" ] || [ -f "$framework" ] || { echo "No such file: $framework"; exit 1; }

NET=ock-test-net VOL=ock-test-data DB=ock-test-db S3=ock-test-s3 APP=ock-test-app CHROME=ock-test-chrome IMG=ock-test-probo
SUPA=ock-test-supabase SUPAHOST=db.ock-test.supabase.co   # ends like a real Supabase host, so the same rules apply
DB_IMAGE=ghcr.io/railwayapp-templates/postgres-ssl:18     # what Railway's own Postgres template runs
CHROME_IMAGE=chromedp/headless-shell:160.0.8195.45           # as in railway-template.md
S3_IMAGE=versity/versitygw@sha256:6c597c8e9f7aa4ea25ebc1c414349949d1b385a08eac84705e1ec2a876bb8158 # v1.12.0
SUPA_IMAGE=${SUPA_IMAGE:-ghcr.io/supabase/postgres:17.6.1.158}
tmp=$(mktemp -d); passed=0; failed=0

remove() {
  docker ps -aq --filter name='^ock-test-(db|supabase|s3|app|chrome|bad)' | xargs docker rm -fv >/dev/null 2>&1 || true
  docker volume rm $VOL >/dev/null 2>&1 || true
  docker network rm $NET >/dev/null 2>&1 || true
}
finish() {
  code=$?; rm -rf "$tmp"
  if [ "${KEEP:-}" = 1 ] && [ $code = 0 ]; then
    echo "Left running at $BASE  Sign in as test@example.com with password $pw"
    echo "Clean up with: docker rm -fv $DB $S3 $CHROME $APP; docker volume rm $VOL; docker network rm $NET"
  else remove; fi
}
trap finish EXIT
check() { # check "what is proven" command...
  local what=$1; shift
  if "$@" >/dev/null 2>&1; then passed=$((passed+1)); echo "ok    $what"
  else failed=$((failed+1)); echo "FAIL  $what"; fi
}
has() { [[ $1 == *"$2"* ]]; }
is() { [ "$1" = "$2" ]; }
# Logs are compared inside this shell. Linux refuses to hand another program more than 128 KB in one argument.
both() { has "$1" "$2" && has "$1" "$3"; }
no_secret() { # no_secret "log"
  local key; key=$(sed -n 's/^PROBOD_ENCRYPTION_KEY=//p' "$tmp/env")
  [ -n "$1" ] && [ -n "$pw" ] && [ -n "$key" ] && ! has "$1" "$pw" && ! has "$1" "$key" && ! has "$1" "PRIVATE KEY"
}
no_letsencrypt() { [ -n "$1" ] && ! has "$1" letsencrypt.org/; }
q() { docker exec $DB psql -U postgres -d railway -XqAtc "$1" 2>&1; }
sq() { docker exec $SUPA psql -h 127.0.0.1 -U supabase_admin -d "${2:-postgres}" -XqAtc "$1" 2>&1; }

remove
docker build -q -t $IMG -f ../probo/Dockerfile ../.. >/dev/null

# --- Throwaway credentials, new on every run ---------------------------------
pw=$(openssl rand -hex 12)
dbpw_encoded="p%40${pw}%2F%25%23"; dbpw="p@${pw}/%#"
port=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
BASE=http://localhost:$port
good="postgresql://postgres:$dbpw_encoded@$DB:5432/railway"
supa="postgresql://postgres:$dbpw_encoded@$SUPAHOST:5432/postgres"
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=ock-test-ca -keyout "$tmp/ca.key" -out "$tmp/ca.crt" 2>/dev/null
openssl req -newkey rsa:2048 -nodes -subj /CN=$SUPAHOST -keyout "$tmp/server.key" -out "$tmp/server.csr" 2>/dev/null
openssl x509 -req -in "$tmp/server.csr" -CA "$tmp/ca.crt" -CAkey "$tmp/ca.key" -CAcreateserial -days 2 \
  -extfile <(echo "subjectAltName=DNS:$SUPAHOST") -out "$tmp/server.crt" 2>/dev/null
{
  echo "PROBOD_ENCRYPTION_KEY=$(openssl rand -base64 32)"
  echo "PROBOD_AUTH_COOKIE_SECRET=$(openssl rand -base64 32)"
  echo "PROBOD_AUTH_PASSWORD_PEPPER=$(openssl rand -base64 32)"
  echo "PROBOD_AUTH_COOKIE_SECURE=false"   # only because this test has no https
  echo "PROBOD_BASE_URL=$BASE"
  echo "OWNER_EMAIL=Test@example.com"
  echo "OWNER_PASSWORD=$pw"
  echo 'COMPANY_NAME=Тест "Фирма" ООД'
  echo "PROBOD_AWS_BUCKET=probo"
  echo "PROBOD_AWS_REGION=us-east-1"
  echo "PROBOD_AWS_ENDPOINT=http://$S3:9000"
  echo "PROBOD_AWS_ACCESS_KEY_ID=ocktest"
  echo "PROBOD_AWS_SECRET_ACCESS_KEY=$pw"
  echo "PROBOD_AWS_USE_PATH_STYLE=true"
  echo "PROBOD_CHROME_DP_ADDR=$CHROME:9222"
} > "$tmp/env"

# --- Two databases (the template's, and one like Supabase's) and a file store --
docker network create $NET >/dev/null
docker volume create $VOL >/dev/null
docker run -d --name $DB --network $NET --memory 500m -e POSTGRES_USER=postgres -e POSTGRES_DB=railway \
  -e POSTGRES_PASSWORD="$dbpw" -e PGDATA=/var/lib/postgresql/data/pgdata -e SSL_CERT_DAYS=820 $DB_IMAGE >/dev/null
docker run -d --name $SUPA --network $NET --network-alias $SUPAHOST --memory 500m \
  -e POSTGRES_PASSWORD="$pw" -v "$tmp:/tls:ro" --entrypoint sh $SUPA_IMAGE -c '
  cp /tls/server.* /tmp/ && chown postgres /tmp/server.* && chmod 600 /tmp/server.key
  exec docker-entrypoint.sh postgres -D /etc/postgresql -c ssl=on -c ssl_cert_file=/tmp/server.crt -c ssl_key_file=/tmp/server.key' >/dev/null
docker run -d --name $S3 --network $NET --memory 300m -e ROOT_ACCESS_KEY=ocktest -e ROOT_SECRET_KEY="$pw" \
  --entrypoint sh $S3_IMAGE -c 'mkdir -p /data/probo && exec versitygw --port :9000 --region us-east-1 posix /data' >/dev/null

docker run -d --name $CHROME --network $NET --memory 500m $CHROME_IMAGE >/dev/null

# --- Bad settings must stop with a clear message -----------------------------
bad() { # bad name "expected words" docker options...
  local name=$1 want=$2 out; shift 2
  out=$(docker run --rm --name "ock-test-bad-$name" --network $NET --memory 100m --env-file "$tmp/env" "$@" $IMG 2>&1) && out="started: $out"
  if has "$out" "SETUP PROBLEM: " && has "$out" "$want" && ! has "$out" "$pw"; then echo ok; else echo "$out" | tail -n 3; fi > "$tmp/bad-$name"
}
bad no-url   "DATABASE_URL is empty" &
bad port6543 "port 6543" -e DATABASE_URL="${supa/5432/6543}" &
bad no-ca    "would not be encrypted" -e DATABASE_URL="${good/@$DB/@db.example.com}" &
bad template "still contains [YOUR-PASSWORD]" -e DATABASE_URL="postgresql://postgres:[YOUR-PASSWORD]@$SUPAHOST:5432/postgres" &
bad bad-ca   "not a valid PEM" -e DATABASE_URL="$good" -e PROBOD_PG_CA_BUNDLE=nonsense &
bad no-owner "OWNER_EMAIL is empty" -e DATABASE_URL="$good" -e OWNER_EMAIL= &
bad bad-owner "OWNER_EMAIL is not" -e DATABASE_URL="$good" -e OWNER_EMAIL="x';drop@example.com" &
bad no-key   "Restore the value you saved in your password manager" -e DATABASE_URL="$good" -e PROBOD_ENCRYPTION_KEY= &
bad no-data  "/data is missing" -e DATABASE_URL="$good" &
wait
ready() { for i in $(seq 90); do docker logs "$1" 2>&1 | grep -q "init process complete" && docker exec "$1" pg_isready -q -h 127.0.0.1 && return; sleep 1; done; echo "$1 did not start"; exit 1; }
ready $SUPA; ready $DB
sq "ALTER ROLE postgres PASSWORD '$dbpw'"
key=$(openssl genpkey -quiet -algorithm RSA -pkeyopt rsa_keygen_bits:2048)
ca=$(cat "$tmp/ca.crt")
docker exec $DB psql -U postgres -XqAt -c "CREATE DATABASE used" -c "\\c used" -c "CREATE TABLE someone_elses (id int)" >/dev/null
with_key=(-e PROBOD_OAUTH2_SERVER_SIGNING_KEY="$key")
bad wrong-pass  "password authentication failed" -e DATABASE_URL="${good/p%40/x}" "${with_key[@]}" &
bad short-pass  "OWNER_PASSWORD must have at least 16" -e DATABASE_URL="$good" -e OWNER_PASSWORD=short "${with_key[@]}" &
bad used-db     "another application" -e DATABASE_URL="${good%railway}used" "${with_key[@]}" &
bad wrong-ca    "certificate verify failed" -e DATABASE_URL="$supa" "${with_key[@]}" &
bad supabase-17 "runs Postgres 17 and this Probo release needs Postgres 18" -e DATABASE_URL="$supa" -e PROBOD_PG_CA_BUNDLE="$ca" "${with_key[@]}" &
wait
for f in "$tmp"/bad-*; do n=${f##*/bad-}; check "refuses to start: $n $([ "$(cat "$f")" = ok ] || cat "$f")" grep -qx ok "$f"; done

# --- The Supabase rules, ready for the day Supabase offers Postgres 18 ---------
# The version check is lowered here on purpose. Probo then stops at the first
# migration that needs Postgres 18, but the rules before it have already run.
docker run --name ock-test-bad-supabase --network $NET --memory 500m --env-file "$tmp/env" "${with_key[@]}" -e MIN_POSTGRES=17 \
  -e DATABASE_URL="$supa" -e PROBOD_PG_CA_BUNDLE="$ca" -e PROBOD_PG_DEBUG=false $IMG > "$tmp/supabase.log" 2>&1 &
seen=; for i in $(seq 60); do
  s=$(sq "SELECT bool_and(ssl) FROM pg_stat_ssl JOIN pg_stat_activity USING (pid) WHERE usename='postgres' AND client_addr IS NOT NULL AND client_addr <> '127.0.0.1'")
  [ -z "$s" ] || seen=$s; jobs %% 2>/dev/null | grep -q Running || break; sleep 0.3
done; wait
check "Supabase: the postgres role is not a superuser" is "$(sq "SELECT rolsuper FROM pg_roles WHERE rolname='postgres'")" f
check "Supabase: connections are encrypted" is "$seen" t
check "Supabase: the public data API cannot read Probo's tables" has "$(sq 'SET ROLE anon; SELECT count(*) FROM public.schema_versions')" "permission denied"
echo "      Supabase migrations: $(sq 'SELECT count(*) FROM public.schema_versions') done, then $(grep -oE 'ERROR: constraint.{0,90}|unknown LLM.{0,40}' "$tmp/supabase.log" | head -n1)"
docker rm -fv $SUPA ock-test-bad-supabase >/dev/null

# --- A good start ------------------------------------------------------------
start() { # a new container each time, as in a Railway redeploy. The volume stays.
  docker rm -f $APP >/dev/null 2>&1 || true
  docker run -d --name $APP --network $NET --memory 600m -p 127.0.0.1:$port:8080 --env-file "$tmp/env" \
    -e DATABASE_URL="$good" -v $VOL:/data "$@" $IMG >/dev/null
  for i in $(seq 120); do
    curl -fs -o /dev/null "$BASE/auth/login" && return
    [ "$(docker inspect -f '{{.State.Running}}' $APP)" = true ] || break
    sleep 1
  done
  docker logs $APP 2>&1 | tail -n 15; echo "Probo did not start"; exit 1
}
jwks() { curl -fs "$BASE/api/connect/v1/oauth2/jwks"; }
keyfile() { docker exec $APP stat -c '%a' /data/oauth2-signing-key.pem; docker exec -u 0 $APP sha256sum /data/oauth2-signing-key.pem; }
SECONDS=0; start; echo "      first start took ${SECONDS}s"
logs=$(docker logs $APP 2>&1)

echo "      migrations recorded: $(q 'SELECT count(*) FROM public.schema_versions')"
check "migrations finished" test "$(q 'SELECT count(*) FROM public.schema_versions')" -gt 700
check "login page answers 200" curl -fs "$BASE/auth/login"
check "the address opens the start page" is "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$BASE/")" "302 $BASE/start/"
check "the start page answers in both languages" bash -c 'grep -q "lang=\"bg\"" <<<"$1" && grep -q "lang=\"en\"" <<<"$2"' _ "$(curl -fs "$BASE/start/")" "$(curl -fs "$BASE/start/en/")"
check "Probo's own first page is still there" grep -q "Probo Console" <(curl -fs "$BASE/?probo=1")
check "the start page has a content policy" has "$(curl -sI "$BASE/start/" | grep -v wasm-unsafe-eval)" "Content-Security-Policy: default-src 'self'"
check "Probo itself is reachable only through the web server" bash -c '! docker port "$1" | grep -q 18080 && docker exec "$1" curl -fs -o /dev/null http://127.0.0.1:18080/auth/login && ! docker exec "$1" curl -s -o /dev/null "http://$(docker exec "$1" hostname -i):18080/auth/login"' _ $APP
check "health address answers 200 to Railway's host name" curl -fs -H "Host: healthcheck.railway.app" "$BASE/.well-known/openid-configuration"
check "Probo does not run as root" is "$(docker exec $APP awk '/^Uid/{print $2}' /proc/1/status)" "$(docker exec $APP id -u probo)"
check "allowed origin is the full web address" has "$(curl -si -X OPTIONS "$BASE/api/console/v1/graphql" -H "Origin: $BASE" -H 'Access-Control-Request-Method: POST')" "Access-Control-Allow-Origin: $BASE"
k1=$(keyfile); j1=$(jwks)
check "signing key file has mode 600" is "${k1%%$'\n'*}" 600
echo "      memory in use: $(docker stats --no-stream --format '{{.MemUsage}}' $APP)"

# --- Import a framework the way the console does -----------------------------
gql() { curl -s -b "$tmp/jar" -c "$tmp/jar" -H "Origin: $BASE" "$BASE/api/$1/v1/graphql" "${@:2}"; }
pick() { python3 -c 'import json,sys; d=json.load(sys.stdin)["data"]
for k in sys.argv[1].split("."): d=d[k]
print(d)' "$1"; }
signup() { # a stranger tries to register from the internet
  echo "{\"query\":\"mutation{signUp(input:{email:\\\"$1\\\",password:\\\"stranger-$pw\\\",fullName:\\\"Stranger\\\"}){identity{id}}}\"}" | curl -s -H "Origin: $BASE" "$BASE/api/connect/v1/graphql" -H 'Content-Type: application/json' -d @-
}
signup second@example.com > "$tmp/closed"
check "a stranger cannot register, not even right after the installation" grep -qi 'signup is disabled' "$tmp/closed"
signin="{\"query\":\"mutation{signIn(input:{email:\\\"test@example.com\\\",password:\\\"$pw\\\"}){session{id}}}\"}"
gql connect -H 'Content-Type: application/json' -d "$signin" > "$tmp/signin"
check "the owner can sign in with the password from Railway" bash -c '! grep "errors" "$1" && grep -q "\"session\"" "$1"' _ "$tmp/signin"
check "the company exists with its exact name" is "$(q 'SELECT name FROM public.organizations')" 'Тест "Фирма" ООД'
org=$(docker exec $DB psql -U postgres -d railway -XqAtc 'SELECT id FROM public.organizations')
gql connect -H 'Content-Type: application/json' -d "{\"query\":\"mutation{assumeOrganizationSession(input:{organizationId:\\\"$org\\\",continue:\\\"$BASE\\\"}){result{__typename}}}\"}" > "$tmp/assume"
if [ -z "$framework" ]; then
  framework=$tmp/duties.json
  curl -fs "$BASE/start/duties/bg.json" -o "$framework" || true
  check "the start page serves the 26 duties" python3 -c 'import json,sys; assert len(json.load(open(sys.argv[1]))["controls"]) == 26' "$framework"
fi
gql console -F operations="{\"query\":\"mutation(\$input: ImportFrameworkInput!){importFramework(input:\$input){frameworkEdge{node{id name}}}}\",\"variables\":{\"input\":{\"organizationId\":\"$org\",\"file\":null}}}" \
  -F map='{"0":["variables.input.file"]}' -F "0=@$framework;type=application/json" > "$tmp/import"
fw=$(pick importFramework.frameworkEdge.node.id < "$tmp/import") || { cat "$tmp/assume" "$tmp/import"; exit 1; }
gql console -H 'Content-Type: application/json' -d "{\"query\":\"{node(id:\\\"$fw\\\"){... on Framework{name controls(first:500){edges{node{sectionTitle name description}}}}}}\"}" > "$tmp/read"
check "framework import gives back the same name and controls" python3 - "$framework" "$tmp/read" <<'PY'
import json, sys
want, got = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))["data"]["node"]
row = lambda c, i: (c[i], c["name"], c["description"])
assert got["name"] == want["name"]
assert sorted(row(e["node"], "sectionTitle") for e in got["controls"]["edges"]) == sorted(row(c, "id") for c in want["controls"])
PY
[ $failed = 0 ] || head -c 600 "$tmp/read"
if grep -q '"id": "BG-ZKS"' "$framework"; then
  curl -fs "$BASE/start/duties/en.json" -o "$tmp/duties-en.json"
  gql console -F operations="{\"query\":\"mutation(\$input: ImportFrameworkInput!){importFramework(input:\$input){frameworkEdge{node{id}}}}\",\"variables\":{\"input\":{\"organizationId\":\"$org\",\"file\":null}}}" \
    -F map='{"0":["variables.input.file"]}' -F "0=@$tmp/duties-en.json;type=application/json" > "$tmp/again"
  check "Probo refuses the duties a second time, also in the other language" bash -c 'grep -q "errors" "$1" && [ "$2" = 1 ]' _ "$tmp/again" "$(q 'SELECT count(*) FROM public.frameworks')"
fi

# --- Claude ------------------------------------------------------------------
# Signs in as Claude on the web and as Claude Code, which needs the internet.
PROBO_PASSWORD=$pw python3 mcp.py "$BASE" test@example.com > "$tmp/mcp" 2>&1 && claude=yes || claude=no
check "Claude can sign in and save the company context, an unknown AI tool cannot" is $claude yes
[ $claude = yes ] || tail -n 3 "$tmp/mcp"
q "UPDATE public.organization_contexts SET product = NULL" >/dev/null   # the company is not described yet

# A stranger's huge request must not reach Probo, which would keep all of it in memory.
# 20 MB is allowed for a file but not for anything else, so this tests the lower limit.
head -c 20000000 /dev/zero | tr '\0' ' ' > "$tmp/huge"
huge() { curl -s -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' "$@" --data-binary "@$tmp/huge" "$BASE/api/connect/v1/graphql"; }
check "a huge request from a stranger is refused" is "$(huge)" 413
check "also when it does not say how large it is" is "$(huge -H 'Transfer-Encoding: chunked')" 413
rm "$tmp/huge"
check "Probo is still running after that" bash -c '[ "$(docker inspect -f "{{.State.Running}} {{.RestartCount}}" "$1")" = "true 0" ] && curl -fs -o /dev/null "$2/auth/login"' _ $APP "$BASE"

# --- Redeploy ----------------------------------------------------------------
printf 'NEW_USER_EMAIL=second@example.com\nNEW_USER_PASSWORD=second-%s\n' "$pw" >> "$tmp/env"
# The owner has moved the password to a password manager and removed it from Railway
start -e PROBOD_OAUTH2_SERVER_CIMD_ALLOWED_CLIENT_IDS=none -e OWNER_PASSWORD=
check "with the value none Claude is refused too" has "$(PROBO_PASSWORD=$pw python3 mcp.py "$BASE" test@example.com --token "$tmp/token" 2>&1)" "invalid_client"
check "signing key survives a redeploy" is "$k1$j1" "$(keyfile)$(jwks)"
check "data survives a redeploy" is "$(q "SELECT count(*) FROM public.frameworks")" 1
sed "s/test@example/second@example/; s/$pw/second-$pw/" <<<"$signin" | curl -s -H "Origin: $BASE" -H 'Content-Type: application/json' -d @- "$BASE/api/connect/v1/graphql" > "$tmp/second"
check "a colleague added in Railway can sign in" bash -c '! grep "errors" "$1" && grep -q session "$1"' _ "$tmp/second"
# The rest of "Add a colleague" in the guide: the owner adds and invites, the colleague joins
ask() { # ask COOKIE_JAR QUERY VARIABLES
  python3 -c 'import json,sys; print(json.dumps({"query":sys.argv[1],"variables":json.loads(sys.argv[2])}))' "$2" "$3" \
    | curl -s -b "$tmp/$1" -c "$tmp/$1" -H "Origin: $BASE" -H 'Content-Type: application/json' -d @- "$BASE/api/connect/v1/graphql"
}
for who in owner colleague; do
  if [ $who = owner ]; then login=$signin; else login=$(sed "s/test@example/second@example/; s/$pw/second-$pw/" <<<"$signin"); fi
  curl -s -c "$tmp/jar-$who" -H "Origin: $BASE" -H 'Content-Type: application/json' -d @- "$BASE/api/connect/v1/graphql" <<<"$login" >/dev/null
done
assume='mutation($i:AssumeOrganizationSessionInput!){assumeOrganizationSession(input:$i){result{__typename}}}'
ask jar-owner "$assume" "{\"i\":{\"organizationId\":\"$org\",\"continue\":\"$BASE\"}}" >/dev/null
ask jar-owner 'mutation($i:CreateUserInput!){createUser(input:$i){profileEdge{node{id}}}}' \
  "{\"i\":{\"organizationId\":\"$org\",\"fullName\":\"Second\",\"emailAddress\":\"second@example.com\",\"role\":\"EMPLOYEE\"}}" > "$tmp/added"
profile=$(pick createUser.profileEdge.node.id < "$tmp/added") || cat "$tmp/added"
ask jar-owner 'mutation($i:InviteUserInput!){inviteUser(input:$i){invitationEdge{node{id}}}}' \
  "{\"i\":{\"organizationId\":\"$org\",\"profileId\":\"$profile\"}}" > "$tmp/invited"
states() { q "SELECT string_agg(state::text, ',' ORDER BY state::text) FROM public.iam_membership_profiles"; }
before=$(states)
ask jar-colleague 'mutation($i:AcceptInvitationInput!){acceptInvitation(input:$i){__typename}}' "{\"i\":{\"organizationId\":\"$org\"}}" > "$tmp/joined"
ask jar-colleague "$assume" "{\"i\":{\"organizationId\":\"$org\",\"continue\":\"$BASE\"}}" > "$tmp/opened"
check "the colleague is active only after joining" is "$before then $(states)" "ACTIVE,PENDING then ACTIVE,ACTIVE"
check "the colleague joins without an email and can open the company" grep -q OrganizationSessionCreated "$tmp/opened"
grep -q OrganizationSessionCreated "$tmp/opened" || cat "$tmp/added" "$tmp/invited" "$tmp/joined" "$tmp/opened"
check "the owner's password still works after that" bash -c '! grep "errors" <<<"$1" && grep -q "\"session\"" <<<"$1"' _ "$(gql connect -H 'Content-Type: application/json' -d "$signin")"
signup third@example.com > "$tmp/closed"
check "registration stays closed after adding a colleague" grep -qi 'signup is disabled' "$tmp/closed"
check "only the two accounts exist" is "$(q "SELECT count(*) FROM public.identities")" 2
docker exec -u 0 --privileged $APP cat /proc/1/environ | tr '\0' '\n' > "$tmp/environ"
check "Probo itself does not hold the account passwords" bash -c 'grep -q ^PROBOD_BASE_URL= "$1" && ! grep -qE "^(OWNER|NEW_USER)_|^DATABASE_URL=" "$1"' _ "$tmp/environ"
# Large files and live editing must pass the web server in front of Probo
gql connect -H 'Content-Type: application/json' -d "{\"query\":\"mutation{assumeOrganizationSession(input:{organizationId:\\\"$org\\\",continue:\\\"$BASE\\\"}){result{__typename}}}\"}" >/dev/null
made=$(gql console -H 'Content-Type: application/json' -d "{\"query\":\"mutation{createInternalControl(input:{organizationId:\\\"$org\\\",name:\\\"Test\\\",category:\\\"Test\\\"}){internalControlEdge{node{id}}} createDocument(input:{organizationId:\\\"$org\\\",title:\\\"Test\\\",documentType:POLICY,classification:INTERNAL}){documentEdge{node{id}}}}\"}")
control=$(pick createInternalControl.internalControlEdge.node.id <<<"$made") && document=$(pick createDocument.documentEdge.node.id <<<"$made") || echo "$made"
{ printf '%%PDF-1.4\n'; head -c 20000000 /dev/zero; } > "$tmp/large.pdf"
gql console -F operations="{\"query\":\"mutation(\$i:UploadInternalControlEvidenceInput!){uploadInternalControlEvidence(input:\$i){__typename}}\",\"variables\":{\"i\":{\"internalControlId\":\"$control\",\"file\":null}}}" \
  -F map='{"0":["variables.i.file"]}' -F "0=@$tmp/large.pdf;type=application/pdf" > "$tmp/upload"
check "a file of 20 MB can be added as evidence" bash -c '! grep "errors" "$1" && grep -q uploadInternalControlEvidence "$1"' _ "$tmp/upload"
[ $failed = 0 ] || head -c 300 "$tmp/upload"
gql console -H 'Content-Type: application/json' -d "{\"query\":\"mutation{exportDocumentPDF(input:{documentId:\\\"$document\\\",withWatermark:false}){data}}\"}" > "$tmp/pdf"
check "a document can be saved as PDF" bash -c 'python3 -c "import json,sys,base64; d=json.load(open(sys.argv[1]))[\"data\"][\"exportDocumentPDF\"][\"data\"]; assert base64.b64decode(d.split(\",\")[-1]).startswith(b\"%PDF\")" "$1"' _ "$tmp/pdf" || head -c 300 "$tmp/pdf"
live=$(curl -si --http1.1 --max-time 3 -b "$tmp/jar" -H "Origin: $BASE" -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' \
  -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' "$BASE/api/collaboration/v1/$document?mode=editing" | tr -d '\0' | head -n 1) || true
check "live editing connects" has "$live" "101 Switching Protocols"
docker exec $APP bash -c 'kill "$(cat /tmp/nginx.pid)"'
check "the web server comes back when it stops alone" bash -c 'sleep 0.5; for i in $(seq 20); do curl -fs -o /dev/null "$1/start/" && exit; sleep 0.5; done; exit 1' _ "$BASE"
check "it was really stopped" has "$(docker logs $APP 2>&1)" "The web server stopped. Starting it again."
check "Probo records the visitor's address, not its own" is "$(q "SELECT count(*) > 0 AND count(*) FILTER (WHERE origin_ip LIKE '127.%' OR origin_ip IS NULL) = 0 FROM public.audit_log_entries")" t
gql console -H 'X-Real-IP: 203.0.113.7' -H 'Content-Type: application/json' -d "{\"query\":\"mutation{deleteInternalControl(input:{internalControlId:\\\"$control\\\"}){__typename} deleteDocument(input:{documentId:\\\"$document\\\"}){__typename}}\"}" > "$tmp/deleted"
check "a visitor cannot choose the recorded address" is "$(grep -c errors "$tmp/deleted") $(grep -c deleteDocument "$tmp/deleted") $(q "SELECT count(*) FROM public.audit_log_entries WHERE origin_ip LIKE '203.%'")" "0 1 0"
logs+=$(docker logs $APP 2>&1)
# An interrupted first start can leave the owner's account unconfirmed.
q "UPDATE identities SET email_address_verified = false" >/dev/null
start -e PROBOD_OAUTH2_SERVER_SIGNING_KEY="$key" -e RAILWAY_ENVIRONMENT_ID=test
check "an account that was left unconfirmed is confirmed at the next start" is "$(q "SELECT email_address_verified FROM identities WHERE email_address = 'test@example.com'")" t
made=$(gql console -H 'X-Real-IP: 203.0.113.7' -H 'Content-Type: application/json' -d "{\"query\":\"mutation{createFramework(input:{organizationId:\\\"$org\\\",name:\\\"Address\\\"}){frameworkEdge{node{id}}}}\"}" | grep -oE '"id":"[^"]+' | head -n1 | cut -d'"' -f4 || true)
gql console -H 'Content-Type: application/json' -d "{\"query\":\"mutation{deleteFramework(input:{frameworkId:\\\"$made\\\"}){__typename}}\"}" >/dev/null
check "on Railway the visitor's own address is recorded" test "$(q "SELECT count(*) FROM public.audit_log_entries WHERE origin_ip LIKE '203.0.113.7%'")" -gt 0
j2=$(jwks)
check "a signing key given as a variable wins" bash -c '[[ $1 == *\"kid\"* && $1 != "$2" ]]' _ "$j2" "$j1"
logs+=$(docker logs $APP 2>&1)

# --- Mistakes after the installation -----------------------------------------
again() { # again "expected words" docker options...   starts on the same database and volume
  local want=$1 out; shift
  docker rm -f $APP >/dev/null 2>&1 || true
  docker run -d --name $APP --network $NET --memory 600m -p 127.0.0.1:$port:8080 --env-file "$tmp/env" -e DATABASE_URL="$good" -v $VOL:/data "$@" $IMG >/dev/null
  for i in $(seq 60); do out=$(docker logs $APP 2>&1); has "$out" "Settings are complete" && break; has "$out" "SETUP PROBLEM" && break; sleep 0.5; done
  logs+=$out; has "$out" "$want" || { echo "$out" | tail -n 3; return 1; }
}
other=$(openssl rand -base64 32)
check "a changed password pepper is noticed" again "PROBOD_AUTH_PASSWORD_PEPPER is not the value" -e PROBOD_AUTH_PASSWORD_PEPPER="$other"
check "a changed encryption key is noticed" again "PROBOD_ENCRYPTION_KEY is not the value" -e PROBOD_ENCRYPTION_KEY="$other"
check "a new address in OWNER_EMAIL is explained" again "belongs to another account" -e OWNER_EMAIL=typo@example.com
check "and makes no empty account" is "$(q "SELECT count(*) FROM public.identities WHERE email_address = 'typo@example.com'")" 0
docker exec -u 0 $APP sh -c 'echo broken > /data/oauth2-signing-key.pem'
check "a damaged signing key is replaced" again "Claude has to be connected again"
check "and Probo starts with the new one" bash -c 'for i in $(seq 60); do curl -fs "$1/api/connect/v1/oauth2/jwks" | grep -q kid && exit; sleep 1; done; exit 1' _ "$BASE"
logs+=$(docker logs $APP 2>&1)
check "no password or key in the logs" no_secret "$logs"

# With the kind of address Railway gives, so with secure cookies, on an empty database
docker exec $DB psql -U postgres -XqAt -c "CREATE DATABASE fresh" >/dev/null
grep -v -e COOKIE_SECURE -e PROBOD_BASE_URL "$tmp/env" > "$tmp/env-railway"
railway() {
  docker run -d --name ock-test-bad-railway --network $NET --memory 600m --env-file "$tmp/env-railway" -e RAILWAY_PUBLIC_DOMAIN=ock-test.up.railway.app \
    -e PROBOD_OAUTH2_SERVER_SIGNING_KEY="$key" -e DATABASE_URL="${good%railway}fresh" "$@" $IMG >/dev/null
  for i in $(seq 60); do docker logs ock-test-bad-railway 2>&1 | grep -q -e "Settings are complete" -e "SETUP PROBLEM" && break; sleep 1; done
}
railway
check "accounts and company are created behind a Railway address" both "$(docker logs ock-test-bad-railway 2>&1)" "Created the company" "Settings are complete"
docker rm -fv ock-test-bad-railway >/dev/null
docker exec $DB psql -U postgres -d fresh -XqAt -c "SET session_replication_role = replica" -c "DELETE FROM organizations" >/dev/null
railway -e OWNER_PASSWORD=another-password-1234
check "Probo still starts when the only company is gone and the password has changed" both "$(docker logs ock-test-bad-railway 2>&1)" "There is no company" "Settings are complete"
docker rm -fv ock-test-bad-railway >/dev/null

check "Probo does not contact Let's Encrypt" no_letsencrypt "$logs"

echo "$passed passed, $failed failed"
[ $failed = 0 ]
