/* Cardiology Teaching Lab: "Tell us about you" screen and anonymous usage events.
   Loaded by ECG Basics with <script src="../ctl-profile.js" defer></script>, after ctl-notice.js.

   - Before the course opens, people must give their role (and PGY year if a resident) and
     their institution. The answers are kept in localStorage 'ctl-profile' on that device, so
     the screen shows once per browser. Bump PROFILE_VERSION to ask everyone again.
   - The answers are sent to GoatCounter once, as anonymous events (no name, no email, no IP
     stored). In the GoatCounter dashboard they appear as paths starting with
     "who/", "institution/", "chapter/" and "exam/".
   - ctlEvent(path, title) is exposed for pages to count other things. */
(function () {
  'use strict';

  var PROFILE_VERSION = 1;
  var KEY = 'ctl-profile';
  var doc = document;

  var ROLES = [
    ['student', 'Medical student'],
    ['resident', 'Resident'],
    ['fellow', 'Fellow'],
    ['physician', 'Staff physician'],
    ['nurse', 'Nurse'],
    ['allied', 'Cath lab or CCU technologist, paramedic or other allied health'],
    ['other', 'Other']
  ];
  // Canadian medical schools, then catch-alls. "Other" asks for the name.
  var INSTITUTIONS = [
    'Memorial University of Newfoundland', 'Dalhousie University', 'Université Laval', 'Université de Montréal',
    'McGill University', 'Université de Sherbrooke', 'University of Ottawa', "Queen's University",
    'University of Toronto', 'McMaster University', 'Western University', 'NOSM University',
    'University of Manitoba', 'University of Saskatchewan', 'University of Alberta', 'University of Calgary',
    'University of British Columbia'
  ];

  function load() { try { var p = JSON.parse(localStorage.getItem(KEY)); return p && p.v === PROFILE_VERSION ? p : null; } catch (e) { return null; } }
  function save(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {} }

  // ---- anonymous events, queued until GoatCounter has loaded ----
  var queue = [];
  function slug(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60); }
  function flush() {
    if (!(window.goatcounter && window.goatcounter.count)) return false;
    while (queue.length) { var e = queue.shift(); try { window.goatcounter.count({ path: e[0], title: e[1], event: true }); } catch (x) {} }
    return true;
  }
  var tries = 0;
  function pump() { if (!flush() && queue.length && tries++ < 40) setTimeout(pump, 500); }
  window.ctlEvent = function (path, title) { queue.push([path, title || path]); tries = 0; pump(); };
  (window.__ctlq || []).forEach(function (e) { window.ctlEvent(e[0], e[1]); }); window.__ctlq = [];

  function roleLabel(p) {
    if (!p) return 'unknown';
    return p.role === 'resident' ? 'resident-pgy' + p.pgy : p.role;
  }
  window.ctlProfileTag = function () { return roleLabel(load()); };

  function sendProfile(p) {
    var r = ROLES.filter(function (x) { return x[0] === p.role; })[0];
    var title = (r ? r[1] : p.role) + (p.role === 'resident' ? ' PGY-' + p.pgy : '') + (p.other ? ' (' + p.other + ')' : '');
    window.ctlEvent('who/' + roleLabel(p) + (p.other ? '/' + slug(p.other) : ''), title);
    window.ctlEvent('institution/' + slug(p.inst), p.inst);
    window.ctlEvent('who-at/' + slug(p.inst) + '/' + roleLabel(p), p.inst + ': ' + title);
  }

  // ---- the screen ----
  var css = [
    '.ctlp-veil{position:fixed;inset:0;z-index:2147483500;background:rgba(10,14,20,.75);display:flex;align-items:center;justify-content:center;padding:16px}',
    '.ctlp-box{max-width:460px;width:100%;max-height:calc(100vh - 32px);overflow:auto;background:#fff;color:#1b1d22;border-radius:14px;padding:22px;',
    'box-shadow:0 12px 40px rgba(0,0,0,.35);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:left}',
    '.ctlp-box h2{margin:0 0 6px;font-size:19px;line-height:1.25}',
    '.ctlp-box p{margin:0 0 12px}.ctlp-box .ctlp-small{font-size:13px;color:#5a6370}',
    '.ctlp-box label{display:block;font-weight:600;margin:12px 0 4px}',
    '.ctlp-box select,.ctlp-box input{width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #b9c0c8;border-radius:8px;font:inherit;background:#fff;color:inherit}',
    '.ctlp-box select:focus,.ctlp-box input:focus{outline:2px solid #b4232f;outline-offset:1px}',
    '.ctlp-box button{margin-top:16px;width:100%;padding:11px 16px;border:0;border-radius:10px;background:#b4232f;color:#fff;font:600 15px/1.2 inherit;font-family:inherit;cursor:pointer}',
    '.ctlp-box button:hover{background:#951b26}.ctlp-err{color:#b4232f;font-size:13.5px;margin-top:8px;min-height:1em}',
    '.ctlp-box a{color:inherit}',
    '@media (prefers-color-scheme:dark){.ctlp-box{background:#1b1e23;color:#eef0f3}.ctlp-box select,.ctlp-box input{background:#11151a;border-color:#3a434d}.ctlp-box .ctlp-small{color:#a3adb8}}'
  ].join('');

  function opt(v, t, sel) { return '<option value="' + v.replace(/"/g, '&quot;') + '"' + (sel ? ' selected' : '') + '>' + t + '</option>'; }

  function showForm(editing) {
    if (doc.querySelector('.ctlp-veil')) return;
    var old = load() || {};
    if (!doc.getElementById('ctlp-css')) { var st = doc.createElement('style'); st.id = 'ctlp-css'; st.textContent = css; doc.head.appendChild(st); }
    var knownInst = INSTITUTIONS.indexOf(old.inst) >= 0 || old.inst === 'Outside Canada';
    var v = doc.createElement('div');
    v.className = 'ctlp-veil';
    v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); v.setAttribute('aria-labelledby', 'ctlp-h');
    v.innerHTML = '<form class="ctlp-box" novalidate>' +
      '<h2 id="ctlp-h">Tell us about you</h2>' +
      '<p>ECG Basics is free. To help us see who it reaches and make it better, please answer two quick questions before you start.</p>' +
      '<label for="ctlp-role">I am a…</label><select id="ctlp-role" required>' + opt('', 'Choose one', !old.role) +
        ROLES.map(function (r) { return opt(r[0], r[1], old.role === r[0]); }).join('') + '</select>' +
      '<div id="ctlp-pgy-row" hidden><label for="ctlp-pgy">Postgraduate year</label><select id="ctlp-pgy">' + opt('', 'Choose one', !old.pgy) +
        [1, 2, 3, 4, 5, 6, 7].map(function (n) { return opt(String(n), 'PGY-' + n + (n === 7 ? ' or above' : ''), String(old.pgy) === String(n)); }).join('') + '</select></div>' +
      '<div id="ctlp-other-row" hidden><label for="ctlp-other">Your role</label><input id="ctlp-other" maxlength="60" autocomplete="organization-title" value="' + (old.other || '').replace(/"/g, '&quot;') + '"></div>' +
      '<label for="ctlp-inst">Institution</label><select id="ctlp-inst" required>' + opt('', 'Choose one', !old.inst) +
        INSTITUTIONS.map(function (n) { return opt(n, n, old.inst === n); }).join('') +
        opt('__other', 'Other Canadian hospital, college or university', old.inst && !knownInst) + opt('Outside Canada', 'Outside Canada', old.inst === 'Outside Canada') + '</select>' +
      '<div id="ctlp-inst-row" hidden><label for="ctlp-inst-other">Name of your institution</label><input id="ctlp-inst-other" maxlength="80" autocomplete="organization" value="' + (old.inst && !knownInst ? old.inst.replace(/"/g, '&quot;') : '') + '"></div>' +
      '<div class="ctlp-err" role="alert"></div>' +
      '<button type="submit">' + (editing ? 'Save' : 'Start the course') + '</button>' +
      '<p class="ctlp-small" style="margin-top:12px">We don\'t ask for your name or email and we don\'t store your IP address. Your answers are counted anonymously and kept on this device so we only ask once. <a href="../about/#privacy" target="_blank">Privacy notice</a>.</p>' +
      '</form>';
    doc.body.appendChild(v);
    var prevOverflow = doc.documentElement.style.overflow; doc.documentElement.style.overflow = 'hidden';
    var $ = function (id) { return v.querySelector('#' + id); };
    function sync() {
      $('ctlp-pgy-row').hidden = $('ctlp-role').value !== 'resident';
      $('ctlp-other-row').hidden = $('ctlp-role').value !== 'other';
      $('ctlp-inst-row').hidden = $('ctlp-inst').value !== '__other';
    }
    v.addEventListener('change', function () { v.querySelector('.ctlp-err').textContent = ''; sync(); }); sync();
    v.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      var role = $('ctlp-role').value, pgy = $('ctlp-pgy').value, inst = $('ctlp-inst').value, other = $('ctlp-other').value.trim();
      if (inst === '__other') inst = $('ctlp-inst-other').value.trim();
      var err = !role ? ['ctlp-role', 'Please choose your role.'] :
        role === 'resident' && !pgy ? ['ctlp-pgy', 'Please choose your postgraduate year.'] :
        role === 'other' && !other ? ['ctlp-other', 'Please say what your role is.'] :
        !inst ? [$('ctlp-inst').value === '__other' ? 'ctlp-inst-other' : 'ctlp-inst', 'Please give your institution.'] : null;
      if (err) { v.querySelector('.ctlp-err').textContent = err[1]; $(err[0]).focus(); return; }
      var p = { v: PROFILE_VERSION, role: role, pgy: role === 'resident' ? +pgy : null, inst: inst, other: role === 'other' ? other : null, t: new Date().toISOString().slice(0, 10) };
      var changed = !old.role || old.role !== p.role || old.pgy !== p.pgy || old.inst !== p.inst || old.other !== p.other;
      save(p);
      if (changed) sendProfile(p);
      if (!old.role || old.role !== p.role) { try { window.dispatchEvent(new CustomEvent('ctl-profile', { detail: p })); } catch (x) {} }
      doc.documentElement.style.overflow = prevOverflow;
      v.remove();
    });
    setTimeout(function () { if (!doc.querySelector('.ctl-veil')) $('ctlp-role').focus(); }, 50);
  }
  window.ctlEditProfile = function () { showForm(true); };

  function init() {
    if (!load()) showForm(false);
    doc.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('[data-edit-profile]');
      if (a) { e.preventDefault(); showForm(true); }
    });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})();
