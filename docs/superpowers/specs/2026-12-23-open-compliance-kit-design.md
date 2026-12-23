# Open Compliance Kit, release 1 design

Status: approved by Dimitar on 23 December 2026. "Open Compliance Kit" is a working name.

## Why

Many companies with small budgets cannot afford a consultant or a paid compliance platform. Free software such as Probo already exists. What is missing is plain guidance on what Bulgarian law asks of them, in their own language, in a form they can use straight away.

Dimitar wants to give this to the community for free.

## Who it is for

The owner, office manager or IT person of a Bulgarian company with roughly 10 to 250 people and no compliance specialist. They may be covered by the Cybersecurity Act (Закон за киберсигурност, "the Act"), or a larger customer may be sending them security questions.

## Release 1

1. **Applicability check.** A short web questionnaire that answers "does the Act apply to us, and as what?"
2. **Bulgarian law pack.** Every company duty in the Act explained in plain Bulgarian and English, with evidence examples and a low-cost way to meet it.

A visitor who is covered goes from the check to the pack. A visitor who is not covered gets a one-page list of security basics that customers usually ask suppliers for.

### Goals

- A non-specialist finishes the check in about five minutes.
- Every answer shows the article it rests on.
- The pack imports into an unmodified Probo, and also works as a web page and a printout for people who never install anything.
- It can be hosted for free and kept up to date by one person.

### Not in release 1

- Starter policies (release 2), the one-command Probo installer (release 3) and the DORA pack (release 4). Each gets its own design.
- Accounts, hosted Probo or storage of company data.
- Full guidance for public bodies, courts, and organisations covered only because they provide public services electronically or do critical research. The check recognises them and says the kit does not cover them yet.
- Any fork of Probo.

### What would make it a failure

- It tells a covered company that it is not covered.
- It reads like legal advice or a certificate of compliance.
- It goes out of date without saying so.
- It looks like a sales channel for certification.

## Approaches considered

| | Trade-off |
|---|---|
| **Static website generated from plain data files (chosen)** | Free to host, nothing to secure, answers never leave the browser. The content needs a small build step. |
| Spreadsheet or PDF | Fastest to publish. Branching questions are awkward and old copies keep circulating after the law changes. |
| Built into Probo | One tool. People must install Probo before learning whether they need it, and it would need a fork. |

Dimitar picked the open kit over a branded edition or a hosted service. The static website is a proposal inside that choice.

## Legal basis

Checked on 23 December 2026 against the consolidated Act on [lex.bg](https://lex.bg/bg/laws/ldoc/2137188253), which includes the amendments in State Gazette 17/2026 and 55/2026.

### How the check decides

| Question | Rule | Source |
|---|---|---|
| Is the company under Bulgarian jurisdiction? | Normally where it is established. Telecoms and listed digital providers have special rules. | Art. 27a |
| Is its activity listed? | 10 sectors in Annex I, 7 in Annex II | Annexes I and II |
| Is it medium-sized or larger? | Size test in the Small and Medium-sized Enterprises Act | Art. 4(2) |
| Is it covered at any size? | Public telecoms, trust services, top-level domain registries, DNS providers, critical entities, domain registration services | Art. 4(3)(а) to (в), 4(4), 4(5) |
| Could an authority bring it in below that size? | Only if its activity is listed in Annex I or II, and it is a sole provider of an essential service or its failure would seriously affect public safety, health or a sector | Art. 4(3)(г) to (ж) |
| Is it covered on another ground? | Critical research by educational institutions, and electronic administrative services provided by persons with public functions or organisations providing public services. Some of these are private. | Art. 4(6) to (8) |
| Was it already designated? | The check asks whether an authority has ever written to the company to designate it | Art. 4а(1)(5) and (7) |
| Does a sector law take over? | Equivalent sector rules apply in place of the matching parts of the Act | Art. 6а |

### Size test

Read on 23 December 2026 from the [SME Act](https://lex.bg/bg/laws/ldoc/2134682112), Art. 3 to 4в. Figures are annual averages for staff and euro for money.

- **Below medium** means under 50 staff, and turnover or assets of no more than 10 million.
- **Medium** means not "below medium", under 250 staff, and turnover of no more than 50 million or assets of no more than 43 million.
- **Above medium** means 250 staff or more, or turnover above 50 million together with assets above 43 million.
- The figures come from the previous financial year. A change of size counts only after two consecutive years (Art. 4б).
- Part-time and seasonal staff are converted to full-time equivalents (Art. 4в).
- Partner companies (25 to 50% ownership) and linked companies (control) affect the figures (Art. 4). The check asks whether any exist. If they do and the answer could change the size, the result is "possibly covered" and explains why.
- The Act refers only to Art. 3(1) of the SME Act, which sets the upper limits. The lower limit comes from Art. 3(2). This reading is an interpretation for the legal reviewer to confirm.
- Art. 4(2) of the Cybersecurity Act switches off the SME Act rule on state-controlled companies (Art. 4(9)), so state ownership does not change the size result.

**Essential** covers these groups (Art. 4а(1)).
- Annex I companies above the medium size limit
- Qualified trust service providers, top-level domain registries and DNS providers of any size
- Medium-sized public telecoms providers
- Critical entities
- Companies an authority has designated as essential
- Operators of essential services already designated when the amendments took effect

**Important** covers the other Annex I and II companies in scope (Art. 4а(2)).

### Results the check can give

Each company gets **one main result**, chosen in this order.

1. Outside the kit for now, for public bodies, courts and the Art. 4(6) to (8) groups with no other ground. The page says the Act does apply to them.
2. Likely essential
3. Likely important
4. Limited duties, for domain registration services that fall in no other group
5. Possibly covered
6. Probably not covered, with the supplier basics page

It can also get **any number of flags**.

- **Sector law.** Equivalent sector rules replace the matching parts of the Act, but the company keeps its classification (Art. 6а). Release 1 names only DORA.
- **Another country.** The company may fall under another EU member state's law (Art. 27а). The page tells it to check there and never shows a plain "not covered".
- **EU technical rules.** Commission Implementing Regulation (EU) 2024/2690 also applies to listed digital, cloud, managed IT and trust services. The page says its detailed requirements are not in release 1 and links to it.

**Small companies in a listed sector** get three plain questions. Are you the only provider of a service people depend on? Would an outage endanger safety or health? Has an authority written to you about this law? Three "no" answers give result 6 with a note that an authority can still designate the company. Any "yes" or "I don't know" gives result 5.

Elsewhere, an "I don't know" that could change the outcome also leads to result 5, never to result 6. There is one exception. If the company is covered either way and only the category is unclear, it gets "likely important" with a note that it may be essential, because "possibly covered" would understate its position. Every result says "likely" or "probably", because the authorities make the formal determination (Art. 16(3)(8)).

### What the pack contains

| Duty | Source |
|---|---|
| Management approves and oversees the measures | Art. 21(1) |
| Management training every two years, and training for staff | Art. 21(2) and (3) |
| Proportionate, risk-based measures | Art. 22(1) |
| The named measures, items 1 to 11, one entry each | Art. 22(2) |
| Supplier-specific weaknesses taken into account | Art. 22(3) |
| Corrective action when a gap is found | Art. 22(4) |
| Early warning within 24 hours | Art. 23(5)(1) |
| Incident notification within 72 hours, or 24 for trust services | Art. 23(5)(2) |
| Interim report on request | Art. 23(5)(3) |
| Final report within one month of the notification | Art. 23(5)(4) |
| If the incident is still open then, an interim report, and a final report within one month of resolving it | Art. 23(5)(5) |
| Telling affected customers about incidents and threats | Art. 23(2) and (4) |
| Company data from listed digital providers and domain registration services, within two months of starting | Art. 6(2) |
| Reporting changes in registered data within two weeks | Art. 6(3) |
| Notifying participation in information-sharing agreements | Art. 27г(4) |
| Domain registration data, for registries and registrars only | Art. 27в |

Item 12 of Art. 22(2) refers back to risk measures and reporting in general, so it appears as a note and not as a separate entry.

The pack also has a page on penalties.

- For breaches of Art. 22 and 23, essential entities face 25,000 euro up to the higher of 10 million euro or 2% of the group's worldwide turnover (Art. 29(2)).
- For the same breaches, important entities face 12,500 euro up to the higher of 7 million euro or 1.4% (Art. 29(3)).
- Managers face personal fines of 500 to 5,000 euro for breaching Art. 21 (Art. 29(4)).
- Ignoring a compulsory measure costs 2,500 to 12,000 euro, and up to 25,000 for a repeat (Art. 28).

**Supplier basics** is one web page and printout with about ten measures. They are the Art. 22(2) measures cut down for a company that is not covered, so they have a source that can be checked.

### Open legal points

- **Existing ordinance on minimum measures (Art. 3(2)).** The 2019 ordinance (State Gazette 59/2019, amended in 36/2022 and 47/2022) was read on 23 December 2026 from a copy that may not include later changes. Articles 3 to 35 set detailed duties such as a yearly review, a yearly internal audit, asset records, supplier contracts, access control, backups and continuity plans. Its Art. 1 names public bodies, operators of essential services, digital service providers and providers of electronic administrative services. It does not name the new "important" companies. The Act says it must be brought into line (§ 47(3)), and no updated text was found. The legal reviewer decides who is bound by it today. If newly covered companies are, its measures go into the pack before launch.
- **Second ordinance (Art. 3(3)).** It covers public telecoms, trust services, and postal and courier services, and was due on the same date (§ 47(2)). Until it applies, older telecoms security rules stay in force (§ 50). These companies see a notice saying so.
- **Method for identifying entities and the list of sector authorities.** Due after six months (§ 47). Neither was found. The site must not name a sector authority until this is confirmed.
- **EU changes to NIS 2** are still being negotiated.

## How it works

**One source of truth.** Each duty is one structured text file holding the article reference, the legal edition it was checked against, the review date, who it applies to, and the following in both languages.
- Short title
- What it means
- What to do on a small budget
- Example evidence
- Related ISO 27001 control numbers, numbers only

**Three outputs from the same files.**
1. Web pages in Bulgarian and English, with a print layout
2. Two Probo import files, one per language
3. A plain spreadsheet

**Probo import.** The file format is `id`, `name`, `description` and optional fields per control, as read in `ImportFrameworkRequest` in Probo. Descriptions stay under Probo's 5,000 character content limit. `best_practice` is set to false, because Probo otherwise marks imported controls as best practice and these are legal duties.

**The decision rules are data plus one small pure function,** kept apart from the page, so they can be tested and reviewed without reading interface code.

**Privacy.** Answers stay in the browser. There are no accounts, cookies or analytics.

**Look.** Dimitar asked for his own design. The colours, fonts and logo are swappable settings, so the final name does not hold up building. Bulgarian is the default language, with a switch to English.

## Quality and upkeep

- A table of example companies with expected results is tested on every change. It covers each result, each size boundary and each "any size" group.
- The Probo files are imported into a real Probo instance before each release.
- Claude drafts the content, Dimitar approves every entry, and a Bulgarian lawyer reviews the rules and the Bulgarian text. **Public launch waits for that review.** Until then the site is marked as a draft and is shared only with testers.
- Three people from small companies try the check before launch.
- Each page shows the legal edition and last review date. A visible warning appears automatically when a review is over six months old.
- Dimitar or a named volunteer checks the State Gazette monthly.

## Impartiality

- The kit offers general information, the same for everyone, with no one-to-one help.
- It states that using it gives no advantage in any certification.
- It has no enquiry form and no link to certification sales.

## Licensing

Proposed licences are Creative Commons Attribution 4.0 for the content and MIT for the code. All explanations are written from the legal texts. Nothing is copied from Comp AI, CISO Assistant or ISO standards.

## Publisher

Decided by Dimitar on 23 December 2026. The kit is published under a neutral project name with Dimitar as author. It has its own logo and colours, and Calibre is mentioned only on the About page. The final name is still to be chosen.

The legal review before public launch stays a firm condition. The reviewer has not been found yet.

## Calls made while writing this

- One main result plus flags, because the legal categories overlap
- Three plain questions for small companies in listed sectors, so that most of them get a useful answer
- No calculation of partner and linked company totals, to keep the check to five minutes
- The detail of Regulation 2024/2690 left for a later release, with a clear notice
- Supplier basics taken from Art. 22(2)

## Left to the builder

Website framework, file layout, page design details, test tools and free hosting provider.

## Addition: one-click deployment

Dimitar asked for this on 23 December 2026, while release 1 was being built. He asked for the customer's own Railway and Supabase accounts. It brings forward the Probo installer planned for release 3.

**Supabase does not work today.** Probo v0.380.0 needs Postgres 18 and Supabase offers 15 and 17. On Supabase's Postgres 17 image Probo stops after 629 of its 756 migrations. So the database runs in the company's own Railway project. Dimitar has not confirmed this change yet.

- A company presses one button, types its email address and gets Probo in its own Railway account. Nobody else hosts or sees the data.
- Probo is not forked. A small wrapper around its published image fixes what stops new installs, which is the missing signing key, the wrong sign-in address and the confirmation email that never arrives. It also refuses an unencrypted connection to a public database.
- When Supabase offers Postgres 18, only `DATABASE_URL` should have to change.
- The website needs no database. It can be hosted on Railway too, or on any free static host.
- The button stays hidden on the website until `deployUrl` is set, after the template has been published and tested with a real account.
