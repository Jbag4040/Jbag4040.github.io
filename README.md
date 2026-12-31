# jmayo-dev — labs hub

The page at the root of **jmayo-dev.com**: a chooser for the five labs, and the one place that
shows who is signed in across them.

The labs are in two sections that are never mixed:

| Section | Address | Labs |
| --- | --- | --- |
| Language Labs | `jmayo-dev.com/#language-labs` | Spanish, Thai, Latin |
| Computer Labs | `jmayo-dev.com/#computer-labs` | Linux, Windows |

Every lab's "Labs" button leads back to its own section, so keep the two ids. The labs themselves stay
at their addresses: people have installed Spanish Lab, Thai Lab and Latin Lab as apps, and an installed app belongs to
the address it was installed from. Moving a lab would leave those apps behind.

Plain HTML, CSS and one classic script. No build step, no dependencies — the same rule the
labs follow.

```
index.html        the chooser, and the sign-in dialog
admin.html        the account console (needs the Worker's admin key)
css/hub.css       neutral palette; each lab card supplies its own colour via --lab
js/hub.js         the session, the sign-in dialog, sign out, admin mode
js/admin.js       the console: asks for the key, fetches the list, draws the table
img/backdrop.svg  the drawn backdrop: a terminal, a Thai gable and a temple front
CNAME             jmayo-dev.com
```

## The backdrop

Two fixed layers behind the content, both set in `css/hub.css`. `body::before` is a colour
wash that brings each lab's hue in from its own side — indigo on the left, terracotta on the
right, teal from below. `body::after` draws `img/backdrop.svg` across the bottom of the page.

It is drawn rather than photographed so it costs one small file, stays sharp at any size and
needs no attribution. The drawing is masked to the lower half so the headline and cards sit on
clean ground, sized to the viewport so neither motif is ever cropped, and faded to 17% (26% in
dark mode, 12% on narrow screens).

To swap in a photograph instead, drop it in `img/` and change the `background` shorthand in
the `body::after` rule. Keep the mask and the opacity — they are what stop the backdrop
competing with the text.

## How the single account works

All the labs are served from **one origin**, so they share one `localStorage`:

| URL | Repo |
| --- | --- |
| `jmayo-dev.com/` | `Jbag4040.github.io` (this one) |
| `jmayo-dev.com/linux-lab/` | `Jbag4040/linux-lab` |
| `jmayo-dev.com/Latin-Lab/` | `Jbag4040/Latin-Lab` |
| `jmayo-dev.com/Thai-Lab/` | `Jbag4040/Thai-Lab` |
| `jmayo-dev.com/spanish-lab/` | `Jbag4040/spanish-lab` |
| `jmayo-dev.com/Windows-Lab/` | `Jbag4040/Windows-Lab` |

Sharing an origin is the whole mechanism. The session key `linuxlab-session`, written when you
sign in to any lab, is visible to the others and to this page. Nothing is passed between them
in a URL, and there is no third service to run.

The account itself belongs to Linux Lab — its Worker, its D1 database, its six-word recovery.
Latin Lab and Thai Lab do not reimplement any of that: `js/vendor/linuxlab/` in each holds a verbatim
copy of `linux-lab/js/{auth,config,words}.js`, so the same username and password work everywhere,
with the same PBKDF2 derivation and the same server.

**Keep that copy in step.** If you change any of those three files in `linux-lab`, copy them
across. They are vendored rather than imported precisely so no lab's deploy can break
another, but that cuts both ways.

## Deploying

The apex currently points at `linux-lab`, because that repo holds the `CNAME`. Moving it here
is what frees the root for this page.

1. Create a repo named exactly **`Jbag4040.github.io`** and push these files to it.
2. In that repo: **Settings → Pages**, set the custom domain to `jmayo-dev.com`. The `CNAME`
   file here already says so; the setting is what makes GitHub serve it.
3. Apply `linux-lab-integration.patch` to `Jbag4040/linux-lab`. It deletes that repo's `CNAME`
   and adds a "Labs" link to its header. Then clear the custom domain in **its** Pages settings.
4. Push the updated `Jbag4040/Latin-Lab`.

Between steps 2 and 3 the apex may resolve to either repo for a few minutes while DNS and
GitHub catch up. Do them together.

The Latin Lab, Thai Lab and Windows Lab paths are **case-sensitive**: the repos are `Latin-Lab`,
`Thai-Lab` and `Windows-Lab`, so the URLs are `/Latin-Lab/`, `/Thai-Lab/` and `/Windows-Lab/`, and the links here match that exactly.

## What is not shared yet

Windows Lab does not use the account. Its progress is kept in the browser (key `windows-lab`), and
its **Progress** button gives a code that carries it to another device.

Linux Lab syncs its progress to the Worker, so it follows you to another device. Latin Lab's
does not: the `progress` table in `worker/schema.sql` has Linux-Lab-shaped columns
(`tutorial`, `practice`, `chapter`, `pchapter`) and nowhere to put a Latin tally. So a signed-in
account carries your Latin progress on **that browser**, and a second device starts fresh.

Closing that gap is a small, separable change: add a `labs TEXT NOT NULL DEFAULT '{}'` column,
pass it through `worker/src/store.js` and the progress handler in `worker/src/worker.js`, and
have Latin Lab push its state into `labs.latin`. It needs a D1 migration and a Worker deploy,
which is why it is not in this change.

## Signing in

The **Sign in** button opens a dialog on this page: sign in, create an account, or reset a
password with the six-word phrase. You never have to enter a lab to get an account.

The machinery is not duplicated here. `js/hub.js` imports `/linux-lab/js/auth.js` directly —
same origin, so there is no third copy to keep in step and no way for this page to drift out
of sync with the lab that owns the accounts. The one cost is a hard-coded path: if the
`linux-lab` repo is ever renamed, change `AUTH_MODULE` at the top of `js/hub.js` and the
`/linux-lab/` link in `index.html`.

(Latin Lab cannot do the same, because it must keep working when served on its own from
`jbag4040.github.io/Latin-Lab/`, where there is no sibling `/linux-lab/`. That is why it
vendors the files instead.)

## Admin mode, and the console

Two different things, deliberately kept apart.

**`AMIN*3030`**, typed as the username at any of the three sign-in screens — this page, Linux Lab's
own screen, or Latin Lab's — sets `labs-admin` in `sessionStorage` and unlocks the courses in that
browser:

| | in admin mode |
| --- | --- |
| Linux Lab | starts in its existing admin mode, every lesson open |
| Latin Lab | every Via Rōmāna stage open, nothing written to `localStorage`, no profile created |
| Thai Lab | every lesson open without a prompt, nothing saved or synced |
| this page | the strip says "Admin mode · nothing is saved" and offers the console and a way out |

It is `sessionStorage`, so it dies with the tab, is never mistaken for a session, and carries no
token. Signing out, or the "Leave admin mode" button, clears it. Latin Lab suppresses every save
while it is set, so walking the whole course leaves nothing behind and disturbs no real profile.

The string is in a public repository, so it is worth exactly what a public string is worth: it
unlocks *content on one machine* and nothing else. It cannot reach anybody's data.

**The console** at `admin.html` is the other thing. It lists every account on the shared sign-in —
username, country, lessons finished, where they are up to, when they were last seen — and that is
other people's data, so it is behind a real secret:

```sh
cd linux-lab/worker && npx wrangler secret put ADMIN_KEY
```

The page asks for that key, keeps it in `sessionStorage` for the tab, and sends it to the labs API
and nowhere else. `AMIN*3030` is not accepted and neither is a session token. With no `ADMIN_KEY`
set on the Worker the endpoint answers 404 and the console shows nothing, which is the safe
default. See `linux-lab/worker/README.md` for the endpoint itself.

Location is a two-letter country code and nothing finer — whatever Cloudflare reports at the edge,
refreshed on each sign-in. No city, no region, and no IP address is stored or logged. Accounts that
predate the column, and anyone signing in against a local dev server, show a dash. Adding the column
to a database that already exists needs `migrations/0002-country.sql`; `schema.sql` will not do it.

## Security audit

An independent penetration test of the whole jmayo-dev.com labs suite on **24 December 2026** found **no exploitable vulnerabilities** across the four apps or either Cloudflare Worker: 103 checks against the real server code passed, and the client code is free of DOM-based XSS. The full write-up — methodology, results per component, and the low-severity hardening items — is in [SECURITY-AUDIT-2026-12-24.md](SECURITY-AUDIT-2026-12-24.md).
