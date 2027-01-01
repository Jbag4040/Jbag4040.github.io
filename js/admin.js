/* jmayo-dev Labs © 2026 Jonathan Philip Mayo. All rights reserved. */
/* Console for the shared account server.
 *
 * What opens this page and what opens the data are two different things, deliberately:
 *
 *   AMIN*3030, typed at any of the three sign-in screens, sets a flag in sessionStorage. That flag
 *   unlocks the lessons in THAT browser and puts the link to this page in the account strip. It is
 *   a string in a public repository, so it is worth exactly as much as a public string: it cannot
 *   reach anybody's data, and it is not checked here.
 *
 *   The list below comes from GET /api/admin/users, which is behind ADMIN_KEY — a Worker secret,
 *   set with `wrangler secret put ADMIN_KEY` and never committed. Without it the endpoint answers
 *   404 and this page shows nothing. The key is typed here, kept for the tab, and sent to the labs
 *   API and nowhere else.
 */
(function () {
  'use strict';

  var API_BASE = 'https://linux-lab-api.jmayo-dev.workers.dev';
  var KEY_STORE = 'labs-admin-key';

  /* The dev server, for working on this without touching the live database.
     Same override the labs use, so one setting points everything at localhost. */
  try {
    var dev = localStorage.getItem('linuxlab-dev-api');
    if (dev) API_BASE = dev;
  } catch (e) { /* private mode */ }
  if (window.LINUXLAB_API) API_BASE = window.LINUXLAB_API;

  var $ = function (id) { return document.getElementById(id); };
  var form = $('keyform'), panel = $('panel'), err = $('keyerr'), input = $('adminkey');
  var tbody = $('users').querySelector('tbody');

  var getKey = function () { try { return sessionStorage.getItem(KEY_STORE) || ''; } catch (e) { return ''; } };
  var putKey = function (k) { try { sessionStorage.setItem(KEY_STORE, k); } catch (e) { /* private mode */ } };
  var dropKey = function () { try { sessionStorage.removeItem(KEY_STORE); } catch (e) { /* nothing to drop */ } };

  /* ── formatting ────────────────────────────────────────────────────────────────────────────── */

  /* Dates are shown as a day, not a timestamp: the question this page answers is "is this account
     being used", and a day answers it without pretending to a precision nobody needs. */
  function day(ms) {
    if (!ms) return '—';
    var d = new Date(ms);
    if (isNaN(d)) return '—';
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function ago(ms) {
    if (!ms) return '—';
    var mins = Math.round((Date.now() - ms) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return mins + (mins === 1 ? ' min ago' : ' mins ago');
    var hrs = Math.round(mins / 60);
    if (hrs < 24) return hrs + (hrs === 1 ? ' hour ago' : ' hours ago');
    var days = Math.round(hrs / 24);
    if (days < 30) return days + (days === 1 ? ' day ago' : ' days ago');
    return day(ms);
  }

  /* A regional-indicator flag beside the code, where the browser can draw one. Decorative: the
     two letters are the data, and they are what a screen reader is given. */
  function flag(cc) {
    if (!cc || cc.length !== 2) return '';
    return String.fromCodePoint(0x1F1E6 + cc.charCodeAt(0) - 65, 0x1F1E6 + cc.charCodeAt(1) - 65);
  }

  function cell(row, text, cls) {
    var td = document.createElement('td');
    if (cls) td.className = cls;
    td.textContent = text;
    row.appendChild(td);
    return td;
  }

  /* ── rendering ─────────────────────────────────────────────────────────────────────────────── */

  function render(data) {
    var users = data.users || [];
    tbody.replaceChildren();

    if (!users.length) {
      var empty = document.createElement('tr');
      var td = document.createElement('td');
      td.colSpan = 7; td.className = 'adm-empty';
      td.textContent = 'No accounts yet.';
      empty.appendChild(td); tbody.appendChild(empty);
    }

    users.forEach(function (u) {
      var tr = document.createElement('tr');
      cell(tr, u.user, 'adm-name');

      var cc = u.country || null;
      var td = cell(tr, cc || '—', 'adm-cc');
      if (cc) {
        td.textContent = '';
        var f = document.createElement('span');
        f.setAttribute('aria-hidden', 'true');
        f.textContent = flag(cc) + ' ';
        td.append(f, document.createTextNode(cc));
      }

      cell(tr, String(u.lessons), 'adm-num');
      cell(tr, String(u.practice), 'adm-num');
      cell(tr, u.chapter || '—', 'adm-at');
      cell(tr, day(u.created));
      cell(tr, ago(u.seen));
      tbody.appendChild(tr);
    });

    /* A count of distinct countries is the one aggregate worth stating; per-country tallies on a
       handful of users would just be a roundabout way of naming individuals. */
    var seenCC = {}, n = 0;
    users.forEach(function (u) { if (u.country && !seenCC[u.country]) { seenCC[u.country] = 1; n++; } });
    var active = users.filter(function (u) { return u.seen && Date.now() - u.seen < 30 * 86400000; }).length;
    $('summary').textContent =
      users.length + (users.length === 1 ? ' account' : ' accounts') +
      ' · ' + active + ' active in the last 30 days' +
      (n ? ' · ' + n + (n === 1 ? ' country' : ' countries') : '');
  }

  /* Reports about mistakes in the labs (worker/src/reports.js in the Linux Lab repository). The text comes from
     strangers, so it only ever goes into textContent. */
  var KINDS = { wrong: 'Not correct', broken: 'Does not work', unclear: 'Not understood', translation: 'Translation', other: 'Other' };
  function renderReports(list) {
    var ul = $('reports'); ul.replaceChildren();
    $('repsum').textContent = list.length ? list.length + (list.length === 1 ? ' report' : ' reports') : 'No reports.';
    list.forEach(function (r) {
      var li = document.createElement('li'), head = document.createElement('p'), text = document.createElement('p'), del = document.createElement('button');
      head.className = 'adm-rhead'; text.className = 'adm-rtext';
      var b = document.createElement('b'); b.textContent = (r.lab === 'windows' ? 'Windows Lab' : 'Linux Lab') + ': ' + (r.item || 'no lesson');
      head.append(b, document.createTextNode(' \u00b7 ' + (KINDS[r.kind] || r.kind) + ' \u00b7 ' + (r.lang || '') + ' \u00b7 ' + day(r.at) + ' \u00b7 version ' + (r.version || '?')));
      text.textContent = r.text;
      del.type = 'button'; del.className = 'quiet'; del.textContent = 'Delete';
      del.addEventListener('click', function () {
        del.disabled = true;
        fetch(API_BASE + '/api/admin/reports?id=' + encodeURIComponent(r.id), { method: 'DELETE', headers: { authorization: 'Bearer ' + getKey() } })
          .then(function (res) { if (!res.ok) throw new Error(); loadReports(getKey()); })
          .catch(function () { del.disabled = false; del.textContent = 'Could not delete. Try again'; });
      });
      li.append(head, text, del); ul.appendChild(li);
    });
  }
  function loadReports(key) {
    return fetch(API_BASE + '/api/admin/reports', { headers: { authorization: 'Bearer ' + key } })
      .then(function (res) { if (!res.ok) throw new Error(); return res.json(); })
      .then(function (d) { renderReports(d.reports || []); })
      .catch(function () { $('repsum').textContent = 'The reports could not be loaded.'; });
  }

  /* ── loading ───────────────────────────────────────────────────────────────────────────────── */

  function load(key, onBad) {
    err.textContent = '';
    return fetch(API_BASE + '/api/admin/users', { headers: { authorization: 'Bearer ' + key } })
      .then(function (res) {
        if (res.status === 429) throw new Error('Too many attempts. Wait fifteen minutes and try again.');
        /* The endpoint answers 404 both for a wrong key and for no ADMIN_KEY on the Worker — it
           does not distinguish, on purpose. Say both possibilities rather than guess. */
        if (res.status === 404) throw new Error('That key was not accepted, or no ADMIN_KEY is set on the Worker.');
        if (!res.ok) throw new Error('The API answered ' + res.status + '.');
        return res.json();
      })
      .then(function (data) {
        putKey(key);
        form.hidden = true;
        panel.hidden = false;
        render(data);
        loadReports(key);
      })
      .catch(function (ex) {
        err.textContent = /Failed to fetch|NetworkError/i.test(ex.message)
          ? 'Could not reach the labs API.' : ex.message;
        if (onBad) onBad();
      });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var k = input.value.trim();
    if (!k) { err.textContent = 'Type the admin key.'; return; }
    var go = form.querySelector('button');
    go.disabled = true;
    load(k, null).then(function () { go.disabled = false; input.value = ''; });
  });

  $('again').addEventListener('click', function () { load(getKey()); });

  $('forget').addEventListener('click', function () {
    dropKey();
    tbody.replaceChildren();
    $('reports').replaceChildren(); $('repsum').textContent = '';
    $('summary').textContent = '';
    panel.hidden = true;
    form.hidden = false;
    input.focus();
  });

  /* A key already in this tab opens the page straight away; a stale one drops back to the form. */
  var held = getKey();
  if (held) load(held, function () { dropKey(); form.hidden = false; panel.hidden = true; });
  else input.focus();
})();
