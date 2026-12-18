# jmayo-dev — labs hub

The page at the root of **jmayo-dev.com**: a chooser for the two labs, and the one place that
shows who is signed in across both.

Plain HTML, CSS and one classic script. No build step, no dependencies — the same rule the
two labs follow.

```
index.html      the chooser
css/hub.css     neutral palette; each lab card supplies its own colour via --lab
js/hub.js       reads the shared session, and ends it on sign out
CNAME           jmayo-dev.com
```

## How the single account works

Both labs are served from **one origin**, so they share one `localStorage`:

| URL | Repo |
| --- | --- |
| `jmayo-dev.com/` | `Jbag4040.github.io` (this one) |
| `jmayo-dev.com/linux-lab/` | `Jbag4040/linux-lab` |
| `jmayo-dev.com/Latin-Lab/` | `Jbag4040/Latin-Lab` |

Sharing an origin is the whole mechanism. The session key `linuxlab-session`, written when you
sign in to either lab, is visible to the other and to this page. Nothing is passed between them
in a URL, and there is no third service to run.

The account itself belongs to Linux Lab — its Worker, its D1 database, its six-word recovery.
Latin Lab does not reimplement any of that: `Latin-Lab/js/vendor/linuxlab/` holds a verbatim
copy of `linux-lab/js/{auth,config,words}.js`, so the same username and password work in both,
with the same PBKDF2 derivation and the same server.

**Keep that copy in step.** If you change any of those three files in `linux-lab`, copy them
across. They are vendored rather than imported precisely so neither lab's deploy can break the
other, but that cuts both ways.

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

The Latin Lab path is **case-sensitive**: the repo is `Latin-Lab`, so the URL is
`/Latin-Lab/`, and the links here match that exactly.

## What is not shared yet

Linux Lab syncs its progress to the Worker, so it follows you to another device. Latin Lab's
does not: the `progress` table in `worker/schema.sql` has Linux-Lab-shaped columns
(`tutorial`, `practice`, `chapter`, `pchapter`) and nowhere to put a Latin tally. So a signed-in
account carries your Latin progress on **that browser**, and a second device starts fresh.

Closing that gap is a small, separable change: add a `labs TEXT NOT NULL DEFAULT '{}'` column,
pass it through `worker/src/store.js` and the progress handler in `worker/src/worker.js`, and
have Latin Lab push its state into `labs.latin`. It needs a D1 migration and a Worker deploy,
which is why it is not in this change.

## Signing in from this page

There is no sign-in form here on purpose — account creation, password recovery and the rest
live inside the labs, in one place. The **Sign in** button sends you to Linux Lab, where those
screens are. Latin Lab's login screen offers the same account.
