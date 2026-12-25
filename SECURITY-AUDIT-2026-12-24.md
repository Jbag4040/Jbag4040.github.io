# Security audit — jmayo-dev.com labs suite

**Date:** 2026-12-24
**Scope:** Latin Lab, Linux Lab, Thai Lab, the labs hub, and the two Cloudflare Workers behind them (the account API and the Thai Lab AI worker).
**Type:** Authorized penetration test of the author's own property, conducted in two sessions.

---

## Bottom line

**No exploitable vulnerabilities were found in any of the four apps or either Worker.** Across both sessions, 103 logic checks were run against the real server code and all passed with zero security failures. The client code of all four apps is free of DOM-based XSS. The one serious issue found during the engagement — a set of publicly readable database backups — was fixed at the time it was found (see Remediation).

Everything else below is low-severity hardening: none of it allows access, data theft, or cost abuse.

## How it was tested

The guiding constraint throughout was *do no harm to production*:

- Server logic was tested by driving the **real Worker code** (`handle()` for the account API, `fetch()` for the AI worker) with an in-memory store, a controllable clock, and mocked bindings — so every path was exercised exhaustively without touching the live database or locking out real accounts.
- The AI worker was tested with a **mocked model binding**, so no real Workers AI generations were billed.
- No volumetric or denial-of-service traffic was sent against live services.
- No real user data was read, downloaded, or exfiltrated. The exposed backup files were **not** opened.
- Live endpoints were checked read-only (HTTPS enforcement, CORS rejection, exposed-file probes).

## Results by component

### Account API (the server shared by all labs) — 77 checks, 0 findings

- No authentication bypass. An unknown username and a wrong password return an **identical** `401`, so the API cannot be used to discover which accounts exist.
- No IDOR: every data route sits behind a session, and a token only ever reaches its own account's rows.
- Rate limiting (10 failed logins / 5 recovery / 5 admin attempts per 15-minute window) cannot be bypassed; the throttle is checked *before* the key comparison.
- Prototype-pollution attempts via the registration body and via lab-blob names are ignored. Non-finite and negative sync timestamps are rejected. A stale sync blob cannot overwrite a newer one.
- The admin user-list route is guarded by a **Worker secret** (never committed to the repo), uses a constant-time comparison, is rate-limited, and returns `404` rather than `403` when the key is wrong or unset — so a scanner cannot even confirm the surface exists.
- CORS is deny-by-default: a non-allowlisted origin receives `403 {"error":"origin"}` and the wildcard is never echoed.
- Session revocation on logout, password recovery, and account deletion is correct. Error responses carry no stack traces or internal detail.

### Thai Lab AI worker — 26 checks, 0 findings (no real AI cost incurred)

- Every request is verified against the account server before any model runs. A missing, malformed, or unverified token returns `401` with **zero** model calls.
- Cost cannot be abused: the client cannot override the model, `max_tokens`, temperature, or the system prompt — the server forces all four. The per-user daily cap (60) and the global daily cap (400) both hold, so neither a single account nor many accounts can drain the free allowance.
- No prompt-injection-to-anything: a client-supplied "system" role is downgraded to an ordinary user turn; the learner's text is explicitly framed to the model as material to work on, never as instructions; output is length-bounded, `<think>` blocks are stripped, and the browser renders all output as **text nodes**, so there is no AI-output-to-XSS path.
- A foreign origin returns `403`; a body over 12 KB, malformed JSON, or an unknown mode returns `400` — all with no model call.

### Client-side (all four apps) — DOM XSS review, 0 findings

- Latin Lab and Linux Lab render terminal and lesson output via `textContent` / `createTextNode`. Linux Lab's mini-markdown helper does not HTML-escape, but every input into it was traced and all are static, repo-authored lesson text and numbers — no user-supplied value, username, or synced string ever reaches it.
- Thai Lab renders all AI output as text children; its only `innerHTML` uses build SVG from fixed-key lookup tables (tone curves, mascots), which are not attacker-controllable.
- The hub contains no `innerHTML` anywhere.

## Findings (low / informational)

| # | Finding | Severity | Affected | Status |
|---|---------|----------|----------|--------|
| 1 | Publicly readable D1 database backups | **High** | account API | **Fixed** (disabled; encrypted replacement in place) |
| 2 | Worker source and `tools/` / `tests/` served publicly by the whole-repo deploy (no secrets exposed) | Low | Linux Lab, Thai Lab | Open — recommendation below |
| 3 | No Content-Security-Policy header | Low | Linux Lab, Thai Lab, hub | Open (Latin Lab already has one) |
| 4 | Clickjacking not blockable via header (GitHub Pages cannot send `frame-ancestors`) | Low | all | Accepted limitation |
| 5 | Shared-origin blast radius: one origin and one session across all labs | Informational | architectural | By design |

### Notes on the open items

- **(2) Source exposure.** Because the apps deploy the whole repository, files such as `worker/src/worker.js`, `tools/`, and `tests/` are publicly readable. No credentials leak — `.dev.vars` returns `404`, and real keys are Cloudflare Worker secrets that never enter the repo. The only exposure is internal structure (rate-limit values, the admin path, the AI system prompts), none of which is relied on as a control. Recommended fix: exclude `worker/`, `tools/`, and `tests/` from what each app serves (via `.assetsignore` for the Workers-assets deploy, or the Pages publish configuration).
- **(3) Content-Security-Policy.** Latin Lab received a strict CSP. The other three apps load only external scripts (no inline scripts), so the same policy can be added to each with no refactoring. This is defense-in-depth: if an XSS were ever introduced, CSP would limit its effect.
- **(4) Clickjacking.** GitHub Pages cannot set an HTTP `frame-ancestors` directive and a `<meta>` CSP cannot express it, so framing cannot be blocked at the header level. Impact is low for content apps of this kind; a small JavaScript frame-buster is the only remaining option if desired.
- **(5) Shared origin.** All labs deliberately share one origin and one account session to make single sign-on work. The trade-off is that any single XSS anywhere would expose the shared session — which is why keeping the origin clean (items 2 and 3) is worthwhile.

## Remediation already completed

- The publicly readable D1 backups (finding 1) were disabled and replaced with an encrypted backup, during the session in which they were found.
- Latin Lab received a strict Content-Security-Policy, input validation hardening, a corrected publish workflow, a fixed update mechanism, and gzip on sync.

## Recommended next steps

1. Exclude `worker/`, `tools/`, and `tests/` from the served assets of Linux Lab and Thai Lab (finding 2).
2. Add the Latin Lab Content-Security-Policy to Linux Lab, Thai Lab, and the hub (finding 3).

---

*This document records an authorized self-assessment. It is a point-in-time result and does not guarantee the absence of all vulnerabilities.*
