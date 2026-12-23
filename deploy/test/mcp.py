#!/usr/bin/env python3
"""Signs in to a test Probo the way Claude does and uses its MCP server.

  PROBO_PASSWORD=... mcp.py BASE EMAIL               run the checks
  PROBO_PASSWORD=... mcp.py BASE EMAIL --token FILE  save a Claude Code access token

The checks need the internet, because Probo reads Claude's published client files.
"""
import base64, hashlib, http.cookiejar, json, os, secrets, sys
import urllib.error, urllib.parse as up, urllib.request as ur

WEB = ("https://claude.ai/oauth/mcp-oauth-client-metadata", "https://claude.ai/api/mcp/auth_callback")
CODE = ("https://claude.ai/oauth/claude-code-client-metadata", "http://localhost:9999/callback")


class NoRedirect(ur.HTTPRedirectHandler):
    def redirect_request(self, *_):
        return None


def send(opener, url, data=None, headers=None):
    try:
        r = opener.open(ur.Request(url, data=data, headers=headers or {}), timeout=30)
    except urllib.error.HTTPError as e:
        r = e
    return r.status, {k.lower(): v for k, v in r.headers.items()}, r.read().decode()


class Probo:
    """A signed-in person, with one browser session."""

    def __init__(self, base, email, password):
        self.base = base
        self.anon = ur.build_opener(NoRedirect)
        self.person = ur.build_opener(NoRedirect, ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        self.gql("mutation($i:SignInInput!){signIn(input:$i){session{id}}}", {"email": email, "password": password})
        found = json.loads(send(self.anon, base + "/.well-known/oauth-protected-resource")[2])
        # Read-only scopes are refused for clients like Claude, so ask for what Probo offers.
        self.scope = " ".join(found["scopes_supported"]) + " offline_access"

    def gql(self, query, variables, api="connect"):
        body = json.dumps({"query": query, "variables": {"i": variables}}).encode()
        out = json.loads(send(self.person, f"{self.base}/api/{api}/v1/graphql", body,
                              {"Content-Type": "application/json", "Origin": self.base})[2])
        if out.get("errors"):
            raise RuntimeError(out["errors"][0]["message"])
        return out["data"]

    def authorize(self, client, redirect):
        """Returns (consent id, PKCE verifier), or raises with Probo's reason."""
        verifier = secrets.token_urlsafe(48)
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
        status, headers, body = send(self.person, self.base + "/api/connect/v1/oauth2/authorize?" + up.urlencode({
            "client_id": client, "redirect_uri": redirect, "response_type": "code", "scope": self.scope,
            "code_challenge": challenge, "code_challenge_method": "S256", "state": "x"}))
        asked = up.parse_qs(up.urlparse(headers.get("location", "")).query)
        if "consent_id" not in asked:
            raise PermissionError(f"{status} {headers.get('location', '')} {body}"[:300])
        return asked["consent_id"][0], verifier

    def token(self, client, redirect):
        consent, verifier = self.authorize(client, redirect)
        back = self.gql("mutation($i:ApproveConsentInput!){approveConsent(input:$i){redirectURL}}",
                        {"consentId": consent, "approved": True})["approveConsent"]["redirectURL"]
        code = up.parse_qs(up.urlparse(back).query)["code"][0]
        return json.loads(send(self.anon, self.base + "/api/connect/v1/oauth2/token", up.urlencode({
            "grant_type": "authorization_code", "code": code, "redirect_uri": redirect, "client_id": client,
            "code_verifier": verifier}).encode(), {"Content-Type": "application/x-www-form-urlencoded"})[2])


class Mcp:
    def __init__(self, probo, token):
        self.probo, self.n = probo, 0
        self.headers = {"Authorization": "Bearer " + token, "Content-Type": "application/json",
                        "Accept": "application/json, text/event-stream", "MCP-Protocol-Version": "2025-06-18"}
        self.rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {},
                                "clientInfo": {"name": "ock-test", "version": "1"}})
        self.rpc("notifications/initialized")

    def rpc(self, method, params=None):
        self.n += 1
        note = method.startswith("notifications/")
        message = {"jsonrpc": "2.0", "method": method} | ({} if note else {"id": self.n, "params": params or {}})
        _, headers, body = send(self.probo.anon, self.probo.base + "/api/mcp/v1", json.dumps(message).encode(), self.headers)
        if "mcp-session-id" in headers:
            self.headers["Mcp-Session-Id"] = headers["mcp-session-id"]
        if note:
            return None
        if not body.lstrip().startswith("{"):  # an event stream
            body = [line[5:] for line in body.splitlines() if line.startswith("data:")][-1]
        return json.loads(body)["result"]

    def call(self, name, **arguments):
        out = self.rpc("tools/call", {"name": name, "arguments": arguments})
        if out.get("isError"):
            raise RuntimeError(f"{name}: {json.dumps(out, ensure_ascii=False)[:300]}")
        return out.get("structuredContent")


def checks(probo):
    for client, _ in (WEB, CODE):
        try:
            assert json.load(ur.urlopen(ur.Request(client, headers={"User-Agent": "ock-test"}), timeout=15))["client_id"] == client
        except OSError as e:
            sys.exit(f"claude.ai cannot be reached, so Claude's sign-in cannot be tested: {e}")
    tokens = [probo.token(*c) for c in (WEB, CODE)]
    assert all("access_token" in t and "refresh_token" in t for t in tokens), "a sign-in gave no lasting token"
    try:
        probo.authorize("https://example.com/client.json", "https://example.com/cb")
        raise AssertionError("an unknown AI client was accepted")
    except PermissionError as e:
        assert "invalid_client" in str(e), e

    first = Mcp(probo, tokens[0]["access_token"])
    names = {t["name"] for t in first.rpc("tools/list")["tools"]}
    need = {"listOrganizations", "getOrganizationContext", "updateOrganizationContext", "addRisk", "addInternalControl",
            "linkInternalControl", "addTask", "addDocument", "addThirdParty", "addInternalControlLinkEvidence"}
    assert need <= names, f"tools are missing: {need - names}"
    org = first.call("listOrganizations")["organizations"][0]["id"]
    first.call("updateOrganizationContext", organization_id=org, product="Тест")
    second = Mcp(probo, tokens[1]["access_token"])  # a new session, as on another day
    assert "Тест" in json.dumps(second.call("getOrganizationContext", organization_id=org), ensure_ascii=False)


if __name__ == "__main__":
    person = Probo(sys.argv[1], sys.argv[2], os.environ["PROBO_PASSWORD"])
    if sys.argv[3:4] == ["--token"]:
        with open(os.open(sys.argv[4], os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as f:
            f.write(person.token(*CODE)["access_token"])
    else:
        checks(person)
