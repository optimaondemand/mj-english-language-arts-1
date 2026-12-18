/* Optima build logistics (OBL) · reading support suite for book readers (ELA and social studies). Load after obl.js and obl-pad.js.
   Modelled on the 9th grade Scarlet Letter reader. Wraps any reading the page marks up like this:
     <section data-obl-reader="scarlet-ch1-4" data-obl-book="The Scarlet Letter" data-obl-cover>
       <section data-obl-chapter="Chapter I: The Prison-Door"> <p>…the text, unchanged…</p> </section>
     </section>
   data-obl-cover: the book starts closed behind a cover with "Open the book" and gains "Close book". Leave it off for a reading that is always open.
   Tools in the reader's bar:
     Focus       the reading fills the screen, nothing else around it (Esc leaves)
     Aa, Spacing text size and line spacing
     Line        a reading line that follows the pointer; it switches off when the book closes
     Night / Day dark page, light text, and back
     Stickers    pick a sticker, then tap a word or select a passage to place it beside those lines
     Select a passage (or tap a word for its sentence): Key idea and Evidence highlighters, Note, and the stickers
     Notes       sit in the margin beside their line; each note can be typed or handwritten (the OBL handwriting window)
     My marks    every sticker, highlight and note in order, with Go to / Edit note / Delete
   Everything a student marks prints in the lesson PDF as quoted passages with their chapter: OBL.reader.pdf().
   The words of the text are never changed; each word is wrapped in a span so a mark can name exactly the words it covers. */
(function(){
  'use strict';
  var W = window, D = document, OBL = W.OBL; if (!OBL || OBL.reader || OBL.cfg.reader === false) return;
  var $ = OBL.$, $$ = OBL.$$, esc = OBL.esc;
  var hosts = $$('[data-obl-reader]'); if (!hosts.length) return;
  function rm(x){ if (x && x.parentNode) x.parentNode.removeChild(x); }
  function mk(tag, cls, html){ var e = D.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }

  /* the sticker set approved on the Scarlet Letter reader */
  var STICKERS = [
    { k: 'fire', label: 'Fire line', svg: '<path d="M14.4 2.6c.8 4.2 6.4 6.4 6.4 12.6a6.8 6.8 0 0 1-13.6 0c0-2.3.9-4.2 2.3-5.5.2 1.8 1 2.9 2.1 3.2-1-4.4.3-7.9 2.8-10.3z" fill="#fff" stroke="#fff" stroke-width="4.4" stroke-linejoin="round"/><path d="M14.4 2.6c.8 4.2 6.4 6.4 6.4 12.6a6.8 6.8 0 0 1-13.6 0c0-2.3.9-4.2 2.3-5.5.2 1.8 1 2.9 2.1 3.2-1-4.4.3-7.9 2.8-10.3z" fill="#F78F1E"/><path d="M14.2 14.2c.6 1.7 2.8 2.5 2.8 4.9a3 3 0 0 1-6 0c0-1.9 1.9-2.8 3.2-4.9z" fill="#FFD166"/>' },
    { k: 'bolt', label: 'Plot twist', svg: '<path d="M16.6 2.6L6.4 16h5.9l-1.7 9.4L21.6 11h-6.2z" fill="#fff" stroke="#fff" stroke-width="4.4" stroke-linejoin="round"/><path d="M16.6 2.6L6.4 16h5.9l-1.7 9.4L21.6 11h-6.2z" fill="#FFC72C" stroke="#1F2A33" stroke-width="1.5" stroke-linejoin="round"/>' },
    { k: 'wait', label: 'Wait, what?', svg: '<path d="M5.4 4.6h17.2a2.4 2.4 0 0 1 2.4 2.4v9.6a2.4 2.4 0 0 1-2.4 2.4h-7.4l-5 4.6v-4.6H5.4A2.4 2.4 0 0 1 3 16.6V7a2.4 2.4 0 0 1 2.4-2.4z" fill="#fff" stroke="#fff" stroke-width="4.4" stroke-linejoin="round"/><path d="M5.4 4.6h17.2a2.4 2.4 0 0 1 2.4 2.4v9.6a2.4 2.4 0 0 1-2.4 2.4h-7.4l-5 4.6v-4.6H5.4A2.4 2.4 0 0 1 3 16.6V7a2.4 2.4 0 0 1 2.4-2.4z" fill="#1F2A33"/><text x="14" y="16.2" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="900" font-size="11.5" fill="#fff">?!</text>' },
    { k: 'flag', label: 'Red flag', svg: '<path d="M8.2 4.6c4.4-2.2 6.8 2.2 13 0v10.2c-6.2 2.2-8.6-2.2-13 0zM6.4 3.6h2.4v21.8H6.4z" fill="#fff" stroke="#fff" stroke-width="4.4" stroke-linejoin="round"/><path d="M8.2 4.6c4.4-2.2 6.8 2.2 13 0v10.2c-6.2 2.2-8.6-2.2-13 0z" fill="#D62839"/><path d="M7.6 4v21" stroke="#1F2A33" stroke-width="2.4" stroke-linecap="round"/>' },
    { k: 'eyes', label: 'Side-eye', svg: '<path d="M9.6 5h8.8A6.6 6.6 0 0 1 25 11.6v4.8A6.6 6.6 0 0 1 18.4 23H9.6A6.6 6.6 0 0 1 3 16.4v-4.8A6.6 6.6 0 0 1 9.6 5z" fill="#fff" stroke="#fff" stroke-width="4.4" stroke-linejoin="round"/><path d="M9.6 5h8.8A6.6 6.6 0 0 1 25 11.6v4.8A6.6 6.6 0 0 1 18.4 23H9.6A6.6 6.6 0 0 1 3 16.4v-4.8A6.6 6.6 0 0 1 9.6 5z" fill="#76C043"/><ellipse cx="9.6" cy="14" rx="4" ry="5.4" fill="#fff"/><ellipse cx="18.4" cy="14" rx="4" ry="5.4" fill="#fff"/><circle cx="11.4" cy="15" r="2.2" fill="#1F2A33"/><circle cx="20.2" cy="15" r="2.2" fill="#1F2A33"/>' },
    { k: 'ouch', label: 'Ouch', svg: '<path d="M14 24.4S3.6 17.8 3.6 10.6C3.6 7 6.3 4.6 9.3 4.6c1.9 0 3.7 1 4.7 2.7 1-1.7 2.8-2.7 4.7-2.7 3 0 5.7 2.4 5.7 6 0 7.2-10.4 13.8-10.4 13.8z" fill="#fff" stroke="#fff" stroke-width="4.4" stroke-linejoin="round"/><path d="M14 24.4S3.6 17.8 3.6 10.6C3.6 7 6.3 4.6 9.3 4.6c1.9 0 3.7 1 4.7 2.7 1-1.7 2.8-2.7 4.7-2.7 3 0 5.7 2.4 5.7 6 0 7.2-10.4 13.8-10.4 13.8z" fill="#A53E97"/><path d="M14.4 7.4l-2.8 4.4 4.2 2.6-3 4.6" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>' },
    { k: 'boom', label: 'Mind blown', svg: '<path d="M14.0 2.4L16.2 7.2L20.8 4.6L19.8 9.8L25.0 10.4L21.2 14.0L25.0 17.6L19.8 18.2L20.8 23.4L16.2 20.8L14.0 25.6L11.8 20.8L7.2 23.4L8.2 18.2L3.0 17.6L6.8 14.0L3.0 10.4L8.2 9.8L7.2 4.6L11.8 7.2z" fill="#fff" stroke="#fff" stroke-width="4.4" stroke-linejoin="round"/><path d="M14.0 2.4L16.2 7.2L20.8 4.6L19.8 9.8L25.0 10.4L21.2 14.0L25.0 17.6L19.8 18.2L20.8 23.4L16.2 20.8L14.0 25.6L11.8 20.8L7.2 23.4L8.2 18.2L3.0 17.6L6.8 14.0L3.0 10.4L8.2 9.8L7.2 4.6L11.8 7.2z" fill="#67308F"/><path d="M12.6 8h2.8l-.5 7.4h-1.8z" fill="#fff"/><circle cx="14" cy="18.6" r="1.6" fill="#fff"/>' },
    { k: 'ball', label: 'Calling it', svg: '<path d="M14 3.4a8.6 8.6 0 0 1 5.6 15.1l1.9 5.9h-15l1.9-5.9A8.6 8.6 0 0 1 14 3.4z" fill="#fff" stroke="#fff" stroke-width="4.4" stroke-linejoin="round"/><path d="M7.6 21h12.8l1.1 3.4h-15z" fill="#1F2A33"/><circle cx="14" cy="12" r="8.6" fill="#BFE6F2" stroke="#1F2A33" stroke-width="1.5"/><path d="M14 7.2l1.2 3.6 3.6 1.2-3.6 1.2-1.2 3.6-1.2-3.6-3.6-1.2 3.6-1.2z" fill="#fff"/>' }
  ];
  function stickerOf(k){ for (var i = 0; i < STICKERS.length; i++) if (STICKERS[i].k === k) return STICKERS[i]; return STICKERS[0]; }
  function stickerSvg(k, size){ return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 28 28" aria-hidden="true">' + stickerOf(k).svg + '</svg>'; }
  var KIND = { k: 'Key idea', e: 'Evidence', n: 'Note' };
  var READERS = [];

  function init(host, ri){
    var id = host.dataset.oblReader || ('reader' + (ri + 1)), title = host.dataset.oblBook || 'Reading', hasCover = host.hasAttribute('data-obl-cover');
    var MK = 'marks:' + id;
    function noteKey(m){ return 'note-' + id + '-' + m.id; }

    /* ---------- build around the text ---------- */
    var flow = mk('div', 'obl-rflow'); while (host.firstChild) flow.appendChild(host.firstChild);
    host.classList.add('obl-reader');
    var chapters = $$('[data-obl-chapter]', flow);
    var WORDS = [], SP = {};
    (function wrap(){
      var tw = D.createTreeWalker(flow, NodeFilter.SHOW_TEXT, null, false), nodes = [], t;
      while ((t = tw.nextNode())) { if (/\S/.test(t.nodeValue) && t.parentElement && !t.parentElement.closest('script, style, .obl-ui, [data-obl-nomark]')) nodes.push(t); }
      nodes.forEach(function(node){
        var frag = D.createDocumentFragment();
        /* split on ordinary white space only, and put every run back exactly as written: a non-breaking space stays inside its word,
           and the line breaks of verse set with white-space: pre-line stay line breaks. Not one character of the text changes. */
        node.nodeValue.split(/([ \t\n\r\f]+)/).forEach(function(tok){
          if (!tok) return;
          if (/^[ \t\n\r\f]+$/.test(tok)) {
            if (!WORDS.length) { frag.appendChild(D.createTextNode(tok)); return; }
            var s = mk('span', 'obl-s'); s.textContent = tok; SP[WORDS.length - 1] = s; frag.appendChild(s); return;
          }
          var w = mk('span', 'obl-w'); w.dataset.i = WORDS.length; w.textContent = tok; WORDS.push(w); frag.appendChild(w);
        });
        node.parentNode.replaceChild(frag, node);
      });
    })();
    function chLabel(w){ var c = w && w.closest('[data-obl-chapter]'); return c ? c.dataset.oblChapter : title; }
    var BLOCKS = 'p, li, blockquote, h1, h2, h3, h4, h5, h6, dd, dt, td, th, figcaption, pre, div';
    function blockOf(w){ return w.closest(BLOCKS) || flow; }
    function isPre(el){ return /pre/.test(getComputedStyle(el).whiteSpace); }
    /* A marked passage, quoted from the page itself rather than rebuilt from its words: a word that markup splits (a drop cap, an
       italic ending) stays one word, and a line break stays a line break. White space the page itself would collapse is collapsed;
       verse (white-space: pre…) is kept as set. */
    function textOf(a, b){
      var first = WORDS[a], last = WORDS[b]; if (!first || !last) return '';
      var tw = D.createTreeWalker(flow, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null, false), n = first, out = '';
      var blk = blockOf(first), pre = isPre(blk), end = last.lastChild || last;
      tw.currentNode = first;
      while (n) {
        if (n.nodeType === 1) {
          if (n.nodeName === 'BR') out += '\u0001';
          else if (n.classList.contains('obl-w')) { var bk = blockOf(n); if (bk !== blk) { out += '\u0001'; blk = bk; if (isPre(bk)) pre = true; } }
        } else if (!(n.parentNode.closest && n.parentNode.closest('.obl-ui'))) out += n.nodeValue;
        if (n === end) break;
        n = tw.nextNode();
      }
      if (!pre) out = out.replace(/[ \t\n\r\f]+/g, ' ');
      return out.replace(/[ \t\n\r\f]*\u0001[ \t\n\r\f]*/g, '\n').trim();
    }
    /* the words a mark covers, to find it again if the reading is ever edited */
    function wkey(a, b){ var s = []; for (var i = a; i <= b; i++) if (WORDS[i]) s.push(WORDS[i].textContent); return s.join(' '); }

    var cover = mk('div', 'obl-ui obl-rcover');
    cover.innerHTML = '<div class="obl-rcover-b" aria-hidden="true">' + esc(title) + '</div><div><div class="obl-label">' + esc(host.dataset.oblSub || 'The reading') + '</div><div class="obl-rcover-t">' + esc(title) + '</div><button type="button" class="obl-btn" data-r="open">Open the book</button></div>';
    var bar = mk('div', 'obl-ui obl-rbar'); bar.setAttribute('data-ra-skip', ''); bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Reading tools');
    bar.innerHTML = '<div class="obl-rchips">' + (chapters.length > 1 ? chapters.map(function(c, i){ return '<button type="button" class="obl-rchip" data-ci="' + i + '">' + esc(c.dataset.oblChip || c.dataset.oblChapter.split(':')[0]) + '</button>'; }).join('') : '') + '</div>' +
      '<button type="button" class="obl-rt" data-r="focus" aria-pressed="false" aria-label="Focus mode">&#9635; <span class="l">Focus</span></button>' +
      '<button type="button" class="obl-rt" data-r="size" aria-label="Text size">Aa</button>' +
      '<button type="button" class="obl-rt" data-r="space" aria-pressed="false" aria-label="Line spacing">&#8597; <span class="l">Spacing</span></button>' +
      '<button type="button" class="obl-rt" data-r="line" aria-pressed="false" aria-label="Reading line">&#9644; <span class="l">Line</span></button>' +
      '<button type="button" class="obl-rt" data-r="night" aria-pressed="false" aria-label="Night mode">&#9790; <span class="l">Night</span></button>' +
      '<button type="button" class="obl-rt" data-r="stk" aria-expanded="false" aria-label="Stickers">' + stickerSvg('fire', 18) + ' <span class="l">Stickers</span></button>' +
      '<button type="button" class="obl-rt" data-r="marks" aria-label="My marks">My marks <span class="ct">0</span></button>' +
      (hasCover ? '<button type="button" class="obl-rt" data-r="close" aria-label="Close the book">&#10005; <span class="l">Close book</span></button>' : '');
    var body = mk('div', 'obl-rbody'), gutter = mk('div', 'obl-gutter obl-ui'), margin = mk('aside', 'obl-ui obl-margin');
    gutter.setAttribute('data-ra-skip', ''); margin.setAttribute('data-ra-skip', ''); margin.setAttribute('aria-label', 'Margin notes');
    margin.innerHTML = '<div class="obl-m-head">Margin</div><div class="obl-m-empty">Notes sit here beside their line. The PDF prints them with the passage.</div><div class="obl-slips"></div>';
    body.appendChild(gutter); body.appendChild(flow); body.appendChild(margin);
    var rline = mk('div', 'obl-rline'); rline.setAttribute('aria-hidden', 'true');
    host.appendChild(cover); host.appendChild(bar); host.appendChild(body); host.appendChild(rline);
    var slips = $('.obl-slips', margin);

    var hl = mk('div', 'obl-ui obl-hlbar'); hl.setAttribute('role', 'toolbar'); hl.setAttribute('aria-label', 'Mark this passage');
    hl.innerHTML = '<button type="button" data-hl="k"><i class="sw k"></i>Key idea</button><button type="button" data-hl="e"><i class="sw e"></i>Evidence</button><button type="button" data-hl="n">&#9998; Note</button><button type="button" data-hl="x" class="rmv">Remove</button>' +
      '<div class="obl-stkrow">' + STICKERS.map(function(k){ return '<button type="button" data-st="' + k.k + '" title="' + esc(k.label) + '" aria-label="Sticker: ' + esc(k.label) + '">' + stickerSvg(k.k, 26) + '</button>'; }).join('') + '</div>';
    var tray = mk('div', 'obl-ui obl-tray'); tray.setAttribute('role', 'menu'); tray.setAttribute('aria-label', 'Stickers');
    tray.innerHTML = STICKERS.map(function(k){ return '<button type="button" role="menuitem" data-st="' + k.k + '">' + stickerSvg(k.k, 26) + '<span>' + esc(k.label) + '</span></button>'; }).join('');
    var armbar = mk('div', 'obl-ui obl-arm'); armbar.setAttribute('role', 'status');
    armbar.innerHTML = '<span class="sa-i"></span><span class="sa-t"></span><button class="obl-btn small" type="button" data-sa="place" disabled>Place sticker</button><button class="obl-btn ghost small" type="button" data-sa="cancel">Cancel</button>';
    var ed = mk('div', 'obl-ui obl-noteed'); ed.setAttribute('role', 'dialog'); ed.setAttribute('aria-label', 'Margin note');
    ed.innerHTML = '<div class="obl-label">Margin note</div><blockquote></blockquote>' +
      '<div class="obl-sw" role="group" aria-label="How to write this note"><button type="button" class="obl-m on" data-nm="type" aria-pressed="true">Type</button><button type="button" class="obl-m" data-nm="hand" aria-pressed="false">Write by hand</button></div>' +
      '<textarea aria-label="Your note" data-obl-skip></textarea><div class="obl-nhand" hidden></div>' +
      '<div class="row"><button type="button" class="obl-btn small" data-ne="save">Save note</button><button type="button" class="obl-btn ghost small" data-ne="cancel">Cancel</button></div>';
    var panel = mk('aside', 'obl-ui obl-mpanel'); panel.setAttribute('aria-label', 'My marks'); panel.setAttribute('data-ra-skip', '');
    panel.innerHTML = '<header><b>My marks</b><button type="button" class="x" aria-label="Close">&times;</button></header><div class="body"></div>';
    [hl, tray, armbar, ed].forEach(function(x){ x.setAttribute('data-ra-skip', ''); host.appendChild(x); });
    D.body.appendChild(panel);
    function q(r){ return $('[data-r="' + r + '"]', bar); }

    /* ---------- marks ---------- */
    function marks(){ return OBL.store.get(MK, []); }
    function save(all){ OBL.store.set(MK, all); render(); OBL.emit('marks', { reader: id }); }
    function byId(all, mid){ return all.filter(function(m){ return m.id === mid; })[0]; }
    /* If the reading was edited after a student marked it, word numbers no longer point at the same words. Each mark carries its
       words: find them again (nearest to where they were); a passage that no longer exists stays in My marks and the PDF, off the page. */
    (function settle(){
      var all = OBL.store.get(MK, []), changed = false;
      all.forEach(function(m){
        if (!m.k) return;
        if (wkey(m.a, m.b) === m.k) { if (m.lost) { delete m.lost; changed = true; } return; }
        var want = m.k.split(' '), n = want.length, best = -1;
        for (var i = 0; i + n <= WORDS.length; i++) {
          if (WORDS[i].textContent !== want[0]) continue;
          var ok = true; for (var j = 1; j < n && ok; j++) ok = WORDS[i + j].textContent === want[j];
          if (ok && (best < 0 || Math.abs(i - m.a) < Math.abs(best - m.a))) best = i;
        }
        if (best > -1) { m.a = best; m.b = best + n - 1; delete m.lost; } else m.lost = 1;
        changed = true;
      });
      if (changed) OBL.store.set(MK, all);
    })();
    function hasHand(m){ return !!(OBL.pad && OBL.pad.has(noteKey(m))); }
    function noted(m){ return !!(m.note || '').trim() || hasHand(m); }
    function noteHtml(m){ return ((m.note || '').trim() ? esc(m.note.trim()) : '') + (hasHand(m) ? '<img src="' + OBL.pad.png(noteKey(m)) + '" alt="Handwritten note">' : ''); }
    function drop(all, m){ if (OBL.pad) OBL.pad.clear(noteKey(m)); return all.filter(function(x){ return x.id !== m.id; }); }
    function render(){
      $$('.hl-k, .hl-e, .hl-n', flow).forEach(function(x){ x.classList.remove('hl-k', 'hl-e', 'hl-n'); x.removeAttribute('data-m'); });
      $$('.obl-inote', flow).forEach(rm);
      var ms = marks();
      ms.forEach(function(m){
        if (m.kind === 's' || m.lost) return;
        for (var i = m.a; i <= m.b; i++) { var w = WORDS[i]; if (!w) continue; w.classList.add('hl-' + m.kind); w.dataset.m = m.id; if (i < m.b && SP[i]) SP[i].classList.add('hl-' + m.kind); }
        if (noted(m) && WORDS[m.b]) {   /* narrow screens have no margin column: the note sits under its paragraph */
          var blk = WORDS[m.b].closest('p, li, blockquote, h1, h2, h3, h4, h5, h6') || WORDS[m.b].parentNode;
          var b = mk('button', 'obl-inote obl-ui'); b.type = 'button'; b.dataset.m = m.id; b.setAttribute('data-ra-skip', ''); b.innerHTML = '<b>Margin</b> ' + noteHtml(m);
          var nx = blk.nextElementSibling; while (nx && nx.classList.contains('obl-inote')) nx = nx.nextElementSibling;
          blk.parentNode.insertBefore(b, nx);
        }
      });
      $('.ct', q('marks')).textContent = ms.length;
      drawSide(); if (panel.classList.contains('open')) fillPanel();
    }
    var fresh = null;
    function drawSide(){
      gutter.innerHTML = ''; slips.innerHTML = '';
      var ms = marks().filter(function(m){ return !m.lost; }), notes = ms.filter(noted);
      margin.classList.toggle('has', notes.length > 0);
      if (host.classList.contains('closed')) return;
      var base = gutter.getBoundingClientRect().top, lastB = -999;
      ms.filter(function(m){ return m.kind === 's'; }).map(function(m){
        var f = WORDS[m.a], l = WORDS[m.b]; if (!f || !l) return null;
        var r1 = f.getBoundingClientRect(), r2 = l.getBoundingClientRect();
        return { m: m, top: r1.top - base, bottom: r2.bottom - base, lh: r1.height };
      }).filter(Boolean).sort(function(a, b){ return a.top - b.top; }).forEach(function(x){
        var br = mk('i', 'obl-stk-br'); br.style.top = (x.top + 2) + 'px'; br.style.height = Math.max(12, x.bottom - x.top - 4) + 'px'; gutter.appendChild(br);
        var b = mk('button', 'obl-stk'); b.type = 'button'; b.dataset.m = x.m.id; b.title = stickerOf(x.m.st).label;
        b.setAttribute('aria-label', 'Sticker: ' + stickerOf(x.m.st).label + '. ' + x.m.text.slice(0, 60)); b.innerHTML = stickerSvg(x.m.st, 30);
        if (x.m.id === fresh) { b.classList.add('pop'); fresh = null; }
        var top = Math.max(x.top + (x.lh - 30) / 2, lastB + 2); b.style.top = top + 'px'; gutter.appendChild(b); lastB = top + 30;
      });
      if (W.innerWidth <= 900) return;
      var base2 = slips.getBoundingClientRect().top, lastS = -999;
      /* a note on the reading's first lines sits at the head of the margin, never above it and never dropped */
      notes.map(function(m){ var w = WORDS[m.a]; return { m: m, w: w, top: w ? Math.max(0, w.getBoundingClientRect().top - base2) : 0 }; })
        .filter(function(x){ return x.w; }).sort(function(a, b){ return a.top - b.top; }).forEach(function(x){
          var s = mk('button', 'obl-slip'); s.type = 'button'; s.dataset.m = x.m.id; s.innerHTML = noteHtml(x.m);
          var top = Math.max(x.top, lastS + 8); s.style.top = top + 'px'; slips.appendChild(s); lastS = top + s.offsetHeight;
        });
    }

    /* ---------- prefs: size, spacing, line, night ---------- */
    var SIZES = [17, 19, 21.5, 24], pref = OBL.store.get('rpref:' + id, { s: 1, sp: 0, line: 0, night: 0 });
    function applyPref(){
      host.style.setProperty('--rs', SIZES[pref.s] + 'px'); host.style.setProperty('--rlh', pref.sp ? '2.05' : '1.75');
      q('space').setAttribute('aria-pressed', pref.sp ? 'true' : 'false');
      q('line').setAttribute('aria-pressed', pref.line ? 'true' : 'false'); host.classList.toggle('lineon', !!pref.line);
      if (!pref.line) rline.style.top = '-99px';
      q('night').setAttribute('aria-pressed', pref.night ? 'true' : 'false'); host.classList.toggle('night', !!pref.night);
      $('.l', q('night')).textContent = pref.night ? 'Day' : 'Night'; q('night').setAttribute('aria-label', pref.night ? 'Day mode' : 'Night mode');
      OBL.store.set('rpref:' + id, pref);
      if (W.requestAnimationFrame) requestAnimationFrame(drawSide); setTimeout(drawSide, 280);
    }
    /* the reading line follows the pointer (pen, finger or mouse) */
    host.addEventListener('pointermove', function(e){ if (pref.line) rline.style.top = (e.clientY - rline.offsetHeight / 2) + 'px'; });
    host.addEventListener('pointerleave', function(e){ if (e.pointerType === 'mouse') rline.style.top = '-99px'; });
    function lineOff(){ if (pref.line) { pref.line = 0; applyPref(); } }

    /* ---------- open / close, focus ---------- */
    function setOpen(on){
      host.classList.toggle('closed', !on);
      if (!on) { if (host.classList.contains('focus')) setFocus(false); endArm(); toggleTray(false); hideBar(); closeEd(); lineOff(); }   /* the line goes away when the book closes */
      OBL.store.set('open:' + id, on ? 1 : 0);
      if (on) { render(); }
    }
    function setFocus(on){
      hideBar();
      host.classList.toggle('focus', on); D.body.classList.toggle('obl-r-focus', on);
      q('focus').setAttribute('aria-pressed', on ? 'true' : 'false'); $('.l', q('focus')).textContent = on ? 'Exit Focus' : 'Focus'; q('focus').setAttribute('aria-label', on ? 'Exit Focus mode' : 'Focus mode');
      if (W.requestAnimationFrame) requestAnimationFrame(drawSide);
      if (!on) host.scrollIntoView({ block: 'start' });
    }
    bar.addEventListener('click', function(e){
      var c = e.target.closest('.obl-rchip'); if (c) { var s = chapters[+c.dataset.ci]; if (s) s.scrollIntoView({ block: 'start' }); return; }
      var b = e.target.closest('[data-r]'); if (!b) return;
      var r = b.dataset.r;
      if (r === 'focus') setFocus(!host.classList.contains('focus'));
      else if (r === 'size') { pref.s = (pref.s + 1) % SIZES.length; applyPref(); }
      else if (r === 'space') { pref.sp = pref.sp ? 0 : 1; applyPref(); }
      else if (r === 'line') { pref.line = pref.line ? 0 : 1; applyPref(); }
      else if (r === 'night') { pref.night = pref.night ? 0 : 1; applyPref(); }
      else if (r === 'stk') toggleTray();
      else if (r === 'marks') { fillPanel(); panel.classList.add('open'); $('.x', panel).focus(); }
      else if (r === 'close') { setOpen(false); host.scrollIntoView({ block: 'start' }); var ob = $('[data-r="open"]', cover); if (ob) ob.focus(); }
    });
    cover.addEventListener('click', function(e){ if (e.target.closest('[data-r="open"]')) { setOpen(true); host.scrollIntoView({ block: 'start' }); q('focus').focus(); } });
    D.addEventListener('keydown', function(e){
      if (e.key !== 'Escape') return;
      if (arm) endArm(); else if (tray.classList.contains('open')) toggleTray(false); else if (ed.classList.contains('open')) closeEd(); else if (hl.classList.contains('open')) hideBar();
      else if (panel.classList.contains('open')) panel.classList.remove('open'); else if (host.classList.contains('focus')) setFocus(false);
    });
    /* leaving the tab that holds the reading: focus ends, an open sticker choice ends, the line switches off */
    D.addEventListener('tabchange', function(){ if (host.getClientRects().length) { if (W.requestAnimationFrame) requestAnimationFrame(drawSide); return; } if (host.classList.contains('focus')) setFocus(false); endArm(); toggleTray(false); hideBar(); lineOff(); });
    W.addEventListener('resize', function(){ drawSide(); });

    /* ---------- selecting a passage ---------- */
    var pend = null;
    function clearPre(){ $$('.pre', flow).forEach(function(w){ w.classList.remove('pre'); }); }
    function preShow(a, b){ clearPre(); for (var i = a; i <= b; i++) { if (WORDS[i]) WORDS[i].classList.add('pre'); if (i < b && SP[i]) SP[i].classList.add('pre'); } }
    function place(el, rect){
      var w = el.offsetWidth, h = el.offsetHeight, top = rect.top - h - 10; if (top < 8) top = rect.bottom + 10;
      el.style.top = Math.max(8, Math.min(W.innerHeight - h - 8, top)) + 'px';
      el.style.left = Math.max(8, Math.min(W.innerWidth - w - 8, rect.left + rect.width / 2 - w / 2)) + 'px';
    }
    function showBar(rect, edit){ $('.rmv', hl).style.display = edit ? '' : 'none'; hl.classList.add('open'); place(hl, rect); }
    var kbBlock = null;
    function hideBar(){
      var back = kbBlock && hl.contains(D.activeElement) ? kbBlock : null; kbBlock = null;
      hl.classList.remove('open'); clearPre(); pend = null;
      if (back) back.focus();                                    /* marking by keyboard: the keyboard goes back to the paragraph */
    }
    function fromSelection(){
      var s = W.getSelection(); if (!s || !s.rangeCount || s.isCollapsed) return null;
      var r = s.getRangeAt(0); if (!flow.contains(r.commonAncestorContainer)) return null;
      var ws = WORDS.filter(function(w){ return r.intersectsNode(w); });
      return ws.length ? ws : null;
    }
    var ENDS = /[.?!]['’”")\]]*$/, ABBR = /^(Mr|Mrs|Ms|Dr|St|Mistress)\.$/;
    function sentenceOf(w){
      var blk = w.closest('p, li, blockquote, h1, h2, h3, h4, h5, h6') || w.parentNode, ws = $$('.obl-w', blk), k = ws.indexOf(w), a = k, b = k;
      function end(i){ var t = ws[i].textContent; return ENDS.test(t) && !ABBR.test(t.replace(/['’”"]/g, '')); }
      while (a > 0 && !end(a - 1)) a--;
      while (b < ws.length - 1 && !end(b)) b++;
      return ws.slice(a, b + 1);
    }
    function begin(ws, rect){
      var a = +ws[0].dataset.i, b = +ws[ws.length - 1].dataset.i;
      /* a selection inside an existing mark edits that mark; one that reaches beyond it is a new mark of its own */
      var hit = marks().filter(function(m){ return m.kind !== 's' && !m.lost && m.a <= a && b <= m.b; })[0];
      if (hit) { a = hit.a; b = hit.b; }
      pend = { a: a, b: b, hit: hit || null }; preShow(a, b); showBar(rect, !!hit);
    }
    function onPick(e){
      if (e.target.closest('.obl-inote')) return;
      setTimeout(function(){
        var ws = fromSelection(), tw = e.target.closest && e.target.closest('.obl-w');
        if (arm) { if (ws && ws.length > 1) armPick(null, ws); else if (tw) armPick(tw); return; }
        if (ws) { begin(ws, W.getSelection().getRangeAt(0).getBoundingClientRect()); return; }
        if (!tw) { hideBar(); return; }
        var m = tw.dataset.m && byId(marks(), tw.dataset.m);
        begin(m ? WORDS.slice(m.a, m.b + 1) : sentenceOf(tw), tw.getBoundingClientRect());
      }, 10);
    }
    flow.addEventListener('mouseup', onPick);
    flow.addEventListener('touchend', function(){ setTimeout(function(){ var ws = fromSelection(); if (arm) { if (ws && ws.length > 1) armPick(null, ws); return; } if (ws) begin(ws, W.getSelection().getRangeAt(0).getBoundingClientRect()); }, 260); });
    flow.addEventListener('click', function(e){ var d = e.target.closest('.obl-inote'); if (d) { e.stopPropagation(); openEdFor(d.dataset.m, d); } });
    /* by keyboard: the reading is one Tab stop; Up and Down move by paragraph; Enter opens the marking bar for that paragraph */
    var BLKS = [];
    WORDS.forEach(function(w){ var b = blockOf(w); if (!b.oblBlk) { b.oblBlk = 1; BLKS.push(b); } });
    BLKS.forEach(function(b, i){ b.tabIndex = i ? -1 : 0; });
    flow.setAttribute('role', 'group'); flow.setAttribute('aria-label', 'The reading. Up and Down arrows move by paragraph. Enter marks the paragraph.');
    flow.addEventListener('keydown', function(e){
      var i = BLKS.indexOf(e.target); if (i < 0) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        var j = Math.max(0, Math.min(BLKS.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
        if (j !== i) { e.preventDefault(); BLKS[i].tabIndex = -1; BLKS[j].tabIndex = 0; BLKS[j].focus(); }
      } else if (e.key === 'Enter' || e.key === ' ') {
        var ws = $$('.obl-w', BLKS[i]); if (!ws.length || arm) return;
        e.preventDefault(); begin(ws, BLKS[i].getBoundingClientRect()); kbBlock = BLKS[i];
        var fb = $('button', hl); if (fb) fb.focus();
      }
    });
    D.addEventListener('mousedown', function(e){
      if (!hl.contains(e.target) && !flow.contains(e.target) && !ed.contains(e.target) && !armbar.contains(e.target)) hideBar();
      if (!tray.contains(e.target) && !(e.target.closest && e.target.closest('[data-r="stk"]'))) toggleTray(false);
    });
    hl.addEventListener('mousedown', function(e){ e.preventDefault(); });
    hl.addEventListener('click', function(e){
      if (!pend) return;
      var P = pend, all = marks(), sb = e.target.closest('[data-st]'), b = e.target.closest('[data-hl]');
      function unsel(){ var s = W.getSelection(); if (s) s.removeAllRanges(); }
      if (sb) {
        if (P.hit && P.hit.kind === 's') { var m0 = byId(all, P.hit.id); if (m0) { m0.st = sb.dataset.st; save(all); } }
        else addSticker(sb.dataset.st, P.a, P.b);
        hideBar(); unsel(); return;
      }
      if (!b) return;
      var act = b.dataset.hl;
      if (act === 'x' && P.hit) { save(drop(all, P.hit)); hideBar(); unsel(); return; }
      var m = P.hit ? byId(all, P.hit.id) : null;
      if (!m) { m = { id: 'm' + Date.now().toString(36), kind: act, a: P.a, b: P.b, text: textOf(P.a, P.b), k: wkey(P.a, P.b), ch: chLabel(WORDS[P.a]), note: '', t: Date.now() }; all.push(m); }
      else if (act !== 'n' && m.kind !== 's') m.kind = act;
      save(all); unsel();
      var anchor = hl.getBoundingClientRect(); hideBar();
      if (act === 'n') openEd(m, anchor);
    });

    /* ---------- stickers: pick one, choose the exact word or lines, place it beside them ---------- */
    var arm = null;
    function toggleTray(force){
      var on = force === undefined ? !tray.classList.contains('open') : force;
      tray.classList.toggle('open', on); q('stk').setAttribute('aria-expanded', on ? 'true' : 'false');
      if (on) { var r = q('stk').getBoundingClientRect(); tray.style.top = (r.bottom + 6) + 'px'; tray.style.left = Math.max(8, Math.min(W.innerWidth - tray.offsetWidth - 8, r.left)) + 'px'; }
    }
    tray.addEventListener('click', function(e){ var b = e.target.closest('[data-st]'); if (!b) return; toggleTray(false); startArm(b.dataset.st); });
    function startArm(st){ hideBar(); var s = W.getSelection(); if (s) s.removeAllRanges(); arm = { st: st, a: null, ws: null }; host.classList.add('arming'); armbar.classList.add('open'); paintArm(); }
    function paintArm(){
      clearPre();
      var n = arm.ws ? arm.ws.length : 0;
      $('.sa-i', armbar).innerHTML = stickerSvg(arm.st, 30);
      $('.sa-t', armbar).innerHTML = '<b>' + esc(stickerOf(arm.st).label) + '</b>' + (!n ? 'Tap a word, or select a line' : n === 1 ? '1 word · tap another word to stretch to it' : n + ' words · tap a word to move the end');
      $('[data-sa="place"]', armbar).disabled = !n;
      if (n) preShow(+arm.ws[0].dataset.i, +arm.ws[n - 1].dataset.i);
    }
    function armPick(w, selWs){
      if (selWs) { arm.a = selWs[0]; arm.ws = selWs; }
      else if (!arm.a) { arm.a = w; arm.ws = [w]; }
      else { var i = +arm.a.dataset.i, j = +w.dataset.i; arm.ws = WORDS.slice(Math.min(i, j), Math.max(i, j) + 1); }
      var s = W.getSelection(); if (s) s.removeAllRanges(); paintArm();
    }
    function endArm(){ if (!arm) return; arm = null; host.classList.remove('arming'); armbar.classList.remove('open'); clearPre(); }
    function addSticker(st, a, b){
      var all = marks(); fresh = 'm' + Date.now().toString(36);
      all.push({ id: fresh, kind: 's', st: st, a: a, b: b, text: textOf(a, b), k: wkey(a, b), ch: chLabel(WORDS[a]), note: '', t: Date.now() });
      save(all);
    }
    armbar.addEventListener('mousedown', function(e){ e.preventDefault(); });
    armbar.addEventListener('click', function(e){
      var b = e.target.closest('[data-sa]'); if (!b || !arm) return;
      if (b.dataset.sa === 'place' && arm.ws) addSticker(arm.st, +arm.ws[0].dataset.i, +arm.ws[arm.ws.length - 1].dataset.i);
      endArm();
    });
    gutter.addEventListener('click', function(e){
      var b = e.target.closest('.obl-stk'); if (!b || arm) return;
      var m = byId(marks(), b.dataset.m); if (!m) return;
      pend = { a: m.a, b: m.b, hit: m }; preShow(m.a, m.b); showBar(b.getBoundingClientRect(), true);
    });
    slips.addEventListener('click', function(e){ var s = e.target.closest('.obl-slip'); if (s) openEdFor(s.dataset.m, s); });

    /* ---------- margin note: typed or handwritten ---------- */
    var edFor = null, NPADS = {}, edHand = false;
    var nhand = $('.obl-nhand', ed), nta = $('textarea', ed), nsw = $('.obl-sw', ed);
    if (!OBL.pad) nsw.hidden = true;
    function edMode(h){
      edHand = h;
      $$('.obl-m', nsw).forEach(function(b){ var on = (b.dataset.nm === 'hand') === h; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      nta.hidden = h; nhand.hidden = !h;
      if (h && edFor) {
        var m = byId(marks(), edFor), key = m ? noteKey(m) : null; if (!key) return;
        if (!NPADS[key]) { var holder = mk('div'); NPADS[key] = OBL.pad.create(holder, { key: key, label: 'margin note', bare: true }); NPADS[key].holder = holder; }
        nhand.innerHTML = ''; nhand.appendChild(NPADS[key].holder); NPADS[key].open();
      }
      placeEd();
    }
    var edRect = null;
    function placeEd(){
      if (!edRect || !ed.classList.contains('open')) return;
      var w = ed.offsetWidth, h = ed.offsetHeight;
      ed.style.top = Math.max(12, Math.min(W.innerHeight - h - 12, edRect.bottom + 8)) + 'px'; ed.style.left = Math.max(12, Math.min(W.innerWidth - w - 12, edRect.left)) + 'px';
    }
    nsw.addEventListener('click', function(e){ var b = e.target.closest('[data-nm]'); if (b) edMode(b.dataset.nm === 'hand'); });
    function openEd(m, rect){
      edFor = m.id; $('blockquote', ed).textContent = m.text; nta.value = m.note || '';
      edRect = { bottom: rect.bottom, left: rect.left };
      ed.classList.add('open'); edMode(!!OBL.pad && hasHand(m) && !(m.note || '').trim());
      if (!edHand) setTimeout(function(){ nta.focus(); }, 30);
    }
    function openEdFor(mid, el){ var m = byId(marks(), mid); if (m) openEd(m, el.getBoundingClientRect()); }
    function closeEd(){
      /* a note left empty (Escape, the book closing) leaves no mark behind */
      var id0 = edFor; edFor = null; ed.classList.remove('open');
      if (id0) { var all = marks(), m = byId(all, id0); if (m && m.kind === 'n' && !noted(m)) save(drop(all, m)); }
    }
    ed.addEventListener('click', function(e){
      var b = e.target.closest('[data-ne]'); if (!b) return;
      var all = marks(), m = byId(all, edFor);
      if (m) {
        if (b.dataset.ne === 'save') m.note = nta.value;
        if (!noted(m) && m.kind === 'n') all = drop(all, m);   /* a note with nothing in it leaves no mark */
        save(all);
      }
      closeEd();
    });

    /* ---------- My marks ---------- */
    function sorted(){ return marks().slice().sort(function(a, b){ return a.a - b.a || a.t - b.t; }); }
    function kindHtml(m){ return (m.kind === 's' ? stickerSvg(m.st, 20) + ' ' + esc(stickerOf(m.st).label) : KIND[m.kind] || 'Mark') + (m.lost ? ' · this passage has changed since it was marked' : ''); }
    function fillPanel(){
      var ms = sorted(), bd = $('.body', panel);
      if (!ms.length) { bd.innerHTML = '<div class="obl-m-empty">No marks yet. Select a passage, or tap a word, in the reading.</div>'; return; }
      var h = '', last = null;
      ms.forEach(function(m){
        if (m.ch !== last) { h += '<div class="obl-chh">' + esc(m.ch) + '</div>'; last = m.ch; }
        h += '<div class="obl-mrow"><div class="obl-label">' + kindHtml(m) + '</div><div class="q">&ldquo;' + esc(m.text.length > 180 ? m.text.slice(0, 177) + '…' : m.text) + '&rdquo;</div>' + (noted(m) ? '<div class="n">' + noteHtml(m) + '</div>' : '') +
          '<div class="a"><button type="button" data-jump="' + m.id + '">Go to</button><button type="button" data-note="' + m.id + '">' + (noted(m) ? 'Edit note' : 'Add note') + '</button><button type="button" data-del="' + m.id + '">Delete</button></div></div>';
      });
      bd.innerHTML = h;
    }
    panel.addEventListener('click', function(e){
      if (e.target.closest('.x')) { panel.classList.remove('open'); q('marks').focus(); return; }
      var j = e.target.closest('[data-jump]'), n = e.target.closest('[data-note]'), d = e.target.closest('[data-del]');
      if (j) { var jm = byId(marks(), j.dataset.jump); panel.classList.remove('open'); if (jm && !jm.lost && WORDS[jm.a]) { if (host.classList.contains('closed')) setOpen(true); WORDS[jm.a].scrollIntoView({ block: 'center' }); preShow(jm.a, jm.b); setTimeout(clearPre, 1600); } }
      if (n) { panel.classList.remove('open'); openEdFor(n.dataset.note, n); }
      if (d) { var all = marks(), dm = byId(all, d.dataset.del); if (dm) save(drop(all, dm)); }
    });

    /* ---------- the PDF: every sticker, highlight and note, as a quoted passage with its chapter ---------- */
    function pdf(){
      var ms = sorted(); if (!ms.length) return '<h2>Reading marks · ' + esc(title) + '</h2><p class="missing">No stickers, highlights or notes.</p>';
      var h = '<h2>Reading marks · ' + esc(title) + '</h2>', last = null;
      ms.forEach(function(m){
        if (m.ch !== last) { h += '<div class="q">' + esc(m.ch) + '</div>'; last = m.ch; }
        h += '<div class="mk"><div class="k">' + kindHtml(m) + '</div><div class="t">&ldquo;' + esc(m.text) + '&rdquo;</div>' + (noted(m) ? '<div class="n">' + noteHtml(m) + '</div>' : '') + '</div>';
      });
      return h;
    }

    host.classList.toggle('closed', hasCover && OBL.store.get('open:' + id, 0) !== 1);
    applyPref(); render();
    /* handwritten notes saved on an earlier visit arrive from IndexedDB a moment later */
    if (OBL.pad) { var left = 0; marks().forEach(function(m){ left++; OBL.pad.load(noteKey(m), function(){ if (!--left) render(); }); }); }
    READERS.push({ id: id, host: host, pdf: pdf, marks: marks, open: function(){ setOpen(true); }, close: function(){ setOpen(false); }, words: WORDS, pref: function(){ return pref; },
      test: { begin: begin, addSticker: addSticker, startArm: startArm, armPick: armPick, openEd: openEd } });
  }
  hosts.forEach(init);
  OBL.reader = {
    readers: READERS, stickers: STICKERS,
    pdf: function(){ return READERS.map(function(r){ return r.pdf(); }).join(''); },
    count: function(){ return READERS.reduce(function(n, r){ return n + r.marks().length; }, 0); }
  };
  if (OBL.tracker) OBL.tracker.refresh();
})();
