/* NidhiCore Finance — Offline-Compatible Client Documentation Runtime */
(function () {
  'use strict';

  var root = document.documentElement;
  var basePrefix = document.body.getAttribute('data-base') || '';
  var pageId = document.body.getAttribute('data-page-id') || '';

  var store = {
    get: function (k, fallback) {
      try {
        var v = window.localStorage.getItem('nidhi_docs_' + k);
        return v ? JSON.parse(v) : fallback;
      } catch (e) {
        return fallback;
      }
    },
    set: function (k, v) {
      try { window.localStorage.setItem('nidhi_docs_' + k, JSON.stringify(v)); } catch (e) {}
    },
    remove: function (k) {
      try { window.localStorage.removeItem('nidhi_docs_' + k); } catch (e) {}
    }
  };

  /* Theme */
  function applyTheme(t) {
    root.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
    var btn = document.getElementById('themeToggle');
    if (btn) btn.textContent = t === 'dark' ? 'Light' : 'Dark';
  }
  applyTheme(store.get('theme', 'light'));
  var themeBtn = document.getElementById('themeToggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      store.set('theme', next);
      applyTheme(next);
    });
  }

  /* Focus mode */
  var focusBtn = document.getElementById('focusToggle');
  if (focusBtn) {
    focusBtn.addEventListener('click', function () {
      document.body.classList.toggle('focus-mode');
      focusBtn.classList.toggle('active');
    });
  }

  /* Mobile menu drawer */
  var menuBtn = document.getElementById('menuToggle');
  var sidebar = document.getElementById('portalSidebar');
  if (menuBtn && sidebar) {
    menuBtn.addEventListener('click', function () {
      sidebar.classList.toggle('mobile-open');
    });
    sidebar.addEventListener('click', function (e) {
      if (e.target.closest('a') && window.innerWidth <= 820) {
        sidebar.classList.remove('mobile-open');
      }
    });
  }

  /* Collapsible sidebar groups */
  document.querySelectorAll('.nav-group-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var grp = btn.closest('.nav-group');
      if (grp) grp.classList.toggle('collapsed');
    });
  });

  /* Language switcher */
  var langSelect = document.getElementById('langSelect');
  if (langSelect) {
    var curLang = document.body.getAttribute('data-lang') || 'en';
    langSelect.value = curLang;
    langSelect.addEventListener('change', function () {
      var val = langSelect.value;
      if (val === 'ta') window.location.href = basePrefix + 'translations/ta/index.html';
      else if (val === 'hi') window.location.href = basePrefix + 'translations/hi/index.html';
      else window.location.href = basePrefix + 'index.html';
    });
  }

  /* Role Filter */
  var roleSelect = document.getElementById('roleFilter');
  var roleBanner = document.getElementById('roleBanner');
  function applyRoleFilter(role) {
    if (roleSelect) roleSelect.value = role || 'all';
    document.querySelectorAll('.nav-link[data-roles]').forEach(function (el) {
      if (!role || role === 'all') {
        el.classList.remove('role-dim');
        return;
      }
      var roles = (el.getAttribute('data-roles') || '').split(',');
      if (roles.indexOf('all') !== -1 || roles.indexOf(role) !== -1) el.classList.remove('role-dim');
      else el.classList.add('role-dim');
    });
    document.querySelectorAll('[data-role-card]').forEach(function (card) {
      if (!role || role === 'all') { card.style.display = ''; return; }
      var roles = (card.getAttribute('data-role-card') || '').split(',');
      card.style.display = (roles.indexOf('all') !== -1 || roles.indexOf(role) !== -1) ? '' : 'none';
    });
    if (roleBanner) {
      if (role && role !== 'all') {
        roleBanner.classList.add('visible');
        var label = roleBanner.querySelector('#roleBannerName');
        if (label) label.textContent = roleSelect ? roleSelect.options[roleSelect.selectedIndex].text : role;
      } else {
        roleBanner.classList.remove('visible');
      }
    }
  }
  applyRoleFilter(store.get('role', 'all'));
  if (roleSelect) {
    roleSelect.addEventListener('change', function () {
      store.set('role', roleSelect.value);
      applyRoleFilter(roleSelect.value);
    });
  }
  var clearRoleBtn = document.getElementById('clearRoleFilter');
  if (clearRoleBtn) {
    clearRoleBtn.addEventListener('click', function () {
      store.set('role', 'all');
      applyRoleFilter('all');
    });
  }

  /* Bookmarks & Completion Tracking */
  var bookmarks = store.get('bookmarks', []);
  var completed = store.get('completed', []);

  function syncTrackButtons() {
    var bmBtn = document.getElementById('bookmarkBtn');
    if (bmBtn && pageId) {
      var isBm = bookmarks.indexOf(pageId) !== -1;
      bmBtn.textContent = isBm ? 'Bookmarked' : 'Bookmark';
      bmBtn.classList.toggle('active', isBm);
    }
    var doneBtn = document.getElementById('completeBtn');
    if (doneBtn && pageId) {
      var isDone = completed.indexOf(pageId) !== -1;
      doneBtn.textContent = isDone ? 'Completed' : 'Mark Complete';
      doneBtn.classList.toggle('active', isDone);
    }
    document.querySelectorAll('.nav-link[data-id]').forEach(function (el) {
      var id = el.getAttribute('data-id');
      var badge = el.querySelector('.nav-check');
      if (completed.indexOf(id) !== -1) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'nav-check';
          badge.textContent = '✓';
          el.appendChild(badge);
        }
      } else if (badge) {
        badge.remove();
      }
    });
    updateTrainingProgressUI();
  }

  var bmBtn = document.getElementById('bookmarkBtn');
  if (bmBtn && pageId) {
    bmBtn.addEventListener('click', function () {
      var idx = bookmarks.indexOf(pageId);
      if (idx === -1) bookmarks.push(pageId); else bookmarks.splice(idx, 1);
      store.set('bookmarks', bookmarks);
      syncTrackButtons();
    });
  }
  var doneBtn = document.getElementById('completeBtn');
  if (doneBtn && pageId) {
    doneBtn.addEventListener('click', function () {
      var idx = completed.indexOf(pageId);
      if (idx === -1) completed.push(pageId); else completed.splice(idx, 1);
      store.set('completed', completed);
      syncTrackButtons();
    });
  }

  function updateTrainingProgressUI() {
    var progWrap = document.getElementById('trainingProgressBar');
    var progText = document.getElementById('trainingProgressText');
    var bmList = document.getElementById('savedBookmarksList');
    if (progWrap && progText) {
      var total = parseInt(progWrap.getAttribute('data-total') || '16', 10);
      var count = completed.length;
      var pct = Math.min(100, Math.round((count / Math.max(total, 1)) * 100));
      progWrap.style.width = pct + '%';
      progText.textContent = count + ' of ' + total + ' modules completed (' + pct + '%)';
    }
    if (bmList && Array.isArray(window.NIDHICORE_SEARCH_INDEX)) {
      if (!bookmarks.length) {
        bmList.innerHTML = '<p style="color:var(--text-muted);font-size:0.86rem;">No bookmarked articles yet. Open any guide and click <strong>Bookmark</strong> to save it here.</p>';
      } else {
        var html = '<ul>';
        bookmarks.forEach(function (id) {
          var hit = window.NIDHICORE_SEARCH_INDEX.find(function (x) { return x.id === id; });
          if (hit) html += '<li><a href="' + basePrefix + hit.url + '">' + escapeHtml(hit.title) + '</a></li>';
        });
        html += '</ul>';
        bmList.innerHTML = html;
      }
    }
  }

  var resetProgressBtn = document.getElementById('resetTrainingBtn');
  if (resetProgressBtn) {
    resetProgressBtn.addEventListener('click', function () {
      if (window.confirm('Reset all locally saved training progress, quiz answers, checklists, and bookmarks?')) {
        completed = [];
        bookmarks = [];
        store.remove('completed');
        store.remove('bookmarks');
        store.remove('quiz_scores');
        store.remove('checklists');
        syncTrackButtons();
        document.querySelectorAll('.check-item input').forEach(function (cb) {
          cb.checked = false;
          cb.closest('.check-item').classList.remove('done');
        });
        document.querySelectorAll('.quiz-opt').forEach(function (opt) {
          opt.classList.remove('correct', 'wrong');
          var r = opt.querySelector('input');
          if (r) r.checked = false;
        });
        document.querySelectorAll('.quiz-exp').forEach(function (e) { e.classList.remove('show'); });
        var qs = document.getElementById('quizScoreSummary');
        if (qs) qs.textContent = 'Not yet submitted';
      }
    });
  }

  /* Checklists persistence */
  var checkState = store.get('checklists', {});
  document.querySelectorAll('.check-item input[data-chk]').forEach(function (cb) {
    var key = cb.getAttribute('data-chk');
    if (checkState[key]) {
      cb.checked = true;
      cb.closest('.check-item').classList.add('done');
    }
    cb.addEventListener('change', function () {
      checkState[key] = cb.checked;
      cb.closest('.check-item').classList.toggle('done', cb.checked);
      store.set('checklists', checkState);
    });
  });

  /* Global offline search */
  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function highlightText(text, query) {
    var safe = escapeHtml(text);
    if (!query) return safe;
    var terms = query.split(/\s+/).filter(function (t) { return t.length >= 2; });
    terms.forEach(function (t) {
      var re = new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
      safe = safe.replace(re, '<mark>$1</mark>');
    });
    return safe;
  }

  var searchInput = document.getElementById('globalSearch');
  var searchDropdown = document.getElementById('searchDropdown');
  if (searchInput && searchDropdown) {
    function runSearch() {
      var q = searchInput.value.trim().toLowerCase();
      if (q.length < 2) {
        searchDropdown.classList.remove('open');
        searchDropdown.innerHTML = '';
        return;
      }
      var index = window.NIDHICORE_SEARCH_INDEX || [];
      var terms = q.split(/\s+/).filter(Boolean);
      var hits = [];
      for (var i = 0; i < index.length; i++) {
        var item = index[i];
        var hay = (item.title + ' ' + item.category + ' ' + (item.keywords || '') + ' ' + item.snippet).toLowerCase();
        var score = 0;
        var matchedAll = true;
        for (var j = 0; j < terms.length; j++) {
          var t = terms[j];
          if (hay.indexOf(t) === -1) { matchedAll = false; break; }
          if (item.title.toLowerCase().indexOf(t) !== -1) score += 10;
          if ((item.keywords || '').toLowerCase().indexOf(t) !== -1) score += 5;
          score += 1;
        }
        if (matchedAll) hits.push({ item: item, score: score });
      }
      hits.sort(function (a, b) { return b.score - a.score; });
      if (!hits.length) {
        searchDropdown.innerHTML = '<div class="search-empty">No matching articles found for "' + escapeHtml(searchInput.value) + '". Try searching for member, FD, RD, loan, teller, cheque, or approval.</div>';
      } else {
        searchDropdown.innerHTML = hits.slice(0, 14).map(function (h) {
          return '<a class="search-hit" href="' + basePrefix + h.item.url + '">' +
            '<div class="search-hit-title">' + highlightText(h.item.title, searchInput.value) + '</div>' +
            '<div class="search-hit-meta">' + escapeHtml(h.item.category) + '</div>' +
            '<div class="search-hit-snippet">' + highlightText(h.item.snippet.slice(0, 160), searchInput.value) + '</div>' +
            '</a>';
        }).join('');
      }
      searchDropdown.classList.add('open');
    }
    searchInput.addEventListener('input', runSearch);
    searchInput.addEventListener('focus', runSearch);
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.topbar-search') && !e.target.closest('#searchDropdown')) {
        searchDropdown.classList.remove('open');
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchInput.focus();
      }
      if (e.key === 'Escape') searchDropdown.classList.remove('open');
    });
  }

  /* Lightbox with Zoom, Prev/Next, and Original vs Annotated toggle */
  var lbImages = [];
  var lbIdx = 0;
  var lbZoom = 1;
  var lbMode = 'annotated';
  var lbEl = document.getElementById('lightbox');

  function ensureLightbox() {
    if (lbEl) return lbEl;
    lbEl = document.createElement('div');
    lbEl.id = 'lightbox';
    lbEl.className = 'lightbox';
    lbEl.innerHTML =
      '<div class="lightbox-bar">' +
        '<div class="lightbox-title" id="lbTitle">Screenshot</div>' +
        '<div class="lightbox-controls">' +
          '<button type="button" class="btn btn-sm btn-ghost-white" id="lbModeBtn">Show Original</button>' +
          '<button type="button" class="btn btn-sm btn-ghost-white" id="lbZoomOut">−</button>' +
          '<button type="button" class="btn btn-sm btn-ghost-white" id="lbZoomReset">100%</button>' +
          '<button type="button" class="btn btn-sm btn-ghost-white" id="lbZoomIn">+</button>' +
          '<button type="button" class="btn btn-sm btn-ghost-white" id="lbPrev">← Prev</button>' +
          '<button type="button" class="btn btn-sm btn-ghost-white" id="lbNext">Next →</button>' +
          '<button type="button" class="btn btn-sm btn-white" id="lbClose">Close</button>' +
        '</div>' +
      '</div>' +
      '<div class="lightbox-stage"><img id="lbImg" alt="" src="" /></div>' +
      '<div class="lightbox-caption" id="lbCaption"></div>';
    document.body.appendChild(lbEl);
    document.getElementById('lbClose').onclick = function () { lbEl.classList.remove('open'); };
    document.getElementById('lbPrev').onclick = function () { showLb(lbIdx - 1); };
    document.getElementById('lbNext').onclick = function () { showLb(lbIdx + 1); };
    document.getElementById('lbZoomIn').onclick = function () { setZoom(lbZoom + 0.25); };
    document.getElementById('lbZoomOut').onclick = function () { setZoom(Math.max(0.5, lbZoom - 0.25)); };
    document.getElementById('lbZoomReset').onclick = function () { setZoom(1); };
    document.getElementById('lbModeBtn').onclick = function () {
      lbMode = lbMode === 'annotated' ? 'original' : 'annotated';
      showLb(lbIdx);
    };
    lbEl.addEventListener('click', function (e) { if (e.target === lbEl) lbEl.classList.remove('open'); });
    document.addEventListener('keydown', function (e) {
      if (!lbEl.classList.contains('open')) return;
      if (e.key === 'Escape') lbEl.classList.remove('open');
      if (e.key === 'ArrowLeft') showLb(lbIdx - 1);
      if (e.key === 'ArrowRight') showLb(lbIdx + 1);
    });
    return lbEl;
  }

  function setZoom(z) {
    lbZoom = z;
    var img = document.getElementById('lbImg');
    var lbl = document.getElementById('lbZoomReset');
    if (img) img.style.transform = 'scale(' + lbZoom + ')';
    if (lbl) lbl.textContent = Math.round(lbZoom * 100) + '%';
  }

  function showLb(idx) {
    if (!lbImages.length) return;
    ensureLightbox();
    lbIdx = (idx + lbImages.length) % lbImages.length;
    var item = lbImages[lbIdx];
    var img = document.getElementById('lbImg');
    var title = document.getElementById('lbTitle');
    var cap = document.getElementById('lbCaption');
    var modeBtn = document.getElementById('lbModeBtn');
    var chosen = (lbMode === 'original' && item.orig) ? item.orig : (item.annot || item.orig);
    img.src = chosen;
    img.alt = item.caption || 'Screenshot';
    title.textContent = (item.title || 'Screenshot') + ' (' + (lbIdx + 1) + '/' + lbImages.length + ')';
    cap.textContent = (item.caption || '') + (lbMode === 'original' ? ' — [Original]' : ' — [Annotated]');
    if (modeBtn) {
      modeBtn.style.display = (item.orig && item.annot) ? '' : 'none';
      modeBtn.textContent = lbMode === 'annotated' ? 'Show Original' : 'Show Annotated';
    }
    setZoom(1);
    lbEl.classList.add('open');
  }

  function bindGallery() {
    lbImages = [];
    document.querySelectorAll('img[data-zoomable]').forEach(function (img) {
      var idx = lbImages.length;
      lbImages.push({
        orig: img.getAttribute('data-orig') || img.getAttribute('src'),
        annot: img.getAttribute('data-annot') || img.getAttribute('src'),
        title: img.getAttribute('data-title') || img.alt || 'Application Screenshot',
        caption: img.getAttribute('data-caption') || img.alt || ''
      });
      img.addEventListener('click', function () {
        lbMode = img.getAttribute('data-current') === 'orig' ? 'original' : 'annotated';
        showLb(idx);
      });
    });
  }
  bindGallery();

  /* Inline Original vs Annotated toggle buttons on screenshot cards */
  document.querySelectorAll('[data-toggle-shot]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var card = btn.closest('.shot-card');
      var img = card ? card.querySelector('img') : null;
      if (!img) return;
      var cur = img.getAttribute('data-current') || 'annot';
      if (cur === 'annot') {
        img.src = img.getAttribute('data-orig');
        img.setAttribute('data-current', 'orig');
        btn.textContent = 'Show Annotated';
      } else {
        img.src = img.getAttribute('data-annot');
        img.setAttribute('data-current', 'annot');
        btn.textContent = 'Show Original';
      }
    });
  });

  /* Interactive Guided Walkthroughs */
  document.querySelectorAll('.walkthrough-card[data-wt-id]').forEach(function (wt) {
    var stepsData = [];
    try { stepsData = JSON.parse(wt.getAttribute('data-steps') || '[]'); } catch (e) {}
    if (!stepsData.length) return;
    var cur = 0;
    function render() {
      var s = stepsData[cur];
      var img = wt.querySelector('.wt-img');
      var cnt = wt.querySelector('.wt-counter');
      var ttl = wt.querySelector('.wt-step-title');
      var act = wt.querySelector('.wt-step-action');
      var ins = wt.querySelector('.wt-step-instruction');
      var exp = wt.querySelector('.wt-step-outcome');
      var bar = wt.querySelector('.wt-progress-fill');
      var prev = wt.querySelector('.wt-prev');
      var next = wt.querySelector('.wt-next');
      if (img) {
        img.src = s.img;
        img.setAttribute('data-orig', s.orig || s.img);
        img.setAttribute('data-annot', s.img);
        img.setAttribute('data-caption', s.title + ' — ' + s.instruction);
      }
      if (cnt) cnt.textContent = 'Step ' + (cur + 1) + ' of ' + stepsData.length;
      if (ttl) ttl.textContent = s.title;
      if (act) act.textContent = s.highlight;
      if (ins) ins.textContent = s.instruction;
      if (exp) exp.textContent = s.outcome;
      if (bar) bar.style.width = (((cur + 1) / stepsData.length) * 100) + '%';
      if (prev) prev.disabled = cur === 0;
      if (next) next.textContent = cur === stepsData.length - 1 ? 'Done ✓' : 'Next Step →';
    }
    wt.querySelector('.wt-prev').addEventListener('click', function () { if (cur > 0) { cur--; render(); } });
    wt.querySelector('.wt-next').addEventListener('click', function () { if (cur < stepsData.length - 1) { cur++; render(); } });
    wt.querySelector('.wt-restart').addEventListener('click', function () { cur = 0; render(); });
    render();
  });

  /* Local search/filter inside KB pages (Troubleshooting, FAQ, Glossary) */
  document.querySelectorAll('[data-filter-input]').forEach(function (inp) {
    var targetSel = inp.getAttribute('data-filter-input');
    inp.addEventListener('input', function () {
      var q = inp.value.trim().toLowerCase();
      document.querySelectorAll(targetSel).forEach(function (el) {
        var match = !q || (el.textContent || '').toLowerCase().indexOf(q) !== -1;
        el.style.display = match ? '' : 'none';
      });
    });
  });

  document.querySelectorAll('[data-pill-group]').forEach(function (group) {
    var sel = group.getAttribute('data-pill-group');
    var attr = group.getAttribute('data-pill-attr') || 'data-cat';
    group.querySelectorAll('.pill-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        group.querySelectorAll('.pill-btn').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        var val = btn.getAttribute('data-val');
        document.querySelectorAll(sel).forEach(function (el) {
          el.style.display = (val === 'all' || el.getAttribute(attr) === val) ? '' : 'none';
        });
      });
    });
  });

  /* Knowledge-Check Quiz Engine */
  document.querySelectorAll('.quiz-submit-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var box = btn.closest('.quiz-container');
      if (!box) return;
      var items = box.querySelectorAll('.quiz-item');
      var correctCount = 0;
      items.forEach(function (item) {
        var ans = item.getAttribute('data-answer');
        var exp = item.querySelector('.quiz-exp');
        var picked = item.querySelector('input[type="radio"]:checked');
        item.querySelectorAll('.quiz-opt').forEach(function (opt) {
          opt.classList.remove('correct', 'wrong');
          var r = opt.querySelector('input');
          if (r && r.value === ans) opt.classList.add('correct');
          else if (r && r.checked && r.value !== ans) opt.classList.add('wrong');
        });
        if (picked && picked.value === ans) correctCount++;
        if (exp) exp.classList.add('show');
      });
      var sum = box.querySelector('.quiz-score-out');
      if (sum) {
        var pct = Math.round((correctCount / Math.max(items.length, 1)) * 100);
        sum.textContent = 'Score: ' + correctCount + ' / ' + items.length + ' (' + pct + '%) — ' + (pct >= 80 ? 'PASSED' : 'Review explanations and retry');
      }
      var scores = store.get('quiz_scores', {});
      scores[box.getAttribute('data-quiz-id') || 'default'] = { correct: correctCount, total: items.length };
      store.set('quiz_scores', scores);
    });
  });

  syncTrackButtons();
})();
