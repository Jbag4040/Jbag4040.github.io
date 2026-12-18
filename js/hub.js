/* Labs hub — shows who is signed in, and lets them sign out from here.
 *
 * Both labs are served from this same origin (jmayo-dev.com/linux-lab/ and
 * jmayo-dev.com/Latin-Lab/), so they share one localStorage. That is what makes a single
 * account work across them: the session written by either lab is the session read here.
 *
 * This page only reads the session and ends it. Creating accounts, recovering a password
 * and the rest of the account screens live inside the labs, where they belong. */
(function () {
  'use strict';

  var SESSION_KEY = 'linuxlab-session';     // { user, token, remote }
  var QUEUE_KEY = 'linuxlab-pending';       // progress that has not reached the server yet
  var API_BASE = 'https://linux-lab-api.jmayo-dev.workers.dev';
  var SIGNIN_AT = '/linux-lab/';            // where the account screens live

  var el = document.getElementById('account');

  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function drop(k) { try { localStorage.removeItem(k); } catch (e) { /* private mode */ } }
  function session() {
    try { return JSON.parse(read(SESSION_KEY) || 'null'); } catch (e) { return null; }
  }

  function node(tag, attrs, kids) {
    var n = document.createElement(tag);
    for (var k in attrs) if (attrs[k] != null) {
      if (k === 'class') n.className = attrs[k]; else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) {
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return n;
  }

  function signOut(btn) {
    var s = session();
    btn.disabled = true;
    btn.textContent = 'Signing out…';

    // Tell the server first so the token dies there too, but never let a slow or absent
    // server trap someone in a signed-in state they asked to leave.
    var done = function () { drop(SESSION_KEY); drop(QUEUE_KEY); render(); };
    if (!s || !s.token || !s.remote) return done();

    var give_up = setTimeout(done, 4000);
    fetch(API_BASE + '/api/logout', {
      method: 'POST', cache: 'no-store',
      headers: { authorization: 'Bearer ' + s.token }
    }).catch(function () { /* offline: the local session still goes */ })
      .then(function () { clearTimeout(give_up); done(); });
  }

  function render() {
    if (!el) return;
    var s = session();

    if (s && s.user) {
      var out = node('button', { type: 'button' }, ['Sign out']);
      out.addEventListener('click', function () { signOut(out); });
      el.replaceChildren(
        node('span', { class: 'dot', 'aria-hidden': 'true' }, []),
        node('span', {}, ['Signed in as ', node('span', { class: 'who' }, [s.user])]),
        out
      );
    } else {
      el.replaceChildren(
        node('span', { class: 'dot off', 'aria-hidden': 'true' }, []),
        node('span', {}, ['Not signed in']),
        node('a', { class: 'btn', href: SIGNIN_AT }, ['Sign in'])
      );
    }
  }

  // A sign-in or sign-out in another tab should show up here without a reload.
  window.addEventListener('storage', function (e) {
    if (!e.key || e.key === SESSION_KEY) render();
  });
  window.addEventListener('pageshow', render);

  render();
})();
