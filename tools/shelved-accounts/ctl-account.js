/* Cardiology Teaching Lab: optional accounts and privacy-friendly usage counts.
   Loaded on every page by ctl-notice.js (and directly by account/ and stats/).

   Setup: see tools/ACCOUNTS-SETUP.md. Until SUPABASE_URL / SUPABASE_KEY / GOATCOUNTER
   are filled in, the matching feature is simply switched off.

   SUPABASE_KEY must be the *publishable* (anon) key. It is meant to be public: row level
   security in the database decides what it can do. NEVER put the secret / service_role
   key in this file or anywhere in the repo. */
(function () {
  'use strict';
  if (window.CTLAccount) return;

  var CONFIG = {
    SUPABASE_URL: '',              // e.g. 'https://abcdefgh.supabase.co'
    SUPABASE_KEY: '',              // publishable key: 'sb_publishable_…' (or the legacy anon key)
    GOATCOUNTER: '',               // your GoatCounter code, e.g. 'cardiology-teaching-lab'
    // 'optional': everyone can use the site; a small card invites people to sign up.
    // 'required': tool pages ask people to sign in first. 'off': no accounts at all.
    SIGNUP_MODE: 'optional',
    PROMPT_SNOOZE_DAYS: 30         // how long "Not now" hides the sign-up card
  };

  var ROLES = [
    ['med_student', 'Medical student'],
    ['resident', 'Resident / trainee'],
    ['physician', 'Physician / consultant'],
    ['nurse', 'Nurse'],
    ['other', 'Other']
  ];

  var doc = document;
  var SKEY = 'ctl-session';
  var ROOT = (function () {
    try { return new URL('.', doc.currentScript.src).href; } catch (e) { return '/'; }
  })();

  function ls(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (e) { return null; }
  }

  var accountsOn = !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_KEY && CONFIG.SIGNUP_MODE !== 'off');

  /* ---------- tiny Supabase client (REST, no external library) ---------- */

  function api(path, opts) {
    opts = opts || {};
    var headers = { 'apikey': CONFIG.SUPABASE_KEY, 'Content-Type': 'application/json' };
    if (opts.token) headers.Authorization = 'Bearer ' + opts.token;
    if (opts.prefer) headers.Prefer = opts.prefer;
    return fetch(CONFIG.SUPABASE_URL.replace(/\/$/, '') + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      keepalive: !!opts.keepalive
    }).then(function (res) {
      return res.text().then(function (t) {
        var data = null;
        try { data = t ? JSON.parse(t) : null; } catch (e) { data = t; }
        if (!res.ok) {
          var msg = (data && (data.msg || data.message || data.error_description || data.error)) || ('Error ' + res.status);
          var err = new Error(msg); err.status = res.status; err.data = data; throw err;
        }
        return data;
      });
    });
  }

  function saveSession(s) {
    if (!s || !s.access_token) { ls(SKEY, null); return null; }
    var keep = {
      access_token: s.access_token,
      refresh_token: s.refresh_token,
      expires_at: s.expires_at || (Math.floor(Date.now() / 1000) + (s.expires_in || 3600)),
      user: s.user ? { id: s.user.id, email: s.user.email } : null
    };
    ls(SKEY, JSON.stringify(keep));
    return keep;
  }

  function readSession() {
    try { return JSON.parse(ls(SKEY) || 'null'); } catch (e) { return null; }
  }

  // Resolves to a session with a fresh access token, or null if signed out.
  var refreshing = null;
  function session() {
    if (!accountsOn) return Promise.resolve(null);
    var s = readSession();
    if (!s) return Promise.resolve(null);
    if (s.expires_at - 60 > Date.now() / 1000) return Promise.resolve(s);
    if (refreshing) return refreshing;
    refreshing = api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } })
      .then(saveSession)
      .catch(function (e) {
        if (e.status && e.status < 500) saveSession(null);   // refresh token revoked or expired
        return e.status && e.status < 500 ? null : s;         // offline: keep the old session for now
      })
      .then(function (r) { refreshing = null; return r; });
    return refreshing;
  }

  function signUp(email, password, role, roleOther) {
    return api('/auth/v1/signup', { method: 'POST', body: {
      email: email, password: password,
      data: { role: role, role_other: role === 'other' ? (roleOther || '').slice(0, 100) : null },
      options: { emailRedirectTo: ROOT + 'account/' }
    } }).then(function (r) {
      // With "Confirm email" switched off Supabase returns a session straight away.
      if (r && r.access_token) return { session: saveSession(r) };
      return { needsConfirmation: true };
    });
  }

  function signIn(email, password) {
    return api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: email, password: password } })
      .then(saveSession);
  }

  function signOut() {
    var s = readSession();
    saveSession(null);
    if (!s || !accountsOn) return Promise.resolve();
    return api('/auth/v1/logout', { method: 'POST', token: s.access_token }).catch(function () {});
  }

  function withToken(fn) {
    return session().then(function (s) {
      if (!s) { var e = new Error('Please sign in again.'); e.status = 401; throw e; }
      return fn(s);
    });
  }

  function getProfile() {
    return withToken(function (s) {
      return api('/rest/v1/profiles?select=role,role_other,created_at,is_admin&id=eq.' + s.user.id, { token: s.access_token })
        .then(function (rows) { return rows && rows[0] || null; });
    });
  }

  function updateProfile(role, roleOther) {
    return withToken(function (s) {
      return api('/rest/v1/profiles?id=eq.' + s.user.id, { method: 'PATCH', token: s.access_token, prefer: 'return=minimal',
        body: { role: role, role_other: role === 'other' ? (roleOther || '').slice(0, 100) : null } });
    });
  }

  function changePassword(password) {
    return withToken(function (s) {
      return api('/auth/v1/user', { method: 'PUT', token: s.access_token, body: { password: password } });
    });
  }

  function resetPassword(email) {
    return api('/auth/v1/recover', { method: 'POST', body: { email: email, redirect_to: ROOT + 'account/' } });
  }

  function deleteAccount() {
    return withToken(function (s) {
      return api('/rest/v1/rpc/delete_my_account', { method: 'POST', token: s.access_token, body: {} });
    }).then(function () { saveSession(null); });
  }

  function stats() {
    return withToken(function (s) {
      return api('/rest/v1/rpc/ctl_stats', { method: 'POST', token: s.access_token, body: {} });
    });
  }

  // Links in confirmation and password-reset emails come back as #access_token=…
  function takeSessionFromUrl() {
    var h = location.hash;
    if (!accountsOn || h.indexOf('access_token=') < 0) return null;
    var p = {};
    h.slice(1).split('&').forEach(function (kv) { var i = kv.indexOf('='); p[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); });
    var s = saveSession({ access_token: p.access_token, refresh_token: p.refresh_token,
      expires_at: p.expires_at ? +p.expires_at : 0, expires_in: +p.expires_in || 3600 });
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    // The user's id and email are inside the access token.
    try {
      var claims = JSON.parse(atob(p.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      s.user = { id: claims.sub, email: claims.email };
      ls(SKEY, JSON.stringify(s));
    } catch (e) {}
    return { session: s, type: p.type || '' };
  }

  /* ---------- usage logging (signed-in users only) ---------- */

  var isAccountPage = /\/(account|stats)\/?(index\.html)?$/.test(location.pathname);
  var isAboutPage = /\/about\/?(index\.html)?$/.test(location.pathname);

  function sitePath() {
    // Path inside the site, e.g. "ecg-basics/" or "ticker-talks/07-HOCM.html"
    var root = new URL(ROOT).pathname;
    var p = location.pathname;
    return (p.indexOf(root) === 0 ? p.slice(root.length) : p).slice(0, 200) || '/';
  }

  function logView() {
    if (!accountsOn || isAccountPage || !navigator.onLine) return;
    session().then(function (s) {
      if (!s) return;
      return api('/rest/v1/page_views', { method: 'POST', token: s.access_token, prefer: 'return=minimal',
        body: { path: sitePath() }, keepalive: true });
    }).catch(function () {});
  }

  /* ---------- anonymous page counts (GoatCounter, no cookies) ---------- */

  function loadGoatCounter() {
    if (!CONFIG.GOATCOUNTER) return;
    // Count each page by its path inside the site so the dashboard reads "ecg-basics/" etc.
    window.goatcounter = window.goatcounter || {};
    window.goatcounter.path = function () { return '/' + sitePath().replace(/^\//, ''); };
    var sc = doc.createElement('script');
    sc.async = true;
    sc.src = ROOT + 'vendor/goatcounter-count.js';
    sc.setAttribute('data-goatcounter', 'https://' + CONFIG.GOATCOUNTER + '.goatcounter.com/count');
    doc.head.appendChild(sc);
  }

  /* ---------- sign-up card / sign-in gate ---------- */

  var css = [
    '.ctl-acc{position:fixed;left:max(12px,env(safe-area-inset-left,0px));bottom:12px;z-index:2147482900;max-width:330px;',
    'background:#fff;color:#1b1d22;border:1px solid #d9dfe4;border-radius:12px;padding:14px 14px 12px;',
    'box-shadow:0 6px 24px rgba(0,0,0,.18);font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
    '.ctl-acc p{margin:0 0 10px}.ctl-acc b{font-size:15px}',
    '.ctl-acc .row{display:flex;gap:8px}',
    '.ctl-acc a.go,.ctl-acc button{flex:1;text-align:center;padding:8px 10px;border-radius:8px;font:600 14px/1.2 inherit;font-family:inherit;cursor:pointer;text-decoration:none}',
    '.ctl-acc a.go{background:#b4232f;color:#fff;border:0}.ctl-acc a.go:hover{background:#951b26}',
    '.ctl-acc button{background:transparent;color:inherit;border:1px solid #c5ccd3}',
    '.ctl-gate{position:fixed;inset:0;z-index:2147483500;background:rgba(10,14,20,.72);display:flex;align-items:center;justify-content:center;padding:16px}',
    '.ctl-gate .box{max-width:420px;background:#fff;color:#1b1d22;border-radius:14px;padding:22px;font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
    '.ctl-gate h2{margin:0 0 10px;font-size:19px}.ctl-gate a.go{display:block;margin-top:12px;text-align:center;padding:11px;border-radius:10px;background:#b4232f;color:#fff;font-weight:600;text-decoration:none}',
    '@media (prefers-color-scheme:dark){.ctl-acc,.ctl-gate .box{background:#1b1e23;color:#eef0f3;border-color:#33404a}.ctl-acc button{border-color:#4a5864}}',
    '@media print{.ctl-acc,.ctl-gate{display:none!important}}',
    '@media (max-width:520px){.ctl-acc{right:12px;max-width:none;bottom:56px}}'
  ].join('');

  function accountHref() {
    return ROOT + 'account/?next=' + encodeURIComponent(location.pathname + location.search);
  }

  function addStyle() {
    var st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st);
  }

  function showPrompt() {
    var snooze = +ls('ctl-signup-later') || 0;
    if (Date.now() - snooze < CONFIG.PROMPT_SNOOZE_DAYS * 864e5) return;
    var box = doc.createElement('div');
    box.className = 'ctl-acc';
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Create a free account');
    box.innerHTML = '<p><b>Using this for teaching or learning?</b></p>' +
      '<p>Create a free account (email, password and your role) so we can see who the site helps and what to improve. It is optional.</p>' +
      '<div class="row"><a class="go" href="' + accountHref() + '">Sign up or sign in</a><button type="button">Not now</button></div>';
    box.querySelector('button').addEventListener('click', function () { ls('ctl-signup-later', String(Date.now())); box.remove(); });
    doc.body.appendChild(box);
  }

  function showGate() {
    var veil = doc.createElement('div');
    veil.className = 'ctl-gate';
    veil.innerHTML = '<div class="box" role="dialog" aria-modal="true" aria-labelledby="ctl-gate-t">' +
      '<h2 id="ctl-gate-t">Please sign in</h2>' +
      '<p>The Cardiology Teaching Lab is free, but you need an account to use the tools. It takes a minute: email, password and your role.</p>' +
      '<a class="go" href="' + accountHref() + '">Sign up or sign in</a>' +
      '<p style="margin:12px 0 0;font-size:13px"><a href="' + ROOT + 'about/" style="color:inherit">What we collect and why</a></p></div>';
    doc.body.appendChild(veil);
  }

  function footerLink(signedIn) {
    var ft = doc.querySelector('.ctl-foot');
    if (!ft || ft.querySelector('.ctl-acc-link')) return;
    var a = doc.createElement('a');
    a.className = 'ctl-acc-link';
    a.href = ROOT + 'account/';
    a.textContent = signedIn ? 'Your account' : 'Sign in';
    ft.appendChild(doc.createTextNode(' · '));
    ft.appendChild(a);
  }

  function init() {
    loadGoatCounter();
    if (!accountsOn || isAccountPage) return;
    takeSessionFromUrl();
    session().then(function (s) {
      addStyle();
      // ctl-notice.js builds its footer on DOMContentLoaded too; wait a tick for it.
      setTimeout(function () { footerLink(!!s); }, 0);
      if (s) { logView(); return; }
      if (isAboutPage) return;
      if (CONFIG.SIGNUP_MODE === 'required') showGate();
      else if (ls('ctl-ack')) showPrompt();   // not on top of the first-visit notice
    });
  }

  window.CTLAccount = {
    config: CONFIG, roles: ROLES, root: ROOT, enabled: accountsOn,
    session: session, signUp: signUp, signIn: signIn, signOut: signOut,
    getProfile: getProfile, updateProfile: updateProfile, changePassword: changePassword,
    resetPassword: resetPassword, deleteAccount: deleteAccount, stats: stats,
    takeSessionFromUrl: takeSessionFromUrl
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
