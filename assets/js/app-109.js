(() => {
  'use strict';
  const COLLECTION = 'empleados_sin_acceso';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const normalize = value => String(value || '').trim().replace(/\s+/g, ' ');
  const isAdmin = app => app?.currentUser?.role === 'admin';
  let stopSnapshot = null;
  let activeSession = '';
  let employees = [];
  let employeesPanel = null;

  function mergeEmployeeLists(primary = [], fallback = []) {
    const unique = new Map();
    for (const item of [...fallback, ...primary]) {
      if (!item) continue;
      const id = String(item.id || '').trim();
      if (!id) continue;
      const previous = unique.get(id) || {};
      unique.set(id, {...previous, ...item, id, type: 'employee_no_access'});
    }
    return [...unique.values()];
  }

  function syncEmployeesFromLoanSource() {
    const shared = Array.isArray(window.app?.loanOnlyWorkers) ? window.app.loanOnlyWorkers : [];
    employees = mergeEmployeeLists(employees, shared);
  }

  function avatar(record) {
    const name = normalize(record.fullName) || '?';
    const parts = name.split(' ').filter(Boolean);
    const initials = (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2)).toLocaleUpperCase('es');
    return `<button type="button" class="noaccess-avatar" data-noaccess-photo="${esc(record.id)}" aria-label="Ampliar foto de ${esc(name)}" title="Ampliar foto">${record.photo ? `<img src="${esc(record.photo)}" alt="" loading="lazy">` : esc(initials)}</button>`;
  }
  function openEmployeePhoto(photoUrl, name, event) {
    event?.preventDefault();
    event?.stopImmediatePropagation();
    const viewer = document.getElementById('modal-photo-zoom');
    if (viewer) viewer.style.setProperty('z-index', '100010', 'important');
    window.app?.zoomWorkerPhoto?.(photoUrl || '', name || 'Empleado');
  }
  function installEmployeePhotoClicks() {
    const settings = document.getElementById('modal-settings');
    if (!settings || settings.dataset.employeePhotoClicksInstalled) return;
    settings.dataset.employeePhotoClicksInstalled = 'true';
    settings.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;

      const noAccessAvatar = target.closest('#settings-noaccess-list [data-noaccess-photo]');
      if (noAccessAvatar) {
        const record = employees.find(item => item.id === noAccessAvatar.dataset.noaccessPhoto);
        if (record) openEmployeePhoto(record.photo, record.fullName, event);
        return;
      }

      const workerAvatar = target.closest('#settings-admin-users-section #table-users-body tr > td:first-child > div > div[onclick*="zoomWorkerPhoto"]');
      if (!workerAvatar) return;
      const row = workerAvatar.closest('tr');
      const name = row?.querySelector('td:first-child > div > span')?.textContent?.trim() || 'Trabajador';
      const photo = workerAvatar.querySelector('img')?.currentSrc || workerAvatar.querySelector('img')?.src || '';
      openEmployeePhoto(photo, name, event);
    }, true);
  }
  function installPhotoViewerClose() {
    const root = document.documentElement;
    if (root.dataset.employeePhotoViewerCloseInstalled) return;
    root.dataset.employeePhotoViewerCloseInstalled = 'true';
    // El visor es una ventana secundaria fuera de Configuración. Resolver
    // sus cierres en captura evita que la X o el fondo propaguen el mismo
    // clic a ventanas que están detrás y garantiza que el visor se oculte.
    document.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : null;
      const viewer = target?.closest('#modal-photo-zoom');
      if (!viewer || viewer.classList.contains('hidden')) return;
      const closeButton = target.closest('#modal-photo-zoom > div > button');
      if (!closeButton && target !== viewer) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      window.app?.closePhotoZoom?.();
      viewer.classList.add('hidden');
    }, true);
  }
  function toast(message, kind = 'info') {
    if (typeof window.app?.showToast === 'function') window.app.showToast(message, kind);
    else window.alert(message);
  }
  function render() {
    // Préstamos y esta sección deben dibujar la misma lista recibida del
    // listener. Fusionar por ID cubre snapshots que llegan en distinto orden
    // sin crear duplicados ni cambiar las referencias financieras.
    syncEmployeesFromLoanSource();
    const host = document.getElementById('settings-noaccess-list');
    const count = document.getElementById('settings-noaccess-count');
    if (!host || !count) return;
    const visibleEmployees = isAdmin(window.app) ? employees : [];
    const active = visibleEmployees.filter(item => item.active !== false && item.deleted !== true && !item.deletedAt);
    count.textContent = `${active.length} ${active.length === 1 ? 'empleado' : 'empleados'}`;
    if (!visibleEmployees.length) {
      host.innerHTML = '<div class="noaccess-empty">Aún no hay empleados en esta categoría.</div>';
      return;
    }
    host.innerHTML = visibleEmployees.slice().sort((a,b) => Number(a.active === false || a.deleted === true || !!a.deletedAt) - Number(b.active === false || b.deleted === true || !!b.deletedAt) || String(a.fullName || '').localeCompare(String(b.fullName || ''), 'es')).map(item => {
      const enabled = item.active !== false && item.deleted !== true && !item.deletedAt;
      return `<article class="noaccess-row ${enabled ? '' : 'is-inactive'}" data-noaccess-row="${esc(item.id)}">${avatar(item)}<div class="noaccess-copy"><b>${esc(item.fullName || 'Sin nombre')}</b><small>${[item.nationalId, item.phone].filter(Boolean).map(esc).join(' · ') || (enabled ? 'Sin datos adicionales' : 'Desactivado · historial conservado')}</small></div><span class="noaccess-status ${enabled ? '' : 'is-inactive'}">${enabled ? 'Activo' : 'Inactivo'}</span><div class="noaccess-actions"><button type="button" data-noaccess-edit="${esc(item.id)}" aria-label="Editar ${esc(item.fullName)}" title="Editar"><i data-lucide="pencil" aria-hidden="true"></i></button><button type="button" data-noaccess-toggle="${esc(item.id)}" aria-label="${enabled ? 'Desactivar' : 'Reactivar'} ${esc(item.fullName)}" title="${enabled ? 'Desactivar' : 'Reactivar'}"><i data-lucide="${enabled ? 'user-round-x' : 'user-round-check'}" aria-hidden="true"></i></button></div></article>`;
    }).join('');
    if (window.lucide) lucide.createIcons({root: host});
  }
  function ensurePanel(panel) {
    if (!panel) return;
    const existing = document.getElementById('settings-noaccess-employees');
    if (existing) {
      employeesPanel = panel;
      syncEmployeesFromLoanSource();
      render();
      return;
    }
    employeesPanel = panel;
    const section = document.createElement('section');
    section.id = 'settings-noaccess-employees';
    section.className = 'noaccess-section';
    section.innerHTML = '<header class="noaccess-heading"><div><span class="noaccess-kicker">PERSONAL DE APOYO</span><h4>Empleados sin rol administrativo</h4><p>Registra personal que puede asociarse a préstamos sin crearle una cuenta de acceso.</p></div><div class="noaccess-heading-actions"><span id="settings-noaccess-count" class="noaccess-count">0 empleados</span><button type="button" class="noaccess-add" data-noaccess-add><i data-lucide="plus" aria-hidden="true"></i> Agregar empleado</button></div></header><div id="settings-noaccess-list" class="noaccess-list"></div><p class="noaccess-footnote">Desactivar conserva sus préstamos, saldos e historial.</p>';
    panel.appendChild(section);
    const modal = document.createElement('div');
    modal.id = 'noaccess-employee-modal';
    modal.className = 'noaccess-modal';
    modal.hidden = true;
    modal.innerHTML = '<div class="noaccess-backdrop" data-noaccess-close></div><section class="noaccess-dialog" role="dialog" aria-modal="true" aria-labelledby="noaccess-form-title"><header><span class="noaccess-modal-icon"><i data-lucide="user-round-plus" aria-hidden="true"></i></span><div><h3 id="noaccess-form-title">Agregar empleado</h3><p>Sin usuario, contraseña ni acceso a la aplicación.</p></div><button type="button" class="noaccess-modal-close" data-noaccess-close aria-label="Cerrar">×</button></header><form id="noaccess-employee-form"><label>Nombre del empleado<input name="fullName" maxlength="100" autocomplete="name" required placeholder="Nombre completo"></label><div class="noaccess-form-grid"><label>Documento (opcional)<input name="nationalId" maxlength="40" placeholder="Número de documento"></label><label>Teléfono (opcional)<input name="phone" maxlength="30" autocomplete="tel" placeholder="Número de contacto"></label></div><label>Fotografía (opcional)<input name="photoFile" type="file" accept="image/*"><small>Si no agregas foto, se mostrará un avatar con sus iniciales.</small></label><img class="noaccess-photo-preview" alt="Vista previa" hidden><footer><button type="button" class="noaccess-cancel" data-noaccess-close>Cancelar</button><button type="submit" class="noaccess-save"><i data-lucide="check" aria-hidden="true"></i> Guardar empleado</button></footer></form></section>';
    document.body.appendChild(modal);
    section.addEventListener('click', event => {
      const add = event.target.closest('[data-noaccess-add]');
      if (add) { openForm(); return; }
      const edit = event.target.closest('[data-noaccess-edit]');
      if (edit) { openForm(employees.find(item => item.id === edit.dataset.noaccessEdit)); return; }
      const toggle = event.target.closest('[data-noaccess-toggle]');
      if (toggle) changeActive(toggle.dataset.noaccessToggle);
    });
    modal.addEventListener('click', event => { if (event.target.closest('[data-noaccess-close]')) closeForm(); });
    modal.querySelector('#noaccess-employee-form').addEventListener('change', event => {
      if (event.target.name !== 'photoFile') return;
      const file = event.target.files?.[0], preview = modal.querySelector('.noaccess-photo-preview');
      if (!file) { preview.hidden = true; preview.removeAttribute('src'); return; }
      if (!file.type.startsWith('image/') || file.size > 8 * 1024 * 1024) { toast('Selecciona una imagen de hasta 8 MB.', 'error'); event.target.value = ''; return; }
      const reader = new FileReader(); reader.onload = () => { preview.src = String(reader.result || ''); preview.hidden = !preview.src; }; reader.onerror = () => toast('No se pudo leer la fotografía.', 'error'); reader.readAsDataURL(file);
    });
    modal.querySelector('#noaccess-employee-form').addEventListener('submit', saveForm);
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !modal.hidden) closeForm(); });
    render();
    if (window.lucide) lucide.createIcons({root: section});
  }
  function openForm(record) {
    if (!isAdmin(window.app)) return toast('Solo un administrador puede administrar estos empleados.', 'error');
    const modal = document.getElementById('noaccess-employee-modal'), form = modal?.querySelector('form');
    if (!modal || !form) return;
    form.reset(); form.dataset.employeeId = record?.id || '';
    form.elements.fullName.value = record?.fullName || '';
    form.elements.nationalId.value = record?.nationalId || '';
    form.elements.phone.value = record?.phone || '';
    const preview = modal.querySelector('.noaccess-photo-preview');
    preview.src = record?.photo || ''; preview.hidden = !record?.photo;
    modal.querySelector('#noaccess-form-title').textContent = record ? 'Editar empleado' : 'Agregar empleado';
    modal.querySelector('.noaccess-save').innerHTML = `<i data-lucide="check" aria-hidden="true"></i> ${record ? 'Guardar cambios' : 'Guardar empleado'}`;
    modal.hidden = false; if (window.lucide) lucide.createIcons({root: modal});
    form.elements.fullName.focus({preventScroll:true});
  }
  function closeForm() { const modal = document.getElementById('noaccess-employee-modal'); if (modal) modal.hidden = true; }
  async function saveForm(event) {
    event.preventDefault();
    const app = window.app, form = event.currentTarget;
    if (!isAdmin(app) || !window.db) return toast('Se requiere conexión y sesión de administrador para guardar.', 'error');
    const button = form.querySelector('[type="submit"]'); if (button.disabled) return; button.disabled = true;
    try {
      const fullName = normalize(form.elements.fullName.value);
      if (!fullName) throw new Error('Escribe el nombre del empleado.');
      const id = form.dataset.employeeId;
      const existing = employees.find(item => item.id === id);
      const duplicate = employees.find(item => item.id !== id && item.active !== false && normalize(item.fullName).toLocaleLowerCase('es') === fullName.toLocaleLowerCase('es'));
      if (duplicate) throw new Error('Ya existe un empleado activo con ese nombre.');
      let photo = existing?.photo || '';
      const file = form.elements.photoFile.files?.[0];
      if (file) photo = typeof app.encodeManagedWorkerPhoto === 'function' ? await app.encodeManagedWorkerPhoto(file) : await readPhoto(file);
      const collection = window.db.collection(COLLECTION), ref = id ? collection.doc(id) : collection.doc(), now = Date.now();
      const record = {id: ref.id, type: 'employee_no_access', fullName, photo, nationalId: normalize(form.elements.nationalId.value), phone: normalize(form.elements.phone.value), active: true, createdAt: existing?.createdAt || now, updatedAt: now};
      await ref.set(record, {merge:true});
      closeForm(); form.reset();
      toast(existing ? 'Empleado actualizado.' : 'Empleado guardado.', 'success');
    } catch (error) {
      console.error('[EMPLEADOS SIN ACCESO] No se pudo guardar el registro.', error);
      toast(`No se pudo guardar el empleado: ${error?.message || 'error de Firestore.'}`, 'error');
    } finally { button.disabled = false; }
  }
  function readPhoto(file) {
    return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || '')); reader.onerror = () => reject(new Error('No se pudo leer la fotografía.')); reader.readAsDataURL(file); });
  }
  async function changeActive(id) {
    if (!isAdmin(window.app) || !window.db) return toast('Solo un administrador puede administrar estos empleados.', 'error');
    const record = employees.find(item => item.id === id); if (!record) return;
    const activating = record.active === false || record.deleted === true || !!record.deletedAt;
    const ok = typeof window.app?.showSystemConfirm === 'function'
      ? await window.app.showSystemConfirm(activating ? `¿Reactivar a ${record.fullName} para nuevos préstamos?` : `¿Desactivar a ${record.fullName}? Sus préstamos y su historial se conservarán.`, {title: activating ? 'Reactivar empleado' : 'Desactivar empleado', confirmText: activating ? 'Reactivar' : 'Desactivar', icon: activating ? 'info' : 'warning'})
      : window.confirm(activating ? `¿Reactivar a ${record.fullName}?` : `¿Desactivar a ${record.fullName}? Se conservará su historial.`);
    if (!ok) return;
    try { await window.db.collection(COLLECTION).doc(id).set({active:activating, updatedAt:Date.now()}, {merge:true}); toast(activating ? 'Empleado reactivado.' : 'Empleado desactivado; el historial financiero se conservó.', 'success'); }
    catch (error) { console.error('[EMPLEADOS SIN ACCESO] No se pudo cambiar el estado.', error); toast(`No se pudo actualizar el empleado: ${error?.message || 'error de Firestore.'}`, 'error'); }
  }
  function startListener(app) {
    if (!app || !isAdmin(app) || !window.db?.collection) {
      stopSnapshot?.(); stopSnapshot = null; activeSession = ''; employees = [];
      if (app) app.loanOnlyWorkers = [];
      render(); return;
    }
    const session = String(app.currentUser.authSessionId || app.currentUser.id || app.currentUser.username || 'admin');
    if (stopSnapshot && activeSession === session) return;
    stopSnapshot?.(); stopSnapshot = null; activeSession = session;
    // Préstamos puede haber cargado primero el perfil que ya tenía asociado.
    // No reemplazarlo por el arreglo local vacío antes de conciliarlo.
    employees = mergeEmployeeLists(employees, app.loanOnlyWorkers);
    app.loanOnlyWorkers = employees;
    syncEmployeesFromLoanSource();
    render();
    try {
      stopSnapshot = window.db.collection(COLLECTION).onSnapshot(snapshot => {
        if (window.app !== app || !isAdmin(app) || activeSession !== session) return;
        const loadedEmployees = snapshot.docs.map(doc => ({id:doc.id, ...doc.data(), type:'employee_no_access'}));
        // Mantener por ID los perfiles que Préstamos ya conoce si la consulta
        // de esta sección llega vacía. Los documentos de Firestore prevalecen
        // cuando existen; esta conciliación es solo de lectura y no los crea.
        employees = mergeEmployeeLists(loadedEmployees, app.loanOnlyWorkers);
        app.loanOnlyWorkers = employees;
        render();
        window.__spemRefreshLoanWorkerOptions?.();
      }, error => {
        console.error('[EMPLEADOS SIN ACCESO] No se pudo consultar Firestore.', error);
        if (window.app === app && isAdmin(app)) toast(`No se pudieron cargar los empleados sin acceso (${error?.code || error?.message || 'error de Firestore'}).`, 'error');
      });
    } catch (error) { console.error('[EMPLEADOS SIN ACCESO] No se pudo iniciar la consulta.', error); }
  }
  function install() {
    if (typeof PortonProApp === 'undefined' || !PortonProApp.prototype || PortonProApp.prototype.__noAccessEmployeesInstalled) return;
    PortonProApp.prototype.__noAccessEmployeesInstalled = true;
    installEmployeePhotoClicks();
    installPhotoViewerClose();
    const original = PortonProApp.prototype.startCoreFirestoreListeners;
    if (typeof original === 'function') PortonProApp.prototype.startCoreFirestoreListeners = function (...args) { const result = original.apply(this, args); startListener(this); return result; };
    const originalLogout = PortonProApp.prototype.logout;
    if (typeof originalLogout === 'function') PortonProApp.prototype.logout = function (...args) { stopSnapshot?.(); stopSnapshot = null; activeSession = ''; employees = []; this.loanOnlyWorkers = []; return originalLogout.apply(this,args); };
    window.__spemEnsureEmployeesWithoutAccessPanel = ensurePanel;
  }
  install();
})();
