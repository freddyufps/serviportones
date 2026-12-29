(() => {
  'use strict';

  // Keep observation limited to modal roots whose visibility affects shared scroll state.
  // Bubble entry/exit animation handling was removed; it no longer needs a document-wide click/attribute observer.
  const TRACKED_ROOTS = '#modal-settings, #quotes-shell, #credits-module-root, #advances-preview-root';
  const FINANCE_ROOTS = '#credits-module-root, #advances-preview-root';
  const tracked = new WeakSet();
  let financePageLock = null;
  let financeLockFrame = 0;

  const isVisible = root => !!root && root.isConnected && !root.hidden &&
    !root.classList.contains('hidden') && getComputedStyle(root).display !== 'none';

  function lockFinancePage() {
    if (financePageLock) return;
    const body = document.body;
    const props = ['position', 'top', 'left', 'right', 'width'];
    const inline = Object.fromEntries(props.map(name => [name, {
      value: body.style.getPropertyValue(name),
      priority: body.style.getPropertyPriority(name)
    }]));
    const bodyWidth = body.getBoundingClientRect().width || document.documentElement.clientWidth || window.innerWidth;
    financePageLock = { x: window.scrollX || 0, y: window.scrollY || window.pageYOffset || 0, bodyWidth, inline };
    document.documentElement.classList.add('finance-overlay-scroll-locked');
    body.classList.add('finance-overlay-scroll-locked');
    body.style.setProperty('position', 'fixed');
    body.style.setProperty('top', `${-financePageLock.y}px`);
    body.style.setProperty('left', '0');
    body.style.setProperty('right', 'auto');
    body.style.setProperty('width', `${financePageLock.bodyWidth}px`);
  }

  function unlockFinancePage() {
    if (!financePageLock) return;
    const saved = financePageLock;
    financePageLock = null;
    document.documentElement.classList.remove('finance-overlay-scroll-locked');
    document.body.classList.remove('finance-overlay-scroll-locked');
    Object.entries(saved.inline).forEach(([name, item]) => {
      if (item.value) document.body.style.setProperty(name, item.value, item.priority);
      else document.body.style.removeProperty(name);
    });
    const html = document.documentElement;
    const priorScrollBehavior = {
      value: html.style.getPropertyValue('scroll-behavior'),
      priority: html.style.getPropertyPriority('scroll-behavior')
    };
    html.style.setProperty('scroll-behavior', 'auto', 'important');
    window.scrollTo(saved.x, saved.y);
    if (priorScrollBehavior.value) html.style.setProperty('scroll-behavior', priorScrollBehavior.value, priorScrollBehavior.priority);
    else html.style.removeProperty('scroll-behavior');
  }

  function scheduleFinancePageLock() {
    if (financeLockFrame) cancelAnimationFrame(financeLockFrame);
    financeLockFrame = requestAnimationFrame(() => {
      financeLockFrame = 0;
      const open = [...document.querySelectorAll(FINANCE_ROOTS)].some(isVisible);
      if (open) lockFinancePage();
      else unlockFinancePage();
    });
  }
  window.__spemLockFinancePage = lockFinancePage;
  // Kept as a compatibility hook for the settings opener; no transition is pending now.
  window.__spemReopenSettingsModal = () => false;

  function releaseStaleScrollLocks() {
    const settingsOpen = isVisible(document.getElementById('modal-settings'));
    const quotesOpen = isVisible(document.getElementById('quotes-shell'));
    const creditsOpen = isVisible(document.getElementById('credits-module-root'));

    if (!settingsOpen) {
      document.body.classList.remove('settings-modal-open');
      document.documentElement.classList.remove('settings-modal-open');
      if (window.app?.settingsScrollLockState) window.app.settingsScrollLockState = null;
    }
    if (!quotesOpen) document.body.classList.remove('quotes-open');
    if (!settingsOpen && !quotesOpen && !creditsOpen) {
      document.body.style.removeProperty('overflow');
      document.documentElement.style.removeProperty('overflow');
    }
  }

  let observer;
  function observeRoot(root) {
    if (!(root instanceof Element) || !root.matches(TRACKED_ROOTS) || tracked.has(root)) return;
    tracked.add(root);
    observer.observe(root, { attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
  }

  function observeInsertedNode(node) {
    if (!(node instanceof Element)) return false;
    observeRoot(node);
    node.querySelectorAll(TRACKED_ROOTS).forEach(observeRoot);
    return node.matches(FINANCE_ROOTS) || !!node.querySelector(FINANCE_ROOTS);
  }

  observer = new MutationObserver(records => {
    let refreshScrollLocks = false;
    let financeVisibilityChanged = false;
    for (const record of records) {
      if (record.type === 'attributes') {
        refreshScrollLocks = true;
        if (record.target.matches(FINANCE_ROOTS)) financeVisibilityChanged = true;
        continue;
      }
      record.addedNodes.forEach(node => {
        if (!observeInsertedNode(node)) return;
        refreshScrollLocks = true;
        financeVisibilityChanged = true;
      });
      record.removedNodes.forEach(node => {
        if (!(node instanceof Element)) return;
        if (node.matches(FINANCE_ROOTS) || node.querySelector(FINANCE_ROOTS)) financeVisibilityChanged = true;
        if (node.matches(TRACKED_ROOTS) || node.querySelector(TRACKED_ROOTS)) refreshScrollLocks = true;
      });
    }
    if (refreshScrollLocks) releaseStaleScrollLocks();
    if (financeVisibilityChanged) scheduleFinancePageLock();
  });

  document.querySelectorAll(TRACKED_ROOTS).forEach(observeRoot);
  observer.observe(document.body, { childList: true });
  releaseStaleScrollLocks();
  scheduleFinancePageLock();
})();
