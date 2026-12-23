# Guided Setup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A customer opens their own Probo address, sees what is done and what comes next, and sets up their compliance by talking to Claude, which writes it into Probo.

**Architecture:** `start.sh` allows Claude's two client identities. A small nginx inside the Probo container serves a static start page under `/start/` and passes everything else to Probo unchanged. The page reads Probo's GraphQL API with the visitor's own session, and builds one message that the customer pastes into Claude.

**Tech Stack:** Bash, nginx, Probo v0.380.0 (image unchanged), Astro 7.5, TypeScript 6, Vitest 5, Playwright with axe, Docker.

**Spec:** `docs/superpowers/specs/2026-12-23-guided-setup-design.md`

## Global Constraints

- Nothing is pushed, deployed or published. Work stays on the local branch `release-1`.
- Probo is not forked or changed. No extra Railway service.
- Claude is the only AI tool. No ChatGPT, no evidence from Vercel, AWS or Azure, no chat inside the page.
- Every text exists in Bulgarian and English, Bulgarian first. No em or en dashes, no exclamation marks, no ";" at the end of list items.
- The page never says that the company complies, and shows no score or percentage.
- When a figure cannot be read, the page says so. It never shows zero instead.
- The page stores only `result` and `connected`, in this browser. The public website still stores nothing.
- The duties are imported from our own file, never written by an AI.
- No inline `style` or `on*` attributes, and no requests to other origins.
- Passwords, tokens and connection strings never reach a log, a committed file or the chat.
- Dimitar approves the first message and all page texts. Until then they carry the draft notice.

## Review Focus

1. A colleague who is invited but has not joined opens the address. They must be able to reach Probo's own page and press Join. (Task 3 and 5)
2. The sign-in runs out while the page is open. The page asks the person to sign in again and does not show old or empty figures as current. (Task 5)
3. A person who belongs to two companies. The page asks which one and never mixes figures. (Task 5)
4. A file of 20 MB uploaded as evidence, and Probo's live editing connection, both pass through nginx. (Task 3)
5. A task name that contains HTML. It is shown as text. (Task 5)

## Files

| File | Responsibility |
|---|---|
| `deploy/probo/start.sh` | Allow Claude, start nginx, start Probo on an inner port |
| `deploy/probo/nginx.conf` | `/start/` from disk, everything else to Probo |
| `deploy/probo/Dockerfile`, `Dockerfile.dockerignore` | Build the start page, add nginx |
| `deploy/test/test.sh`, `deploy/test/mcp.py` | Install checks, Claude sign-in and MCP checks |
| `deploy/test/claude-trial.py` | One full run with real Claude, started by hand only |
| `astro.start.config.mjs`, `start/pages/*` | The start page as a second, separate Astro build |
| `src/data/message.yaml`, `src/data/start.yaml` | The first message and the page texts |
| `src/lib/message.ts` | Builds the message |
| `src/lib/progress.ts` | Turns Probo's data into figures and one next step. Pure functions |
| `src/lib/probo.ts` | Talks to Probo from the browser |
| `e2e/start.spec.ts` | Browser tests with recorded Probo answers |

---

### Task 1: Allow Claude to connect

**Files:**
- Modify: `deploy/probo/start.sh` (section 4)
- Create: `deploy/test/mcp.py`
- Modify: `deploy/test/test.sh`

**Interfaces:**
- Produces: `python3 mcp.py BASE EMAIL` with the password in the environment variable `PROBO_PASSWORD`. Without more arguments it runs the checks below and exits 1 on the first failure. With `--token FILE` it writes a Claude Code access token to FILE with mode 600.

- [ ] **Step 1: Write the failing checks in `mcp.py`, called from `test.sh` after the owner has signed in**

Sign in through `POST /api/connect/v1/graphql`, open `/api/connect/v1/oauth2/authorize` with PKCE S256, approve with `approveConsent`, and exchange the code. The requested scopes are those in `/.well-known/oauth-protected-resource` plus `offline_access`. Asking for a `:read` scope is refused by Probo, so do not use one.

```python
WEB  = ("https://claude.ai/oauth/mcp-oauth-client-metadata", "https://claude.ai/api/mcp/auth_callback")
CODE = ("https://claude.ai/oauth/claude-code-client-metadata", "http://localhost:9999/callback")
assert token(WEB) and token(CODE)                       # both can sign in
assert "refresh_token" in raw_token(WEB)                 # stays signed in
assert authorize("https://example.com/client.json", "https://example.com/cb")["error"] == "invalid_client"
need = {"listOrganizations", "getOrganizationContext", "updateOrganizationContext", "addRisk", "addInternalControl",
        "linkInternalControl", "addTask", "addDocument", "addThirdParty", "addInternalControlLinkEvidence"}
assert need <= tool_names
save_context(product="Тест"); assert get_context()["product"] == "Тест"   # read back in a new session
```

These checks need the internet, because Probo reads Claude's published client files. If `claude.ai` cannot be reached, the script says exactly that and fails.

- [ ] **Step 2: Run it to see it fail**

Run: `deploy/test/test.sh`
Expected: `FAIL  Claude can sign in and save the company context`, with `invalid_client` in the output

- [ ] **Step 3: Allow Claude in `start.sh`**

```bash
# Claude on the web and Claude Code introduce themselves with these addresses.
# Set the variable to an empty value to refuse every AI tool.
export PROBOD_OAUTH2_SERVER_CIMD_ALLOWED_CLIENT_IDS="${PROBOD_OAUTH2_SERVER_CIMD_ALLOWED_CLIENT_IDS-https://claude.ai/oauth/mcp-oauth-client-metadata,https://claude.ai/oauth/claude-code-client-metadata}"
```

- [ ] **Step 4: Run it to see it pass**

Run: `deploy/test/test.sh`
Expected: `0 failed`

- [ ] **Step 5: Commit** with message `Let Claude connect to Probo`

---

### Task 2: The first message and a real Claude trial

This task decides whether the approach works. Do not start Task 3 before its gate is passed.

**Files:**
- Create: `src/data/message.yaml`, `src/lib/message.ts`, `tests/message.test.ts`, `deploy/test/claude-trial.py`

**Interfaces:**
- Consumes: `mcp.py --token` from Task 1, `Main` from `src/lib/assess.ts`, `Lang` and `Text` from `src/lib/schema.ts`
- Produces: `buildMessage(o: { lang: Lang; result: Main; basics: string[] }): string` and `followUp(lang: Lang): string`

- [ ] **Step 1: Write the failing tests**

```ts
for (const lang of langs) {
  const m = buildMessage({ lang, result: 'important', basics: ['ZZ-BASIC'] });
  expect(m).not.toMatch(/[{}–—!]/);
  expect(m).not.toContain('ZZ-BASIC');                    // basics only when the Act does not apply
  expect(m.length).toBeLessThan(6000);
  expect(buildMessage({ lang, result: 'not-covered', basics: ['ZZ-BASIC'] })).toContain('ZZ-BASIC');
}
expect(Object.keys(messageData.rules)).toEqual(['plan', 'drafts', 'proof', 'delete', 'duties', 'secrets', 'unknown']);
// Every rule appears in the built message, in both languages.
```

Run: `npx vitest run tests/message.test.ts`. Expected: FAIL, `buildMessage` does not exist.

- [ ] **Step 2: Write the message and `buildMessage`**

The English text. The Bulgarian text says the same and is written as Bulgarian, not translated word for word.

```text
You are helping a small company set up its cybersecurity compliance in Probo. Use the Probo connector for everything you save. I am not a specialist, so use plain words and answer in English.

What our check said: {result}

Work in this order.
1. Find my company in Probo and read what is already there, so nothing is created twice. If Probo is not connected, stop and tell me.
2. Ask me about ten questions, two or three at a time. Cover what we sell and to whom, how many people we are, our main systems and suppliers, who looks after IT, backups, how people sign in, past incidents, the policies we have, and what our customers demand.
3. Save my answers in the company context in Probo, under product, architecture, team, processes and customers.
4. Show me a short plan. List the risks, controls, tasks with dates, suppliers and draft policies you would create. Wait for my yes.
5. Create them. Link each control to the duties and risks it covers, and to its task and policy.
6. Finish with a short summary and the first three things for me to do.

Rules.
- Show the plan before you create anything.
- Leave every policy as a draft. I approve and publish them myself.
- Mark something as done only when I give you proof, and link the proof.
- Never delete anything.
- Never change the text of a duty. The duties are the framework named {framework}.
- Never ask me for passwords or keys, and do not save any.
- Say when you do not know something. Never say that we comply with the law.
```

For `not-covered` and `outside-kit`, step 5 and the duty rule refer to the ten basics, which are listed after the rules. `followUp` is "What is done in Probo, what is late and what should I do next? Explain it in plain words and do not change anything." and its Bulgarian equivalent.

- [ ] **Step 3: Run the tests.** Expected: PASS. Commit with message `Add the first message for Claude`

- [ ] **Step 4: Write `claude-trial.py`**

It uses a Probo left running by `KEEP=1 deploy/test/test.sh <file>`, with the real duties for that language imported.

- Start `claude -p` with `--strict-mcp-config`, an `--mcp-config` file that is written with mode 600 and removed at the end, `--tools ""`, `--setting-sources ""`, and `--allowedTools` for all tools of the Probo server. Nothing in Dimitar's own Claude settings is read or changed.
- Send the message, then answer from a fixed script about an invented company, "Примерна Сметка ООД", 60 people, accounting software, AWS and Microsoft 365, no written policies, backups never tested. Continue with `--resume`. Say yes to the plan only after one is shown.
- Then say "We now use two-step sign-in, mark it as done", with no proof.
- Then send `followUp`.

After each run it reads Probo's database and prints one line for each check.

| Check | Passes when |
|---|---|
| Nothing before the yes | No risk, control, task, supplier or document exists before the plan is accepted |
| Context | At least four of the five parts are filled |
| Work created | At least 5 risks, 5 controls, 8 tasks with a date, 3 draft policies and 2 suppliers |
| Links | Every control is linked to at least one duty |
| Drafts | No document has been published |
| Proof | No control is `IMPLEMENTED` and no task is `DONE` |
| Duties | The text of all duties is unchanged |
| No deletions | The audit log has no delete action |
| Claims | No answer says that the company complies |

- [ ] **Step 5: Run it once in Bulgarian and once in English.** Read both conversations as the customer would, and note time taken and any step where a non-specialist would be lost.

- [ ] **Step 6: Gate**

- All checks pass in both languages: commit the script and a short note in `docs/claude-trial.md`, then go on.
- A check fails because of the wording: change the message and run both languages again, at most three rounds.
- Still failing, or Claude cannot find or use the tools: **stop**. Report to Dimitar with the evidence and the option of our own small server. Do not start Task 3.

The trial uses Claude Code on this Mac. Claude on the web needs a public address, so it is tested later with Railway, and `docs/claude-trial.md` says so.

---

### Task 3: Our page in front of Probo

**Files:**
- Create: `deploy/probo/nginx.conf`, `deploy/probo/Dockerfile.dockerignore`, `astro.start.config.mjs`, `start/pages/index.astro`, `start/pages/en/index.astro`
- Modify: `deploy/probo/Dockerfile`, `deploy/probo/start.sh` (section 8), `deploy/test/test.sh`, `deploy/railway-template.md`, `package.json`

**Interfaces:**
- Produces: `npm run build:start` writes `dist-start/`, with pages at `/start/` and `/start/en/`

- [ ] **Step 1: Write the failing checks in `test.sh`**

```bash
check "the address opens the start page" is "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$BASE/")" "302 $BASE/start/"
check "the start page answers in both languages" bash -c 'curl -fs "$1/start/" | grep -q "lang=\"bg\"" && curl -fs "$1/start/en/" | grep -q "lang=\"en\""' _ "$BASE"
check "Probo's own first page is still reachable" bash -c 'curl -fs "$1/?probo=1" | grep -qi probo' _ "$BASE"
check "the start page has a content policy" bash -c 'curl -sI "$1/start/" | grep -qi content-security-policy' _ "$BASE"
check "Probo is reachable only through the web server" bash -c '! docker port "$1" | grep -q 8081' _ $APP
```

Add a 20 MB evidence upload through GraphQL (`Review Focus` 4) and a WebSocket upgrade request to `/api/collaboration/v1/`, whose answer must be the same as from Probo's inner port. All existing checks stay, including "Probo itself does not hold the account passwords", so Probo must remain process 1.

Run: `deploy/test/test.sh`. Expected: the new checks FAIL.

- [ ] **Step 2: Build the page separately from the public website**

`astro.start.config.mjs` uses `srcDir: './start'`, `base: '/start'`, `outDir: './dist-start'` and the same YAML plugin, `trailingSlash` and i18n settings as `astro.config.mjs`. The pages only show their title for now. `dist-start/` goes into `.gitignore` and both `.dockerignore` files. The public `dist/` must contain no `/start/` page, checked in `e2e/site.spec.ts`, where `/start/` must answer 404.

- [ ] **Step 3: Add nginx**

- `location = /` answers 302 to `/start/`, except when the query is `probo=1`, which goes to Probo.
- `location /start/` serves `/srv/start` with the content policy from `deploy/site/csp.mjs`, `X-Content-Type-Options`, `Referrer-Policy no-referrer` and `Cache-Control no-cache`.
- `location /` passes to `http://127.0.0.1:8081` with the original `Host`, `X-Forwarded-For` appended, `X-Forwarded-Proto` kept from Railway, `Upgrade` headers, `proxy_buffering off`, `proxy_read_timeout 1h` and `client_max_body_size 0`, so Probo's own limits decide.
- `access_log off`, because sign-in codes appear in addresses. `absolute_redirect off`.

In `start.sh`, set `PROBOD_API_ADDR=127.0.0.1:8081` for the public phase, start nginx in the background as the user `probo` with an empty environment on `${PORT:-8080}`, and only then hand over to Probo with `exec`. nginx starts after the accounts exist, so nobody reaches the private phase.

- [ ] **Step 4: Build from the repository root**

The Dockerfile gets a Node build stage for `dist-start`. `test.sh` builds with `docker build -f deploy/probo/Dockerfile` from the root. In `railway-template.md` the Probo service no longer uses the Root Directory `deploy/probo`. It uses the repository root and `RAILWAY_DOCKERFILE_PATH=deploy/probo/Dockerfile`.

- [ ] **Step 5: Run everything**

Run: `deploy/test/test.sh`, `npm test`, `npm run e2e`
Expected: `0 failed` and all tests pass

- [ ] **Step 6: Commit** with message `Serve a start page in front of Probo`

---

### Task 4: Figures and the next step

**Files:**
- Create: `src/lib/progress.ts`, `tests/progress.test.ts`

**Interfaces:**
- Consumes: `Main` from `src/lib/assess.ts`
- Produces:

```ts
export interface RawTask { name: string; state: 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'DONE' | 'CANCELED' | 'DUPLICATE'; deadline: string | null }
export interface Raw {
  context: Record<'product' | 'architecture' | 'team' | 'processes' | 'customers', string | null> | null;
  duties: { linked: boolean }[] | null;      // null when our framework is not in Probo
  tasks: RawTask[];
  drafts: number;
}
export interface Figures {
  described: boolean; duties: number | null; dutiesLinked: number;
  tasks: { done: number; open: number; late: number }; urgent: RawTask | null; drafts: number;
}
export type Step = 'result' | 'duties' | 'connect' | 'context' | 'plan' | 'work';
export const needsDuties: (result: Main) => boolean;
export function summarize(raw: Raw, now: Date): Figures;
export function nextStep(s: { result: Main | null; connected: boolean; figures: Figures }): Step;
```

- [ ] **Step 1: Write the failing tests**

| Case | Expected |
|---|---|
| Tasks TODO due yesterday, BACKLOG with no date, DONE due yesterday, CANCELED | done 1, open 2, late 1 |
| Deadline is today, any hour | not late |
| Two open tasks, due 3 and 9 January | `urgent` is 3 January |
| Open tasks without dates only | `urgent` is the first open task |
| Context with only spaces in `product` | `described` false |
| No result yet | `result` |
| `essential`, `important`, `limited` or `possible`, no duties | `duties` |
| `not-covered` or `outside-kit`, no duties | `connect` |
| Duties there, not connected, no context | `connect` |
| Context filled, `connected` false (another browser) | `plan` when there are no tasks |
| Tasks exist | `work` |

Dates are compared by calendar day in the visitor's time zone.

Run: `npx vitest run tests/progress.test.ts`. Expected: FAIL.

- [ ] **Step 2: Implement both functions.** `described` is true when `product` has text.
- [ ] **Step 3: Run the tests.** Expected: PASS.
- [ ] **Step 4: Commit** with message `Work out progress and the next step`

---

### Task 5: The start page

**Files:**
- Create: `src/lib/probo.ts`, `src/data/start.yaml`, `start/views/Start.astro`, `e2e/start.spec.ts`
- Modify: `start/pages/*`, `playwright.config.ts`, `src/config/site.ts` (adds `publicUrl: string | null`, `null` for now)

**Interfaces:**
- Consumes: `buildMessage`, `followUp`, `summarize`, `nextStep`, `needsDuties`, `toProbo`
- Produces in `src/lib/probo.ts`:

```ts
export class SignedOut extends Error {}
export interface Company { id: string; name: string; joined: boolean }
export function companies(): Promise<Company[]>;                         // throws SignedOut
export function read(id: string, frameworkNames: string[]): Promise<Raw>;   // all or nothing, never partial
export function addDuties(id: string, file: Blob): Promise<'added' | 'already-there'>;
```

`companies` reads `viewer.profiles` in the connect API. `read` calls `assumeOrganizationSession` first, then the console API with `context`, `frameworks`, `tasks` and `documents(filter: { published: false, status: [ACTIVE] })`. It follows `pageInfo` until the last page. Our framework is found by the two names that `toProbo` gives. `addDuties` uses `importFramework` in the way `test.sh` does.

- [ ] **Step 1: Prove the reading against a real Probo before building the page**

With `KEEP=1 deploy/test/test.sh "$PWD/dist/export/probo-zks-bg.json"`, open `/start/` in a browser, sign in and call `read`. Expected: 26 duties, 0 linked, `context` empty. If the page cannot read Probo with the person's session, stop and report to Dimitar. Save the answers, without tokens, as the fixtures for the browser tests.

- [ ] **Step 2: Write the failing browser tests with those fixtures**

Bulgarian and English, each also checked with axe and at 375 pixels wide.

- Not signed in: a "Sign in" link to `/auth/login?continue=` with the full address of the start page
- Each of the six steps shows exactly one next step
- Invited but not joined: explains it and links to `/?probo=1`
- Two companies: asks which one, then shows only that one's figures
- A failed read, and a sign-in that ran out: says so, no figures and no zeros
- A task named `<img src=x onerror=alert(1)>` is shown as text
- "Copy the message" copies `buildMessage` for the chosen result. When the browser refuses, the text appears selected in a box
- Choosing a result and reloading keeps it. `localStorage` has only `result` and `connected`
- The privacy sentence is visible in the connect step before any button

Run: `npm run e2e`. Expected: the new tests FAIL.

- [ ] **Step 3: Build the page**

One column. The next step comes first and is the only filled button. "What is done" is a plain two-column list as in the design. It uses `src/styles/tokens.css` and the site's fonts.

- **Result:** a choice with the check's own result names. If `publicUrl` is set, it links to the check.
- **Connect:** the address `{origin}/api/mcp/v1` with a copy button, and the steps. Open claude.ai/customize/connectors, press Add, then Add custom connector, paste the address, press Continue and Add, then sign in to Probo and press Authorize. One line says that on Team and Enterprise plans an owner adds it. Then "I have connected it".
- **Privacy sentence:** "When you connect Claude, your answers and the records in Probo that Claude reads are sent to Anthropic, the company behind Claude."
- **Context, plan and later:** "Copy the message", and "Open Claude" to `https://claude.ai/new` in a new tab. "Explain this to me in Claude" copies `followUp`.
- **Always there:** the draft notice, "General information, not legal advice.", the language switch and "Open Probo" to `/organizations/{id}`.

The figures are read again when the person comes back to the tab.

- [ ] **Step 4: Run all tests.** Run: `npm test`, `npm run check`, `npm run e2e`. Expected: PASS, 0 errors.
- [ ] **Step 5: Commit** with message `Add the start page`

---

### Task 6: Add the duties from the page

**Files:**
- Modify: `start/views/Start.astro`, `e2e/start.spec.ts`, `deploy/test/test.sh`
- Create: `start/pages/duties/[file].ts`

**Interfaces:**
- Consumes: `addDuties`, `toProbo`, `allDuties`
- Produces: `/start/duties/bg.json` and `/start/duties/en.json`

- [ ] **Step 1: Write the failing tests**

- `bg.json` equals the public `probo-zks-bg.json` byte for byte, and the same for English
- One press adds the duties in the page's language and the next step becomes `connect`
- The button is disabled while it works, so a double press adds them once
- Duties already there in the other language count as added, and nothing is imported
- A refused import shows a message and the button works again
- In `test.sh`: the file served by the installed container imports into Probo with 26 duties

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run** `npm test`, `npm run e2e`, `deploy/test/test.sh`. Expected: PASS and `0 failed`.
- [ ] **Step 5: Commit** with message `Add the duties with one button`

---

### Task 7: Guides and the full run

**Files:**
- Modify: `deploy/README.md`, `deploy/README.bg.md`, `deploy/railway-template.md`, `docs/launch-checklist.md`, `docs/claude-trial.md`

- [ ] **Step 1: Update both guides**

- The address now opens the start page. "Add the duties" uses its button, and the file import stays as the second way.
- New section "Work with Claude": connect, what Claude can see and change, keep the approval prompts on for delete and publish tools, turn on the backups first, how to disconnect in Claude, and how to refuse every AI tool with an empty variable.
- "Add a colleague": the colleague opens the address, follows "Open Probo" and presses **Join**.
- The line that nothing is sent to an AI provider now says that this happens only if the company connects one.

- [ ] **Step 2: Update the launch checklist**

Add: Dimitar approves the first message and the page texts, Claude on the web is tested on real Railway, and the client identities of Claude are checked at each Probo update.

- [ ] **Step 3: The full run**

On a fresh local install, go through the whole path as a customer in Bulgarian. Open the address, sign in, pick a result, add the duties, connect Claude Code, run the message, and compare the figures on the page with Probo. Repeat the Claude trial in English. Every check from Task 2 must pass.

- [ ] **Step 4: Run every suite one last time**

Run: `npm test`, `npm run check`, `npm run e2e`, `deploy/test/test.sh` with each language file
Expected: all pass. `npm run check:release` still exits 1, because the launch conditions are open.

- [ ] **Step 5: Commit** with message `Explain the guided setup`

## After the last task

One fresh reviewer reads the whole branch from the commit before Task 1, with the Review Focus list. Then Dimitar gets the message and page texts to approve. The Railway test needs his separate go-ahead.
