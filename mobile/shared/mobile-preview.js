(function() {
  var titleEl = document.getElementById('title');
  var previewEl = document.getElementById('preview');
  var baseEl = document.getElementById('base-href');
  var openButtons = document.querySelectorAll('.open-file');
  var printButton = document.getElementById('print-file');
  var searchToggle = document.getElementById('search-toggle');
  var searchBox = document.getElementById('search-box');
  var searchInput = document.getElementById('search-input');
  var searchCount = document.getElementById('search-count');
  var searchClose = document.getElementById('search-close');
  var recentSection = document.getElementById('recent-section');
  var recentList = document.getElementById('recent-list');
  var darkSheet = document.getElementById('hljs-dark');
  var lightSheet = document.getElementById('hljs-light');
  var loaded = { katex: false, mermaid: false };
  var searchHits = [];
  var currentHit = -1;
  var recentItems = [];
  var searchOriginScroll = null;
  var assetBase = new URL('.', window.location.href).href;
  var ICON_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 14 1.45-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.55 6A2 2 0 0 1 18.45 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/></svg>';
  var ICON_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
  var ICON_PRINT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>';
  var ICON_CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

  document.getElementById('top-open').innerHTML = ICON_OPEN;
  searchToggle.innerHTML = ICON_SEARCH;
  printButton.innerHTML = ICON_PRINT;
  searchClose.innerHTML = ICON_CLOSE;

  if (window.marked && window.marked.setOptions) {
    window.marked.setOptions({
      gfm: true,
      breaks: false,
      mangle: false,
      headerIds: false,
      highlight: function(code, lang) {
        if (!window.hljs) return code;
        if (lang && window.hljs.getLanguage(lang)) {
          return window.hljs.highlight(code, { language: lang }).value;
        }
        return window.hljs.highlightAuto(code).value;
      }
    });
  }

  var nativeColorScheme = null;
  var darkMediaQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function isDarkTheme() {
    if (nativeColorScheme === 'dark') return true;
    if (nativeColorScheme === 'light') return false;
    return !!(darkMediaQuery && darkMediaQuery.matches);
  }

  function applyTheme() {
    var dark = isDarkTheme();
    lightSheet.media = dark ? 'not all' : '';
    darkSheet.media = dark ? '' : 'not all';
    if (window.__updatePreviewTheme) window.__updatePreviewTheme(dark);
  }

  function setColorScheme(scheme) {
    if (scheme === 'dark' || scheme === 'light') {
      nativeColorScheme = scheme;
      document.documentElement.dataset.theme = scheme;
    } else {
      nativeColorScheme = null;
      delete document.documentElement.dataset.theme;
    }
    applyTheme();
  }

  applyTheme();
  if (darkMediaQuery && darkMediaQuery.addEventListener) {
    darkMediaQuery.addEventListener('change', applyTheme);
  }

  function hasUnescapedPair(text, open, close) {
    var pos = 0;
    while ((pos = text.indexOf(open, pos)) >= 0) {
      var body = pos + open.length;
      var end = text.indexOf(close, body);
      if (end > body) return true;
      pos = body;
    }
    return false;
  }

  function featureFlags(markdown) {
    return {
      math: hasUnescapedPair(markdown, '$$', '$$') ||
        hasUnescapedPair(markdown, '\\[', '\\]') ||
        hasUnescapedPair(markdown, '\\(', '\\)') ||
        /(^|[^\\])\$[^\s$][\s\S]*?[^\s\\]\$/.test(markdown),
      mermaid: /(^|\n)\s*(```|~~~)\s*mermaid(\s|\n|$)/i.test(markdown)
    };
  }

  function loadScript(src, key) {
    if (loaded[key]) return Promise.resolve();
    loaded[key] = true;
    return new Promise(function(resolve, reject) {
      var script = document.createElement('script');
      script.src = new URL(src, assetBase).href;
      script.async = true;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  function loadCss(href, id) {
    if (document.getElementById(id)) return;
    var link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = new URL(href, assetBase).href;
    document.head.appendChild(link);
  }

  function idle(fn) {
    return (window.requestIdleCallback || function(cb) { return setTimeout(cb, 0); })(fn);
  }

  function enhance(flags) {
    if (window.__setFeatureFlags) window.__setFeatureFlags(flags.math, flags.mermaid);
    var tasks = [];
    if (flags.math && !window.katex) {
      loadCss('vendor/katex.inline.css', 'katex-css-link');
      tasks.push(loadScript('vendor/katex.min.js', 'katex'));
    }
    if (flags.mermaid && !window.mermaid) {
      tasks.push(loadScript('vendor/mermaid.min.js', 'mermaid'));
    }
    Promise.all(tasks).then(function() {
      if (window.__enhancePreview) window.__enhancePreview();
    });
  }

  var readingDocumentId = null;
  var restoringReading = false;
  var readingProgress = 0;
  var lastSavedDocumentId = null;
  var lastSavedProgress = -1;
  var saveProgressTimer = null;
  var renderVersion = 0;

  function clearSaveProgressTimer() {
    if (saveProgressTimer !== null) {
      clearTimeout(saveProgressTimer);
      saveProgressTimer = null;
    }
  }

  function saveReadingProgress() {
    clearSaveProgressTimer();
    if (!readingDocumentId || restoringReading || !window.MDPreviewAndroid ||
        !window.MDPreviewAndroid.saveReadingProgress) return;
    var max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    readingProgress = max > 0 ? Math.max(0, Math.min(1, window.scrollY / max)) : 0;
    if (readingDocumentId === lastSavedDocumentId &&
        Math.abs(readingProgress - lastSavedProgress) < 0.0005) return;
    lastSavedDocumentId = readingDocumentId;
    lastSavedProgress = readingProgress;
    window.MDPreviewAndroid.saveReadingProgress(readingDocumentId, readingProgress);
  }

  function scheduleSaveReadingProgress() {
    if (!readingDocumentId || restoringReading || !window.MDPreviewAndroid ||
        !window.MDPreviewAndroid.saveReadingProgress) return;
    clearSaveProgressTimer();
    saveProgressTimer = setTimeout(saveReadingProgress, 60);
  }

  function restoreReadingProgress() {
    if (!restoringReading) return;
    var max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo(0, max * readingProgress);
  }
  function userStartedReading() { restoringReading = false; }
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function(name) {
    window.addEventListener(name, userStartedReading, { passive: true });
  });
  window.addEventListener('scroll', scheduleSaveReadingProgress, { passive: true });
  window.addEventListener('pagehide', saveReadingProgress);
  document.addEventListener('visibilitychange', function() {
    if (document.hidden) saveReadingProgress();
  });
  if (window.ResizeObserver) new ResizeObserver(restoreReadingProgress).observe(previewEl);
  window.__mdPreviewSaveReadingProgress = saveReadingProgress;

  function highlightCodeBlocks(version) {
    if (!window.hljs || !window.hljs.highlightElement) return;
    var blocks = Array.prototype.slice.call(previewEl.querySelectorAll('pre > code'));
    var index = 0;

    function step() {
      if (version !== renderVersion) return;
      var start = performance.now();
      while (index < blocks.length) {
        var block = blocks[index++];
        if (block.classList.contains('language-mermaid') ||
            block.classList.contains('mermaid') ||
            block.dataset.highlighted === 'yes') {
          continue;
        }
        window.hljs.highlightElement(block);
        if (performance.now() - start >= 8) {
          idle(step);
          return;
        }
      }
    }

    if (blocks.length) step();
  }

  function render(payload) {
    saveReadingProgress();
    var version = ++renderVersion;
    readingDocumentId = payload && payload.documentId ? String(payload.documentId) : null;
    restoringReading = !!readingDocumentId;
    readingProgress = readingDocumentId && window.MDPreviewAndroid && window.MDPreviewAndroid.getReadingProgress
      ? Number(window.MDPreviewAndroid.getReadingProgress(readingDocumentId)) : 0;
    if (!Number.isFinite(readingProgress) || readingProgress < 0 || readingProgress > 1) readingProgress = 0;
    lastSavedDocumentId = readingDocumentId;
    lastSavedProgress = readingProgress;

    closeSearch(true);
    var markdown = payload && payload.markdown ? String(payload.markdown) : '';
    var name = payload && payload.name ? String(payload.name) : 'Untitled.md';
    var baseHref = payload && payload.baseHref ? String(payload.baseHref) : '';
    var flags = featureFlags(markdown);
    document.body.classList.remove('empty');
    titleEl.textContent = name;
    document.title = name + ' - MD Preview';
    if (baseHref) baseEl.setAttribute('href', baseHref);
    else baseEl.removeAttribute('href');
    previewEl.innerHTML = window.marked ? window.marked.parse(markdown) : markdown;
    syncBackState();
    if (readingDocumentId) {
      restoreReadingProgress();
      requestAnimationFrame(restoreReadingProgress);
    }
    idle(function() {
      if (version !== renderVersion) return;
      enhance(flags);
      highlightCodeBlocks(version);
    });
  }

  function sendNative(action, payload) {
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.mdPreview) {
      var message = payload || {};
      message.action = action;
      window.webkit.messageHandlers.mdPreview.postMessage(message);
      return true;
    }
    if (window.MDPreviewAndroid) {
      if (action === 'open' && window.MDPreviewAndroid.openFile) {
        window.MDPreviewAndroid.openFile();
        return true;
      }
      if (action === 'print' && window.MDPreviewAndroid.printDocument) {
        window.MDPreviewAndroid.printDocument();
        return true;
      }
      if (action === 'recent' && window.MDPreviewAndroid.getRecent) {
        window.MDPreviewAndroid.getRecent();
        return true;
      }
      if (action === 'openRecent' && window.MDPreviewAndroid.openRecent) {
        window.MDPreviewAndroid.openRecent(String(payload.id));
        return true;
      }
    }
    return false;
  }

  function clearSearch() {
    searchHits.forEach(function(mark) {
      var parent = mark.parentNode;
      if (!parent) return;
      parent.replaceChild(document.createTextNode(mark.textContent), mark);
      parent.normalize();
    });
    searchHits = [];
    currentHit = -1;
    updateSearchCount();
  }

  function updateSearchCount() {
    searchCount.textContent = searchHits.length ? (currentHit + 1) + '/' + searchHits.length : '0';
  }

  function selectHit(index) {
    if (!searchHits.length) {
      updateSearchCount();
      return;
    }
    if (currentHit >= 0 && searchHits[currentHit]) {
      searchHits[currentHit].classList.remove('current');
    }
    currentHit = (index + searchHits.length) % searchHits.length;
    var hit = searchHits[currentHit];
    hit.classList.add('current');
    hit.scrollIntoView({ block: 'center', inline: 'nearest' });
    updateSearchCount();
  }

  function currentScroll() {
    return { x: window.scrollX || 0, y: window.scrollY || 0 };
  }

  function restoreScroll(position) {
    if (!position) return;
    window.scrollTo(position.x, position.y);
    requestAnimationFrame(function() {
      window.scrollTo(position.x, position.y);
    });
  }

  function focusSearchInput(position) {
    try {
      searchInput.focus({ preventScroll: true });
    } catch (_) {
      searchInput.focus();
    }
    restoreScroll(position);
  }

  function runSearch(query) {
    clearSearch();
    query = String(query || '').trim();
    if (!query) return;
    var needle = query.toLowerCase();
    var walker = document.createTreeWalker(previewEl, NodeFilter.SHOW_TEXT, {
      acceptNode: function(node) {
        if (!node.nodeValue || node.nodeValue.toLowerCase().indexOf(needle) < 0) {
          return NodeFilter.FILTER_REJECT;
        }
        var parent = node.parentElement;
        if (!parent || parent.closest('script,style,svg,mark.search-hit,.katex,.mdp-mermaid')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function(node) {
      var text = node.nodeValue;
      var lower = text.toLowerCase();
      var fragment = document.createDocumentFragment();
      var start = 0;
      var index;
      while ((index = lower.indexOf(needle, start)) >= 0) {
        if (index > start) fragment.appendChild(document.createTextNode(text.slice(start, index)));
        var mark = document.createElement('mark');
        mark.className = 'search-hit';
        mark.textContent = text.slice(index, index + query.length);
        searchHits.push(mark);
        fragment.appendChild(mark);
        start = index + query.length;
      }
      if (start < text.length) fragment.appendChild(document.createTextNode(text.slice(start)));
      node.parentNode.replaceChild(fragment, node);
    });
    selectHit(0);
  }

  function renderRecent(items) {
    recentItems = Array.isArray(items) ? items.slice(0, 8) : [];
    recentList.innerHTML = '';
    recentSection.hidden = recentItems.length === 0;
    recentItems.forEach(function(item) {
      var button = document.createElement('button');
      button.className = 'recent-item';
      button.type = 'button';
      button.textContent = item.name || 'Untitled.md';
      button.addEventListener('click', function() {
        sendNative('openRecent', { id: item.id });
      });
      recentList.appendChild(button);
    });
  }

  document.addEventListener('click', function(event) {
    var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!link) return;
    var href = link.getAttribute('href') || '';
    if (/^\s*(javascript:|data:|vbscript:)/i.test(href)) {
      event.preventDefault();
      return;
    }
    if (!/^(https?:|mailto:)/i.test(href)) return;
    event.preventDefault();
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.mdPreview) {
      window.webkit.messageHandlers.mdPreview.postMessage({ action: 'openExternal', url: href });
      return;
    }
    if (window.MDPreviewAndroid && window.MDPreviewAndroid.openExternal) {
      window.MDPreviewAndroid.openExternal(href);
    }
  });

  openButtons.forEach(function(button) {
    button.addEventListener('click', function() {
      sendNative('open');
    });
  });

  printButton.addEventListener('click', function() {
    if (!sendNative('print')) window.print();
  });

  searchToggle.addEventListener('click', function() {
    var position = currentScroll();
    searchOriginScroll = position;
    document.body.classList.add('searching');
    searchBox.hidden = false;
    syncBackState();
    focusSearchInput(position);
  });

  searchInput.addEventListener('input', function() {
    runSearch(searchInput.value);
  });

  searchInput.addEventListener('keydown', function(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      selectHit(currentHit + 1);
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      closeSearch();
    }
  });

  function syncBackState() {
    if (window.MDPreviewAndroid && window.MDPreviewAndroid.setCanGoBack) {
      var canGoBack = !document.body.classList.contains('empty') ||
        document.body.classList.contains('searching');
      window.MDPreviewAndroid.setCanGoBack(canGoBack);
    }
  }

  function closeSearch(skipRestore) {
    var position = skipRestore ? null : (searchHits.length ? currentScroll() : searchOriginScroll);
    searchInput.blur();
    document.body.classList.remove('searching');
    searchBox.hidden = true;
    searchInput.value = '';
    clearSearch();
    if (position) restoreScroll(position);
    searchOriginScroll = null;
    syncBackState();
  }

  function setEmpty() {
    saveReadingProgress();
    ++renderVersion;
    readingDocumentId = null;
    restoringReading = false;
    readingProgress = 0;
    lastSavedDocumentId = null;
    lastSavedProgress = -1;
    closeSearch(true);
    document.body.classList.add('empty');
    titleEl.textContent = 'MD Preview';
    document.title = 'MD Preview';
    baseEl.removeAttribute('href');
    previewEl.innerHTML = '';
    window.scrollTo(0, 0);
    syncBackState();
    sendNative('recent');
  }

  function handleBack() {
    if (document.body.classList.contains('searching')) {
      closeSearch();
      return true;
    }
    if (!document.body.classList.contains('empty')) {
      setEmpty();
      return true;
    }
    syncBackState();
    return false;
  }

  searchClose.addEventListener('click', function() {
    closeSearch();
  });

  window.MDPreview = {
    render: render,
    setRecent: renderRecent,
    setEmpty: setEmpty,
    setColorScheme: setColorScheme,
    handleBack: handleBack
  };

  syncBackState();
  sendNative('recent');
})();
