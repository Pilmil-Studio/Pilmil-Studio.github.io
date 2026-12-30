/* Filtre léger du catalogue Pilmil Studio par besoin et par plateforme (zéro dépendance externe). */
(function () {
  'use strict';

  var root = document.querySelector('[data-catalog-filters]');
  if (!root) return;

  var cards = Array.prototype.slice.call(document.querySelectorAll('[data-app-card]'));
  if (!cards.length) return;

  var needButtons = Array.prototype.slice.call(root.querySelectorAll('[data-filter-need]'));
  var platformButtons = Array.prototype.slice.call(root.querySelectorAll('[data-filter-platform]'));
  var statusEl = root.querySelector('[data-filter-status]');
  var resetButtons = Array.prototype.slice.call(document.querySelectorAll('[data-filter-reset]'));
  var emptyEl = document.querySelector('[data-filter-empty]');
  var bentoList = document.querySelector('.bento');
  var toolsSection = document.querySelector('[data-catalog-section="tools"]');
  var toolsList = toolsSection ? toolsSection.querySelector('[data-catalog-list]') : null;

  var total = cards.length;
  var needValues = needButtons.map(function (b) { return b.getAttribute('data-filter-need'); });
  var platformValues = platformButtons.map(function (b) { return b.getAttribute('data-filter-platform'); });

  var state = { need: 'all', platform: 'all' };

  function formatStatus(visible) {
    var tpl;
    if (visible === 0) {
      tpl = root.getAttribute('data-status-zero') || '0 / {total}';
    } else if (visible === 1) {
      tpl = root.getAttribute('data-status-one') || '1 / {total}';
    } else {
      tpl = root.getAttribute('data-status-many') || '{n} / {total}';
    }
    return tpl.replace('{n}', String(visible)).replace('{total}', String(total));
  }

  function syncUrl() {
    if (!window.history || !window.history.replaceState || !window.URLSearchParams) return;
    try {
      var url = new URL(window.location.href);
      var needKey = root.getAttribute('data-param-need') || 'besoin';
      var platKey = root.getAttribute('data-param-platform') || 'plateforme';
      url.searchParams.delete('besoin');
      url.searchParams.delete('need');
      url.searchParams.delete('plateforme');
      url.searchParams.delete('platform');
      if (state.need !== 'all') {
        url.searchParams.set(needKey, state.need);
      }
      if (state.platform !== 'all') {
        url.searchParams.set(platKey, state.platform);
      }
      if (url.hash && url.hash.length > 1) {
        var hashTarget = document.getElementById(url.hash.slice(1));
        if (hashTarget && hashTarget.hasAttribute('data-app-card') && hashTarget.hidden) {
          url.hash = '';
        }
      }
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch (e) {
      /* Ignoré en file:// ou contexte restreint. */
    }
  }

  function applyFilters(updateUrl) {
    var isFiltered = state.need !== 'all' || state.platform !== 'all';
    var visibleTotal = 0;
    var visibleBento = 0;
    var visibleTools = 0;

    cards.forEach(function (card) {
      var cardNeed = card.getAttribute('data-need') || '';
      var cardPlatforms = (card.getAttribute('data-platforms') || '').split(/\s+/).filter(Boolean);
      var matchNeed = state.need === 'all' || cardNeed === state.need;
      var matchPlatform = state.platform === 'all' || cardPlatforms.indexOf(state.platform) !== -1;
      var show = matchNeed && matchPlatform;
      card.hidden = !show;
      if (show) {
        visibleTotal += 1;
        if (bentoList && bentoList.contains(card)) visibleBento += 1;
        if (toolsList && toolsList.contains(card)) visibleTools += 1;
      }
    });

    needButtons.forEach(function (btn) {
      var active = btn.getAttribute('data-filter-need') === state.need;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    platformButtons.forEach(function (btn) {
      var active = btn.getAttribute('data-filter-platform') === state.platform;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    if (bentoList) {
      bentoList.hidden = visibleBento === 0;
      bentoList.classList.toggle('is-filtered', isFiltered);
    }
    if (toolsSection) {
      toolsSection.hidden = visibleTools === 0;
    }
    if (emptyEl) {
      emptyEl.hidden = visibleTotal !== 0;
    }
    resetButtons.forEach(function (btn) {
      if (btn.closest('[data-filter-empty]')) return;
      btn.hidden = !isFiltered;
    });
    if (statusEl) {
      statusEl.textContent = formatStatus(visibleTotal);
    }
    if (updateUrl) {
      syncUrl();
    }
  }

  function resetFilters(focusFirst) {
    state.need = 'all';
    state.platform = 'all';
    applyFilters(true);
    if (focusFirst && needButtons[0]) {
      needButtons[0].focus();
    }
  }

  function bindGroupKeyboard(buttons) {
    buttons.forEach(function (btn, idx) {
      btn.addEventListener('keydown', function (ev) {
        var nextIdx = -1;
        if (ev.key === 'ArrowRight') {
          nextIdx = (idx + 1) % buttons.length;
        } else if (ev.key === 'ArrowLeft') {
          nextIdx = (idx - 1 + buttons.length) % buttons.length;
        } else if (ev.key === 'Home') {
          nextIdx = 0;
        } else if (ev.key === 'End') {
          nextIdx = buttons.length - 1;
        }
        if (nextIdx !== -1) {
          ev.preventDefault();
          buttons[nextIdx].focus();
        }
      });
    });
  }

  needButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var val = btn.getAttribute('data-filter-need') || 'all';
      if (state.need === val && val !== 'all') {
        state.need = 'all';
      } else {
        state.need = val;
      }
      applyFilters(true);
    });
  });

  platformButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var val = btn.getAttribute('data-filter-platform') || 'all';
      if (state.platform === val && val !== 'all') {
        state.platform = 'all';
      } else {
        state.platform = val;
      }
      applyFilters(true);
    });
  });

  resetButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      resetFilters(true);
    });
  });

  bindGroupKeyboard(needButtons);
  bindGroupKeyboard(platformButtons);

  function revealHashTarget(hash) {
    if (!hash || hash.length < 2) return;
    var target = document.getElementById(hash.slice(1));
    if (target && target.hasAttribute('data-app-card') && target.hidden) {
      state.need = 'all';
      state.platform = 'all';
      applyFilters(true);
      target.scrollIntoView();
    }
  }

  window.addEventListener('hashchange', function () {
    revealHashTarget(window.location.hash);
  });

  var pebbleLinks = document.querySelectorAll('.pebbles a[href^="#"]');
  Array.prototype.forEach.call(pebbleLinks, function (link) {
    link.addEventListener('click', function () {
      revealHashTarget(link.getAttribute('href'));
    });
  });

  /* Lecture initiale des paramètres d'URL éventuels. */
  var hasUrlFilter = false;
  if (window.URLSearchParams) {
    try {
      var params = new URLSearchParams(window.location.search);
      var needKey = root.getAttribute('data-param-need') || 'besoin';
      var platKey = root.getAttribute('data-param-platform') || 'plateforme';
      var initNeed = params.get(needKey) || params.get('besoin') || params.get('need');
      var initPlat = params.get(platKey) || params.get('plateforme') || params.get('platform');
      if (initNeed && needValues.indexOf(initNeed) !== -1) {
        state.need = initNeed;
        hasUrlFilter = true;
      }
      if (initPlat && platformValues.indexOf(initPlat) !== -1) {
        state.platform = initPlat;
        hasUrlFilter = true;
      }
    } catch (e) {
      /* Ignoré. */
    }
  }

  root.hidden = false;
  applyFilters(false);
  if (!hasUrlFilter) {
    revealHashTarget(window.location.hash);
  }
})();
