/* Keep the fixed workers rail stationary when a dialog temporarily locks page scroll. */
(function () {
  'use strict';
  const root = document.documentElement;
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:fixed;left:-1000px;top:-1000px;width:100px;height:100px;overflow:scroll;visibility:hidden;pointer-events:none;';
  document.body.appendChild(probe);
  const gutter = Math.max(0, probe.offsetWidth - probe.clientWidth);
  probe.remove();
  root.style.setProperty('--ui-modal-scrollbar-gutter', `${gutter}px`);
})();
