/* Optima build logistics (OBL) · core. Load first, then obl-pad.js, then obl-reader.js (all just before </body>).
   Reads the page's JSON config block (the script element whose id is obl-config):
     { "subject": "math" | "ela" | "social-studies" | "science" | "other",
       "lesson":  "a key that is unique to this lesson (saved work is filed under it)",
       "title":   "Lesson title for the PDF",
       "grading": { "points": 10 }                                   completion grade (ELA, social studies, everything but math)
                | { "completion": 2, "correct": 8, "attempts": 3 }   math only: completion + right/wrong Problem Set
       "pad":     { "required": true|false, "paper": "blank|lined|dots|graph", "selector": "textarea.jbox" },
       "fullscreen": false, "tracker": false                         switch a part off when the page's own kit already has it }
   What it does:
     1 Full screen button (hidden where the frame does not allow it), placed right under the read-aloud player.
     2 Tabs: Next always opens the next tab in order and lands at its top (an anchor scrolled into view, which also
       moves a Canvas page that frames the lesson). Works on OBL tabs (.obl-tab / .obl-panel) and assists kit tabs (.tab / .panel).
     3 Traffic-light progress tracker: parts done, lesson points, what is not done, a strip at the foot of every tab.
        Red under 70% of parts done, amber 70 to 89.9%, green 90% and up.
     4 Math only: a graded Problem Set ([data-obl-pset]) answered as a whole, up to N attempts, grade = average of attempts.
     5 PDF: itemized points, written answers, handwriting, photos, reading marks.
   API: OBL.tracker.unit(id,label,el) / .mark(id) / .tally(); OBL.nav.show(id) / .audit(); OBL.pdf.sections() / .print() / .add(fn). */
(function(){
  'use strict';
  if (window.OBL) return;
  var D = document, W = window;
  function $(s, r){ return (r || D).querySelector(s); }
  function $$(s, r){ return Array.prototype.slice.call((r || D).querySelectorAll(s)); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rm(x){ if (x && x.parentNode) x.parentNode.removeChild(x); }
  function words(s){ var m = String(s || '').trim().match(/\S+/g); return m ? m.length : 0; }
  function short(s, n){ s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; }
  function r1(x){ return Math.round(x * 10 + 1e-9) / 10; }
  function f1(x){ return r1(x).toFixed(1); }
  function pc(x){ return (Math.round(x * 1000) / 10) + '%'; }
  function numOr(v, d){ return v === undefined || v === null || isNaN(+v) ? d : +v; }
  /* Optional wording override: window.OBL_WORDS = { count, aria, red, amber, green, points, segLabel, segCount, badge, unit, panelHead, partsRow, completion, pset, notDone, allDone, endHead, endPoints, endAria, endLeft, endLeftOne, endBack, endGo, pdfPart, pdfDone, pdfAll, pdfLeft }.
     Every key is optional; a missing key keeps the string below. {done} {n} {x} {max} {k} {band} {cp} {kp} are filled in. Read when the light draws, so the page may set it before or after this file. */
  function wd(k, def, v){ var o = W.OBL_WORDS, t = o && typeof o[k] === 'string' ? o[k] : def; return t.replace(/\{(\w+)\}/g, function(m, a){ return v && v[a] !== undefined ? v[a] : m; }); }

  /* ---------- config ---------- */
  var CFG = {};
  try { var cfgEl = D.getElementById('obl-config'); if (cfgEl) CFG = JSON.parse(cfgEl.textContent) || {}; } catch(e){ CFG = {}; }
  var SUBJ = String(CFG.subject || 'other').toLowerCase().replace(/[\s_]+/g, '-');
  var IS_MATH = /^math/.test(SUBJ);
  var G = CFG.grading || {};
  var PSET_EL = $('[data-obl-pset]');
  /* right/wrong grading is for math courses only; every other subject gets a completion grade */
  var MODE = IS_MATH && PSET_EL && G.mode !== 'completion' ? 'graded' : 'completion';
  var CP, KP, MAXA = Math.max(1, numOr(G.attempts, 3));
  if (MODE === 'graded') { CP = numOr(G.completion, 2); KP = numOr(G.correct, 8); }
  else { CP = numOr(G.points, G.completion !== undefined || G.correct !== undefined ? numOr(G.completion, 2) + numOr(G.correct, 8) : 10); KP = 0; }
  var PADC = CFG.pad || {};
  var PAD_REQ = PADC.required === undefined ? IS_MATH : !!PADC.required;
  var LESSON = String(CFG.lesson || location.pathname.replace(/^.*\//, '').replace(/\.html?$/, '') || 'lesson');
  var PRE = 'obl:' + LESSON + ':';

  /* ---------- storage: small state in localStorage, drawings and photos in IndexedDB ---------- */
  var MEM = {}, LS = (function(){ try { var t = W.localStorage; t.setItem('__obl', '1'); t.removeItem('__obl'); return t; } catch(e){ return null; } })();
  var warned = false;
  /* work that could not be written to the browser's storage stays on the page for this visit only: say so, once, where the student will see it */
  function notKept(){
    if (warned) return; warned = true;
    var n = D.createElement('div'); n.className = 'obl-ui obl-unsaved'; n.setAttribute('role', 'alert');
    n.textContent = 'This browser is not keeping saved work. Download your PDF before you leave this page.';
    var ra = D.getElementById('optima-read-aloud');
    if (ra && ra.parentNode) ra.parentNode.insertBefore(n, ra.nextSibling); else if (D.body) D.body.insertBefore(n, D.body.firstChild);
  }
  var store = {
    get: function(k, d){
      var v = null;
      if ((PRE + k) in MEM) v = MEM[PRE + k];                     /* a value that could not be stored is newer than anything in storage */
      else { try { v = LS ? LS.getItem(PRE + k) : null; } catch(e){} }
      if (v == null) return d;
      try { return JSON.parse(v); } catch(e){ return d; }
    },
    set: function(k, v){
      var s = JSON.stringify(v);
      try { if (!LS) throw 0; LS.setItem(PRE + k, s); delete MEM[PRE + k]; }
      catch(e){ MEM[PRE + k] = s; notKept(); }
    }
  };
  /* every page on one GitHub Pages host shares one localStorage quota, so anything large lives in IndexedDB */
  var idb = (function(){
    var db = null, state = 0, wait = [], mem = {};
    function ready(f){ if (state) f(); else wait.push(f); }
    function done(s){ state = s; var w = wait; wait = []; w.forEach(function(f){ f(); }); }
    try {
      var rq = W.indexedDB.open('optima-logistics', 1);
      rq.onupgradeneeded = function(){ rq.result.createObjectStore('kv'); };
      rq.onsuccess = function(){ db = rq.result; done(1); };
      rq.onerror = function(){ done(2); }; rq.onblocked = function(){ done(2); };
    } catch(e){ done(2); }
    return {
      get: function(k, cb){ ready(function(){
        if (!db) return cb((PRE + k) in mem ? mem[PRE + k] : null);
        try { var r = db.transaction('kv').objectStore('kv').get(PRE + k); r.onsuccess = function(){ cb(r.result == null ? null : r.result); }; r.onerror = function(){ cb(null); }; } catch(e){ cb(null); }
      }); },
      put: function(k, v, cb){ cb = cb || function(){}; ready(function(){
        if (!db) { if (v == null) delete mem[PRE + k]; else mem[PRE + k] = v; return cb(false); }
        try {
          var tx = db.transaction('kv', 'readwrite'), os = tx.objectStore('kv');
          if (v == null) os.delete(PRE + k); else os.put(v, PRE + k);
          tx.oncomplete = function(){ cb(true); }; tx.onerror = tx.onabort = function(){ cb(false); };
        } catch(e){ cb(false); }
      }); },
      kept: function(){ return state === 1; }
    };
  })();
  function emit(n, d){ D.dispatchEvent(new CustomEvent('obl:' + n, { detail: d })); }

  /* a stable key for an answer box: its data-obl-key, its id, or its place among the page's boxes */
  var ALLTA = null, DYN = 0, USED = {};
  function boxKey(el){
    if (el.dataset.oblKey) return el.dataset.oblKey;
    if (el.id) return el.id;
    if (!ALLTA) ALLTA = $$('textarea');
    var i = ALLTA.indexOf(el), k = i > -1 ? 'box' + (i + 1) : '';
    /* a key, once given, is fixed for the visit and never given twice, so a box the page adds later cannot take another box's work */
    if (!k || USED[k]) k = 'added' + (++DYN);
    USED[k] = 1; el.dataset.oblKey = k;
    return k;
  }
  function ours(el){ return !!(el.closest && el.closest('.obl-ui, [data-obl-skip]')); }
  function labelFor(el){
    var l = el.dataset.oblLabel || el.dataset.label || el.getAttribute('aria-label'); if (l) return l;
    if (el.id) { var lb = $('label[for="' + el.id + '"]'); if (lb) return lb.textContent; }
    var pv = el.previousElementSibling; while (pv && pv.classList.contains('obl-ui')) pv = pv.previousElementSibling;
    if (pv && /^(LABEL|P|H[1-6]|DIV|LEGEND)$/.test(pv.tagName) && pv.textContent.trim()) return pv.textContent;
    return 'Answer box ' + boxKey(el).replace(/^box/, '');
  }
  function hasWork(key){ return !!(W.OBL && OBL.pad && OBL.pad.has(key)); }

  /* ================= 1 · Full screen ================= */
  (function fullScreen(){
    if (CFG.fullscreen === false || D.getElementById('fs-btn') || $('[data-obl-fs]')) return;   /* the page's own kit has one */
    var de = D.documentElement, req = de.requestFullscreen || de.webkitRequestFullscreen, ext = D.exitFullscreen || D.webkitExitFullscreen;
    /* not offered where the page cannot go full screen: iPhone Safari, or a frame without allowfullscreen */
    if (!(D.fullscreenEnabled || D.webkitFullscreenEnabled) || !req || !ext) return;
    var bar = D.createElement('div'); bar.className = 'obl-ui obl-topbar'; bar.setAttribute('data-ra-skip', '');
    bar.innerHTML = '<button type="button" class="obl-fs" data-obl-fs aria-pressed="false"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 6V1h5M10 1h5v5M15 10v5h-5M6 15H1v-5" fill="none" stroke="currentColor" stroke-width="2"/></svg><span class="l">Full screen</span></button>';
    var ra = D.getElementById('optima-read-aloud');
    if (ra && ra.parentNode) ra.parentNode.insertBefore(bar, ra.nextSibling);
    else { var host = $('[data-obl-top]') || D.body; host.insertBefore(bar, host.firstChild); }
    var b = $('.obl-fs', bar);
    function cur(){ return D.fullscreenElement || D.webkitFullscreenElement || null; }
    function paint(){ var on = cur() === de; b.setAttribute('aria-pressed', on ? 'true' : 'false'); $('.l', b).textContent = on ? 'Exit full screen' : 'Full screen'; de.classList.toggle('obl-fs-on', on); }
    b.addEventListener('click', function(){ var r = cur() ? ext.call(D) : req.call(de); if (r && r.then) r.then(paint, paint); });
    D.addEventListener('fullscreenchange', paint); D.addEventListener('webkitfullscreenchange', paint);
    paint();
  })();

  /* ================= 2 · Tabs: next in order, landing at the top ================= */
  var NAV = (function(){
    var own = $$('.obl-tab[data-obl-tab]'), isOwn = own.length > 0;
    var kit = isOwn ? [] : $$((CFG.tabs && CFG.tabs.button) || '.tab[data-tab]');
    var btns = isOwn ? own : kit;
    function idOf(b){ return isOwn ? b.dataset.oblTab : (b.dataset.tab || ''); }
    var ids = btns.map(idOf).filter(Boolean);
    function panel(id){ return isOwn ? $('.obl-panel[data-obl-panel="' + id + '"]') : D.getElementById('tab-' + id); }
    function name(id){
      var b = btns[ids.indexOf(id)]; if (!b) return id;
      var c = b.cloneNode(true); $$('.obl-tb, .g-tb', c).forEach(rm);
      return (b.dataset.title || c.textContent).replace(/\s+/g, ' ').trim();
    }
    var seen = store.get('seen', []);
    function markSeen(id){ if (id && ids.indexOf(id) > -1 && seen.indexOf(id) < 0) { seen.push(id); store.set('seen', seen); } }
    function current(){
      var b = btns.filter(function(x){ return x.getAttribute('aria-selected') === 'true' || x.classList.contains('on'); })[0];
      return b ? idOf(b) : ids[0];
    }
    function anchor(){
      var a = D.getElementById('obl-tab-top') || D.getElementById('tabTop') || D.getElementById('pageTop');
      if (!a) {
        var p = panel(ids[0]); if (!p || !p.parentNode) return null;
        a = D.createElement('span'); a.id = 'obl-tab-top'; a.setAttribute('aria-hidden', 'true'); p.parentNode.insertBefore(a, p);
      }
      return a;
    }
    /* the opened tab starts at its top. scrollIntoView on an anchor also moves a Canvas page that frames the lesson;
       window.scrollTo moves only the lesson's own frame, which is why a student could land at the foot of the next tab */
    function toTop(){
      var a = anchor(); if (!a) return;
      var bar = $('.obl-tabs') || $('.tabs'), sticky = bar && /sticky|fixed/.test(getComputedStyle(bar).position);
      a.style.scrollMarginTop = (sticky ? bar.offsetHeight : 0) + 'px';
      a.scrollIntoView({ block: 'start' });
    }
    function show(id, noScroll){
      if (ids.indexOf(id) < 0) id = ids[0];
      if (!isOwn) {
        if (typeof W.switchTab === 'function') W.switchTab(id, !!noScroll);
        else { var kb = kit[ids.indexOf(id)]; if (kb) kb.click(); }
        markSeen(id); return;
      }
      own.forEach(function(b){ var on = idOf(b) === id; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
      ids.forEach(function(t){ var p = panel(t); if (p) p.classList.toggle('on', t === id); });
      store.set('tab', id); markSeen(id);
      if (!noScroll) toTop();
      D.dispatchEvent(new CustomEvent('tabchange', { detail: id }));
    }
    if (isOwn) {
      var list = own[0].parentNode; list.setAttribute('role', 'tablist'); list.setAttribute('data-ra-skip', '');
      own.forEach(function(b){ b.type = 'button'; b.setAttribute('role', 'tab'); });
      anchor();
      /* Back and Next are written here, from the order of the tabs, so Next can only ever be the next tab */
      ids.forEach(function(t, i){
        var p = panel(t); if (!p) return;
        p.setAttribute('role', 'tabpanel');
        var nx = $('.obl-next', p); if (!nx) { nx = D.createElement('div'); p.appendChild(nx); }
        nx.className = 'obl-ui obl-next'; nx.setAttribute('data-ra-skip', '');
        nx.innerHTML = (i > 0 ? '<button type="button" class="obl-btn ghost" data-obl-go="' + esc(ids[i - 1]) + '">&larr; ' + esc(name(ids[i - 1])) + '</button>' : '<span></span>') +
          (i < ids.length - 1 ? '<button type="button" class="obl-btn" data-obl-go="' + esc(ids[i + 1]) + '">' + esc(name(ids[i + 1])) + ' &rarr;</button>' : '<span></span>');
      });
      D.addEventListener('click', function(e){
        if (!e.target.closest) return;
        var g = e.target.closest('[data-obl-go]');
        if (g) {
          /* the button just pressed is now hidden: put the keyboard at the start of the tab that opened */
          show(g.dataset.oblGo); var p = panel(g.dataset.oblGo);
          if (p) { p.tabIndex = -1; try { p.focus({ preventScroll: true }); } catch(x){ p.focus(); } }
          return;
        }
        var t = e.target.closest('.obl-tab[data-obl-tab]'); if (t) show(idOf(t));
      });
      /* the tab bar by keyboard: Left and Right move along it, Home and End jump to the ends */
      list.addEventListener('keydown', function(e){
        var k = ids.indexOf(current()), n = e.key === 'ArrowRight' ? k + 1 : e.key === 'ArrowLeft' ? k - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1 : -2;
        if (n === -2 || !e.target.closest('.obl-tab')) return;
        e.preventDefault(); n = (n + ids.length) % ids.length; show(ids[n], true); own[n].focus();
      });
      show(store.get('tab', ids[0]), true);
    } else if (kit.length) {
      D.addEventListener('tabchange', function(e){ if (typeof e.detail === 'string') markSeen(e.detail); });
      markSeen(current());
      /* after a tab button or a Next/Back button, land at the top whatever the kit does itself: a kit that only calls window.scrollTo leaves the Canvas page where it was */
      D.addEventListener('click', function(e){
        if (!e.target.closest || !e.target.closest('.tab[data-tab], .next [data-go]')) return;
        var was = current();                                         /* read before the kit's own handler runs (this listener captures) */
        setTimeout(function(){ var now = current(); markSeen(now); if (now !== was) toTop(); }, 0);
      }, true);
    }
    /* what is wrong with the page's Next buttons, if anything (used by the render probe) */
    function audit(){
      var out = [];
      ids.forEach(function(t, i){
        var p = panel(t); if (!p) { out.push('Tab "' + t + '" has no panel.'); return; }
        var go = $$(isOwn ? '.obl-next [data-obl-go]' : '.next [data-go]', p).map(function(b){ return isOwn ? b.dataset.oblGo : b.dataset.go; });
        go.forEach(function(g){
          var k = ids.indexOf(g);
          if (k < 0) out.push('In tab "' + t + '" a button goes to "' + g + '", which is not a tab.');
          else if (k !== i + 1 && k !== i - 1) out.push('In tab "' + t + '" a button goes to "' + g + '", which is not the next or the previous tab.');
        });
        if (i < ids.length - 1 && !go.some(function(g){ return ids.indexOf(g) === i + 1; })) out.push('Tab "' + t + '" has no Next button to "' + ids[i + 1] + '".');
      });
      return out;
    }
    return { ids: ids, own: isOwn, name: name, panel: panel, show: show, toTop: toTop, audit: audit, current: current, seen: function(t){ return seen.indexOf(t) > -1; } };
  })();
  function tabOf(el){
    if (!el || !el.closest) return '';
    var p = el.closest('.obl-panel[data-obl-panel]'); if (p) return p.dataset.oblPanel;
    p = el.closest('.panel[id^="tab-"]'); return p ? p.id.slice(4) : '';
  }

  /* ================= 4 · Problem Set (math): whole-set attempts, average of attempts ================= */
  var PSET = (function(){
    if (MODE !== 'graded') return null;
    var PS = PSET_EL, S = store.get('pset', null) || { subs: [], draft: {}, open: true };
    function save(){ store.set('pset', S); }
    /* the same lesson open in a second tab or window: attempts submitted there count here too, so three attempts stay three
       and no submitted attempt is ever written over. Returns true when this copy was behind. */
    function sync(){
      var F = store.get('pset', null);
      if (!F || !F.subs || F.subs.length <= S.subs.length) return false;
      S.subs = F.subs; S.open = !!F.open && F.subs.length < MAXA;
      return true;
    }
    W.addEventListener('storage', function(e){ if (e.key === PRE + 'pset' && sync()) { say('This Problem Set was submitted in another window. The attempts shown are up to date.'); paintAll(); } });
    function last(){ return S.subs[S.subs.length - 1] || null; }
    var ITEMS = $$('[data-obl-q]', PS).map(function(el, n){
      var it = { el: el, id: el.dataset.oblQ || ('q' + (n + 1)), num: el.dataset.oblNum || String(n + 1) };
      el.classList.add('obl-q');
      it.opts = $$('.obl-opt', el);
      if (it.opts.length) {
        it.kind = 'choice';
        it.opts.forEach(function(o, i){ o.type = 'button'; o.addEventListener('click', function(){ if (!S.open) return; S.draft[it.id] = i; save(); paintItem(it); }); });
      } else {
        it.kind = 'typed';
        it.inp = $('input.obl-in', el);
        if (!it.inp) { it.inp = D.createElement('input'); it.inp.type = 'text'; it.inp.className = 'obl-in'; el.appendChild(it.inp); }
        it.inp.autocomplete = 'off'; it.inp.spellcheck = false;
        if (!it.inp.getAttribute('aria-label')) it.inp.setAttribute('aria-label', 'Your answer to problem ' + it.num);
        if (!it.inp.placeholder) it.inp.placeholder = el.dataset.oblPh || 'type your answer';
        it.inp.value = S.draft[it.id] || '';
        it.inp.addEventListener('input', function(){ if (!S.open) return; S.draft[it.id] = it.inp.value; save(); });
      }
      it.fb = D.createElement('div'); it.fb.className = 'obl-fb'; it.fb.setAttribute('aria-live', 'polite'); el.appendChild(it.fb);
      it.tag = D.createElement('div'); it.tag.className = 'obl-missed'; it.tag.hidden = true; el.appendChild(it.tag);
      /* worked problems carry a Show your work pad: typed answers by default, data-obl-work="0" opts out, "1" opts a choice item in */
      var w = el.dataset.oblWork; it.worked = w === '1' || (w !== '0' && it.kind === 'typed');
      if (it.worked) {
        var host = D.createElement('div'); host.setAttribute('data-obl-pad', 'work-' + it.id); host.setAttribute('data-obl-label', 'problem ' + it.num);
        host.setAttribute('data-obl-q-text', 'Problem ' + it.num + ': ' + stem(it, 140));
        if (PAD_REQ) host.setAttribute('data-obl-required', '');
        el.appendChild(host);
      }
      return it;
    });
    function stem(it, n){ var s = $('.obl-stem', it.el); return short((s || it.el).textContent.replace(/^\s*\d+[.)]?\s*/, ''), n || 200); }
    /* one number, or not a number at all. A comma counts only as a thousands separator ("1,250"); "0,5" and "3, 5" are not numbers,
       so a decimal comma is never read as 5 and a list is never read as 35 */
    function num(s){
      s = String(s).trim().replace(/^\$\s*/, '').replace(/\s*%$/, '');
      if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
      var m = s.match(/^(-?\d*\.?\d+)\s*\/\s*(\d*\.?\d+)$/); if (m && +m[2] !== 0) return +m[1] / +m[2];
      return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? +s : NaN;
    }
    function norm(s){ return String(s).toLowerCase().replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').replace(/[.\s]+$/, '').trim(); }
    function judge(it){
      if (it.kind === 'choice') {
        var i = S.draft[it.id], o = i === undefined || i === null ? null : it.opts[i];
        if (!o) return { v: '', ok: false, blank: true };
        return { v: o.textContent.trim(), i: i, ok: o.dataset.ok === '1' };
      }
      var v = String(S.draft[it.id] || '').trim(); if (!v) return { v: '', ok: false, blank: true };
      var tol = it.el.dataset.oblTol === undefined ? null : +it.el.dataset.oblTol;
      var ok = String(it.el.dataset.oblAns || '').split('|').some(function(a){
        var x = num(v), y = num(a);
        if (!isNaN(x) && !isNaN(y)) return Math.abs(x - y) <= (tol !== null ? tol + 1e-12 : 1e-9 + Math.abs(y) * 1e-9);
        return a.trim() !== '' && norm(v) === norm(a);
      });
      return { v: v, ok: ok };
    }
    function paintItem(it){
      var L = last(), r = L ? L.res[it.id] : null, shut = !S.open, el = it.el;
      el.classList.remove('ok', 'no'); it.fb.className = 'obl-fb'; it.fb.innerHTML = '';
      if (it.kind === 'typed') { it.inp.disabled = shut; if (shut && r) it.inp.value = r.v; }
      else {
        var pick = shut && r ? r.i : S.draft[it.id];
        it.opts.forEach(function(o, i){
          var on = i === pick; o.classList.toggle('pick', on); o.setAttribute('aria-pressed', on ? 'true' : 'false');
          o.classList.remove('right', 'wrong'); o.disabled = shut;
          if (shut && on && r) o.classList.add(r.ok ? 'right' : 'wrong');
        });
      }
      /* after a submit a missed item shows only that it was missed (plus a general hint): feedback written for free retries gives answers away */
      if (shut && r) {
        el.classList.add(r.ok ? 'ok' : 'no');
        it.fb.innerHTML = (r.ok ? '✓ Correct' : r.v ? '✗ Not correct' : '✗ No answer') + (!r.ok && el.dataset.oblHint ? ' <span>' + esc(el.dataset.oblHint) + '</span>' : '');
        it.fb.className = 'obl-fb show ' + (r.ok ? 'good' : 'try');
      }
      var missed = !shut && r && !r.ok; it.tag.hidden = !missed; it.tag.textContent = missed ? 'Missed on attempt ' + S.subs.length : '';
    }
    function avg(){ if (!S.subs.length) return 0; return S.subs.reduce(function(a, s){ return a + (s.n ? s.right / s.n : 0); }, 0) / S.subs.length; }
    var WORKED = ITEMS.filter(function(it){ return it.worked; });
    function noWork(){ return PAD_REQ && W.OBL && OBL.pad ? WORKED.filter(function(it){ return !hasWork('work-' + it.id); }) : []; }
    function listNums(a){ var x = a.map(function(it){ return it.num; }); return x.length < 2 ? x.join('') : x.slice(0, -1).join(', ') + ' and ' + x[x.length - 1]; }
    /* one instruction for the whole set, above the first problem */
    if (WORKED.length) {
      var how = D.createElement('p'); how.className = 'obl-ui obl-work-how';
      how.innerHTML = '<b>Show your work</b> ' + (PAD_REQ ? 'is required on ' : 'on ') + (WORKED.length === 1 ? 'problem ' : 'problems ') + esc(listNums(WORKED)) +
        '. Write directly on the screen with a stylus or your finger. On a computer, use a mouse or trackpad. You can also add a photo of work done on paper.';
      ITEMS[0].el.parentNode.insertBefore(how, ITEMS[0].el);
    }
    var card = D.createElement('div'); card.className = 'obl-ui obl-sub';
    card.innerHTML = '<div class="obl-sub-h"><span class="obl-label">Problem Set attempts</span><span>' + MAXA + (MAXA === 1 ? ' attempt' : ' attempts · grade = average of the attempts you submit') + '</span></div>' +
      '<table class="obl-att"><tbody></tbody></table><div class="obl-act"></div><div class="obl-note" aria-live="polite"></div>';
    var lastEl = ITEMS.length ? ITEMS[ITEMS.length - 1].el : null;
    if (lastEl) lastEl.parentNode.insertBefore(card, lastEl.nextSibling); else PS.appendChild(card);
    var attBody = $('tbody', card), act = $('.obl-act', card), note = $('.obl-note', card);
    function say(t){ note.textContent = t || ''; note.classList.toggle('show', !!t); }
    function paintSub(){
      var h = '';
      S.subs.forEach(function(s, i){ h += '<tr><td>Attempt ' + (i + 1) + '</td><td>' + s.right + ' / ' + s.n + '</td><td>' + pc(s.n ? s.right / s.n : 0) + '</td></tr>'; });
      if (S.subs.length) h += '<tr class="tot"><td>Average</td><td></td><td>' + pc(avg()) + '</td></tr>';
      attBody.innerHTML = h;
      var n = S.subs.length;
      act.innerHTML = S.open ? '<button class="obl-btn" type="button" data-g="ask">Submit attempt ' + (n + 1) + ' of ' + MAXA + '</button>'
        : n < MAXA ? '<button class="obl-btn ghost" type="button" data-g="next">Start attempt ' + (n + 1) + ' of ' + MAXA + '</button>'
        : '<span class="obl-label">All ' + MAXA + ' attempts used</span>';
    }
    function paintAll(){ ITEMS.forEach(paintItem); paintSub(); refreshSoon(); }
    function behind(){
      if (!sync()) return false;
      paintAll(); say('This Problem Set was submitted in another window. The attempts shown are up to date.'); return true;
    }
    function ask(){
      if (behind()) return;
      var nw = noWork();
      $$('.obl-work.need', PS).forEach(function(b){ b.classList.remove('need'); });
      if (nw.length) {
        paintSub();
        nw.forEach(function(it){ var b = $('.obl-work', it.el); if (b) b.classList.add('need'); });
        say('Work is required on ' + (nw.length === 1 ? 'problem ' : 'problems ') + listNums(nw) + '. Write it on the screen or add a photo, then submit.');
        ($('.obl-work', nw[0].el) || nw[0].el).scrollIntoView({ block: 'center' }); return;
      }
      var blank = ITEMS.filter(function(it){ return judge(it).blank; }).length, n = S.subs.length + 1;
      say((blank ? blank + (blank === 1 ? ' problem is' : ' problems are') + ' blank and will count as not correct. ' : '') + 'Submitting uses attempt ' + n + ' of ' + MAXA + '.');
      act.innerHTML = '<button class="obl-btn" type="button" data-g="go">Submit attempt ' + n + '</button><button class="obl-btn ghost" type="button" data-g="back">Keep working</button>';
      var go = $('[data-g="go"]', act); if (go) go.focus();
    }
    function submit(){
      if (behind() || !S.open || S.subs.length >= MAXA) return;
      if (noWork().length) { ask(); return; }
      var res = {}, right = 0;
      ITEMS.forEach(function(it){ var j = judge(it); res[it.id] = { v: j.v, ok: !!j.ok }; if (j.i !== undefined) res[it.id].i = j.i; if (j.ok) right++; });
      S.subs.push({ at: Date.now(), res: res, right: right, n: ITEMS.length });
      S.open = false; save(); say(''); paintAll();
      card.scrollIntoView({ block: 'center' });
    }
    act.addEventListener('click', function(e){
      var b = e.target.closest('[data-g]'); if (!b || e.detail > 1) return;
      var g = b.dataset.g;
      if (g === 'ask') ask();
      else if (g === 'go') submit();
      else if (g === 'back') { say(''); paintSub(); }
      else if (g === 'next' && !behind() && S.subs.length < MAXA) { S.open = true; save(); say(''); paintAll(); if (ITEMS[0]) ITEMS[0].el.scrollIntoView({ block: 'start' }); }
    });
    return { el: PS, items: ITEMS, worked: WORKED, avg: avg, subs: function(){ return S.subs.length; }, state: function(){ return S; }, paint: paintAll, stem: stem, max: MAXA };
  })();

  /* ================= 3 · Traffic-light tracker ================= */
  var CUSTOM = [], DONE = store.get('done', {}), ENGINE = null, lastU = [];
  function mark(id){
    if (DONE[id]) return;
    var F = store.get('done', {}); Object.keys(F).forEach(function(k){ DONE[k] = 1; });      /* keep what another window marked done */
    DONE[id] = 1; store.set('done', DONE); refreshSoon();
  }
  /* typed answers are kept between visits. A page that saves its own boxes loses nothing by this: a box that already holds text is left alone,
     and what is stored follows the box (a kit's Reset empties the stored copy too, on the next click). config "save": false switches it off. */
  var SAVE = CFG.save !== false && PADC.save !== false, TA = {};
  function keeps(el){ return SAVE && !ours(el) && el.dataset.oblSave !== 'off'; }
  function syncBoxes(){
    if (!SAVE) return;
    $$('textarea, input[data-obl-name]').forEach(function(el){
      if (!keeps(el)) return;
      var k = el.tagName === 'TEXTAREA' ? 'ta:' + boxKey(el) : 'name';
      if (TA[k] !== el.value) { TA[k] = el.value; store.set(k, el.value); }
    });
  }
  $$('textarea, input[data-obl-name]').forEach(function(el){
    if (!keeps(el)) return;
    var k = el.tagName === 'TEXTAREA' ? 'ta:' + boxKey(el) : 'name', sv = store.get(k, '');
    if (!el.value && sv) { el.value = sv; el.dispatchEvent(new Event('input', { bubbles: true })); }
    TA[k] = el.value;
  });
  function filled(el){ return words(el.value) >= Math.max(1, +(el.dataset.min || 0)) || (el.tagName === 'TEXTAREA' && hasWork('w-' + boxKey(el))); }
  function partId(el, i){ return 'part:' + (el.id || el.dataset.oblKey || i); }
  function units(){
    var U = [];
    function add(id, el, label, done, tab){ U.push({ i: U.length, id: id, el: el, label: short(label, 72), done: !!done, tab: tab !== undefined ? tab : tabOf(el) }); }
    NAV.ids.forEach(function(t){ add('tab:' + t, null, wd('unit', 'Open this tab'), NAV.seen(t), t); });
    $$('[data-obl-part]').forEach(function(el, i){
      var id = partId(el, i), rule = el.dataset.oblDone || '', done;
      var tas = $$('textarea, input[type="text"]', el).filter(function(x){ return !ours(x); }), cbs = $$('input[type="checkbox"]', el);
      if (rule.indexOf('class:') === 0) done = el.classList.contains(rule.slice(6));
      else if (rule === 'check' || (!rule && !tas.length && cbs.length)) done = cbs.length > 0 && cbs.every(function(c){ return c.checked; });
      else if (!rule && tas.length) done = tas.every(filled);
      else done = !!DONE[id];   /* "click", "input", "manual", or nothing to read: the first use (or OBL.tracker.mark) completes it */
      add(id, el, el.dataset.oblPart || 'Activity', done);
    });
    $$('textarea').forEach(function(el){
      if (ours(el) || el.closest('[data-obl-part]')) return;
      add('ta:' + boxKey(el), el, 'Written answer: ' + labelFor(el), filled(el));
    });
    $$('input[type="checkbox"][data-obl-check]').forEach(function(el, i){
      if (el.closest('[data-obl-part]')) return;
      var lb = el.closest('label'); add('ck:' + (el.id || i), el, 'Checklist: ' + (lb ? lb.textContent : labelFor(el)), el.checked);
    });
    $$('.optima-widget').forEach(function(el, i){
      if (el.closest('[data-obl-part]') || el.closest('[data-obl-pset]')) return;
      var h = $('h2, h3, h4, .ow-title, .ow-prompt', el);
      add('ow:' + (el.id || i), el, 'Activity: ' + (el.dataset.label || (h ? h.textContent : 'activity ' + (i + 1))), DONE['ow:' + (el.id || i)]);
    });
    CUSTOM.forEach(function(c){ add('u:' + c.id, c.el, c.label, DONE['u:' + c.id]); });
    if (PSET) PSET.worked.forEach(function(it){ add('work:' + it.id, $('.obl-work', it.el) || it.el, 'Problem ' + it.num + ': show your work', hasWork('work-' + it.id)); });
    return U;
  }
  /* the first use of an activity completes it (tried, not right or wrong) */
  ['click', 'input', 'change'].forEach(function(n){
    D.addEventListener(n, function(e){
      if (!e.target.closest) return;
      var p = e.target.closest('[data-obl-part]');
      if (p && !ours(e.target)) {
        var rule = p.dataset.oblDone || '', i = $$('[data-obl-part]').indexOf(p);
        if ((rule === 'click' && n === 'click') || (rule === 'input' && n !== 'click') || (!rule && !$('textarea, input[type="text"], input[type="checkbox"]', p))) mark(partId(p, i));
      }
      var w = e.target.closest('.optima-widget');
      if (w && !w.closest('[data-obl-part]')) mark('ow:' + (w.id || $$('.optima-widget').indexOf(w)));
    }, true);
  });
  function band(p){ return p < 70 ? 'red' : p < 90 ? 'amber' : 'green'; }
  function tally(){
    if (ENGINE) return ENGINE();
    var U = units(), by = {}, order = [], done = 0;
    function row(t){ if (!by[t]) { by[t] = { tab: t, name: t ? NAV.name(t) : (NAV.ids.length ? 'Whole lesson' : 'This lesson'), done: 0, n: 0, left: [], leftI: [] }; order.push(t); } return by[t]; }
    NAV.ids.forEach(row);
    U.forEach(function(u){ var b = row(NAV.ids.indexOf(u.tab) > -1 ? u.tab : ''); b.n++; if (u.done) { b.done++; done++; } else { b.left.push(u.label); b.leftI.push(u.i); } });
    var n = U.length, comp = n ? CP * done / n : 0, corr = PSET ? KP * PSET.avg() : 0;
    order.forEach(function(t){ var b = by[t]; b.pts = n ? CP * b.done / n : 0; b.max = n ? CP * b.n / n : 0; });
    lastU = U;
    return { rows: order.map(function(t){ return by[t]; }).filter(function(b){ return b.n; }), done: done, n: n, pct: n ? 100 * done / n : 0,
      comp: r1(comp), corr: r1(corr), total: r1(r1(comp) + r1(corr)), max: r1(CP + KP), cp: CP, kp: KP, graded: !!PSET, subs: PSET ? PSET.subs() : 0 };
  }
  var TRACK = CFG.tracker !== false;
  /* a math kit with its own grading engine (kitA1 GRADE) keeps its numbers; the light shows them */
  if (TRACK && W.GRADE && typeof W.GRADE.tally === 'function' && !PSET) {
    ENGINE = function(){
      var T = W.GRADE.tally(), st = W.GRADE.state ? W.GRADE.state() : { subs: [] }, kg = (W.CFG && W.CFG.grade) || {};
      var kp = numOr(kg.correct, 8), cp = numOr(kg.completion, r1(T.max - kp));
      return { rows: T.rows, done: T.done, n: T.n, pct: T.n ? 100 * T.done / T.n : 0, comp: T.comp, corr: T.corr, total: T.total, max: T.max, cp: cp, kp: kp, graded: true, subs: st.subs.length, kit: true };
    };
    D.documentElement.classList.add('obl-kit-grade');
  }
  var light = null, SEG = {}, BADGE = {}, lastPaint = '';
  function jumpBtn(tabName, label, i){ return '<li><button type="button" class="obl-jump" data-obl-j="' + i + '">' + (tabName ? '<b>' + esc(tabName) + '</b> · ' : '') + esc(label) + '</button></li>'; }
  function jump(i){
    var u = lastU[i]; if (!u) return;
    if (u.tab && NAV.current() !== u.tab) NAV.show(u.tab, true);
    setTimeout(function(){
      var vis = u.el && u.el.getClientRects().length, el = vis ? u.el : (u.tab ? NAV.panel(u.tab) : null); if (!el) return;
      el.scrollIntoView({ block: vis ? 'center' : 'start' });
      el.classList.add('obl-flash'); setTimeout(function(){ el.classList.remove('obl-flash'); }, 1800);
    }, 60);
  }
  if (TRACK) {
    light = D.createElement('aside'); light.className = 'obl-ui obl-light'; light.setAttribute('data-ra-skip', ''); light.setAttribute('data-band', 'red');
    light.innerHTML = '<button type="button" class="obl-light-b" aria-expanded="false" aria-controls="obl-light-p"><span class="obl-lamps" aria-hidden="true"><i class="r"></i><i class="a"></i><i class="g"></i></span>' +
      '<span class="obl-light-n"></span><span class="obl-light-s"></span></button><div class="obl-light-p" id="obl-light-p" hidden></div>';
    D.body.appendChild(light);
    /* the light stands in the gutter beside the lesson when there is one, and shrinks to a pill in the corner when there is not, so it never covers the work */
    var pinned = null;
    /* other things pinned to the window (a kit's side rail, an Ask tab): the light must not sit on them either */
    var hits = function(){
      if (!pinned) pinned = $$('body *').filter(function(e){ return e !== light && !light.contains(e) && !ours(e) && getComputedStyle(e).position === 'fixed'; });
      var a = light.getBoundingClientRect();
      return pinned.some(function(e){
        var b = e.getBoundingClientRect();
        return b.width > 0 && b.height > 0 && b.width < W.innerWidth * 0.6 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      });
    };
    var fit = function(){
      var main = $('[data-obl-top]') || $('.canvas-frame') || $('main') || $('.wrap');
      var free = main ? W.innerWidth - main.getBoundingClientRect().right : 0;
      light.classList.remove('compact', 'left');
      if (W.innerWidth <= 1000 || free < 136 || hits()) { light.classList.add('compact'); if (hits()) light.classList.add('left'); }
      D.body.classList.toggle('obl-light-compact', light.classList.contains('compact'));
    };
    fit(); W.addEventListener('resize', fit); W.addEventListener('load', function(){ pinned = null; fit(); }); setTimeout(function(){ pinned = null; fit(); }, 800);
    var lb = $('.obl-light-b', light), lp = $('.obl-light-p', light);
    lb.addEventListener('click', function(){ var open = lp.hidden; lp.hidden = !open; lb.setAttribute('aria-expanded', open ? 'true' : 'false'); });
    D.addEventListener('keydown', function(e){ if (e.key === 'Escape' && !lp.hidden) { lp.hidden = true; lb.setAttribute('aria-expanded', 'false'); lb.focus(); } });
    D.addEventListener('click', function(e){
      var j = e.target.closest && e.target.closest('.obl-jump'); if (!j) return;
      lp.hidden = true; lb.setAttribute('aria-expanded', 'false'); jump(+j.dataset.oblJ);
    });
    if (!ENGINE) {
      /* a count on every tab button and a strip at the foot of every tab */
      NAV.ids.forEach(function(t){
        var b = $$(NAV.own ? '.obl-tab[data-obl-tab]' : '.tab[data-tab]')[NAV.ids.indexOf(t)], p = NAV.panel(t);
        if (b) { var s = D.createElement('span'); s.className = 'obl-tb'; b.appendChild(s); BADGE[t] = s; }
        if (!p) return;
        var d = D.createElement('div'); d.className = 'obl-ui obl-seg'; d.setAttribute('aria-live', 'polite'); d.setAttribute('data-ra-skip', '');
        var nx = $$('.obl-next, .next', p).pop();
        if (nx && nx.parentNode) nx.parentNode.insertBefore(d, nx); else p.appendChild(d);
        SEG[t] = d;
      });
    }
  }
  function refresh(){
    syncBoxes();
    var T = tally(); if (!light) return T;
    var bd = band(T.pct), names = { red: wd('red', 'Red light: under 70 percent of parts done'), amber: wd('amber', 'Amber light: 70 to 89 percent of parts done'), green: wd('green', 'Green light: 90 percent or more of parts done') };
    var sig = [T.done, T.n, T.comp, T.corr, T.total, T.subs, T.rows.map(function(b){ return b.done + '/' + b.n; }).join(',')].join('|');
    if (sig === lastPaint) return T; lastPaint = sig;
    light.setAttribute('data-band', bd);
    $('.obl-light-n', light).innerHTML = wd('count', '<b>{done} of {n}</b> parts done', { done: T.done, n: T.n });
    $('.obl-light-s', light).textContent = wd('points', '{x} of {max} points', { x: f1(T.total), max: T.max });
    $('.obl-light-b', light).setAttribute('aria-label', wd('aria', 'Lesson progress. {done} of {n} parts done. {band}. Lesson points {x} of {max}. Open the list of what is not done.', { done: T.done, n: T.n, band: names[bd], x: f1(T.total), max: T.max }));
    var h = '<div class="obl-label">' + wd('panelHead', 'Lesson points') + '</div><div class="obl-rows">';
    if (T.graded) h += '<span>' + wd('completion', 'Completion') + '</span><span>' + f1(T.comp) + ' / ' + T.cp + '</span><span>' + wd('pset', 'Problem Set') + '</span><span>' + (T.subs ? f1(T.corr) : '–') + ' / ' + T.kp + '</span>';
    else h += '<span>' + wd('partsRow', 'Parts done') + '</span><span>' + T.done + ' / ' + T.n + '</span>';
    h += '<span class="t">' + wd('panelHead', 'Lesson points') + '</span><span class="t">' + f1(T.total) + ' / ' + T.max + '</span></div>';
    var left = [];
    T.rows.forEach(function(b){ b.left.forEach(function(l, k){ left.push(T.kit ? '<li>' + esc(b.name) + ' · ' + esc(l) + '</li>' : jumpBtn(T.rows.length > 1 ? b.name : '', l, b.leftI[k])); }); });
    h += left.length ? '<div class="obl-label">' + wd('notDone', 'Not done ({k})', { k: left.length }) + '</div><ul class="obl-jl">' + left.join('') + '</ul>' : '<div class="obl-label">' + wd('allDone', 'Every part is done') + '</div>';
    $('.obl-light-p', light).innerHTML = h;
    T.rows.forEach(function(b){
      var all = b.done === b.n, bg = BADGE[b.tab], sg = SEG[b.tab];
      if (bg) { bg.textContent = all ? '✓' : b.done + '/' + b.n; bg.classList.toggle('ok', all); bg.title = wd('badge', '{done} of {n} parts done', { done: b.done, n: b.n }); }
      if (!sg) return;
      var s = '<div class="obl-seg-h"><span class="obl-label">' + wd('segLabel', 'This tab') + '</span><span class="obl-seg-n">' + (all ? '✓ ' : '') + wd('segCount', '{done} of {n} parts done', { done: b.done, n: b.n }) + '</span></div>';
      if (!all) s += '<ul class="obl-jl">' + b.left.map(function(l, k){ return jumpBtn('', l, b.leftI[k]); }).join('') + '</ul>';
      sg.innerHTML = s; sg.classList.toggle('ok', all);
    });
    emit('progress', T);
    return T;
  }
  var rt = null;
  function refreshSoon(){ clearTimeout(rt); rt = setTimeout(refresh, 160); }
  ['click', 'input', 'change', 'keyup', 'tabchange', 'obl:pad', 'obl:marks'].forEach(function(n){ D.addEventListener(n, refreshSoon, true); });

  /* ================= 5 · PDF ================= */
  var EXTRA = [];
  function nameOf(){ var n = $('[data-obl-name]'); return n ? String(n.value || '').trim() : ''; }
  /* sections()                      everything, for a page whose PDF this module builds
     sections({ parts: ['points'] }) only the named parts (points, pset, answers, marks, extra), for a kit that builds its own PDF */
  function sections(opt){
    var T = tally(), h = '', P = opt && opt.parts;
    function want(k){ return !P || P.indexOf(k) > -1; }
    if (want('points')) h += pointsHtml(T);
    if (PSET && want('pset')) h += psetHtml(T);
    if (want('answers')) h += answersHtml();
    if (want('marks') && W.OBL && OBL.reader && OBL.reader.pdf) h += OBL.reader.pdf();
    if (want('extra')) EXTRA.forEach(function(f){ try { h += f() || ''; } catch(e){} });
    return h;
  }
  function pointsHtml(T){
    var h = '';
    h += '<table class="tot">' + (T.graded ? '<tr><td>Completion</td><td>' + f1(T.comp) + ' / ' + T.cp + '</td></tr><tr><td>Problem Set</td><td>' + f1(T.corr) + ' / ' + T.kp + '</td></tr>' : '<tr><td>' + wd('partsRow', 'Parts done') + '</td><td>' + T.done + ' of ' + T.n + '</td></tr>') +
      '<tr class="sum"><td>' + wd('panelHead', 'Lesson points') + '</td><td>' + f1(T.total) + ' / ' + T.max + '</td></tr></table>';
    h += '<h2>Completion · ' + T.cp + ' points</h2><table class="ps"><tr><th>' + wd('pdfPart', 'Part of the lesson') + '</th><th>' + wd('pdfDone', 'Done') + '</th></tr>';
    T.rows.forEach(function(b){ h += '<tr><td>' + esc(b.name) + '</td><td>' + b.done + ' of ' + b.n + '</td></tr>'; });
    h += '<tr class="sum"><td>' + wd('pdfAll', 'All parts') + '</td><td>' + T.done + ' of ' + T.n + '</td></tr></table><p class="calc">' + T.cp + ' × ' + T.done + ' / ' + T.n + ' = ' + f1(T.comp) + ' points</p>';
    var left = []; T.rows.forEach(function(b){ b.left.forEach(function(l){ left.push('<li>' + (T.rows.length > 1 ? esc(b.name) + ' · ' : '') + esc(l) + '</li>'); }); });
    if (left.length) h += '<div class="q">' + wd('pdfLeft', 'Not done') + '</div><ul class="left">' + left.join('') + '</ul>';
    return h;
  }
  function psetHtml(T){
    var h = '';
    {
      var S = PSET.state();
      h += '<h2>Problem Set · ' + KP + ' points</h2>';
      if (!S.subs.length) h += '<p class="missing">No attempt submitted.</p>';
      else {
        h += '<table class="ps"><tr><th>Attempt</th><th>Correct</th><th>Percent</th></tr>';
        S.subs.forEach(function(s, i){ h += '<tr><td>Attempt ' + (i + 1) + '</td><td>' + s.right + ' of ' + s.n + '</td><td>' + pc(s.n ? s.right / s.n : 0) + '</td></tr>'; });
        h += '<tr class="sum"><td>Average of ' + S.subs.length + (S.subs.length === 1 ? ' attempt' : ' attempts') + '</td><td></td><td>' + pc(PSET.avg()) + '</td></tr></table><p class="calc">' + KP + ' × ' + pc(PSET.avg()) + ' = ' + f1(T.corr) + ' points</p>';
      }
      h += '<table class="ps"><tr><th>#</th><th>Problem</th>' + (S.subs.length ? S.subs.map(function(s, i){ return '<th>Attempt ' + (i + 1) + '</th>'; }).join('') : '<th>Answer</th>') + '</tr>';
      PSET.items.forEach(function(it){
        h += '<tr><td>' + esc(it.num) + '</td><td>' + esc(PSET.stem(it)) + '</td>';
        S.subs.forEach(function(s){ var r = s.res[it.id]; h += '<td>' + (!r || !r.v ? '<span class="missing">(blank)</span>' : esc(r.v) + ' ' + (r.ok ? '✓' : '✗')) + '</td>'; });
        if (!S.subs.length) h += '<td><span class="missing">(not submitted)</span></td>';
        h += '</tr>';
      });
      h += '</table>';
      if (PSET.worked.length) {
        h += '<h2>Work shown</h2>';
        PSET.worked.forEach(function(it){
          var w = W.OBL && OBL.pad ? OBL.pad.html('work-' + it.id) : '';
          h += '<div class="wk"><div class="q">Problem ' + esc(it.num) + '</div>' + (w || '<div class="a missing">No work shown.</div>') + '</div>';
        });
      }
    }
    return h;
  }
  function answersHtml(){
    var h = '', boxes = $$('textarea').filter(function(el){ return !ours(el); });
    if (boxes.length) {
      h += '<h2>Written answers</h2>';
      boxes.forEach(function(el){
        var w = W.OBL && OBL.pad ? OBL.pad.html('w-' + boxKey(el)) : '', typed = String(el.value || '').trim();
        h += '<div class="wk"><div class="q">' + esc(short(labelFor(el), 200)) + '</div>' + (typed ? '<div class="a">' + esc(typed) + '</div>' : '') + w + (!typed && !w ? '<div class="a missing">(no answer)</div>' : '') + '</div>';
      });
    }
    return h;
  }
  function pdfDoc(){
    var nm = nameOf(), title = CFG.title || D.title || 'Lesson';
    var css = 'body{font:14.5px/1.55 Georgia,serif;color:#0E1C42;max-width:760px;margin:0 auto;padding:28px 36px}h1{font:700 22px/1.2 Arial,sans-serif;margin:0 0 4px}.sub{font:12.5px/1.4 Arial,sans-serif;color:#5E6875;margin-bottom:14px}' +
      'h2{font:700 11px/1.3 Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#0E1C42;margin:22px 0 6px;padding-top:10px;border-top:2px solid #0E1C42}' +
      'table.tot{border-collapse:collapse;font:700 14px/1.4 Arial,sans-serif;margin:0 0 6px;border:2px solid #0E1C42}table.tot td{padding:6px 14px;border-bottom:1px solid #C9D3DE}table.tot td:last-child{text-align:right;min-width:90px}table.tot tr.sum td{font-size:17px;background:#F3F6FA;border-bottom:0}' +
      'table.ps{border-collapse:collapse;width:100%;font-size:13.5px;margin-bottom:8px}table.ps th{font:700 10.5px/1.3 Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;text-align:left;color:#5E6875;border-bottom:1px solid #C9D3DE;padding:4px 8px 4px 0}' +
      'table.ps td{vertical-align:top;border-bottom:1px solid #E2EAF3;padding:6px 8px 6px 0}table.ps tr.sum td{font-weight:700;border-top:1px solid #0E1C42}.calc{font:700 13px/1.4 Arial,sans-serif;margin:4px 0 10px}ul.left{margin:4px 0 0;padding-left:18px;font-size:12.5px;line-height:1.45}' +
      '.q{font:700 13px/1.45 Arial,sans-serif;margin-top:10px}.a{white-space:pre-wrap;margin:3px 0 0}.missing{color:#B3261E;font-style:italic}.wk{break-inside:avoid;margin-bottom:10px}.wk img{display:block;max-width:100%;margin:6px 0;border:1px solid #C9D3DE}.wk img.wp{max-height:520px}' +
      '.mk{break-inside:avoid;margin:0 0 10px;padding-left:10px;border-left:3px solid #C9D3DE}.mk .k{font:700 11px/1.4 Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#5E6875}.mk .t{font-style:italic;white-space:pre-wrap}.mk .n{font:13.5px/1.45 Arial,sans-serif;margin-top:3px}.mk svg{vertical-align:middle;margin-right:5px}.mk img{display:block;max-width:60%;border:1px solid #C9D3DE;margin-top:4px}';
    return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>' + esc(title) + (nm ? ' - ' + esc(nm) : '') + '<\/title><style>' + css + '<\/style><\/head><body><h1>' + esc(title) + '<\/h1><div class="sub">' +
      (nm ? esc(nm) : '<span class="missing">(no name entered)<\/span>') + (CFG.footer ? ' · ' + esc(CFG.footer) : '') + '<\/div>' + sections() + '<\/body><\/html>';
  }
  function print(){
    var win = W.open('', '_blank');
    if (!win) { $$('.obl-print-note').forEach(function(n){ n.textContent = 'The PDF window was blocked. Allow pop-ups for this page and try again.'; n.classList.add('show'); }); return false; }
    win.document.write(pdfDoc()); win.document.close();
    var imgs = Array.prototype.slice.call(win.document.images), left = imgs.length, fired = false;
    function go(){ if (fired) return; fired = true; win.focus(); win.print(); }
    function one(){ if (--left <= 0) setTimeout(go, 250); }
    if (!left) setTimeout(go, 400);
    else { imgs.forEach(function(im){ if (im.complete) one(); else { im.onload = one; im.onerror = one; } }); setTimeout(go, 5000); }
    return true;
  }
  /* Download: if anything is not done, say what, and let the student go back or download as is (on the page, never a browser dialog) */
  var endEl = null;
  function endCheck(btn){
    var T = refresh() || tally(), li = [];
    T.rows.forEach(function(b){ b.left.forEach(function(l, k){ li.push(jumpBtn(T.rows.length > 1 ? b.name : '', l, b.leftI[k])); }); });
    var noSub = !!PSET && !PSET.subs();
    if (!endEl) { endEl = D.createElement('div'); endEl.className = 'obl-ui obl-end'; endEl.setAttribute('role', 'alertdialog'); endEl.setAttribute('aria-label', wd('endAria', 'Parts of this lesson are not done')); endEl.setAttribute('data-ra-skip', ''); endEl.hidden = true;
      endEl.addEventListener('click', function(e){
        var b = e.target.closest('[data-e]'); if (e.target.closest('.obl-jump')) { endEl.hidden = true; return; }
        if (!b) return; endEl.hidden = true;
        if (b.dataset.e === 'go') print(); else { var j = $('.obl-jump', endEl); if (j) jump(+j.dataset.oblJ); }
      }); }
    if (!li.length && !noSub) { endEl.hidden = true; print(); return; }
    var host = btn.closest('.obl-pdfbar') || btn; host.parentNode.insertBefore(endEl, host);
    var h = '<div class="obl-seg-h"><span class="obl-label">' + wd('endHead', 'Before you download') + '</span><span class="obl-seg-n">' + wd('endPoints', '{x} of {max} points so far', { x: f1(T.total), max: T.max }) + '</span></div>';
    if (li.length) h += '<p>' + (li.length === 1 ? wd('endLeftOne', 'Not done: {k} part', { k: li.length }) : wd('endLeft', 'Not done: {k} parts', { k: li.length })) + '</p><ul class="obl-jl">' + li.join('') + '</ul>';
    if (noSub) h += '<p>Problem Set: no attempt submitted · 0 of ' + KP + ' points</p>';
    h += '<div class="obl-end-act"><button class="obl-btn" type="button" data-e="back">' + wd('endBack', 'Go back and finish') + '</button><button class="obl-btn ghost" type="button" data-e="go">' + wd('endGo', 'Download as is') + '</button></div>';
    endEl.innerHTML = h; endEl.hidden = false; endEl.scrollIntoView({ block: 'center' });
    var fb = $('[data-e="back"]', endEl); if (fb) fb.focus();
  }
  D.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-obl-pdf]'); if (b) { e.preventDefault(); endCheck(b); } });

  W.OBL = {
    cfg: CFG, subject: SUBJ, math: IS_MATH, mode: MODE, lesson: LESSON, padRequired: PAD_REQ,
    store: store, idb: idb, emit: emit, esc: esc, boxKey: boxKey, labelFor: labelFor, ours: ours, $: $, $$: $$,
    nav: NAV, pset: PSET,
    tracker: {
      unit: function(id, label, el){ CUSTOM.push({ id: id, label: label, el: el || null }); refreshSoon(); },
      mark: function(id){ mark('u:' + id); },
      tally: tally, band: band, refresh: refresh
    },
    pdf: { sections: sections, doc: pdfDoc, print: print, add: function(f){ EXTRA.push(f); } }
  };
  if (PSET) PSET.paint();
  refresh();
  emit('ready', null);
})();
