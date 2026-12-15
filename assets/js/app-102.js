(() => {
  'use strict';

  const DURATION = 195;
  const rootsSelector = [
    '#modal-voice-call', '#modal-photo-zoom', '#chat-window-modal', '#modal-settings',
    '#modal-task-form', '#modal-service-manager', '#modal-managed-item', '#modal-report',
    '#modal-view-order', '#client-editor', '#technical-report-form-modal',
    '.technical-report-modal', '#technical-report-preview-modal', '#quotes-shell',
    '#quote-preview-shell', '.payment-internal-note-dialog', '.payment-invoice-dialog',
    '#payment-value-dialog', '#payment-deposit-dialog', '#credits-module-root',
    '.credits-child-modal', '#employee-create-card', '#employee-edit-bubble', '.spem-dialog-backdrop'
  ].join(',');
  const excludedSelector = '#payment-order-preview, .maintenance-reminder-action, .maintenance-reminder-modal';
  const states = new WeakMap();
  const visibleDisplays = new WeakMap();
  const initialModes = new WeakMap();
  const initialInlineDisplays = new WeakMap();
  const openers = new WeakMap();
  const timers = new WeakMap();
  let pendingAnchor = null;
  let pendingAt = 0;
  let maintenanceActionAt = 0;
  const freshClickAnchor = () => Date.now() - pendingAt < 8000 && pendingAnchor?.isConnected ? pendingAnchor : null;

  const isExcluded = root => root.matches(excludedSelector) || !!root.closest(excludedSelector) ||
    (root.matches('.spem-dialog-backdrop') && Date.now() - maintenanceActionAt < 5000);
  const isVisible = root => root.isConnected && !root.hidden && !root.classList.contains('hidden') && getComputedStyle(root).display !== 'none';
  const hasActiveSession = () => {
    const dashboard = document.getElementById('view-dashboard');
    return Boolean(window.app?.currentUser && dashboard && !dashboard.classList.contains('hidden'));
  };

  function closeRootWithoutMotion(root) {
    clearTimeout(timers.get(root));
    const mode = initialModes.get(root) || { hiddenAttr: false, hiddenClass: true };
    // Do not write the same observed attribute repeatedly. The observer below
    // watches `hidden`; rewriting its existing value would enqueue itself over
    // and over while login is visible, freezing the page.
    if (root.classList.contains('spem-motion-managed')) root.classList.remove('spem-motion-managed');
    if (root.classList.contains('spem-motion-opening')) root.classList.remove('spem-motion-opening');
    if (root.classList.contains('spem-motion-closing')) root.classList.remove('spem-motion-closing');
    if (mode.hiddenAttr) {
      if (!root.hasAttribute('hidden')) root.setAttribute('hidden', '');
    } else if (!root.classList.contains('hidden')) {
      root.classList.add('hidden');
    }
    const display = initialInlineDisplays.get(root);
    if (display?.value) {
      if (root.style.getPropertyValue('display') !== display.value || root.style.getPropertyPriority('display') !== display.priority) {
        root.style.setProperty('display', display.value, display.priority);
      }
    } else if (root.style.getPropertyValue('display')) {
      root.style.removeProperty('display');
    }
    states.set(root, false);
    openers.delete(root);
  }

  function releaseStaleScrollLocks() {
    const settings = document.getElementById('modal-settings');
    const quotes = document.getElementById('quotes-shell');
    const credits = document.getElementById('credits-module-root');
    const active = root => !!root && isVisible(root) && !root.classList.contains('spem-motion-closing');
    const settingsOpen = active(settings);
    const quotesOpen = active(quotes);
    const creditsOpen = active(credits);

    if (!settingsOpen) {
      document.body.classList.remove('settings-modal-open');
      document.documentElement.classList.remove('settings-modal-open');
      if (window.app?.settingsScrollLockState) window.app.settingsScrollLockState = null;
    }
    if (!quotesOpen) document.body.classList.remove('quotes-open');

    // These are the only application dialogs that lock the page scroll.
    // A modal can close while another one is restoring its saved overflow
    // value; when none remain open, clear that stale value on both roots.
    if (!settingsOpen && !quotesOpen && !creditsOpen) {
      document.body.style.removeProperty('overflow');
      document.documentElement.style.removeProperty('overflow');
    }
  }

  function panelFor(root) {
    if (root.matches('#chat-window-modal')) return root;
    return root.querySelector(
      '.quotes-window, .quote-preview-window, .client-editor-dialog, .technical-report-form-card, ' +
      '.payment-internal-note-card, .payment-invoice-dialog-card, .credits-module-window, ' +
      '.credits-child-card, .employee-edit-bubble-card, [role="dialog"]'
    ) || root.firstElementChild || root;
  }

  function setOrigin(root, anchor) {
    const panel = panelFor(root);
    panel.classList.add('spem-motion-panel');
    const rect = panel.getBoundingClientRect();
    const anchorRect = anchor?.isConnected ? anchor.getBoundingClientRect() : null;
    const x = anchorRect ? anchorRect.left + anchorRect.width / 2 : rect.left + rect.width / 2;
    const y = anchorRect ? anchorRect.top + anchorRect.height / 2 : rect.top + rect.height / 2;
    panel.style.setProperty('--spem-origin-x', `${Math.max(0, Math.min(rect.width, x - rect.left))}px`);
    panel.style.setProperty('--spem-origin-y', `${Math.max(0, Math.min(rect.height, y - rect.top))}px`);
  }

  function applyOpen(root, anchor) {
    if (isExcluded(root)) return;
    clearTimeout(timers.get(root));
    root.classList.remove('spem-motion-closing');
    setOrigin(root, anchor);
    root.classList.add('spem-motion-managed');
    root.classList.add('spem-motion-opening');
    visibleDisplays.set(root, getComputedStyle(root).display);
    openers.set(root, anchor);
    states.set(root, true);
    const timer = setTimeout(() => root.classList.remove('spem-motion-opening'), 280);
    timers.set(root, timer);
  }

  function restoreHidden(root, mode, inlineDisplay) {
    root.classList.remove('spem-motion-closing', 'spem-motion-opening');
    if (mode.hiddenAttr) root.setAttribute('hidden', '');
    if (mode.hiddenClass) root.classList.add('hidden');
    if (inlineDisplay.value) root.style.setProperty('display', inlineDisplay.value, inlineDisplay.priority);
    else root.style.removeProperty('display');
    states.set(root, false);
    openers.delete(root);
    releaseStaleScrollLocks();
  }

  function applyClose(root, deferHide = false) {
    if (isExcluded(root)) return;
    clearTimeout(timers.get(root));
    const inlineDisplay = {
      value: root.style.getPropertyValue('display'),
      priority: root.style.getPropertyPriority('display')
    };
    const computedDisplay = visibleDisplays.get(root) || getComputedStyle(root).display;
    const mode = { hiddenAttr: root.hasAttribute('hidden'), hiddenClass: root.classList.contains('hidden') };
    root.removeAttribute('hidden');
    root.classList.remove('hidden', 'spem-motion-opening');
    root.style.setProperty('display', computedDisplay, 'important');
    root.classList.add('spem-motion-closing');
    states.set(root, false);
    if (!deferHide) {
      const timer = setTimeout(() => restoreHidden(root, mode, inlineDisplay), DURATION);
      timers.set(root, timer);
    }
  }

  function syncRoot(root, initial = false) {
    if (!root?.matches?.(rootsSelector) || isExcluded(root)) return;
    if (!initialModes.has(root)) {
      initialModes.set(root, { hiddenAttr: root.hasAttribute('hidden'), hiddenClass: root.classList.contains('hidden') });
      initialInlineDisplays.set(root, {
        value: root.style.getPropertyValue('display'),
        priority: root.style.getPropertyPriority('display')
      });
    }
    // Ningún modal debe conservar su estado visual cuando se pierde la sesión
    // o mientras la pantalla de acceso está activa.
    if (!hasActiveSession()) {
      closeRootWithoutMotion(root);
      releaseStaleScrollLocks();
      return;
    }
    if (root.matches('.spem-dialog-backdrop') && root.classList.contains('is-closing')) {
      // The dialog manager already marked this root as closing. Keep this
      // observer branch idempotent: writing the same class attribute again
      // can enqueue another attribute record in some browsers and stall the
      // page while a confirmation dialog is dismissed.
      if (root.classList.contains('spem-motion-opening')) root.classList.remove('spem-motion-opening');
      if (!root.classList.contains('spem-motion-closing')) root.classList.add('spem-motion-closing');
      if (states.get(root) !== false) states.set(root, false);
      return;
    }
    const visible = isVisible(root);
    const wasVisible = states.get(root);
    if (wasVisible === undefined) {
      states.set(root, visible);
      if (visible) visibleDisplays.set(root, getComputedStyle(root).display);
      if (visible && !initial) {
        const anchor = freshClickAnchor();
        if (anchor?.isConnected) applyOpen(root, anchor);
        if (anchor === pendingAnchor) pendingAnchor = null;
      }
      return;
    }
    if (visible === wasVisible || root.classList.contains('spem-motion-closing')) return;
    if (visible) {
      const anchor = freshClickAnchor();
      if (anchor?.isConnected) applyOpen(root, anchor);
      else {
        states.set(root, true);
        visibleDisplays.set(root, getComputedStyle(root).display);
      }
      if (anchor === pendingAnchor) pendingAnchor = null;
    } else {
      if (openers.has(root)) applyClose(root);
      else {
        states.set(root, false);
        releaseStaleScrollLocks();
      }
    }
  }

  function isCloseControl(target) {
    if (target.closest('[aria-label*="cerrar" i], [data-report-close], [data-signature-close], [data-report-preview-close], [data-technical-report-preview-close], [data-credits-close], [data-editor-close], [data-payment-close], [data-close-create-worker-card], [data-payment-view-close], [data-note-close], [data-invoice-close], [data-value-close], [data-deposit-close]')) return true;
    const button = target.closest('button');
    return !!button && /cerrar|cancelar/i.test(button.textContent || '');
  }

  document.addEventListener('click', event => {
    if (!event.isTrusted || !(event.target instanceof Element) || isCloseControl(event.target)) return;
    const anchor = event.target.closest('button, a, [role="button"], .ng-quick-action');
    if (!anchor) return;
    if (anchor.closest('.maintenance-reminder-action')) {
      maintenanceActionAt = Date.now();
      pendingAnchor = null;
      pendingAt = 0;
      return;
    }
    if (anchor.classList.contains('ng-action-source') || anchor.closest(excludedSelector)) return;
    pendingAnchor = anchor;
    pendingAt = Date.now();
  }, true);

  document.querySelectorAll(rootsSelector).forEach(root => syncRoot(root, true));
  releaseStaleScrollLocks();
  const visibilityWasHidden = (name, value) => {
    if (name === 'hidden') return value !== null;
    if (name === 'class') return String(value || '').split(/\s+/).includes('hidden');
    if (name === 'style') return /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(String(value || ''));
    return false;
  };
  const mayChangeDescendantVisibility = record => {
    const target = record.target;
    if (!(target instanceof Element)) return false;
    const before = visibilityWasHidden(record.attributeName, record.oldValue);
    if (before) return true;
    if (record.attributeName === 'hidden') return target.hasAttribute('hidden');
    if (record.attributeName === 'class') return target.classList.contains('hidden');
    if (record.attributeName === 'style') {
      return /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(target.getAttribute('style') || '');
    }
    return false;
  };
  const observer = new MutationObserver(records => {
    const insertedRoots = new Set();
    for (const record of records) {
      if (record.type === 'attributes') {
        const target = record.target;
        if (!(target instanceof Element)) continue;
        if (target.matches(rootsSelector)) {
          syncRoot(target);
          if (mayChangeDescendantVisibility(record)) target.querySelectorAll(rootsSelector).forEach(root => syncRoot(root));
        } else if (mayChangeDescendantVisibility(record)) {
          target.querySelectorAll(rootsSelector).forEach(root => syncRoot(root));
        }
      }
      else {
        record.addedNodes.forEach(node => {
          if (!(node instanceof Element)) return;
          const parentRoot = node.closest(rootsSelector);
          if (parentRoot) insertedRoots.add(parentRoot);
          if (node.matches(rootsSelector)) insertedRoots.add(node);
          node.querySelectorAll(rootsSelector).forEach(root => insertedRoots.add(root));
        });
      }
    }
    insertedRoots.forEach(root => syncRoot(root));
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'hidden', 'style'] });

  function wrapRemovalClose(app, name, selector) {
    const original = app?.[name];
    if (typeof original !== 'function' || original.__spemMotionWrapped) return;
    const wrapped = function (...args) {
      const root = document.querySelector(selector);
      if (!root || !root.isConnected) return original.apply(this, args);
      if (!openers.has(root)) return original.apply(this, args);
      if (root.classList.contains('spem-motion-closing')) return;
      if (states.get(root) === undefined) states.set(root, true);
      const inlineDisplay = {
        value: root.style.getPropertyValue('display'),
        priority: root.style.getPropertyPriority('display')
      };
      applyClose(root, true);
      const timer = setTimeout(() => {
        root.classList.remove('spem-motion-closing');
        original.apply(this, args);
        openers.delete(root);
        if (root.isConnected) {
          if (inlineDisplay.value) root.style.setProperty('display', inlineDisplay.value, inlineDisplay.priority);
          else root.style.removeProperty('display');
        }
      }, DURATION);
      timers.set(root, timer);
    };
    wrapped.__spemMotionWrapped = true;
    app[name] = wrapped;
  }

  function installCloseWrappers(attempt = 0) {
    const app = window.app;
    if (!app) { if (attempt < 30) setTimeout(() => installCloseWrappers(attempt + 1), 100); return; }
    wrapRemovalClose(app, 'closeCreateWorkerCard', '#employee-create-card');
    wrapRemovalClose(app, 'closeEmployeeEditBubble', '#employee-edit-bubble');
    wrapRemovalClose(app, 'closeClientEditor', '#client-editor');
  }
  installCloseWrappers();
})();
