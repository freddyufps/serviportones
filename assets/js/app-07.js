
(function () {
  if (typeof PortonProApp === 'undefined' || PortonProApp.prototype.__settingsWorkspaceInstalled) return;
  PortonProApp.prototype.__settingsWorkspaceInstalled = true;

  const SETTINGS_APP_VERSION = '1.001.0';

  PortonProApp.prototype.ensureSettingsWorkspace = function () {
    if (document.getElementById('settings-workspace')) {
      // El espacio puede reutilizarse tras haberse construido antes de que el
      // módulo complementario se instalara. La inserción es idempotente.
      window.__spemEnsureEmployeesWithoutAccessPanel?.(document.getElementById('settings-category-employees'));
      const adminQuick = document.getElementById('settings-admin-quick');
      if (adminQuick) adminQuick.hidden = true;
      this.installQuoteSettingsRoute?.();
      return;
    }
    const modal = document.getElementById('modal-settings');
    const body = modal?.querySelector(':scope > div > .p-4');
    if (!modal || !body) return;
    const nodes = {
      administrators: document.getElementById('settings-admin-identities-section'),
      orders: document.getElementById('settings-order-sequence-section'),
      notifications: document.getElementById('pref-popup')?.closest('.bg-slate-50'),
      account: document.getElementById('settings-my-photo-preview')?.closest('.bg-slate-50'),
      security: document.getElementById('set-own-current-pass')?.closest('.bg-slate-50'),
      team: document.getElementById('settings-admin-users-section')
    };
    const soundLabel = document.getElementById('pref-sound')?.closest('label');
    const shell = document.createElement('div');
    shell.id = 'settings-workspace';
    shell.className = 'settings-workspace';
    const adminQuick = document.createElement('section');
    adminQuick.id = 'settings-admin-quick';
    adminQuick.className = 'settings-admin-quick';
    // Oculta únicamente la tarjeta de acceso visual; conserva sin cambios las
    // identidades y permisos administrativos almacenados en ella.
    adminQuick.hidden = true;
    adminQuick.innerHTML = '<div class="settings-admin-quick-heading"><span class="settings-admin-icon">♙</span><div><h4>Administradores</h4><p>Cambio rápido de identidad. Ambas identidades comparten esta cuenta y sus permisos.</p></div><span class="settings-active-admin">ACTIVO</span></div>';
    if (nodes.administrators) adminQuick.appendChild(nodes.administrators);

    const nav = document.createElement('nav');
    nav.className = 'settings-category-nav';
    nav.setAttribute('aria-label', 'Categorías de configuración');
    const content = document.createElement('div');
    content.id = 'settings-category-content';
    content.className = 'settings-category-content';
    const defs = [
      ['account','Cuenta','user-round','Perfil y datos de acceso.',false],
      ['employees','Empleados','users-round','Crear y editar trabajadores.',true],
      ['announcement','Aviso','megaphone','Publicar un mensaje para todo el equipo.',true],
      ['sound','Sonidos','volume-2','Avisos de audio y preferencias.',false],
      ['notifications','Notificaciones','bell','Alertas y contadores.',false],
      ['orders','Órdenes de trabajo','clipboard-list','Consecutivos y numeración.',true],
      ['quote-route','Ruta de Descargas','folder-cog','Cotizaciones exportadas.',false],
      ['security','Seguridad','shield-check','Contraseña y acceso.',false],
      ['chat','Chat y mensajería','messages-square','Preferencias de conversación.',false],
      ['application','Aplicación','smartphone','Estado y mantenimiento.',false],
      ['system','Sistema','activity','Resumen operativo.',true],
      ['backups','Respaldos','database-backup','Copias y restauración.',true]
    ];
    for (const [id, label, icon, description, adminOnly] of defs) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'settings-category-button';
      button.dataset.settingsCategory = id;
      if (['chat','application'].includes(id)) button.classList.add('hidden');
      if (adminOnly) button.dataset.adminOnly = 'true';
      button.innerHTML = '<i data-lucide="' + icon + '"></i><span><b>' + label + '</b><small>' + description + '</small></span>';
      nav.appendChild(button);
      const panel = document.createElement('section');
      panel.id = 'settings-category-' + id;
      panel.className = 'settings-category-panel hidden';
      panel.innerHTML = '<div class="settings-category-title"><div><h4>' + label + '</h4><p>' + description + '</p></div></div>';
      content.appendChild(panel);
    }

    const accountPanel = content.querySelector('#settings-category-account');
    const accountSummary = document.createElement('div');
    accountSummary.className = 'settings-account-summary';
    accountSummary.innerHTML = '<div class="settings-account-avatar"><img id="settings-account-summary-photo" class="hidden" alt="Foto del perfil"><i id="settings-account-summary-fallback" data-lucide="user-round"></i></div><div><b id="settings-account-name">Usuario</b><span id="settings-account-username">Cuenta</span></div><span id="settings-account-role"></span>';
    accountPanel.appendChild(accountSummary);
    if (nodes.account) accountPanel.appendChild(nodes.account);

    const soundPanel = content.querySelector('#settings-category-sound');
    if (soundLabel) {
      const soundCard = document.createElement('div');
      soundCard.className = 'settings-option-card';
      soundCard.innerHTML = '<div><b>Sonido general</b><p>Controla los avisos sonoros de mensajes, órdenes y conexiones.</p></div>';
      soundCard.appendChild(soundLabel);
      soundPanel.appendChild(soundCard);
      const soundFuture = document.createElement('div');
      soundFuture.className = 'settings-future-note';
      soundFuture.textContent = 'Los controles individuales de tipo de sonido y volumen se podrán configurar aquí en una mejora futura.';
      soundPanel.appendChild(soundFuture);
    }

    const notificationsPanel = content.querySelector('#settings-category-notifications');
    if (nodes.notifications) notificationsPanel.appendChild(nodes.notifications);
    const notificationFuture = document.createElement('div');
    notificationFuture.className = 'settings-future-note';
    notificationFuture.textContent = 'Las notificaciones push y alertas por vencimiento aún no están habilitadas en esta versión.';
    notificationsPanel.appendChild(notificationFuture);

    const ordersPanel = content.querySelector('#settings-category-orders');
    if (nodes.orders) ordersPanel.appendChild(nodes.orders);
    const orderFuture = document.createElement('div');
    orderFuture.className = 'settings-future-note';
    orderFuture.textContent = 'La numeración actual utiliza el prefijo ORD-. La edición de prefijos personalizados queda pendiente para una futura mejora.';
    ordersPanel.appendChild(orderFuture);

    const securityPanel = content.querySelector('#settings-category-security');
    if (nodes.security) securityPanel.appendChild(nodes.security);
    const securityFuture = document.createElement('div');
    securityFuture.className = 'settings-future-note';
    securityFuture.textContent = 'El cierre remoto de sesiones, historial de accesos y bloqueo por inactividad no están habilitados todavía.';
    securityPanel.appendChild(securityFuture);
    const employeesShortcut = document.createElement('button');
    employeesShortcut.type = 'button';
    employeesShortcut.dataset.adminOnly = 'true';
    employeesShortcut.className = 'settings-employees-shortcut';
    employeesShortcut.innerHTML = '<i data-lucide="users-round"></i><span><b>Administrar trabajadores</b><small>Crear cuentas, editar datos, cédulas y especialidades.</small></span><span aria-hidden="true">›</span>';
    employeesShortcut.addEventListener('click', () => this.showSettingsCategory('employees'));
    securityPanel.appendChild(employeesShortcut);
    const employeesPanel = content.querySelector('#settings-category-employees');
    if (nodes.team) {
      const teamHeading = nodes.team.querySelector('h4 span');
      if (teamHeading) teamHeading.textContent = 'Administrar trabajadores';
      employeesPanel.appendChild(nodes.team);
    }
    window.__spemEnsureEmployeesWithoutAccessPanel?.(employeesPanel);
    const chatPanel = content.querySelector('#settings-category-chat');
    const chatPreferenceControls = document.createElement('div');
    chatPreferenceControls.className = 'settings-chat-preferences';
    chatPreferenceControls.innerHTML = '<h5>Preferencias rápidas</h5><div class="settings-chat-preferences-grid"></div>';
    const chatPreferenceGrid = chatPreferenceControls.querySelector('.settings-chat-preferences-grid');
    [['sound','pref-sound'],['popup','pref-popup'],['chatBadge','pref-chat-badge']].forEach(([key, sourceId]) => {
      const source = document.getElementById(sourceId)?.closest('label');
      if (!source) return;
      const control = source.cloneNode(true);
      const input = control.querySelector('input');
      input.id = 'chat-pref-' + key;
      input.dataset.chatPreference = key;
      input.setAttribute('onchange', `app.updatePref('${key}', this.checked)`);
      chatPreferenceGrid.appendChild(control);
    });
    chatPanel.appendChild(chatPreferenceControls);
    chatPanel.insertAdjacentHTML('beforeend', '<div class="settings-info-card settings-info-wide"><b>Funciones disponibles</b><p>Conversaciones privadas, estados de entrega y lectura, reacciones con emojis y contador de mensajes por conversación.</p><small id="settings-chat-storage-note">La carga de archivos adjuntos está disponible cuando hay conexión.</small></div>');
    const applicationPanel = content.querySelector('#settings-category-application');
    applicationPanel.insertAdjacentHTML('beforeend', '<div class="settings-info-grid"><div class="settings-info-card"><span>Conexión del dispositivo</span><b id="settings-app-network">—</b></div><div class="settings-info-card"><span>Datos en línea</span><b id="settings-app-firestore">—</b></div><div class="settings-info-card"><span>Archivos adjuntos</span><b id="settings-app-storage">—</b></div><div class="settings-info-card"><span>Aplicación</span><b>Aplicación web</b></div></div><div class="settings-info-card settings-info-wide"><b>Mantenimiento local</b><p>Elimina únicamente los archivos temporales de este sitio. No borra la sesión, las órdenes ni la información guardada.</p><button type="button" class="settings-action-button" onclick="app.clearTemporaryAppCache()">Limpiar caché temporal</button></div>');

    const systemPanel = content.querySelector('#settings-category-system');
    systemPanel.insertAdjacentHTML('beforeend', "<div class=\"settings-version-card\"><span class=\"settings-version-icon\">✓</span><div><small>SERVIPORTONES · APLICACIÓN WEB</small><h5>Versión 1.001.0</h5><p>Edición estable · Aplicación web</p></div><span class=\"settings-version-status\">ACTUAL</span></div><div class=\"settings-info-grid\"><div class=\"settings-info-card\"><span>Órdenes cargadas</span><b id=\"settings-system-orders\">0</b></div><div class=\"settings-info-card\"><span>Órdenes activas</span><b id=\"settings-system-active-orders\">0</b></div><div class=\"settings-info-card\"><span>Completadas</span><b id=\"settings-system-completed\">0</b></div><div class=\"settings-info-card\"><span>Archivadas</span><b id=\"settings-system-archived\">0</b></div><div class=\"settings-info-card\"><span>Trabajadores</span><b id=\"settings-system-workers\">0</b></div><div class=\"settings-info-card\"><span>Conversaciones conocidas</span><b id=\"settings-system-chats\">0</b></div><div class=\"settings-info-card\"><span>Evidencias y facturas asociadas</span><b id=\"settings-system-files\">0</b></div><div class=\"settings-info-card\"><span>Sincronización de red</span><b id=\"settings-system-sync\">—</b></div></div><p class=\"settings-info-footnote\">Estado operativo de los datos cargados en esta sesión.</p>");

    const backupsPanel = content.querySelector('#settings-category-backups');
    backupsPanel.insertAdjacentHTML('beforeend', "<div class=\"settings-info-card settings-info-wide backup-primary-card\"><b>Copia de seguridad</b><p>Descarga una copia de la información de ServiPortones, como órdenes, usuarios, presencia, ubicaciones, notificaciones, llamadas, conversaciones y documentos.</p><div class=\"backup-action-row\"><button type=\"button\" class=\"settings-action-button\" id=\"settings-download-firestore-backup\" onclick=\"app.downloadFirestoreBackup()\">Descargar copia de seguridad</button><span id=\"settings-backup-progress\" role=\"status\">Solo administrador · requiere conexión y permisos</span></div><small>Por seguridad, las contraseñas y algunos archivos adjuntos no se incluyen en la copia. Guarda una copia periódica en un lugar seguro.</small></div><div class=\"settings-info-card settings-info-wide\"><b>Restaurar copia de seguridad</b><p>Combina la información del archivo con la actual sin eliminar registros existentes. Requiere permisos de administrador.</p><input type=\"file\" id=\"settings-restore-file\" accept=\".json,application/json\" class=\"hidden\"><button type=\"button\" class=\"settings-action-button backup-restore-button\">Seleccionar archivo de respaldo</button><small>Las cuentas que deban recrearse requieren restablecer su contraseña. Algunos archivos adjuntos no se incluyen en la copia.</small></div>");
    const restoreInput = backupsPanel.querySelector('#settings-restore-file');
    backupsPanel.querySelector('.backup-restore-button')?.addEventListener('click', () => restoreInput?.click());
    restoreInput?.addEventListener('change', event => this.restoreFirestoreBackupFromFile(event.target.files?.[0]));
    const layout = document.createElement('div');
    layout.className = 'settings-workspace-layout';
    layout.append(nav, content);
    shell.append(adminQuick, layout);
    body.replaceChildren(shell);
    body.classList.remove('p-4','space-y-3.5','overflow-y-auto');
    body.classList.add('settings-workspace-body');
    const modalCard = modal.querySelector(':scope > div');
    modalCard?.classList.remove('max-w-lg');
    modalCard?.classList.add('max-w-5xl');
    nav.addEventListener('click', event => {
      const button = event.target.closest('[data-settings-category]');
      if (!button || button.disabled) return;
      this.showSettingsCategory(button.dataset.settingsCategory);
    });
    this.installQuoteSettingsRoute?.();
  };

  PortonProApp.prototype.refreshSettingsOverview = function () {
    const set = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
    [['sound',this.prefs?.sound],['popup',this.prefs?.popup],['chatBadge',this.prefs?.chatBadge]].forEach(([key,value]) => { const input = document.getElementById('chat-pref-' + key); if (input) input.checked = Boolean(value); });
    set('settings-chat-sound', yesNo(this.prefs?.sound));
    set('settings-chat-popup', yesNo(this.prefs?.popup));
    set('settings-chat-badge', yesNo(this.prefs?.chatBadge));
    set('settings-chat-storage-note', typeof window.firebase?.storage === 'function' ? 'Carga de archivos disponible; el servicio se confirma al adjuntar un archivo.' : 'La carga de archivos no está disponible en esta página.');
    set('settings-app-network', navigator.onLine ? 'Con conexión' : 'Sin conexión');
    set('settings-app-firestore', window.db ? 'Configurado' : 'No disponible');
    set('settings-app-storage', typeof window.firebase?.storage === 'function' ? 'Disponible' : 'No disponible');

    const tasks = Array.isArray(this.tasks) ? this.tasks : [];
    const archived = tasks.filter(task => !!task?.archivedAt).length;
    const completed = tasks.filter(task => task?.status === 'REALIZADA' && !task?.archivedAt).length;
    const active = tasks.filter(task => !task?.archivedAt && task?.status !== 'REALIZADA' && task?.status !== 'NO_REALIZADA').length;
    const attachedFiles = tasks.reduce((sum, task) => {
      const evidence = Array.isArray(task?.evidence) ? task.evidence.length : 0;
      const invoice = task?.invoice?.url || task?.invoiceUrl || task?.facturaUrl ? 1 : 0;
      return sum + evidence + invoice;
    }, 0);
    set('settings-system-orders', String(tasks.length));
    set('settings-system-active-orders', String(active));
    set('settings-system-completed', String(completed));
    set('settings-system-archived', String(archived));
    set('settings-system-workers', String(Array.isArray(this.workers) ? this.workers.length : 0));
    set('settings-system-chats', String(Object.keys(this.conversations || {}).length));
    set('settings-system-files', String(attachedFiles));
    set('settings-system-sync', navigator.onLine ? 'Dispositivo en línea' : 'Dispositivo sin conexión');
  };

  PortonProApp.prototype.clearTemporaryAppCache = async function () {
    if (!('caches' in window)) return this.showToast('Este navegador no ofrece caché web borrable desde la aplicación.', 'info');
    try {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map(name => caches.delete(name)));
      this.showToast(cacheNames.length ? 'Caché temporal eliminada. La sesión y los datos siguen intactos.' : 'No había caché temporal para limpiar.', 'success');
    } catch (error) {
      console.warn('[SETTINGS] No se pudo limpiar la caché web', error);
      this.showToast('No se pudo limpiar la caché temporal de este navegador.', 'error');
    }
  };

  PortonProApp.prototype.downloadFirestoreBackup = async function () {
    if(this.currentUser?.role!=='admin')return this.showToast('Solo el administrador puede descargar respaldos.','error');
    if(!window.db||!navigator.onLine)return this.showToast('Conéctate a internet para descargar la copia de seguridad.','error');
    const button=document.getElementById('settings-download-firestore-backup'),progress=document.getElementById('settings-backup-progress');
    if(button?.disabled)return;if(button){button.disabled=true;button.textContent='Preparando respaldo…';}
    const errors=[],collections={},subcollections=[];
    const read=async(name,parent)=>{try{const ref=parent?db.collection(parent[0]).doc(parent[1]).collection(name):db.collection(name);const snap=await ref.get();return snap.docs.map(doc=>{const data={...doc.data()};['password','passwordHash','pass','token','accessToken','refreshToken'].forEach(k=>delete data[k]);return{id:doc.id,data};});}catch(e){errors.push({path:parent?parent.join('/')+'/'+name:name,message:e?.message||String(e)});return null;}};
    try{
      for(const name of ['users','ordenes','presencia','gps_locations','notificaciones','webrtc_calls','chats_internos','control_documentos','prestamos']){if(progress)progress.textContent='Preparando la copia de seguridad…';const docs=await read(name);if(docs)collections[name]=docs;}
      for(const [parentCollection,collection] of [['chats_internos','mensajes'],['webrtc_calls','callerCandidates'],['webrtc_calls','calleeCandidates']])for(const parent of collections[parentCollection]||[]){const documents=await read(collection,[parentCollection,parent.id]);if(documents)subcollections.push({parentCollection,parentId:parent.id,collection,documents});}
      const backup={product:'ServiPortones',format:'serviportones-firestore-backup',formatVersion:1,appVersion:SETTINGS_APP_VERSION,generatedAt:new Date().toISOString(),collections,subcollections,readErrors:errors,limitations:['No incluye contraseñas ni archivos adjuntos almacenados por separado.','Incluye la información disponible para esta cuenta según sus permisos.']};
      const blob=new Blob([JSON.stringify(backup,(k,v)=>{if(v&&typeof v.toDate==='function')return{$type:'timestamp',value:v.toDate().toISOString()};if(v?.type==='firestore/timestamp/1.0')return{$type:'timestamp',value:new Date(v.seconds*1000+Math.floor(v.nanoseconds/1e6)).toISOString()};if(v?.type==='firestore/geopoint/1.0')return{$type:'geopoint',latitude:v.latitude,longitude:v.longitude};if(v&&typeof v.latitude==='number'&&typeof v.longitude==='number')return{$type:'geopoint',latitude:v.latitude,longitude:v.longitude};if(v?.type==='firestore/reference/1.0'&&v.path)return{$type:'reference',path:v.path};if(v&&v.path&&v.firestore)return{$type:'reference',path:v.path};return v;},2)],{type:'application/json'});
      const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='serviportones-respaldo-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
      if(progress)progress.textContent=errors.length?'Copia descargada con '+errors.length+' aviso(s) de acceso.':'Copia lista · '+Object.values(collections).reduce((n,a)=>n+a.length,0)+' registros.';
      this.showToast(errors.length?'Copia de seguridad descargada con algunos avisos.':'Copia de seguridad descargada correctamente.',errors.length?'info':'success');
    }catch(e){console.error('[BACKUP] Error creando respaldo',e);if(progress)progress.textContent='No se pudo completar la copia. Inténtalo nuevamente.';this.showToast('No se pudo generar la copia de seguridad.','error');}
    finally{if(button){button.disabled=false;button.textContent='Descargar copia de seguridad';}}
  };
  PortonProApp.prototype.restoreFirestoreBackupFromFile = async function(file){
    if(!file)return;if(this.currentUser?.role!=='admin'||!window.db||!navigator.onLine)return this.showToast('Se requieren permisos de administrador y conexión.','error');
    let backup;try{backup=JSON.parse(await file.text());if(backup?.format!=='serviportones-firestore-backup'||backup.formatVersion!==1)throw new Error('Archivo de respaldo incompatible.');}catch(e){return this.showToast('El archivo no es una copia de seguridad válida.','error');}
    const allowedCollections=['users','ordenes','presencia','gps_locations','notificaciones','webrtc_calls','chats_internos','control_documentos','prestamos'];if(Object.keys(backup.collections||{}).some(name=>!allowedCollections.includes(name)))return this.showToast('El archivo contiene información que no se puede restaurar.','error');
    const docs=Object.values(backup.collections||{}).flat(),count=docs.length+(backup.subcollections||[]).reduce((n,g)=>n+(g.documents||[]).length,0);if(!(await this.showSystemConfirm('Se combinarán '+count+' documentos por ID; no se eliminarán datos. ¿Continuar?',{title:'Restaurar copia de seguridad',confirmText:'Continuar',icon:'warning'})))return;
    const decode=v=>{if(Array.isArray(v))return v.map(decode);if(!v||typeof v!=='object')return v;if(v.$type==='timestamp')return firebase.firestore.Timestamp.fromDate(new Date(v.value));if(v.$type==='geopoint')return new firebase.firestore.GeoPoint(v.latitude,v.longitude);if(v.$type==='reference')return db.doc(v.path);return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,decode(x)]));};
    const writes=[];for(const [name,items] of Object.entries(backup.collections||{}))for(const item of items||[]){const data=decode(item.data||{});if(name==='users'){['password','passwordHash','pass','token','accessToken','refreshToken'].forEach(k=>delete data[k]);const current=await db.collection(name).doc(item.id).get();if(current.exists&&current.data()?.password)data.password=current.data().password;}writes.push({ref:db.collection(name).doc(item.id),data});}
    for(const group of backup.subcollections||[]){if(![['chats_internos','mensajes'],['webrtc_calls','callerCandidates'],['webrtc_calls','calleeCandidates']].some(([parent,child])=>group.parentCollection===parent&&group.collection===child))continue;for(const item of group.documents||[])writes.push({ref:db.collection(group.parentCollection).doc(group.parentId).collection(group.collection).doc(item.id),data:decode(item.data||{})});}
    try{for(let i=0;i<writes.length;i+=400){const batch=db.batch();writes.slice(i,i+400).forEach(w=>batch.set(w.ref,w.data,{merge:true}));await batch.commit();}this.showToast('Restauración combinada: '+writes.length+' documentos.','success');}catch(e){console.error('[BACKUP] Error restaurando',e);this.showToast('Restauración detenida por permisos o conexión.','error');}
  };
  PortonProApp.prototype.showSettingsCategory = function (category) {
    if (category === 'employees') {
      window.__spemEnsureEmployeesWithoutAccessPanel?.(document.getElementById('settings-category-employees'));
    }
    const isAdmin = this.currentUser?.role === 'admin';
    if (['chat','application'].includes(category)) category = 'account';
    const button = document.querySelector('[data-settings-category="' + category + '"]');
    if (!button || (button.dataset.adminOnly === 'true' && !isAdmin)) category = 'account';
    this.settingsActiveCategory = category;
    document.querySelectorAll('#settings-workspace [data-settings-category]').forEach(item => {
      const active = item.dataset.settingsCategory === category;
      item.classList.toggle('is-active', active);
      if (active) item.setAttribute('aria-current','page'); else item.removeAttribute('aria-current');
    });
    document.querySelectorAll('#settings-category-content .settings-category-panel').forEach(panel => panel.classList.toggle('hidden', panel.id !== 'settings-category-' + category));
    this.refreshSettingsOverview();
    if (window.lucide) lucide.createIcons();
  };

  const originalOpen = PortonProApp.prototype.openSettingsModal;
  const originalClose = PortonProApp.prototype.closeSettingsModal;
  PortonProApp.prototype.openSettingsModal = function () {
    this.ensureSettingsWorkspace();
    if (!this.settingsScrollLockState) {
      this.settingsScrollLockState = { bodyOverflow: document.body.style.overflow, rootOverflow: document.documentElement.style.overflow };
      document.body.classList.add('settings-modal-open');
      document.documentElement.classList.add('settings-modal-open');
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    }
    originalOpen.call(this);
    window.__spemReopenSettingsModal?.();
    const isAdmin = this.currentUser?.role === 'admin';
    document.getElementById('settings-admin-quick')?.classList.toggle('hidden', !isAdmin);
    document.querySelectorAll('#settings-workspace [data-admin-only="true"]').forEach(button => button.classList.toggle('hidden', !isAdmin));
    const name = this.getCurrentDisplayName?.() || this.currentUser?.fullName || this.currentUser?.username || 'Usuario';
    document.getElementById('settings-account-name').textContent = name;
    document.getElementById('settings-account-username').textContent = '@' + (this.currentUser?.username || 'cuenta');
    document.getElementById('settings-account-role').textContent = isAdmin ? 'Administrador' : 'Trabajador';
    this.showSettingsCategory(this.settingsActiveCategory || 'account');
  };

  PortonProApp.prototype.closeSettingsModal = function () {
    // Un cierre explícito debe invalidar cualquier restauración de contexto
    // que todavía esté esperando a terminar la carga inicial de la vista.
    window.__spemCancelPendingSettingsRestore?.();
    originalClose.call(this);
    if (!this.settingsScrollLockState) return;
    document.body.style.overflow = this.settingsScrollLockState.bodyOverflow;
    document.documentElement.style.overflow = this.settingsScrollLockState.rootOverflow;
    document.body.classList.remove('settings-modal-open');
    document.documentElement.classList.remove('settings-modal-open');
    this.settingsScrollLockState = null;
  };

  if (!document.documentElement.dataset.settingsCloseRouter07) {
    document.documentElement.dataset.settingsCloseRouter07 = 'true';
    document.addEventListener('click', event => {
      const closeButton = event.target instanceof Element ? event.target.closest('#btn-close-settings') : null;
      if (!closeButton) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const app = window.app;
      try {
        if (typeof app?.closeSettingsModal === 'function') app.closeSettingsModal();
      } finally {
        const modal = document.getElementById('modal-settings');
        modal?.classList.add('hidden');
        if (app?.settingsScrollLockState) {
          document.body.style.overflow = app.settingsScrollLockState.bodyOverflow || '';
          document.documentElement.style.overflow = app.settingsScrollLockState.rootOverflow || '';
          app.settingsScrollLockState = null;
        }
        document.body.classList.remove('settings-modal-open');
        document.documentElement.classList.remove('settings-modal-open');
      }
    }, true);
  }

  if (!document.documentElement.dataset.settingsMainNavigationCloseRouter07) {
    document.documentElement.dataset.settingsMainNavigationCloseRouter07 = 'true';
    document.addEventListener('click', event => {
      const destination = event.target instanceof Element
        ? event.target.closest(
          '#orders-view-navigation [data-order-view], #orders-view-navigation #btn-archived-quotes, ' +
          '#admin-finance-entry #btn-nav-credits, #admin-finance-entry #btn-nav-advances'
        )
        : null;
      const modal = document.getElementById('modal-settings');
      if (!destination || !modal || modal.classList.contains('hidden')) return;
      // Navigation away closes only the main Settings window. Secondary forms
      // and internal section changes do not match these primary-module controls.
      window.app?.closeSettingsModal?.();
    }, true);
  }

  if (!document.documentElement.dataset.seasonalThemeClickRouter07) {
    document.documentElement.dataset.seasonalThemeClickRouter07 = 'true';
    document.addEventListener('click', event => {
      const button = event.target instanceof Element ? event.target.closest('#btn-toggle-seasonal-themes') : null;
      if (!button || typeof window.app?.toggleThemePicker !== 'function') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      window.app.toggleThemePicker();
    }, true);
  }
})();
