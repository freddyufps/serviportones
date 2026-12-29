(() => {
  'use strict';
  if (!('serviceWorker' in navigator) || !window.isSecureContext || !/^https?:$/.test(location.protocol)) return;

  const base = new URL('./', document.baseURI);
  const dirty = new Set();
  let registration;
  let notice;
  let message;
  let applying = false;
  let hadController = Boolean(navigator.serviceWorker.controller);

  // Registrar únicamente modificaciones del usuario, sin conservar el contenido.
  const markDirty = event => {
    if (event.isTrusted && event.target?.matches?.('input, textarea, select, [contenteditable="true"]')) dirty.add(event.target);
  };
  document.addEventListener('input', markDirty, true);
  document.addEventListener('change', markDirty, true);
  document.addEventListener('reset', event => {
    for (const field of dirty) if (event.target.contains(field)) dirty.delete(field);
  }, true);

  const hasVisibleChanges = () => {
    let found = false;
    for (const field of dirty) {
      if (!field.isConnected || !field.getClientRects().length || getComputedStyle(field).visibility === 'hidden') dirty.delete(field);
      else found = true;
    }
    return found;
  };

  function showNotice() {
    if (notice || !document.body) return;
    notice = document.createElement('div');
    const shadow = notice.attachShadow({ mode: 'open' });
    shadow.innerHTML = `<style>
      :host{position:fixed;right:16px;bottom:16px;z-index:2147483647;font:14px system-ui,sans-serif}
      section{background:#172c40;color:#fff;border:1px solid #466176;border-radius:14px;padding:14px 16px;box-shadow:0 6px 24px #0003;max-width:min(340px,calc(100vw - 32px))}
      button{background:#71a82d;color:white;border:0;border-radius:8px;padding:8px 12px;font:inherit;font-weight:600;cursor:pointer;margin-top:9px}
      small{display:block;margin-top:6px;color:#e1ebf2}
    </style><section role="status"><strong>Actualización disponible</strong><br><button type="button">Actualizar ahora</button><small hidden></small></section>`;
    message = shadow.querySelector('small');
    shadow.querySelector('button').addEventListener('click', () => {
      if (hasVisibleChanges()) {
        message.hidden = false;
        message.textContent = 'Guarda o cancela los cambios abiertos antes de actualizar.';
        return;
      }
      if (!registration?.waiting) {
        if (navigator.serviceWorker.controller) location.reload();
        return;
      }
      applying = true;
      registration.waiting.postMessage({ type: 'SP_APPLY_UPDATE' });
    });
    document.body.appendChild(notice);
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (applying) location.reload();
    else if (hadController) showNotice();
    hadController = true;
  });

  async function check() {
    try {
      registration = await navigator.serviceWorker.register(new URL('serviportones-sw.js', base), {
        scope: base.href, updateViaCache: 'none'
      });
      const notify = () => {
        if (registration.waiting && navigator.serviceWorker.controller) showNotice();
      };
      notify();
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') notify();
        });
      });
      // Comprobar al volver a la aplicación. Nunca activar una versión automáticamente.
      let lastCheck = Date.now();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && Date.now() - lastCheck > 60 * 60 * 1000) {
          lastCheck = Date.now();
          registration.update().catch(() => {});
        }
      });
    } catch (error) {
      console.warn('[PWA] No se pudo preparar la actualización.', error);
    }
  }
  if (document.readyState === 'complete') check();
  else window.addEventListener('load', check, { once: true });
})();
