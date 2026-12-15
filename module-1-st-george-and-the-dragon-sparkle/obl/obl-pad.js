/* Optima build logistics (OBL) · handwriting window + photo of paper work. Load after obl.js.
   Two places it appears, both found by scanning the page (nothing to call):
     1 Work box  <div data-obl-pad="KEY" data-obl-label="problem 3" [data-obl-required]></div>
       "Show your work": Write on screen / Add a photo. obl.js writes one under every worked problem of a math Problem Set.
     2 Writing box  <textarea data-obl-write>, every textarea inside [data-obl-writers-desk], and config pad.selector.
       Type / Write by hand / Add a photo. Typing stays the default and nothing is required, so students can practise typing.
   The window: Pen, Eraser, Undo, Clear, Paper (Blank, Lined, Dot grid, Graph paper), More space, Full screen.
   Pointer events (stylus, finger, mouse), palm rejection (once a pen has touched, touch is ignored), touch-action none.
   Saved in IndexedDB at once, stroke by stroke, as point lists; photos are shrunk to JPEG (long edge 1400), three per box.
   API: OBL.pad.has(key), .html(key) (pictures for the PDF), .clear(key), .create(container, {key,label,bare}), .scan(). */
(function(){
  'use strict';
  var W = window, D = document, OBL = W.OBL; if (!OBL || OBL.pad) return;
  var $ = OBL.$, $$ = OBL.$$, esc = OBL.esc;
  var LW = 1000, H0 = 420, HMAX = 3600, INK = '#0E1C42', MAXP = 3;
  var PAPERS = [['blank', 'Blank'], ['lined', 'Lined'], ['dots', 'Dot grid'], ['graph', 'Graph paper']];
  var CP = OBL.cfg.pad || {}, DEF_PAPER = PAPERS.some(function(p){ return p[0] === CP.paper; }) ? CP.paper : (OBL.math ? 'graph' : 'lined');
  var REC = {}, PADS = [], pending = 0;
  function rec(key){ return REC[key] || (REC[key] = { s: [], H: 0, p: [], paper: '' }); }

  /* ---------- drawing ---------- */
  function strokeTo(c, k, st, from){
    c.globalCompositeOperation = st.e ? 'destination-out' : 'source-over';
    c.strokeStyle = INK; c.lineWidth = Math.max(0.8, st.w * k); c.lineCap = 'round'; c.lineJoin = 'round';
    var p = st.p, i0 = from && from >= 2 ? from - 2 : 0;
    c.beginPath(); c.moveTo(p[i0] * k, p[i0 + 1] * k);
    if (p.length === 2) c.lineTo(p[0] * k + 0.01, p[1] * k);
    for (var i = i0 + 2; i < p.length; i += 2) c.lineTo(p[i] * k, p[i + 1] * k);
    c.stroke(); c.globalCompositeOperation = 'source-over';
  }
  function paperTo(c, kind, w, h, k){
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
    var x, y;
    if (kind === 'lined') {
      c.strokeStyle = 'rgba(60,105,160,.42)'; c.lineWidth = Math.max(1, k * 1.3); c.beginPath();
      for (y = 46; y * k < h; y += 46) { c.moveTo(0, Math.round(y * k) + .5); c.lineTo(w, Math.round(y * k) + .5); }
      c.stroke();
    } else if (kind === 'graph') {
      [[25, 'rgba(60,105,160,.20)', 1], [125, 'rgba(60,105,160,.46)', 1.4]].forEach(function(g){
        c.strokeStyle = g[1]; c.lineWidth = Math.max(1, k * g[2]); c.beginPath();
        for (x = g[0]; x < LW; x += g[0]) { c.moveTo(Math.round(x * k) + .5, 0); c.lineTo(Math.round(x * k) + .5, h); }
        for (y = g[0]; y * k < h; y += g[0]) { c.moveTo(0, Math.round(y * k) + .5); c.lineTo(w, Math.round(y * k) + .5); }
        c.stroke();
      });
    } else if (kind === 'dots') {
      c.fillStyle = 'rgba(60,105,160,.6)'; var r = Math.max(1, k * 2);
      for (y = 25; y * k < h; y += 25) for (x = 25; x < LW; x += 25) { c.beginPath(); c.arc(x * k, y * k, r, 0, 6.2832); c.fill(); }
    }
  }
  function layer(R, k, w, h){ var c = D.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d'); R.s.forEach(function(st){ strokeTo(x, k, st); }); return c; }
  function calcInk(key){
    var R = rec(key);
    if (!R.s.some(function(st){ return !st.e; })) return false;
    if (!R.s.some(function(st){ return st.e; })) return true;
    var k = 200 / LW, c = layer(R, k, 200, Math.max(1, Math.round((R.H || H0) * k))), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    for (var i = 3; i < d.length; i += 4) if (d[i] > 24) return true;
    return false;
  }
  function hasInk(key){ var R = rec(key); if (R.ink === undefined) R.ink = calcInk(key); return !!R.ink; }
  function has(key){ return hasInk(key) || rec(key).p.length > 0; }
  function png(key){   /* the writing on its paper, cut off below the lowest ink */
    var R = rec(key); if (!hasInk(key)) return '';
    var maxY = 0; R.s.forEach(function(st){ if (st.e) return; for (var i = 1; i < st.p.length; i += 2) if (st.p[i] > maxY) maxY = st.p[i]; });
    var h = Math.max(60, Math.min(R.H || H0, Math.ceil(maxY) + 30)), b = D.createElement('canvas'); b.width = LW; b.height = h;
    var bc = b.getContext('2d'); paperTo(bc, R.paper || DEF_PAPER, LW, h, 1); bc.drawImage(layer(R, 1, LW, h), 0, 0);
    try { return b.toDataURL('image/png'); } catch(e){ return ''; }
  }
  function html(key){
    var R = rec(key), d = png(key), h = '';
    if (d) h += '<img class="wd" src="' + d + '" alt="Handwritten work">';
    R.p.forEach(function(src){ h += '<img class="wp" src="' + src + '" alt="Photo of work on paper">'; });
    return h;
  }
  function shrink(file, cb){
    var fr = new FileReader();
    fr.onerror = function(){ cb(null); };
    fr.onload = function(){
      var im = new Image();
      im.onerror = function(){ cb(null); };
      im.onload = function(){
        var m = Math.max(im.naturalWidth, im.naturalHeight), k = m > 1400 ? 1400 / m : 1;
        var c = D.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        try { cb(c.toDataURL('image/jpeg', 0.8)); } catch(e){ cb(null); }
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  }
  function put(key, fail){
    var R = rec(key), empty = !R.s.length && !R.p.length;
    OBL.idb.put('pad:' + key, empty ? null : { s: R.s, H: R.H, p: R.p, paper: R.paper }, function(ok){ if (!ok && !empty && fail) fail(); });
    OBL.emit('pad', { key: key });
  }
  function load(key, cb){
    pending++;
    OBL.idb.get('pad:' + key, function(v){
      if (v && v.s && v.p) {
        /* a student who started writing before the saved work arrived keeps both: the saved strokes, then the new ones */
        var cur = REC[key], late = cur && (cur.s.length || cur.p.length);
        REC[key] = { s: v.s.concat(late ? cur.s : []), H: Math.max(v.H || 0, late ? cur.H || 0 : 0), p: v.p.concat(late ? cur.p : []).slice(0, MAXP), paper: (late && cur.paper) || v.paper || '' };
        if (late) put(key);
      }
      pending--; cb(); OBL.emit('pad', { key: key });
    });
  }

  /* ---------- one handwriting window ---------- */
  function create(box, o){
    var key = o.key, lab = esc(o.label || 'your work');
    var pad = D.createElement('div'); pad.className = 'obl-pad'; pad.hidden = !o.bare;
    pad.innerHTML = '<div class="obl-tools" role="toolbar" aria-label="Handwriting tools for ' + lab + '">' +
      '<button type="button" data-t="pen" class="on" aria-pressed="true">Pen</button><button type="button" data-t="erase" aria-pressed="false">Eraser</button>' +
      '<button type="button" data-t="undo">Undo</button><button type="button" data-t="clear">Clear</button>' +
      '<label>Paper <select data-t="paper">' + PAPERS.map(function(p){ return '<option value="' + p[0] + '">' + p[1] + '</option>'; }).join('') + '</select></label>' +
      '<button type="button" data-t="more">More space</button><button type="button" data-t="full" aria-pressed="false">Full screen</button>' +
      (o.bare ? '' : '<button type="button" data-t="done">Done</button>') + '</div>' +
      '<div class="obl-pad-q"></div><canvas role="img" aria-label="Writing area for ' + lab + '. Write with a stylus, a finger, or a mouse."></canvas>';
    box.appendChild(pad);
    var cv = $('canvas', pad), ctx = cv.getContext('2d'), tools = $('.obl-tools', pad), padQ = $('.obl-pad-q', pad), fullBtn = $('[data-t="full"]', pad), sel = $('select', pad);
    var inkCv = D.createElement('canvas'), ictx = inkCv.getContext('2d'), papCv = D.createElement('canvas'), pctx = papCv.getContext('2d');
    var tool = 'pen', cur = null, pid = null, penSeen = false, undoClear = null, isFull = false, wentNative = false, viewH = 0, raf = 0;
    padQ.textContent = o.qText || '';
    function R(){ return rec(key); }
    function fsEl(){ return D.fullscreenElement || D.webkitFullscreenElement || null; }
    function comp(){ raf = 0; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(papCv, 0, 0); ctx.drawImage(inkCv, 0, 0); }
    function compSoon(){ if (!raf) raf = (W.requestAnimationFrame || setTimeout)(comp); }
    function rebuild(){
      var k = cv.width / LW;
      ictx.setTransform(1, 0, 0, 1, 0, 0); ictx.clearRect(0, 0, inkCv.width, inkCv.height); R().s.forEach(function(st){ strokeTo(ictx, k, st); });
      paperTo(pctx, R().paper || DEF_PAPER, papCv.width, papCv.height, k);
      comp();
    }
    function size(){
      if (pad.hidden) return;
      var w = cv.clientWidth; if (!w) return;
      var r = R(); if (!r.H) r.H = o.bare ? 260 : (w < 500 ? Math.round(LW * 300 / w) : H0);
      viewH = r.H;
      /* full screen: the window fills the screen; the saved height only grows if ink lands lower down */
      if (isFull) viewH = Math.max(r.H, Math.floor((pad.clientHeight - tools.offsetHeight - padQ.offsetHeight - 4) * LW / w));
      var dpr = Math.min(W.devicePixelRatio || 1, 2), hpx = Math.round(w * viewH / LW);
      cv.style.height = hpx + 'px';
      cv.width = inkCv.width = papCv.width = Math.round(w * dpr); cv.height = inkCv.height = papCv.height = Math.round(hpx * dpr);
      sel.value = r.paper || DEF_PAPER;
      rebuild();
    }
    function saved(){ R().ink = undefined; put(key, o.onFail); if (o.onChange) o.onChange(); }
    function setFull(on){
      if (on === isFull) return;
      end(); isFull = on; wentNative = false;
      pad.classList.toggle('full', on); D.documentElement.classList.toggle('obl-padfull', on);
      fullBtn.textContent = on ? 'Exit full screen' : 'Full screen'; fullBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) { var rq = pad.requestFullscreen || pad.webkitRequestFullscreen; if (rq) { try { var pr = rq.call(pad); if (pr && pr.catch) pr.catch(function(){}); } catch(e){} } }
      else if (fsEl() === pad) { var ex = D.exitFullscreen || D.webkitExitFullscreen; if (ex) { try { var px = ex.call(D); if (px && px.catch) px.catch(function(){}); } catch(e){} } }
      size(); setTimeout(size, 150);
      if (!on) box.scrollIntoView({ block: 'center' });
      fullBtn.focus();
    }
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(function(n){ D.addEventListener(n, function(){
      if (fsEl() === pad) wentNative = true; else if (isFull && wentNative) setFull(false);
      setTimeout(size, 60);
    }); });
    D.addEventListener('keydown', function(e){ if (isFull && e.key === 'Escape') setFull(false); });
    function pos(e){ var r = cv.getBoundingClientRect(), k = LW / r.width; return [Math.round((e.clientX - r.left) * k * 10) / 10, Math.round((e.clientY - r.top) * k * 10) / 10]; }
    function end(){
      if (!cur) return;
      var r = R(), my = 0; for (var i = 1; i < cur.p.length; i += 2) if (cur.p[i] > my) my = cur.p[i];
      if (!cur.e && my + 24 > r.H) r.H = Math.min(HMAX, Math.max(viewH, r.H, Math.ceil(my) + 40));
      r.s.push(cur); cur = null; pid = null; undoClear = null; saved();
    }
    cv.addEventListener('pointerdown', function(e){
      if (e.pointerType === 'pen') penSeen = true;
      if (e.pointerType === 'touch' && penSeen) return;   /* palm rejection: the pen wins */
      if (e.button > 0 || cur) return;
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch(x){}
      pid = e.pointerId;
      var sw = LW / (cv.getBoundingClientRect().width || LW);   /* page units per screen pixel: a narrow window (phone) gets a thicker stroke */
      cur = { e: tool === 'erase' ? 1 : 0, w: tool === 'erase' ? Math.max(26, 14 * sw) : Math.round(Math.max(3, 2.4 * sw) * 10) / 10, p: pos(e) };
      strokeTo(ictx, cv.width / LW, cur); compSoon();
    });
    cv.addEventListener('pointermove', function(e){
      if (!cur || e.pointerId !== pid) return;
      e.preventDefault();
      var ev = e.getCoalescedEvents ? e.getCoalescedEvents() : []; if (!ev.length) ev = [e];
      var k = cv.width / LW;
      ev.forEach(function(m){ var p = pos(m), n = cur.p.length; if (p[0] === cur.p[n - 2] && p[1] === cur.p[n - 1]) return; cur.p.push(p[0], p[1]); strokeTo(ictx, k, cur, cur.p.length - 2); });
      compSoon();
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function(n){ cv.addEventListener(n, function(e){ if (cur && e.pointerId === pid) end(); }); });
    tools.addEventListener('click', function(e){
      var b = e.target.closest('button[data-t]'); if (!b) return;
      var t = b.dataset.t, r = R();
      if (t === 'pen' || t === 'erase') { tool = t; $$('[data-t="pen"],[data-t="erase"]', pad).forEach(function(x){ var on = x.dataset.t === t; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); }); cv.classList.toggle('erasing', t === 'erase'); }
      else if (t === 'undo') { if (undoClear) { r.s = undoClear; undoClear = null; } else r.s.pop(); rebuild(); saved(); }
      else if (t === 'clear') { if (r.s.length) { undoClear = r.s; r.s = []; rebuild(); saved(); } }
      else if (t === 'more') { r.H = Math.min(HMAX, Math.max(r.H || H0, isFull ? viewH : 0) + 240); size(); saved(); if (isFull) pad.scrollTop = pad.scrollHeight; }
      else if (t === 'full') setFull(!isFull);
      else if (t === 'done') { api.close(); if (o.onDone) o.onDone(); }
    });
    sel.addEventListener('change', function(){ R().paper = sel.value; rebuild(); saved(); });
    var api = {
      key: key, el: pad, size: size,
      open: function(){ pad.hidden = false; size(); },
      close: function(){ end(); if (isFull) setFull(false); if (!o.bare) pad.hidden = true; },
      reload: function(){ undoClear = null; if (!pad.hidden) size(); },
      isOpen: function(){ return !pad.hidden; }
    };
    if (W.ResizeObserver) new ResizeObserver(function(){ if (!pad.hidden && cv.clientWidth && Math.abs(cv.width / Math.min(W.devicePixelRatio || 1, 2) - cv.clientWidth) > 1) size(); }).observe(pad);
    PADS.push(api);
    return api;
  }
  function failNote(el){
    return function(){
      el.textContent = OBL.idb.kept() ? 'This could not be saved: this browser’s storage for the site is full. It stays on the page until you leave. Save your PDF now.'
        : 'This browser will not keep handwriting or photos after you leave the page. Save your PDF before you close it.';
      el.classList.add('show');
    };
  }
  /* photos + thumbnails, shared by both kinds of box */
  function photos(box, key, lab, after){
    var file = D.createElement('input'); file.type = 'file'; file.accept = 'image/*'; file.multiple = true; file.hidden = true; file.setAttribute('aria-label', 'Photo of your work for ' + lab);
    var thumbs = D.createElement('div'); thumbs.className = 'obl-thumbs';
    var note = D.createElement('div'); note.className = 'obl-note'; note.setAttribute('aria-live', 'polite');
    box.appendChild(file); box.appendChild(thumbs); box.appendChild(note);
    function say(t){ note.textContent = t || ''; note.classList.toggle('show', !!t); }
    function draw(showInk){
      var R = rec(key), h = '';
      if (showInk && hasInk(key)) h += '<button type="button" class="obl-th" data-th="pad"><img src="' + png(key) + '" alt="Your handwriting for ' + esc(lab) + '"></button>';
      R.p.forEach(function(src, i){ h += '<span class="obl-th"><img src="' + src + '" alt="Photo ' + (i + 1) + ' for ' + esc(lab) + '"><button type="button" class="obl-rm" data-rm="' + i + '" aria-label="Remove photo ' + (i + 1) + '">&times;</button></span>'; });
      thumbs.innerHTML = h;
    }
    file.addEventListener('change', function(){
      var fs = Array.prototype.slice.call(file.files || []), R = rec(key), room = MAXP - R.p.length;
      file.value = ''; if (!fs.length) return;
      if (room <= 0) { say('Three photos is the limit here. Remove one to add another.'); return; }
      var over = fs.length > room; fs = fs.slice(0, room);
      var left = fs.length, failed = 0;
      fs.forEach(function(f){ shrink(f, function(src){
        if (src) R.p.push(src); else failed++;
        if (!--left) { put(key, failNote(note)); say(failed ? 'That file is not a picture this page can read. Try a JPG or PNG.' : over ? 'Three photos is the limit here.' : ''); after(); }
      }); });
    });
    thumbs.addEventListener('click', function(e){
      var r = e.target.closest('[data-rm]'); if (r) { rec(key).p.splice(+r.dataset.rm, 1); put(key); after(); return; }
      if (e.target.closest('[data-th="pad"]')) after('open');
    });
    return { pick: function(){ say(''); file.click(); }, draw: draw, note: note };
  }

  /* ---------- 1 · Work box: Show your work ---------- */
  function mountHost(host){
    if (host.dataset.oblMounted) return; host.dataset.oblMounted = '1';
    var key = host.dataset.oblPad, lab = host.dataset.oblLabel || 'your work', req = host.hasAttribute('data-obl-required');
    host.classList.add('obl-ui', 'obl-work'); host.setAttribute('data-ra-skip', '');
    host.innerHTML = '<div class="obl-work-h"><span class="obl-label">Show your work</span><span class="' + (req ? 'obl-req">Required' : 'obl-opt-tag">Optional') + '</span><span class="obl-work-st" aria-live="polite"></span></div>' +
      '<div class="obl-work-btns"><button type="button" class="obl-btn ghost small" data-w="pad">Write on screen</button><button type="button" class="obl-btn ghost small" data-w="photo">Add a photo</button></div>';
    var st = $('.obl-work-st', host), padBtn = $('[data-w="pad"]', host), ph, pad;
    function paint(arg){
      if (arg === 'open') { pad.open(); }
      var R = rec(key), parts = [];
      if (hasInk(key)) parts.push('written work');
      if (R.p.length) parts.push(R.p.length + (R.p.length === 1 ? ' photo' : ' photos'));
      st.textContent = parts.length ? 'Saved: ' + parts.join(', ') : 'Not added yet'; st.classList.toggle('has', parts.length > 0);
      if (parts.length) host.classList.remove('need');
      padBtn.textContent = pad.isOpen() ? 'Close the writing window' : hasInk(key) ? 'Edit written work' : 'Write on screen';
      ph.draw(!pad.isOpen());
    }
    var noteHolder = { el: null };
    pad = create(host, { key: key, label: lab, qText: host.dataset.oblQText || '', onChange: function(){ paint(); }, onDone: function(){ paint(); padBtn.focus(); }, onFail: function(){ if (noteHolder.el) failNote(noteHolder.el)(); } });
    ph = photos(host, key, lab, paint); noteHolder.el = ph.note;
    $('.obl-work-btns', host).addEventListener('click', function(e){
      var b = e.target.closest('[data-w]'); if (!b) return;
      if (b.dataset.w === 'pad') { if (pad.isOpen()) pad.close(); else pad.open(); paint(); } else ph.pick();
    });
    load(key, function(){ pad.reload(); paint(); });
    paint();
  }

  /* ---------- 2 · Writing box: Type / Write by hand / Add a photo (all optional) ---------- */
  function attach(ta){
    if (ta.dataset.oblMounted || ta.dataset.oblWrite === 'off' || OBL.ours(ta)) return; ta.dataset.oblMounted = '1';
    var bk = OBL.boxKey(ta), key = 'w-' + bk, lab = OBL.labelFor(ta).replace(/\s+/g, ' ').trim();
    var sw = D.createElement('div'); sw.className = 'obl-ui obl-sw'; sw.setAttribute('data-ra-skip', ''); sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'How to answer: ' + lab);
    sw.innerHTML = '<button type="button" class="obl-m on" data-m="type" aria-pressed="true">Type</button><button type="button" class="obl-m" data-m="hand" aria-pressed="false">Write by hand</button>' +
      '<button type="button" class="obl-m" data-w="photo">Add a photo</button><span class="obl-work-st" aria-live="polite"></span>';
    ta.parentNode.insertBefore(sw, ta);
    var box = D.createElement('div'); box.className = 'obl-ui obl-write'; box.setAttribute('data-ra-skip', '');
    var wc = ta.nextElementSibling && ta.nextElementSibling.classList.contains('wc') ? ta.nextElementSibling : null;
    (wc || ta).parentNode.insertBefore(box, (wc || ta).nextSibling);
    var st = $('.obl-work-st', sw), hand = false, ph, pad;
    function paint(arg){
      if (arg === 'open') setMode(true);
      var R = rec(key), parts = [], typed = !!ta.value.trim();
      if (hasInk(key)) parts.push('handwriting');
      if (R.p.length) parts.push(R.p.length + (R.p.length === 1 ? ' photo' : ' photos'));
      st.textContent = parts.length ? 'Saved: ' + parts.join(', ') + (typed ? ', typed answer' : '') : '';
      st.classList.toggle('has', parts.length > 0);
      ph.draw(!hand);
    }
    function setMode(h, quiet){
      hand = h;
      $$('.obl-m[data-m]', sw).forEach(function(b){ var on = (b.dataset.m === 'hand') === h; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      ta.classList.toggle('obl-off', h); if (wc) wc.classList.toggle('obl-off', h);
      if (h) pad.open(); else pad.close();
      pad.el.hidden = !h;
      if (!quiet) OBL.store.set('m:' + key, h ? 'h' : 't');
      paint();
    }
    var noteHolder = { el: null };
    pad = create(box, { key: key, label: lab, bare: true, onChange: function(){ paint(); }, onFail: function(){ if (noteHolder.el) failNote(noteHolder.el)(); } });
    pad.el.hidden = true;
    ph = photos(box, key, lab, paint); noteHolder.el = ph.note;
    sw.addEventListener('click', function(e){
      var m = e.target.closest('.obl-m[data-m]'); if (m) { setMode(m.dataset.m === 'hand'); return; }
      if (e.target.closest('[data-w="photo"]')) ph.pick();
    });
    ta.addEventListener('input', function(){ paint(); });      /* the typed text itself is kept by obl.js, for every answer box */
    load(key, function(){ pad.reload(); setMode(OBL.store.get('m:' + key, 't') === 'h', true); });
    paint();
  }
  function scan(){
    $$('[data-obl-pad]').forEach(mountHost);
    var selr = 'textarea[data-obl-write], [data-obl-writers-desk] textarea' + (CP.selector ? ', ' + CP.selector : '');
    $$(selr).forEach(attach);
    /* one line of directions at the head of each Writer's Desk segment */
    $$('[data-obl-writers-desk]').forEach(function(seg){
      if ($('.obl-how', seg) || !$('textarea', seg)) return;
      var p = D.createElement('p'); p.className = 'obl-ui obl-how';
      p.textContent = 'Type your answer, or choose Write by hand to write on the screen with a stylus or your finger (on a computer, use a mouse or trackpad). You can also add a photo of writing done on paper. Handwriting and photos are optional.';
      var first = $('.obl-sw', seg); if (first) first.parentNode.insertBefore(p, first); else seg.insertBefore(p, seg.firstChild);
    });
  }
  function clear(key){ REC[key] = { s: [], H: 0, p: [], paper: '' }; OBL.idb.put('pad:' + key, null); PADS.forEach(function(p){ if (p.key === key) p.reload(); }); OBL.emit('pad', { key: key }); }

  var rsz = null;
  W.addEventListener('resize', function(){ clearTimeout(rsz); rsz = setTimeout(function(){ PADS.forEach(function(p){ p.size(); }); }, 150); });
  D.addEventListener('tabchange', function(){ setTimeout(function(){ PADS.forEach(function(p){ p.size(); }); }, 30); });

  OBL.pad = { create: create, mount: mountHost, attach: attach, scan: scan, has: has, hasInk: hasInk, png: png, html: html, clear: clear, load: load, rec: rec, papers: PAPERS, ready: function(){ return pending === 0; } };
  scan();
})();
