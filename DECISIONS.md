# Decisions log

One entry per decision. **Status** is either **Agreed with mentor** (Daksh Bhuva, with where it is recorded) or **Proposed** (made by the team or by the assistant helping the team, not yet confirmed by the mentor). As of 2026-12-07 **no decision below has a recorded mentor sign-off**, so every status is "Proposed"; where the project brief already says something, that is noted as evidence, not as agreement. Update the status and add the date and place of the confirmation when the mentor answers.

| ID | Decision | Date | Choice | Status |
|---|---|---|---|---|
| D-01 | Where pack curation lives | 2026-10-23 (built 2026-10-30) | FWAPI | Proposed |
| D-02 | JSON mode with the PDF file part | 2026-10-30 | `json_object` JSON mode first, automatic text fallback | Proposed (technically verified) |
| D-03 | Static instruction and legal text | 2026-10-23 (committed 2026-10-30) | Copy verbatim into a `content` component | Proposed (verbatim rule is from the brief) |
| D-04 | Office-use sections | not decided | No special handling yet | Proposed (open question) |
| D-05 | Where import jobs are kept | 2026-10-23 | In memory, 2-hour expiry | Proposed |
| D-06 | Dev auth bypass guard | 2026-10-30 | Flag that makes the API refuse to start in production | Proposed |
| D-07 | Where the code lives | 2026-10-30 | Separate public repo `Santhosh642003/test-capstone`, branch `capstone/form-ingestion` | Proposed |

---

## D-01 Curation location

- **Date:** recommended in `frontend/AI_PLAN.md` on 2026-10-23; built in commit `15c6625` on 2026-10-30.
- **Context:** the brief puts pack curation (`/packs`) in `FieldworkerMIS` and the model call in `FWAPI`, and asks the team to decide the LLM location with the mentor in week 2. `FieldworkerMIS` was not available to us.
- **Options:** (a) `FieldworkerMIS`, as the brief lists it; (b) `FWAPI` for everything, under `/task_form/packs/admin` and `/task_form/import`.
- **Choice:** (b). One codebase holds the model key, the rate-limit helper and the auth check; the MIS front end needs no new API.
- **Consequences:** moving curation later is a copy of the curation half of `backend/helpers/form_packs.js` plus the SQL migration. MIS signs in against the prod Azure AD registration while FWAPI checks its own environment's token (see D-06), so calling the dev API from MIS still needs a decision.
- **Status:** **Proposed.** No mentor answer recorded. Open question 1 in `backend/FORM_INGESTION.md`.

## D-02 JSON mode together with the PDF file part

- **Date:** 2026-10-30, verified the same day.
- **Context:** the brief asks to use the model's JSON or structured-output mode if the Azure OpenAI deployment supports it. It was unknown whether `gpt-4.1` accepts `response_format` together with a PDF `file` part.
- **Options:** (a) JSON mode (`response_format: json_object`) with the PDF part; (b) JSON requested only in the prompt (the `sdr.js` precedent); (c) `json_schema` structured outputs (not tried).
- **Choice:** (a) first, with an automatic retry as (b) only if the deployment answers HTTP 400 mentioning `response_format` or JSON mode. Which mode ran is recorded in the result and printed by `smoke:model`.
- **Evidence:** the team's `smoke:model` run on 2026-10-30 against the real `gpt-4.1` deployment: JSON mode accepted with the PDF part, 1 call, 24 s, 1,351 + 1,937 tokens, valid draft. The response is saved in `frontend/src/demo/realDraft.js`. The fallback branch is unit-tested but has never fired on the real deployment.
- **Status:** **Proposed.** Matches the brief's instruction (section 5.1); no mentor review of the result is recorded. Verified on one deployment only.

## D-03 Static instruction and legal text

- **Date:** written into the prompt on 2026-10-23, committed 2026-10-30 (`ff-0.1.0`).
- **Context:** forms contain printed instructions and legal or consent wording that the person filling the form must see unchanged.
- **Options:** (a) drop it; (b) summarise it; (c) copy it verbatim into a Form.io `content` component; (d) copy it verbatim into an `htmlelement` component.
- **Choice:** (c). The prompt says to copy instruction and legal text verbatim into `content` components and never summarise or reword it.
- **Evidence:** in the real run the instruction line and the consent paragraph came back as `content` components with the text intact. One printed line break stayed in the HTML as a literal `\n`, which is cosmetic.
- **Status:** the **verbatim, do-not-summarise rule is the mentor's** (brief section 5.2, "Instructions / legal text: htmlelement or content, keep verbatim"). Choosing `content` over `htmlelement` is **Proposed**.

## D-04 Office-use sections

- **Date:** no decision has been made.
- **Context:** many state forms have a block marked "for office use only" that the person filling the form does not complete. Nothing in the code, prompt, eval or docs mentions these sections (searched on 2026-12-07), so the model converts them like any other section.
- **Options:** (a) convert like any section (current behaviour by default); (b) skip them; (c) convert them but mark them hidden or staff-only in the customer form; (d) convert them and flag them for the reviewer.
- **Choice:** none. Do not treat (a) as an agreed decision.
- **Status:** **Proposed, open question for the mentor.** Test it on the real forms collected for the gold set (including the A7UIR incident report) before choosing.

## D-05 Import jobs kept in memory

- **Date:** 2026-10-23.
- **Context:** a model call can run longer than the App Service 230 s request limit, so the upload returns a job id and the front end polls. The brief leaves the storage open.
- **Options:** (a) in memory with a 2-hour expiry, at most 3 running, readable only by the uploader; (b) a `form_import_job` table; (c) in memory plus blob storage.
- **Choice:** (a). No schema change, and nothing sensitive persists.
- **Consequences:** a server restart fails any import in flight and the engineer re-uploads; several app instances would not share jobs. Revisit if either happens.
- **Status:** **Proposed.** Open question 4 in `backend/FORM_INGESTION.md`.

## D-06 Dev auth bypass guard

- **Date:** 2026-10-30, added for the first real run at the team's request.
- **Context:** the import and pack-curation routes require an Azure AD token and a database lookup, which blocks local runs (`e2e:import`, `serve:import`).
- **Options:** (a) no bypass, so local runs need a real token and SQL; (b) a bypass flag that is silently ignored in production; (c) a bypass flag that makes the module throw on load in production, so the API will not start.
- **Choice:** (c). `DEV_AUTH_BYPASS=true` gives a fixed MIS-admin identity on the MIS-only routes. The module throws when `NODE_ENV=production`, or when `FW_ENV` is `prod` or unset (`config.js` treats unset as prod). Each bypassed request is logged as a warning and carries an `X-Dev-Auth-Bypass: true` header. Customer-side pack routes never use it. `serve:import` and `e2e:import` enable it for their own process only and bind to localhost.
- **Evidence:** `backend/test/devAuthBypass.test.js` (on, off, refused in production).
- **Status:** **Proposed.** Needs a security review before anyone enables it in a shared environment.

## D-07 Repository location

- **Date:** 2026-10-30.
- **Context:** the brief says work happens on a `capstone/form-ingestion` branch in each sponsor repo (MIS repos off `main`; FWAPI, FWApp and DB Schema off `develop`), with one final pull request per repo after mentor review. We were given zip copies of two of those repos, not access to them.
- **Options:** (a) branches in the sponsor repos; (b) one new combined repo with `frontend/` and `backend/` folders on a branch with the same name.
- **Choice:** (b): `https://github.com/Santhosh642003/test-capstone`, branch `capstone/form-ingestion`, nothing on `main` and no pull requests.
- **Consequences:** the repo is **public** and contains FieldWorker's original code. Commit `15c6625` still contains a Metabase signing key and a New Relic key that were hardcoded in the original code; the working tree now reads them from environment variables, but the keys remain in the git history and must be rotated by FieldWorker. The sponsor-repo branches and the final pull requests still have to be created.
- **Status:** **Proposed, and probably not acceptable to the sponsor as is.** Ask whether the repo should be made private and how the work should be moved into the sponsor repos.

---

## Decisions made in practice but not yet logged

- Prompt version `ff-0.1.0`, and prompts kept in a credential-free module (`helpers/formIngestionPrompts.js`) with a generated document (2026-10-30).
- Long PDFs are split into 5-page chunks that run in order (2026-10-23).
- Table columns the model does not list inherit the table's page and confidence (2026-10-30).
- Plain demo mode refuses a PDF it cannot convert; live mode sends it to the real model through a local API (2026-11-06).
- Hardcoded Metabase and New Relic keys moved to environment variables, with a test that fails on key-like literals (2026-12-07).
