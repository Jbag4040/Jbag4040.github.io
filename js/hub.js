/* jmayo-dev Labs © 2026 Jonathan Philip Mayo. All rights reserved. */
/* Labs hub — the account lives here.
 *
 * The four labs with accounts are served from this same origin (jmayo-dev.com/linux-lab/, /Latin-Lab/,
 * /Thai-Lab/ and /spanish-lab/), so they share one localStorage. That is what makes a single account work across
 * them: the session written here, or by any lab, is read by the others. Windows Lab (/Windows-Lab/)
 * has no accounts: its progress stays in the browser, under its own key.
 *
 * The account machinery itself belongs to Linux Lab. Rather than keep a third copy of it,
 * this page imports the module straight from /linux-lab/ — same origin, so there is nothing
 * to vendor and nothing that can drift out of step. */
(function () {
  'use strict';

  var SESSION_KEY = 'linuxlab-session';     // { user, token, remote }
  var QUEUE_KEY = 'linuxlab-pending';       // progress that has not reached the server yet
  var API_BASE = 'https://linux-lab-api.jmayo-dev.workers.dev';
  var AUTH_MODULE = '/linux-lab/js/auth.js';

  var USER_RE = /^[a-z_][a-z0-9_-]{0,19}$/;
  var MIN_PASSWORD = 8;

  /* ── the maintenance logins ───────────────────────────────────────────────────────
     Linux Lab has always handled these in its own sign-in screen, before the username is
     lowercased and before anything reaches the account server. When sign-in moved here,
     they were not carried across, so typing AMIN*3030 at this form got "use lowercase
     letters" — the * fails USER_RE — and, worse, signing in here at all made Linux Lab
     skip its own screen, so the box that did understand them became unreachable.

     They are checked here first, exactly as Linux Lab checks them: compared before the
     lowercase, with the password field ignored. A match sets a flag the labs read.

     The flag lives in sessionStorage, not localStorage, so admin mode dies with the tab
     rather than lingering on a shared machine. It is NOT a session: it carries no token,
     the server knows nothing about it, and no lab saves progress while it is set.

     It unlocks content in the browser you are sitting at and nothing else. Anything that
     shows other people's data is behind a real server-side key — see admin.html. */
  var ADMIN_FLAG = 'labs-admin';
  var MAINTENANCE = {
    'AMIN*3030': { kind: 'admin', label: 'Admin mode: everything is unlocked' },
    'DEADHAND*235958': { kind: 'vet', label: 'Veteran login: the bonus scenario is open' },
  };

  function setMaintenance(kind) {
    try { sessionStorage.setItem(ADMIN_FLAG, kind); } catch (e) { /* private mode: admin is simply unavailable */ }
  }
  function maintenanceKind() {
    try { return sessionStorage.getItem(ADMIN_FLAG) || null; } catch (e) { return null; }
  }
  function clearMaintenance() {
    try { sessionStorage.removeItem(ADMIN_FLAG); } catch (e) { /* nothing to clear */ }
  }

  var ERRORS = {
    userBad: 'Use lowercase letters, numbers, - or _, starting with a letter or _ (max 20).',
    userTaken: 'That username is taken. Try another one.',
    signinBad: 'That username and password do not match.',
    recoverBad: 'That recovery phrase does not match that username.',
    passShort: 'Use a password of at least 8 characters.',
    tooMany: 'Too many attempts. Wait about fifteen minutes and try again.',
    offline: 'Cannot reach the account server. Check your connection and try again.',
    session: 'Your session has expired. Sign in again.',
    bad: 'Something in that request was not right. Try again.'
  };
  var errorFor = function (code) {
    return ERRORS[code] || 'The account server had a problem. Try again in a moment.';
  };

  var strip = document.getElementById('account');
  var box = document.getElementById('signinbox');
  var body = document.getElementById('sbbody');
  var title = document.getElementById('sbtitle');

  var mode = 'signin';     // signin | signup | recover
  var phrase = null;       // the six words, shown once after signing up
  var authP = null;

  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function drop(k) { try { localStorage.removeItem(k); } catch (e) { /* private mode */ } }
  function session() {
    try { return JSON.parse(read(SESSION_KEY) || 'null'); } catch (e) { return null; }
  }

  function node(tag, attrs, kids) {
    var n = document.createElement(tag);
    for (var k in attrs) if (attrs[k] != null) {
      if (k === 'class') n.className = attrs[k];
      else if (k.indexOf('on') === 0 && typeof attrs[k] === 'function') n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) {
      if (c == null) return;
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return n;
  }

  /* The account module, loaded from Linux Lab on first use. */
  function auth() {
    if (!authP) {
      authP = import(AUTH_MODULE)
        .then(function (m) { return m.createAuth({ onState: renderStrip }); })
        .catch(function (err) { authP = null; throw err; });
    }
    return authP;
  }

  /* ---------------------------------------------------------------- the header strip */

  function signOut(btn) {
    var s = session();
    btn.disabled = true;
    btn.textContent = 'Signing out…';

    // Tell the server first so the token dies there too, but never let a slow or absent
    // server trap someone in a signed-in state they asked to leave.
    var done = function () { drop(SESSION_KEY); drop(QUEUE_KEY); renderStrip(); };
    if (!s || !s.token || !s.remote) return done();

    var giveUp = setTimeout(done, 4000);
    fetch(API_BASE + '/api/logout', {
      method: 'POST', cache: 'no-store',
      headers: { authorization: 'Bearer ' + s.token }
    }).catch(function () { /* offline: the local session still goes */ })
      .then(function () { clearTimeout(giveUp); done(); });
  }

  function renderStrip() {
    if (!strip) return;
    var s = session();

    /* Maintenance mode is shown in place of the account, and says plainly that nothing is
       being saved, so it can never be mistaken for being signed in. */
    var kind = maintenanceKind();
    if (kind) {
      var leave = node('button', { type: 'button' }, ['Leave admin mode']);
      leave.addEventListener('click', function () { clearMaintenance(); renderStrip(); });
      var bits = [
        node('span', { class: 'dot admin', 'aria-hidden': 'true' }, []),
        node('span', {}, [kind === 'vet' ? 'Veteran login' : 'Admin mode', ' \u00b7 nothing is saved']),
      ];
      if (kind === 'admin') {
        bits.push(node('a', { class: 'adminlink', href: 'admin.html' }, ['Console']));
      }
      bits.push(leave);
      strip.replaceChildren.apply(strip, bits);
      return;
    }

    if (s && s.user) {
      var out = node('button', { type: 'button' }, ['Sign out']);
      out.addEventListener('click', function () { signOut(out); });
      strip.replaceChildren(
        node('span', { class: 'dot', 'aria-hidden': 'true' }, []),
        node('span', {}, ['Signed in as ', node('span', { class: 'who' }, [s.user])]),
        out
      );
    } else {
      strip.replaceChildren(
        node('span', { class: 'dot off', 'aria-hidden': 'true' }, []),
        node('span', {}, ['Not signed in']),
        node('button', { type: 'button', onclick: function () { open('signin'); } }, ['Sign in'])
      );
    }
  }

  /* ---------------------------------------------------------------- the sign-in dialog */

  function open(which) {
    mode = which || 'signin';
    phrase = null;
    renderDialog();
    if (!box.open) box.showModal();
  }

  function renderDialog() {
    if (phrase) {
      title.textContent = 'Write these six words down';
      body.replaceChildren(
        node('p', { class: 'sb-note' }, ['They are the only way back into the account if the password is forgotten. They are shown once.']),
        node('p', { class: 'sb-phrase' }, [phrase]),
        node('button', {
          class: 'sb-go', type: 'button',
          onclick: function () { phrase = null; box.close(); renderStrip(); }
        }, ['I’ve written them down'])
      );
      return;
    }

    // The tabs already say sign in / create account, so the heading names the thing itself.
    title.textContent = mode === 'recover' ? 'Recover your account' : 'Your account';

    var err = node('p', { class: 'sb-err', role: 'alert' }, []);
    var user = node('input', { id: 'sbuser', name: 'username', maxlength: '20', autocomplete: 'username', autocapitalize: 'off', spellcheck: 'false' }, []);
    var pass = node('input', { id: 'sbpass', name: 'password', type: 'password', maxlength: '200', autocomplete: mode === 'signin' ? 'current-password' : 'new-password' }, []);
    var words = mode === 'recover'
      ? node('input', { id: 'sbphrase', name: 'phrase', autocomplete: 'off' }, []) : null;

    var go = node('button', { class: 'sb-go', type: 'submit' },
      [mode === 'signup' ? 'Create account' : mode === 'recover' ? 'Reset password' : 'Sign in']);
    var label = go.textContent;

    var form = node('form', {
      onsubmit: function (e) {
        e.preventDefault();
        err.textContent = '';

        /* Before anything else, and before the lowercase: the two maintenance logins never
           reach the account server, so they cannot be registered, found in a user list or
           shut out by the rate limiter. */
        var typed = user.value.trim();
        if (Object.prototype.hasOwnProperty.call(MAINTENANCE, typed)) {
          setMaintenance(MAINTENANCE[typed].kind);
          box.close();
          renderStrip();
          return;
        }

        var u = user.value.trim().toLowerCase();
        if (!USER_RE.test(u)) { err.textContent = ERRORS.userBad; return; }
        if (mode !== 'signin' && pass.value.length < MIN_PASSWORD) { err.textContent = ERRORS.passShort; return; }
        if (mode === 'recover' && words.value.trim().split(/\s+/).length < 6) {
          err.textContent = 'Type your six-word recovery phrase.'; return;
        }
        go.disabled = true; go.textContent = 'Working…';

        auth().then(function (a) {
          if (mode === 'signup') return a.register(u, pass.value);
          if (mode === 'recover') return a.recover(u, words.value, pass.value);
          return a.signIn(u, pass.value);
        }).then(function (out) {
          if (mode === 'signup' && out && out.phrase) { phrase = out.phrase; renderDialog(); }
          else { box.close(); }
          renderStrip();
        }).catch(function (ex) {
          go.disabled = false; go.textContent = label;
          err.textContent = errorFor(ex && ex.code);
        });
      }
    }, [
      node('label', { for: 'sbuser' }, ['Username']), user,
      words ? node('label', { for: 'sbphrase' }, ['Six-word recovery phrase']) : null, words,
      node('label', { for: 'sbpass' }, [mode === 'signin' ? 'Password' : 'New password']), pass,
      go, err
    ]);

    var tabs = node('div', { class: 'sb-tabs', role: 'group', 'aria-label': 'Account' }, [
      node('button', { type: 'button', 'aria-pressed': String(mode === 'signin'), onclick: function () { mode = 'signin'; renderDialog(); } }, ['Sign in']),
      node('button', { type: 'button', 'aria-pressed': String(mode === 'signup'), onclick: function () { mode = 'signup'; renderDialog(); } }, ['Create account'])
    ]);

    var note = mode === 'recover'
      ? node('p', { class: 'sb-note' }, [node('button', { class: 'sb-link', type: 'button', onclick: function () { mode = 'signin'; renderDialog(); } }, ['Back to signing in'])])
      : node('p', { class: 'sb-note' }, [node('button', { class: 'sb-link', type: 'button', onclick: function () { mode = 'recover'; renderDialog(); } }, ['Forgot your password?'])]);

    body.replaceChildren(
      mode === 'recover' ? node('p', { class: 'sb-note' }, ['Your six words set a new password.']) : tabs,
      node('p', { class: 'sb-note' }, ['One account for Linux, Spanish, Thai and Latin Lab. No email needed.']),
      form, note);

    setTimeout(function () { user.focus(); }, 0);
  }

  /* ---------------------------------------------------------------- wiring */

  // A sign-in or sign-out in another tab, or in any lab, should show up here.
  window.addEventListener('storage', function (e) {
    if (!e.key || e.key === SESSION_KEY) renderStrip();
  });
  window.addEventListener('pageshow', renderStrip);
  if (box) box.addEventListener('close', function () { phrase = null; });

  renderStrip();
})();
