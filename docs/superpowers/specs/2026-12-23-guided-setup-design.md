# Guided setup with Claude, design

Status: written on 23 December 2026, waiting for Dimitar's approval. It builds on the [release 1 design](2026-12-23-open-compliance-kit-design.md).

## What Dimitar asked for

- Claude or another AI tool connects to the customer's own Probo, learns about the company, saves that as context and then creates the compliance work.
- Someone who opens the address lands on a page where they can start doing compliance, and which explains what is done.
- As easy as possible for the customer.
- No extra server to run.

## Who it is for

The same person as release 1. An owner, office manager or IT person with no compliance training, who has just pressed Deploy on Railway.

## What the customer sees

They open their own Probo address and sign in. The first page is ours, in Bulgarian with a switch to English.

```
+----------------------------------------------------------+
|  Your compliance                             BG | EN     |
|                                                          |
|  Next step                                               |
|  Tell Claude about your company.                         |
|  [ Copy the message ]   [ Open Claude ]                  |
|                                                          |
|  What is done                                            |
|  Company described            no                         |
|  Duties added                 26                         |
|  Duties with work linked      4 of 26                    |
|  Tasks                        3 done, 9 open, 1 late     |
|  Policies                     2 drafts wait for you      |
|                                                          |
|  [ Explain this to me in Claude ]     [ Open Probo ]     |
+----------------------------------------------------------+
```

The page always shows one next step.

| Order | Next step | Finished when |
|---|---|---|
| 1 | Check whether the Act applies to you | The person picks their result from the check |
| 2 | Add the duties | The duties are in Probo |
| 3 | Connect Claude | The person confirms it |
| 4 | Tell Claude about your company | The company context in Probo is filled in |
| 5 | Agree a plan and let Claude create it | Tasks exist in Probo |
| 6 | Work through the tasks and approve the policies | It stays here, and names the most urgent task |

If the Act probably does not apply, step 2 is skipped and the work uses the supplier basics.

"What is done" is counted from Probo each time the page opens. The words are fixed sentences, not written by an AI. The page never says that the company complies.

## Approaches considered

| | Trade-off |
|---|---|
| **Claude connects straight to Probo and follows our instructions (Dimitar's choice)** | Nothing extra to run. The AI can see all 480 Probo tools, and our safety rules are instructions, not locks. |
| Our own small MCP server in front of Probo | It could enforce the rules and offer about ten simple tools. One more thing to build, secure and update. |

For the start page:

| | Trade-off |
|---|---|
| **A page on the customer's own Probo address (proposed)** | Shows real progress and already knows the address to connect. It depends on parts of Probo that can change in an update. |
| A page on the public guide website | Simplest. It cannot see any progress. |
| A chat built into the page | No switching to Claude. It needs an AI key, its own server code and a bill for the customer. |

## The parts

1. **Allow Claude to connect.** `start.sh` sets `PROBOD_OAUTH2_SERVER_CIMD_ALLOWED_CLIENT_IDS` to the published addresses of Claude on the web and Claude Code. Without it Probo refuses both.
2. **The start page.** Static files served by a small web server inside the Probo container. It answers only the start page's own addresses and passes everything else to Probo unchanged. It is not a separate Railway service.
3. **The first message.** One text in each language that the customer copies into Claude. It holds the interview, the order of work and the rules below. The page fills in the check result.
4. **The guide.** New sections in both `README` files for connecting Claude, what it can see and how to disconnect it.

The page reads Probo with the person's own sign-in and stores nothing, apart from their check result and the confirmation in step 3. Those two are kept in the browser. The public website still stores nothing.

The duties are added by the page from our own file, not by the AI, so the approved legal text arrives word for word.

## What Claude does

1. Checks which company it is connected to and reads what is already there, so nothing is created twice.
2. Asks about ten questions, a few at a time. They cover what the company sells, its size, its systems and suppliers, who looks after IT, backups, sign-in, past incidents, existing policies and what its customers demand.
3. Saves the answers in Probo's company context, which has five parts for product, systems, team, processes and customers.
4. Shows a plan in plain words and waits for a yes.
5. Creates risks, controls, tasks with dates, suppliers and draft policies, and links them to the duties.
6. Finishes with a short summary and the first three things to do.

Coming back later, the person can ask "what is done?" or "what should I do next?". Claude reads Probo and answers from what is there.

## Rules in the message

- Show the plan before creating anything
- Leave policies as drafts, for a person to approve
- Mark something as done only when the customer gives proof, and link the proof
- Never delete anything
- Never change the text of a duty
- Never ask for or store passwords or keys
- Say when something is unknown, and never say that the company complies with the law

These are instructions, and an AI can still make a mistake. The guide tells customers to keep Claude's approval prompts on for delete and publish tools, and to turn on the database backups first. Probo's log records each change under the name of the person who signed in.

## Privacy

Connecting Claude means company answers and Probo records go to Anthropic. The start page says so before the connection, in one plain sentence. The guide's current line that nothing is sent to an AI provider changes to say this happens only if the customer connects one.

## What was proven on 23 December 2026

Tested on a temporary local copy of our install with Probo v0.380.0, using a script in place of Claude.

- Sign-in works for both Claude identities once the setting is there, and is refused without it.
- Company context is saved and can be read in a later session.
- All 26 duties, a risk, a control, a task, a supplier, a draft policy and an evidence link were created. The control was linked to the duty, risk, policy, task and evidence.
- Policies must be sent in Probo's own document format, which its tool description explains.

From Claude's documentation:

- Custom connectors work on Free, Pro, Max, Team and Enterprise plans. Free allows one.
- On Team and Enterprise an owner has to add the connector.
- Claude on the web needs a public address on port 443, which Railway gives.

## Not proven yet

- A real Claude working through the whole message, and coping with 480 tools
- The start page reading Probo with the person's sign-in
- Whether a web link can open Claude with the message already filled in. The copy button works either way
- Anything on real Railway

The first two are tried first. If Claude cannot cope with the tools, we stop and come back to the small server.

## Not included

- ChatGPT and other AI tools. Each needs its own sign-in check, so they come after Claude works
- Reading evidence from Vercel, AWS or Azure
- Hosting Probo anywhere other than Railway
- A chat inside the page
- Changes to Probo itself

## How it is tested

- The install test also checks that Claude is allowed, that an unknown AI client is still refused, that the start page opens and that Probo's own pages still work behind it.
- Browser tests cover each next step, an empty Probo, a person who is not signed in and a failed read. When figures cannot be read, the page says so and never shows zero.
- One full run with real Claude in Bulgarian and one in English, on an invented company. Afterwards we check that nothing was published, deleted or marked as done without proof.

## Conditions that stay

- The 26 duty texts need Dimitar's approval and the lawyer's review before customers use this.
- Dimitar approves the first message and the start page texts in both languages.
- Nothing goes online without his go-ahead.

## Calls made while writing this

- The start page is what people see first, and Probo is one click away
- The page shows counts and one next step, with no score or percentage
- Duties are added by the page, so an AI never rewrites legal text
- Claude is the only AI tool in the first version
