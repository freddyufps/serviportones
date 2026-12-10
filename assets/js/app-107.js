(() => {
  'use strict';

  // PRUEBA LOCAL TEMPORAL: desactiva el bloqueo global de scroll de burbujas.
  // Cambiar a false para restaurar el comportamiento anterior.
  const LOCAL_DISABLE_MODAL_SCROLL_LOCK_FOR_PERF_TEST = true;
  if (LOCAL_DISABLE_MODAL_SCROLL_LOCK_FOR_PERF_TEST) return;

  const MOBILE_QUERY = '(max-width: 760px)';
  const ROOT_SELECTOR = [
    '#modal-voice-call', '#modal-photo-zoom', '#chat-window-modal', '#modal-settings',
    '#modal-task-form', '#modal-service-manager', '#modal-managed-item', '#modal-report',
    '#modal-view-order', '#client-editor', '#technical-report-form-modal',
    '.technical-report-modal', '#technical-report-preview-modal', '#quotes-shell',
    '#quote-preview-shell', '.payment-internal-note-dialog', '.payment-invoice-dialog',
    '#payment-value-dialog', '#payment-deposit-dialog', '#payment-order-preview',
    '#credits-module-root', '.credits-child-modal', '#employee-create-card',
    '#employee-edit-bubble', '.spem-dialog-backdrop', '.spem-pdf-preview.is-open',
    '#chat-attachment-preview-overlay', '#chat-image-viewer'
  ].join(',');
  const LOCK_CLASS = 'admin-mobile-modal-scroll-locked';
  const INLINE_PROPS = ['position', 'top', 'left', 'right', 'width'];
  let lockState = null;
  let refreshQueued = false;
  let touchStart = null;

  const isAdminMobile = () => window.matchMedia(MOBILE_QUERY).matches &&
    window.app?.currentUser?.role === 'admin';

  function isVisible(node) {
    if (!node?.isConnected) return false;
    for (let current = node; current && current !== document.documentElement; current = current.parentElement) {
      if (current.hidden || current.getAttribute('aria-hidden') === 'true' || current.classList.contains('hidden')) return false;
      const style = getComputedStyle(current);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  }

  function visibleRoots() {
    return Array.from(document.querySelectorAll(ROOT_SELECTOR)).filter(isVisible);
  }

  function saveInlineStyle(node) {
    const saved = {};
    INLINE_PROPS.forEach(prop => {
      saved[prop] = {
        value: node.style.getPropertyValue(prop),
        priority: node.style.getPropertyPriority(prop)
      };
    });
    return saved;
  }

  function lockPage() {
    if (lockState) return;
    const y = window.scrollY || window.pageYOffset || 0;
    lockState = { y, bodyStyle: saveInlineStyle(document.body) };
    document.documentElement.classList.add(LOCK_CLASS);
    document.body.classList.add(LOCK_CLASS);
    document.body.style.setProperty('position', 'fixed');
    document.body.style.setProperty('top', `${-y}px`);
    document.body.style.setProperty('left', '0');
    document.body.style.setProperty('right', '0');
    document.body.style.setProperty('width', '100%');
  }

  function unlockPage() {
    if (!lockState) return;
    const saved = lockState;
    lockState = null;
    document.documentElement.classList.remove(LOCK_CLASS);
    document.body.classList.remove(LOCK_CLASS);
    INLINE_PROPS.forEach(prop => {
      const item = saved.bodyStyle[prop];
      if (item.value) document.body.style.setProperty(prop, item.value, item.priority);
      else document.body.style.removeProperty(prop);
    });
    requestAnimationFrame(() => window.scrollTo(0, saved.y));
  }

  function modalDepth(node) {
    let depth = 0;
    for (let current = node; current; current = current.parentElement) depth++;
    return depth;
  }

  function topmostRoot() {
    const roots = visibleRoots();
    if (!roots.length) return null;
    const ranked = roots.map((node, index) => {
      const z = Number.parseInt(getComputedStyle(node).zIndex, 10);
      return { node, index, z: Number.isFinite(z) ? z : 0, depth: modalDepth(node) };
    }).sort((a, b) => a.z - b.z || a.depth - b.depth || a.index - b.index);
    return ranked.length ? ranked[ranked.length - 1].node : null;
  }

  function canScroll(node, axis, delta) {
    const style = getComputedStyle(node);
    const overflow = axis === 'x' ? style.overflowX : style.overflowY;
    if (!/(auto|scroll|overlay)/.test(overflow)) return false;
    if (axis === 'y') {
      const max = node.scrollHeight - node.clientHeight;
      return max > 1 && (delta > 0 ? node.scrollTop > 0 : node.scrollTop < max - 1);
    }
    const max = node.scrollWidth - node.clientWidth;
    return max > 1 && (delta > 0 ? node.scrollLeft > 0 : node.scrollLeft < max - 1);
  }

  function gestureCanScroll(target, root, axis, delta) {
    for (let node = target; node instanceof Element; node = node.parentElement) {
      if (canScroll(node, axis, delta)) return true;
      if (node === root) break;
    }
    return false;
  }


  function refresh() {
    refreshQueued = false;
    if (!isAdminMobile()) {
      unlockPage();
      return;
    }
    if (visibleRoots().length) lockPage();
    else unlockPage();
  }

  function scheduleRefresh() {
    if (refreshQueued) return;
    refreshQueued = true;
    requestAnimationFrame(refresh);
  }

  document.addEventListener('touchstart', event => {
    if (!isAdminMobile() || !lockState || event.touches.length !== 1) {
      touchStart = null;
      return;
    }
    const target = event.target instanceof Element ? event.target : event.target?.parentElement;
    const root = topmostRoot();
    touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY, target, root };
  }, { capture: true, passive: true });

  document.addEventListener('touchmove', event => {
    if (!isAdminMobile() || !lockState || !touchStart || event.touches.length !== 1) return;
    const touch = event.touches[0];
    const dx = touch.clientX - touchStart.x;
    const dy = touch.clientY - touchStart.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 2) return;
    const axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    const delta = axis === 'x' ? dx : dy;

    // Never cancel horizontal gestures that start on the module navigation.
    // The nav strip may scroll; vertical background movement stays blocked.
    if (axis === 'x' && touchStart.target.closest?.('.ng-nav-host, #orders-view-navigation')) return;

    const currentRoot = topmostRoot();
    if (!currentRoot || currentRoot !== touchStart.root || !touchStart.target?.closest) {
      event.preventDefault();
      return;
    }
    const inside = touchStart.target.closest(ROOT_SELECTOR);
    if (!inside || !currentRoot.contains(touchStart.target)) {
      event.preventDefault();
      return;
    }
    if (!gestureCanScroll(touchStart.target, currentRoot, axis, delta)) event.preventDefault();
  }, { capture: true, passive: false });

  const clearTouch = () => { touchStart = null; };
  document.addEventListener('touchend', clearTouch, { capture: true, passive: true });
  document.addEventListener('touchcancel', clearTouch, { capture: true, passive: true });

  const observer = new MutationObserver(scheduleRefresh);
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden']
  });
  window.addEventListener('resize', scheduleRefresh, { passive: true });
  window.addEventListener('orientationchange', scheduleRefresh, { passive: true });
  window.addEventListener('pageshow', scheduleRefresh, { passive: true });
  scheduleRefresh();
})();
