(() => {
  const searchInput = document.getElementById('manual-search');
  const clearSearchBtn = document.getElementById('clear-search');
  const resetSearchBtn = document.getElementById('reset-search-btn');
  const searchStatus = document.getElementById('search-status');
  const emptyState = document.getElementById('empty-search');

  const tocPanel = document.getElementById('toc-panel');
  const mobileTocToggle = document.getElementById('mobile-toc-toggle');
  const expandAllBtn = document.getElementById('expand-all-btn');
  const collapseAllBtn = document.getElementById('collapse-all-btn');
  const printBtn = document.getElementById('print-btn');

  const chapters = Array.from(document.querySelectorAll('section.chapter[data-chapter]'));
  const tocLinks = Array.from(document.querySelectorAll('.toc-link[data-target]'));
  const allAccordions = Array.from(document.querySelectorAll('details.accordion'));

  // Store clean original text snapshots for searchable elements so highlight marks can be cleanly reset
  const highlightTargets = Array.from(
    document.querySelectorAll('.chapter-title, .chapter-intro, .subsection-title, .prose p, .prose li, .callout-title, .callout-body, details.accordion summary, .accordion-body p, .accordion-body li')
  );
  const originalHtmlMap = new WeakMap();
  highlightTargets.forEach((el) => {
    originalHtmlMap.set(el, el.innerHTML);
  });

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function restoreOriginalContent() {
    highlightTargets.forEach((el) => {
      const orig = originalHtmlMap.get(el);
      if (typeof orig === 'string' && el.innerHTML !== orig) {
        el.innerHTML = orig;
      }
    });
  }

  function highlightTextNodes(rootEl, terms) {
    if (!terms.length) return;
    const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi');
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const parentTag = node.parentElement?.tagName;
        if (parentTag === 'SCRIPT' || parentTag === 'STYLE' || parentTag === 'MARK') {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    const nodes = [];
    let curr = walker.nextNode();
    while (curr) {
      nodes.push(curr);
      curr = walker.nextNode();
    }

    nodes.forEach((textNode) => {
      const value = textNode.nodeValue || '';
      pattern.lastIndex = 0;
      if (!pattern.test(value)) return;
      pattern.lastIndex = 0;

      const frag = document.createDocumentFragment();
      let lastIndex = 0;
      let match;
      while ((match = pattern.exec(value)) !== null) {
        if (match.index > lastIndex) {
          frag.appendChild(document.createTextNode(value.slice(lastIndex, match.index)));
        }
        const mark = document.createElement('mark');
        mark.className = 'search-hit';
        mark.textContent = match[0];
        frag.appendChild(mark);
        lastIndex = pattern.lastIndex;
      }
      if (lastIndex < value.length) {
        frag.appendChild(document.createTextNode(value.slice(lastIndex)));
      }
      textNode.parentNode?.replaceChild(frag, textNode);
    });
  }

  function applySearch(rawQuery) {
    const query = rawQuery.trim().toLowerCase();
    const terms = query.split(/\s+/).filter(Boolean);

    restoreOriginalContent();

    if (clearSearchBtn) {
      clearSearchBtn.hidden = query.length === 0;
    }

    if (terms.length === 0) {
      chapters.forEach((ch) => {
        ch.hidden = false;
      });
      tocLinks.forEach((link) => link.classList.remove('is-dimmed'));
      if (emptyState) emptyState.hidden = true;
      if (searchStatus) searchStatus.textContent = 'Menampilkan seluruh 6 bab panduan.';
      updateActiveTocOnScroll();
      return;
    }

    let matchCount = 0;
    chapters.forEach((ch) => {
      const haystack = (ch.textContent || '').toLowerCase();
      const keywords = (ch.getAttribute('data-keywords') || '').toLowerCase();
      const matched = terms.every(
        (t) => haystack.includes(t) || keywords.includes(t)
      );

      ch.hidden = !matched;
      const chId = ch.getAttribute('id');
      const tocLink = tocLinks.find((l) => l.getAttribute('data-target') === chId);
      if (tocLink) {
        tocLink.classList.toggle('is-dimmed', !matched);
      }

      if (matched) {
        matchCount += 1;
        // Auto-open accordions inside matched chapter if query matches inside them
        const accordions = ch.querySelectorAll('details.accordion');
        accordions.forEach((acc) => {
          const accText = (acc.textContent || '').toLowerCase();
          if (terms.some((t) => accText.includes(t))) {
            acc.open = true;
          }
        });
        highlightTargets.forEach((el) => {
          if (ch.contains(el)) {
            highlightTextNodes(el, terms);
          }
        });
      }
    });

    if (emptyState) {
      emptyState.hidden = matchCount > 0;
    }
    if (searchStatus) {
      searchStatus.textContent =
        matchCount > 0
          ? `Ditemukan pada ${matchCount} dari ${chapters.length} bab.`
          : 'Tidak ada bab yang cocok dengan kata kunci.';
    }
  }

  function setAllAccordions(openState) {
    allAccordions.forEach((acc) => {
      acc.open = openState;
    });
  }

  function updateActiveTocOnScroll() {
    const visibleChapters = chapters.filter((ch) => !ch.hidden);
    if (visibleChapters.length === 0) return;

    const scrollOffset = window.scrollY + 120;
    let activeChapter = visibleChapters[0];

    for (const ch of visibleChapters) {
      if (ch.offsetTop <= scrollOffset) {
        activeChapter = ch;
      }
    }

    const activeId = activeChapter.getAttribute('id');
    tocLinks.forEach((link) => {
      const isActive = link.getAttribute('data-target') === activeId;
      link.classList.toggle('is-active', isActive);
      if (isActive) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  // Event listeners
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      applySearch(e.target.value);
    });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && searchInput.value) {
        e.preventDefault();
        searchInput.value = '';
        applySearch('');
      }
    });
  }

  if (clearSearchBtn && searchInput) {
    clearSearchBtn.addEventListener('click', () => {
      searchInput.value = '';
      applySearch('');
      searchInput.focus();
    });
  }

  if (resetSearchBtn && searchInput) {
    resetSearchBtn.addEventListener('click', () => {
      searchInput.value = '';
      applySearch('');
      searchInput.focus();
    });
  }

  if (expandAllBtn) {
    expandAllBtn.addEventListener('click', () => {
      setAllAccordions(true);
    });
  }

  if (collapseAllBtn) {
    collapseAllBtn.addEventListener('click', () => {
      setAllAccordions(false);
    });
  }

  if (printBtn) {
    printBtn.addEventListener('click', () => {
      setAllAccordions(true);
      window.print();
    });
  }

  window.addEventListener('beforeprint', () => {
    setAllAccordions(true);
  });

  if (mobileTocToggle && tocPanel) {
    mobileTocToggle.addEventListener('click', () => {
      const isOpen = tocPanel.classList.toggle('is-open');
      mobileTocToggle.setAttribute('aria-expanded', String(isOpen));
    });

    tocPanel.querySelectorAll('a[href^="#"]').forEach((anchor) => {
      anchor.addEventListener('click', () => {
        if (window.innerWidth <= 1024) {
          tocPanel.classList.remove('is-open');
          mobileTocToggle.setAttribute('aria-expanded', 'false');
        }
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && tocPanel.classList.contains('is-open')) {
        tocPanel.classList.remove('is-open');
        mobileTocToggle.setAttribute('aria-expanded', 'false');
        mobileTocToggle.focus();
      }
    });
  }

  let scrollTicking = false;
  window.addEventListener(
    'scroll',
    () => {
      if (!scrollTicking) {
        window.requestAnimationFrame(() => {
          updateActiveTocOnScroll();
          scrollTicking = false;
        });
        scrollTicking = true;
      }
    },
    { passive: true }
  );

  // Initialize active state on load
  updateActiveTocOnScroll();
})();
