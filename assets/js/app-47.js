(() => {
  'use strict';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clean = v => String(v || '').trim();
  const norm = v => clean(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
  const normalizeDirectoryClient = raw => ({
    ...raw,
    name: clean(raw?.name || raw?.client || raw?.clientName || raw?.razonSocial || raw?.nombre || raw?.condo),
    condo: clean(raw?.condo || raw?.conjunto || raw?.condominio), documentNumber: clean(raw?.documentNumber || raw?.document || raw?.nit || raw?.identificacion),
    address: clean(raw?.address || raw?.direccion), email: clean(raw?.email || raw?.correo), phone: clean(raw?.phone || raw?.telefono || raw?.celular),
    administrator: clean(raw?.administrator || raw?.contact || raw?.contacto)
  });
  const areDuplicateClientRecords = (a, b) => {
    const aDoc = a.documentNumber.replace(/\D/g, ''), bDoc = b.documentNumber.replace(/\D/g, '');
    if (aDoc && bDoc) return aDoc === bDoc;
    if (norm(a.name) !== norm(b.name)) return false;
    const aPlace = norm(a.address || a.condo), bPlace = norm(b.address || b.condo);
    if ((aPlace || bPlace) && (!aPlace || aPlace !== bPlace)) return false;
    // With no document or location, merge only indistinguishable copies;
    // keep same-name clients separate when any available contact data differs.
    return ['documentNumber', 'condo', 'address', 'phone', 'email', 'administrator'].every(key => !a[key] || !b[key] || norm(a[key]) === norm(b[key]));
  };
  const mergeDirectoryRecords = source => {
    const records = [];
    source.map(normalizeDirectoryClient).filter(client => client.name).forEach(client => {
      const match = records.find(item => areDuplicateClientRecords(item, client));
      if (!match) { records.push({ ...client, _sourceIds: client.id ? [String(client.id)] : [] }); return; }
      const sourceIds = [...new Set([...(match._sourceIds || []), ...(client.id ? [String(client.id)] : []), ...(client._sourceIds || [])])];
      Object.keys(client).forEach(key => {
        if ((!match[key] || key === 'name') && client[key]) match[key] = client[key];
      });
      match._sourceIds = sourceIds;
    });
    return records.sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  };
  const confirmedDirectoryCache = new WeakMap();
  const collectClientDirectoryRecords = (app, serverRecords = []) => {
    // Once Firestore has responded, its documents are the directory of record.
    // Merge duplicate representations for display without deleting Firestore docs.
    if (app?.clientDirectoryServerLoaded) {
      const source = Array.isArray(serverRecords) ? serverRecords : [];
      const cached = app && confirmedDirectoryCache.get(app);
      if (cached?.source === source && cached.version === app.clientDirectorySnapshotVersion) return cached.records;
      const records = mergeDirectoryRecords(source);
      if (app) confirmedDirectoryCache.set(app, { source, version: app.clientDirectorySnapshotVersion, records });
      return records;
    }
    const sources = [];
    try {
      const legacy = JSON.parse(localStorage.getItem('spem_clients_v1') || '[]');
      if (Array.isArray(legacy)) sources.push(...legacy);
    } catch {}
    if (Array.isArray(app?.clientDirectory)) sources.push(...app.clientDirectory);
    try { sources.push(...(app?.getRegisteredTaskClients?.() || [])); } catch {}
    (Array.isArray(app?.quotes) ? app.quotes : []).forEach(quote => sources.push({
      name: quote?.client || quote?.condo,
      condo: quote?.condo,
      address: quote?.address,
      documentNumber: quote?.documentNumber,
      phone: quote?.phone,
      email: quote?.email,
      administrator: quote?.administrator || quote?.contact
    }));
    if (Array.isArray(serverRecords)) sources.push(...serverRecords);

    const records = new Map();
    sources.forEach(raw => {
      const client = normalizeDirectoryClient(raw);
      if (!client.name) return;
      const document = client.documentNumber.replace(/\D/g, '');
      const key = document ? `document:${document}` : `identity:${app?.clientRecordId?.(client) || norm(client.name)}`;
      const previous = records.get(key) || {};
      const merged = { ...previous, ...client, id: client.id || previous.id || app?.clientRecordId?.(client) };
      Object.keys(client).forEach(field => { if (!client[field] && previous[field]) merged[field] = previous[field]; });
      records.set(key, merged);
    });
    return [...records.values()].sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  };
  const style = document.createElement('style');
  style.textContent = `
@media(max-width:639px){#chat-floating-button-container{position:fixed!important;right:12px!important;bottom:calc(env(safe-area-inset-bottom,0px) + 12px)!important;z-index:2147483001!important;opacity:1!important;visibility:visible!important;pointer-events:auto!important;transform:none!important}#chat-floating-button-container button{position:relative!important;z-index:2147483001!important;box-shadow:0 6px 22px #14273b55!important}#chat-window-modal:not(.hidden){z-index:2147483004!important;padding-bottom:0!important}body.mobile-keyboard-open #chat-floating-button-container{bottom:calc(var(--app-mobile-keyboard-height,0px) + env(safe-area-inset-bottom,0px) + 10px)!important}body.mobile-keyboard-open #chat-window-modal:not(.hidden){height:calc(var(--app-visual-viewport-height,100dvh) - 82px)!important;max-height:calc(var(--app-visual-viewport-height,100dvh) - 82px)!important;top:var(--app-visual-viewport-offset-top,0px)!important;bottom:auto!important}#chat-messages-container{overscroll-behavior:contain!important;scroll-behavior:auto!important}}
#clients-view-container:not(.hidden):has(#clients-directory){display:block!important;width:100%!important;grid-template-columns:minmax(0,1fr)!important}#clients-directory{display:block;box-sizing:border-box;width:100%;max-width:none;padding:clamp(12px,2vw,24px);border:1px solid #d9e4ee;border-radius:20px;background:linear-gradient(145deg,#fff,#f5f8fb);box-shadow:0 14px 38px #1b355014;color:#18283e}#clients-directory .clients-head{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:18px}#clients-directory .clients-head>div:first-child{flex:1 1 280px}#clients-directory .clients-header-actions{margin-left:auto;justify-content:flex-end;flex:0 0 auto}#clients-directory h3{margin:0;font-size:22px;font-weight:850}#clients-directory p{margin:4px 0 0;color:#6c7e93;font-size:13px}#clients-directory .clients-actions{display:flex;gap:8px;flex-wrap:wrap}#clients-directory button{border:1px solid #d4e0eb;border-radius:11px;background:#fff;color:#344c66;padding:9px 13px;font-size:12px;font-weight:750;cursor:pointer}#clients-directory button.primary{border-color:#6da92e;background:#6da92e;color:#fff}#clients-directory .clients-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}#clients-directory .clients-fields label{display:grid;gap:5px;color:#536b83;font-size:12px;font-weight:700}#clients-directory .clients-tools{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;margin:14px 0}#clients-directory input{min-width:0;width:100%;border:1px solid #d3dfeb;border-radius:11px;background:#fff;padding:11px 13px;color:#1d2d42}#clients-directory .clients-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:10px}#clients-directory .client-card{border:1px solid #dce6ef;border-radius:14px;background:#fff;padding:14px;box-shadow:0 5px 16px #22364c0a}#clients-directory .client-index{display:inline-flex;align-items:center;margin:0 0 8px;padding:3px 8px;border-radius:999px;background:#eef5e8;color:#568c25;font-size:10px;font-weight:800}#clients-directory .client-card b{display:block;font-size:14px;color:#162941}#clients-directory .client-card span{display:block;margin-top:4px;color:#61758b;font-size:12px;overflow-wrap:anywhere}#clients-directory .client-card button{margin-top:10px;padding:6px 10px}#clients-directory .clients-empty{padding:34px;text-align:center;color:#71849a;border:1px dashed #cbd9e6;border-radius:14px;background:#ffffffa8}#clients-directory .clients-count{font-size:12px;color:#6c7e93}@media(max-width:540px){#clients-directory .clients-fields{grid-template-columns:1fr}#clients-directory .clients-head{align-items:flex-start}#clients-directory .clients-header-actions{width:100%;justify-content:flex-end}#clients-directory h3{font-size:19px}}
body.theme-dark #clients-directory,body.theme-halloween #clients-directory{background:linear-gradient(145deg,#172235,#111b2b);border-color:#33465d;color:#e7eef7}body.theme-dark #clients-directory .client-card,body.theme-halloween #clients-directory .client-card{background:#1d2b40;border-color:#40536b}body.theme-dark #clients-directory .client-card b,body.theme-halloween #clients-directory .client-card b{color:#f0f5fb}body.theme-dark #clients-directory input,body.theme-halloween #clients-directory input{background:#111b2b;border-color:#40536b;color:#edf4fb}
`;
  style.textContent += `
#client-editor.client-editor-overlay{padding:clamp(12px,3vw,28px);background:rgba(15,31,49,.48);backdrop-filter:blur(5px)}
#client-editor .client-editor-dialog{width:min(780px,calc(100vw - 28px));max-height:min(88dvh,820px);padding:clamp(18px,3vw,30px);border:1px solid #d9e3ec;border-radius:20px;background:#f7f9fc;box-shadow:0 28px 80px rgba(11,29,48,.28)}
#client-editor .client-editor-title{padding-bottom:18px;border-bottom:1px solid #e0e8ef}
#client-editor .client-editor-title h3{font-size:22px;font-weight:800;letter-spacing:-.02em}
#client-editor .client-editor-form{margin-top:18px!important;padding:0!important;background:transparent!important;border:0!important}
#client-editor .client-editor-form .clients-fields{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:0!important;margin:0!important}
#client-editor .client-editor-section{min-width:0;padding:16px 0;border-bottom:1px solid #e2e9f0}
#client-editor .client-editor-section:last-child{border-bottom:0}
#client-editor .client-editor-section-heading{margin:0 0 12px;color:#243b54;font-size:13px;font-weight:800;letter-spacing:.01em}
#client-editor .client-editor-section-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 16px;align-items:start}
#client-editor .client-editor-section[data-section="contact"] .client-editor-section-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
#client-editor .client-editor-form .clients-fields label{display:flex!important;flex-direction:column!important;gap:6px!important;min-width:0;color:#425a73;font-size:12px;font-weight:700;line-height:1.35}
#client-editor .client-editor-form .clients-fields label>span{min-height:17px;color:#425a73;font-size:12px;font-weight:750}
#client-editor .client-editor-form .clients-fields input{width:100%!important;min-width:0!important;height:44px!important;min-height:44px!important;padding:0 12px!important;border:1px solid #cfdae5!important;border-radius:10px!important;background:#fff!important;color:#1b3047!important;font-size:14px!important;box-shadow:0 1px 2px rgba(20,40,60,.04)!important;transition:border-color .16s,box-shadow .16s}
#client-editor .client-editor-form .clients-fields input:focus{outline:0!important;border-color:#79a947!important;box-shadow:0 0 0 3px rgba(121,169,71,.16)!important}
#client-editor .client-editor-form .clients-actions{margin-top:6px!important;padding-top:18px!important;border-color:#e0e8ef!important}
#client-editor .client-editor-form .clients-actions button{min-height:42px;padding:0 16px!important;border:1px solid #cbd7e2!important;border-radius:10px!important;background:#fff!important;color:#344b63!important;font-size:13px!important;font-weight:750!important}
#client-editor .client-editor-form .clients-actions button.primary{border-color:#6da92e!important;background:#6da92e!important;color:white!important}
@media(max-width:700px){#client-editor .client-editor-dialog{width:min(560px,calc(100vw - 20px));max-height:calc(var(--app-visual-viewport-height,100dvh) - 24px);padding:18px}#client-editor .client-editor-section-grid,#client-editor .client-editor-section[data-section="contact"] .client-editor-section-grid{grid-template-columns:minmax(0,1fr);gap:11px}#client-editor .client-editor-title h3{font-size:19px}}
`;
  style.textContent += "#client-editor.client-editor-overlay{position:fixed;inset:0;z-index:2147481000;display:grid;place-items:center;padding:16px;background:rgba(22,38,56,.36);backdrop-filter:blur(3px)}#client-editor.client-editor-overlay.hidden{display:none!important}.client-editor-dialog{width:min(640px,calc(100vw - 28px));max-height:min(82dvh,720px);overflow:auto;border:1px solid #d7e2ec;border-radius:18px;background:#f8fafc;color:#1c3047;box-shadow:0 22px 65px rgba(14,29,45,.25);padding:16px}.client-editor-title{display:flex;align-items:center;justify-content:space-between;gap:12px}.client-editor-title h3{margin:0;font-size:18px}.client-editor-title button{width:34px;height:34px;padding:0!important;font-size:20px!important}.client-editor-form{margin-top:12px!important;background:#fff!important;box-shadow:none!important;padding:14px!important}.client-editor-form .clients-fields{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0}.client-editor-form .clients-fields label{font-size:11px}.client-editor-form input{padding:9px 10px!important;font-size:12px}.client-editor-form .clients-actions{justify-content:flex-end}.client-editor-form .clients-actions button{padding:8px 12px}body.theme-dark .client-editor-dialog,body.theme-halloween .client-editor-dialog{background:#f8fafc!important;color:#1c3047!important}body.theme-dark .client-editor-form,body.theme-halloween .client-editor-form{background:#fff!important}@media(max-width:700px){.client-editor-dialog{width:min(540px,calc(100vw - 24px));max-height:84dvh;padding:12px}.client-editor-form .clients-fields{grid-template-columns:1fr}}#clients-directory .clients-empty{overflow-wrap:anywhere}";
  style.textContent += `
@media(max-width:639px){#chat-window-modal:not(.hidden){position:fixed!important;left:0!important;right:0!important;top:0!important;bottom:calc(84px + env(safe-area-inset-bottom,0px))!important;width:100vw!important;height:auto!important;max-height:none!important;z-index:2147483004!important}#chat-floating-button-container{z-index:2147483001!important}#chat-floating-button-container>button{z-index:2147483001!important}#chat-window-modal form[onsubmit*="handleSendMessage"]{margin-bottom:0!important;padding-bottom:8px!important}body.mobile-keyboard-open #chat-window-modal:not(.hidden){top:var(--app-visual-viewport-offset-top,0px)!important;bottom:auto!important;height:calc(var(--app-visual-viewport-height,100dvh) - 82px)!important;max-height:calc(var(--app-visual-viewport-height,100dvh) - 82px)!important}}
#chat-floating-button-container:not(.hidden){display:flex!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important}
#dashboard-banner button[aria-label="Ver mapa GPS"]{box-sizing:border-box!important;flex:0 0 auto!important;width:clamp(68px,8vw,108px)!important;height:clamp(68px,8vw,108px)!important;max-width:108px!important;max-height:108px!important}
#dashboard-banner .gps-dashboard-shortcut{display:block!important;width:100%!important;height:100%!important;max-width:100%!important;max-height:100%!important;object-fit:contain!important}
@media(max-width:639px){#chat-floating-button-container:not(.hidden){display:flex!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important}
#dashboard-banner button[aria-label="Ver mapa GPS"]{width:68px!important;height:68px!important;min-width:68px!important;min-height:68px!important}}
`;  style.textContent += ".client-editor-form{display:block!important;box-sizing:border-box!important;width:100%!important;min-width:0!important}.client-editor-form .clients-fields{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;align-items:start;gap:12px!important;margin:12px 0!important}.client-editor-form .clients-fields label{display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:6px!important;min-width:0;line-height:1.3}.client-editor-form .clients-fields label>span{display:block!important;min-height:16px;color:#445a70;font-size:11px;font-weight:750}.client-editor-form .clients-fields input{display:block!important;box-sizing:border-box!important;width:100%!important;min-width:0!important;min-height:40px!important;margin:0!important}.client-editor-form .clients-fields label:nth-child(7){grid-column:1/-1}.client-editor-form .clients-actions{display:flex!important;align-items:center!important;justify-content:flex-end!important;gap:8px!important;margin-top:14px!important;padding-top:12px!important;border-top:1px solid #e4ebf2}@media(max-width:700px){.client-editor-form .clients-fields{grid-template-columns:minmax(0,1fr)!important;gap:10px!important}.client-editor-form .clients-fields label:nth-child(7){grid-column:auto}}";document.head.appendChild(style);
  const clientEditorCompactStyle = document.createElement('style');
  clientEditorCompactStyle.textContent = `
    #client-editor.client-editor-overlay{padding:10px;background:rgba(15,31,49,.34);backdrop-filter:blur(8px)}
    #client-editor .client-editor-dialog{display:flex;width:min(640px,calc(100vw - 32px));max-height:min(84dvh,680px);flex-direction:column;overflow:hidden;padding:0;border:1px solid rgba(255,255,255,.82);border-radius:22px;background:rgba(248,250,252,.94);box-shadow:0 22px 58px rgba(15,35,55,.2),0 2px 8px rgba(15,35,55,.08);backdrop-filter:blur(18px) saturate(1.08)}
    #client-editor .client-editor-title{display:flex;min-height:58px;align-items:center;justify-content:space-between;gap:12px;padding:10px 17px;background:linear-gradient(115deg,#17334a,#24455e);border-bottom:1px solid rgba(155,207,66,.82);color:#fff}
    #client-editor .client-editor-heading{display:flex;min-width:0;align-items:center;gap:10px}
    #client-editor .client-editor-title h3{margin:0;color:#fff;font-size:14px;font-weight:700;letter-spacing:0}
    #client-editor .client-editor-title>button{display:grid;width:34px;height:34px;flex:none;place-items:center;border:0;border-radius:9px;background:transparent;color:#cbd5e1;font-size:20px;line-height:1;cursor:pointer}
    #client-editor .client-editor-title>button:hover{background:rgba(255,255,255,.1);color:#fff}
    #client-editor .client-editor-form{display:flex;min-height:0;flex:1;flex-direction:column;overflow:auto;margin:0!important;padding:14px 17px 16px!important;background:rgba(247,249,252,.8)!important;border:0!important;box-shadow:none!important}
    #client-editor .client-editor-section{min-width:0;margin:0 0 9px;padding:10px 11px;border:1px solid #e3eaf0;border-radius:13px;background:rgba(255,255,255,.62)}
    #client-editor .client-editor-section:last-child{margin-bottom:0}
    #client-editor .client-editor-section-heading{margin:0 0 8px;color:#243b54;font-size:11px;font-weight:800;letter-spacing:.01em}
    #client-editor .client-editor-section-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;align-items:start}
    #client-editor .client-editor-section[data-section="contact"] .client-editor-section-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
    #client-editor .client-editor-section[data-section="contact"] .client-editor-section-grid label:nth-child(3){grid-column:1/-1}
    #client-editor .client-editor-form .clients-fields label{display:flex!important;min-width:0;flex-direction:column!important;gap:4px!important;color:#425a73;font-size:11px;font-weight:700;line-height:1.3}
    #client-editor .client-editor-form .clients-fields label>span{min-height:14px;color:#425a73;font-size:11px;font-weight:750}
    #client-editor .client-editor-form .clients-fields input{box-sizing:border-box;width:100%!important;min-width:0!important;height:40px!important;min-height:40px!important;padding:0 11px!important;border:1px solid #d6e0ea!important;border-radius:11px!important;background:#fff!important;color:#17283b!important;font-size:13px!important;box-shadow:0 1px 2px rgba(15,23,42,.035)!important;transition:border-color .16s,box-shadow .16s}
    #client-editor .client-editor-form .clients-fields input::placeholder{color:#93a1b3}
    #client-editor .client-editor-form .clients-fields input:focus{outline:none!important;border-color:#1691ad!important;box-shadow:0 0 0 3px rgba(22,145,173,.13)!important}
    #client-editor .client-editor-form .clients-actions{position:sticky;bottom:0;display:flex;align-items:center;justify-content:flex-end;gap:8px;margin:0!important;padding:10px 0 0!important;border-top:1px solid #e2e9f0;background:#f7f9fc}
    #client-editor .client-editor-form .clients-actions button{display:inline-flex;min-width:112px;min-height:38px;align-items:center;justify-content:center;gap:7px;padding:0 14px!important;border:1px solid #cbd5e1!important;border-radius:11px!important;background:#fff!important;color:#475569!important;font-size:12px!important;font-weight:700!important;cursor:pointer}
    #client-editor .client-editor-form .clients-actions button.primary{border-color:#102238!important;background:#102238!important;color:#fff!important;box-shadow:0 3px 8px rgba(15,35,55,.15)}
    #client-editor .client-editor-form .clients-actions button.primary:hover{background:#1d3a55!important}
    @media(max-width:700px){#client-editor.client-editor-overlay{padding:8px}#client-editor .client-editor-dialog{width:min(600px,calc(100vw - 20px));max-height:calc(var(--app-visual-viewport-height,100dvh) - 16px)}#client-editor .client-editor-form{padding:10px 14px 12px!important}#client-editor .client-editor-section-grid,#client-editor .client-editor-section[data-section="contact"] .client-editor-section-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 10px}}
    @media(max-width:600px){#client-editor .client-editor-section-grid,#client-editor .client-editor-section[data-section="contact"] .client-editor-section-grid{grid-template-columns:minmax(0,1fr)}#client-editor .client-editor-section[data-section="contact"] .client-editor-section-grid label:nth-child(3){grid-column:auto}#client-editor .client-editor-form .clients-actions button{min-width:0;flex:1}}
  `;
  document.head.appendChild(clientEditorCompactStyle);
  const clientEditorDarkStyle = document.createElement('style');
  clientEditorDarkStyle.textContent = `
    body.theme-dark #client-editor.client-editor-overlay{background:rgba(5,12,20,.56)!important;backdrop-filter:blur(8px)}
    body.theme-dark #client-editor .client-editor-dialog{border-color:rgba(118,143,158,.48)!important;background:rgba(24,35,45,.94)!important;color:#e5edf3!important;box-shadow:0 24px 64px rgba(0,0,0,.38)!important;backdrop-filter:blur(18px) saturate(1.08)}
    body.theme-dark #client-editor .client-editor-form{background:rgba(24,35,45,.8)!important;color:#e5edf3!important}
    body.theme-dark #client-editor .client-editor-section{border-color:#354653!important;background:rgba(35,50,62,.58)!important}
    body.theme-dark #client-editor .client-editor-section-heading,
    body.theme-dark #client-editor .client-editor-form .clients-fields label,
    body.theme-dark #client-editor .client-editor-form .clients-fields label>span{color:#d5e0e8!important}
    body.theme-dark #client-editor .client-editor-form .clients-fields input{border-color:#465a68!important;background:#202d38!important;color:#f1f5f8!important;box-shadow:none!important}
    body.theme-dark #client-editor .client-editor-form .clients-fields input::placeholder{color:#91a2af!important}
    body.theme-dark #client-editor .client-editor-form .clients-fields input:focus{border-color:#83b64b!important;box-shadow:0 0 0 3px rgba(131,182,75,.2)!important}
    body.theme-dark #client-editor .client-editor-form .clients-actions{border-color:#354653!important;background:#18232d!important}
    body.theme-dark #client-editor .client-editor-form .clients-actions button{border-color:#465a68!important;background:#23323e!important;color:#dce5eb!important}
    body.theme-dark #client-editor .client-editor-form .clients-actions button.primary{border-color:#5e9638!important;background:#5e9638!important;color:#fff!important}
  `;
  document.head.appendChild(clientEditorDarkStyle);
  const clientEditorV2Style = document.createElement('style');
  clientEditorV2Style.textContent = `
    #client-editor.client-editor-overlay{padding:clamp(12px,3vw,30px)!important;background:rgba(12,29,44,.28)!important;backdrop-filter:blur(10px) saturate(1.08)!important}
    #client-editor .client-editor-dialog{width:min(760px,calc(100vw - 36px))!important;max-height:min(86dvh,760px)!important;border:1px solid rgba(255,255,255,.76)!important;border-radius:26px!important;background:rgba(237,243,247,.82)!important;box-shadow:0 32px 92px rgba(12,29,44,.22),inset 0 1px rgba(255,255,255,.75)!important;backdrop-filter:blur(24px) saturate(1.12)!important}
    #client-editor .client-editor-title{min-height:76px!important;padding:14px 22px!important;background:linear-gradient(115deg,rgba(18,41,61,.96),rgba(39,74,94,.89))!important;border-bottom:1px solid rgba(170,208,128,.68)!important}
    #client-editor .client-editor-heading{gap:13px!important}
    #client-editor .client-editor-heading .app-modal-brand{box-sizing:border-box;width:48px!important;height:48px!important;padding:5px!important;border:1px solid rgba(255,255,255,.68)!important;border-radius:14px!important;background:rgba(255,255,255,.96)!important;box-shadow:0 5px 15px rgba(4,19,31,.16)!important;object-fit:contain!important}
    #client-editor .client-editor-title h3{display:flex!important;flex-direction:column!important;gap:4px!important;font-size:19px!important;font-weight:800!important;letter-spacing:-.035em!important}
    #client-editor .client-editor-title h3::before{content:'DIRECTORIO · CLIENTES';color:#b9d99a;font-size:9px;font-weight:800;letter-spacing:.15em}
    #client-editor .client-editor-form{padding:20px 22px 18px!important;background:linear-gradient(145deg,rgba(249,251,252,.86),rgba(232,239,243,.76))!important}
    #client-editor .client-editor-form .clients-fields{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;align-items:start!important;gap:14px 18px!important;margin:0!important}
    #client-editor .client-editor-form .clients-fields::before{content:'INFORMACIÓN DEL CLIENTE';grid-column:1/-1;margin:0 0 1px;color:#6e8d52;font-size:9px;font-weight:850;letter-spacing:.15em}
    #client-editor .client-editor-form .clients-fields>label{gap:7px!important;padding:0 0 2px!important;color:#3b5366!important;font-size:11px!important;font-weight:750!important}
    #client-editor .client-editor-form .clients-fields>label>span{min-height:14px!important;color:#3b5366!important;font-size:11px!important;font-weight:750!important;letter-spacing:.015em}
    #client-editor .client-editor-form .clients-fields>label:nth-child(7){grid-column:1/-1!important}
    #client-editor .client-editor-form .clients-fields input{height:46px!important;min-height:46px!important;padding:0 14px!important;border:1px solid rgba(182,199,211,.82)!important;border-radius:13px!important;background:rgba(255,255,255,.72)!important;color:#193248!important;font-size:13px!important;box-shadow:inset 0 1px 2px rgba(24,48,67,.035),0 2px 8px rgba(25,49,66,.035)!important}
    #client-editor .client-editor-form .clients-fields input:focus{border-color:#80ab55!important;box-shadow:0 0 0 4px rgba(128,171,85,.14)!important}
    #client-editor .client-editor-form .clients-actions{margin-top:18px!important;padding-top:14px!important;border-color:rgba(183,198,208,.65)!important;background:rgba(239,244,247,.56)!important}
    body.theme-dark #client-editor.client-editor-overlay{background:rgba(3,10,17,.46)!important}
    body.theme-dark #client-editor .client-editor-dialog{border-color:rgba(129,151,163,.42)!important;background:rgba(23,35,45,.84)!important;box-shadow:0 32px 92px rgba(0,0,0,.4),inset 0 1px rgba(255,255,255,.08)!important}
    body.theme-dark #client-editor .client-editor-title{background:linear-gradient(115deg,rgba(15,29,42,.96),rgba(29,51,65,.91))!important}
    body.theme-dark #client-editor .client-editor-form{background:linear-gradient(145deg,rgba(30,44,55,.86),rgba(23,35,45,.82))!important}
    body.theme-dark #client-editor .client-editor-form .clients-fields::before{color:#a9ce81!important}
    body.theme-dark #client-editor .client-editor-form .clients-fields>label,
    body.theme-dark #client-editor .client-editor-form .clients-fields>label>span{color:#d4e0e7!important}
    body.theme-dark #client-editor .client-editor-form .clients-fields input{border-color:rgba(104,128,142,.68)!important;background:rgba(31,46,57,.76)!important;color:#f0f5f7!important;box-shadow:inset 0 1px 2px rgba(0,0,0,.12)!important}
    body.theme-dark #client-editor .client-editor-form .clients-fields input::placeholder{color:#9aacb6!important}
    body.theme-dark #client-editor .client-editor-form .clients-fields input:focus{border-color:#8bb75b!important;box-shadow:0 0 0 4px rgba(139,183,91,.18)!important}
    body.theme-dark #client-editor .client-editor-form .clients-actions{border-color:rgba(104,128,142,.48)!important;background:rgba(30,44,55,.5)!important}
    @media(max-width:620px){#client-editor .client-editor-dialog{width:calc(100vw - 24px)!important;max-height:calc(var(--app-visual-viewport-height,100dvh) - 24px)!important;border-radius:21px!important}#client-editor .client-editor-title{min-height:66px!important;padding:11px 15px!important}#client-editor .client-editor-heading .app-modal-brand{width:42px!important;height:42px!important}#client-editor .client-editor-title h3{font-size:17px!important}#client-editor .client-editor-form{padding:15px!important}#client-editor .client-editor-form .clients-fields{grid-template-columns:minmax(0,1fr)!important;gap:11px!important}#client-editor .client-editor-form .clients-fields>label:nth-child(7){grid-column:auto!important}}
  `;
  document.head.appendChild(clientEditorV2Style);
  const clientActionsStyle = document.createElement('style');
  clientActionsStyle.textContent = '#clients-directory .client-card-actions{display:flex;align-items:center;gap:8px;margin-top:10px}#clients-directory .client-card-actions button{display:inline-flex;align-items:center;justify-content:center;gap:6px;margin:0;padding:7px 10px}#clients-directory .client-card-actions button svg{width:15px;height:15px}#clients-directory .client-card-actions button[data-client-delete]{border-color:#f1c8cc;background:#fff7f7;color:#b42332}#clients-directory .client-card-actions button[data-client-delete]:hover{border-color:#eaa3aa;background:#fff0f1}';
  document.head.appendChild(clientActionsStyle);
  const patch = {
    clientDirectory: [], clientDirectoryUnsubscribe: null, clientsDirectoryOpen: false, clientDirectoryLoading: false, clientDirectoryLoadError: '', clientDirectoryServerLoaded: false, clientDirectoryServerCount: 0, clientDirectorySnapshotVersion: 0,
    clientRecordId(c){ const identity=clean(c.documentNumber||c.document).replace(/\D/g,'');const s=identity?'document|'+identity:norm(c.name||c.client||c.clientName)+'|'+norm(c.address||c.condo);let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return 'client_'+(h>>>0).toString(36); },
    async migrateLegacyClientsToFirestore(serverRecords=[]){
      if(!window.db?.collection||!navigator.onLine)return [];
      if(this.clientLegacyMigrationPromise)return this.clientLegacyMigrationPromise;
      this.clientLegacyMigrationPromise=(async()=>{
        const candidates=[];
        try{const saved=JSON.parse(localStorage.getItem('spem_clients_v1')||'[]');if(Array.isArray(saved))candidates.push(...saved)}catch{}
        (Array.isArray(this.tasks)?this.tasks:[]).forEach(task=>candidates.push({name:task?.client||task?.clientName,condo:task?.condo,documentNumber:task?.documentNumber||task?.document,address:task?.address,email:task?.email,phone:task?.phone,administrator:task?.administrator||task?.contact}));
        (Array.isArray(this.quotes)?this.quotes:[]).forEach(quote=>candidates.push({name:quote?.client||quote?.clientName||quote?.condo,condo:quote?.condo,documentNumber:quote?.documentNumber||quote?.document,address:quote?.address,email:quote?.email,phone:quote?.phone,administrator:quote?.administrator||quote?.contact}));
        if(Array.isArray(this.clientDirectory))candidates.push(...this.clientDirectory);
        const normalize=c=>({name:clean(c?.name||c?.client||c?.clientName||c?.razonSocial||c?.nombre||c?.condo),condo:clean(c?.condo||c?.conjunto||c?.condominio),documentNumber:clean(c?.documentNumber||c?.document||c?.nit||c?.identificacion),address:clean(c?.address||c?.direccion),email:clean(c?.email||c?.correo),phone:clean(c?.phone||c?.telefono||c?.celular),administrator:clean(c?.administrator||c?.contact||c?.contacto)});
        const same=(a,b)=>areDuplicateClientRecords(normalizeDirectoryClient(a),normalizeDirectoryClient(b));
        const sourceKeys=[...new Set(candidates.map(normalize).filter(c=>c.name).map(c=>this.clientRecordId(c)))].sort();
        let fingerprint=2166136261;for(const key of sourceKeys){for(let i=0;i<key.length;i++){fingerprint^=key.charCodeAt(i);fingerprint=Math.imul(fingerprint,16777619)}}
        const sourceFingerprint=(fingerprint>>>0).toString(36);
        if(localStorage.getItem('spem_clients_firestore_migration_v2')===sourceFingerprint)return [];
        const known=serverRecords.map(normalize), pending=[];
        for(const raw of candidates){const c=normalize(raw);if(!c.name||known.some(x=>same(x,c))||pending.some(x=>same(x,c)))continue;pending.push(c)}
        const persisted=[];
        for(let offset=0;offset<pending.length;offset+=400){const batch=window.db.batch();pending.slice(offset,offset+400).forEach(c=>{const id=this.clientRecordId(c);const record={...c,id,updatedAt:Date.now(),migratedAt:Date.now()};persisted.push(record);batch.set(window.db.collection('clientes').doc(id),record,{merge:true})});await batch.commit()}
        localStorage.setItem('spem_clients_firestore_migration_v2',sourceFingerprint);
        return persisted;
      })().finally(()=>{this.clientLegacyMigrationPromise=null});
      return this.clientLegacyMigrationPromise;
    },
    async saveClientRecord(record){
      const c={name:clean(record.name||record.client||record.clientName),condo:clean(record.condo),documentNumber:clean(record.documentNumber),address:clean(record.address),email:clean(record.email),phone:clean(record.phone),administrator:clean(record.administrator),updatedAt:Date.now()};
      if(!c.name)return false;
      if(!window.db?.collection||!navigator.onLine){this.clientDirectoryLoadError='No se pudo conectar con Firestore. El cliente no se guardó; vuelve a intentarlo cuando tengas conexión.';return false}
      try{
        if(!this.clientDirectoryServerLoaded&&this.clientLegacyMigrationPromise)await this.clientLegacyMigrationPromise;
        const docNumber=clean(c.documentNumber).replace(/\D/g,'');
        let currentRecords=Array.isArray(this.clientDirectoryServerRecords)?this.clientDirectoryServerRecords:[];
        if(!this.clientDirectoryServerLoaded){const snapshot=await window.db.collection('clientes').get({source:'server'});currentRecords=snapshot.docs.map(d=>({id:d.id,...d.data()}))}
        const requestedId=clean(record.id);
        const found=currentRecords.find(x=>requestedId&&String(x.id)===requestedId)
          ||currentRecords.find(x=>docNumber&&clean(x.documentNumber||x.document).replace(/\D/g,'')===docNumber)
          ||currentRecords.find(x=>areDuplicateClientRecords(normalizeDirectoryClient(x),normalizeDirectoryClient(c)));
        const id=found?.id||this.clientRecordId(c), merged={...(found||{}),...Object.fromEntries(Object.entries(c).filter(([,v])=>v!=='')),id};
        let relatedIds=Array.isArray(record._sourceIds)?record._sourceIds:[];
        if(typeof record.sourceIds==='string'){try{const parsed=JSON.parse(record.sourceIds);if(Array.isArray(parsed))relatedIds=parsed}catch{}}
        relatedIds=[...new Set([String(id),...relatedIds.map(String)])];
        const batch=window.db.batch();relatedIds.forEach(docId=>batch.set(window.db.collection('clientes').doc(docId),{...merged,id:docId},{merge:true}));await batch.commit();
        this.upsertClientDirectoryRecord(merged);return true
      }catch(e){console.warn('[CLIENTES] No se pudo guardar el contacto en Firestore.',e);return false}
    },
    upsertClientDirectoryRecord(client){this.clientDirectorySnapshotVersion++;const list=Array.isArray(this.clientDirectoryServerRecords)?[...this.clientDirectoryServerRecords]:(Array.isArray(this.clientDirectory)?[...this.clientDirectory]:[]);const index=list.findIndex(item=>String(item.id)===String(client.id)||areDuplicateClientRecords(normalizeDirectoryClient(item),normalizeDirectoryClient(client)));if(index<0)list.unshift(client);else list[index]={...list[index],...client};this.clientDirectoryServerRecords=list;this.clientDirectory=collectClientDirectoryRecords(this,list);this.refreshClientDirectoryUI();},
    refreshClientDirectoryUI(){this.addClientAutocomplete?.();this.renderSavedTaskClients?.();if(this.clientsDirectoryOpen)this.renderClientsDirectory?.();},
    applyClientDirectoryServerRecords(records,version=this.clientDirectorySnapshotVersion){
      if(version!==this.clientDirectorySnapshotVersion)return;
      this.clientDirectoryServerRecords=records;this.clientDirectoryServerLoaded=true;this.clientDirectory=collectClientDirectoryRecords(this,records);this.clientDirectoryServerCount=records.length;this.clientDirectorySourceProject=window.firebase?.apps?.[0]?.options?.projectId||'';this.clientDirectoryLoading=false;this.clientDirectoryLoadError='';this.refreshClientDirectoryUI();
    },
    async acceptClientDirectoryServerSnapshot(records){
      const version=++this.clientDirectorySnapshotVersion;
      const knownCount=Number(this.clientDirectoryServerCount)||0;
      if(records.length>=knownCount||!knownCount){
        try{const migrated=await this.migrateLegacyClientsToFirestore(records);if(version!==this.clientDirectorySnapshotVersion)return;this.applyClientDirectoryServerRecords([...records,...migrated],version)}
        catch(error){if(version!==this.clientDirectorySnapshotVersion)return;this.applyClientDirectoryServerRecords(records,version);this.clientDirectoryLoadError='Algunos clientes históricos aún no se pudieron sincronizar. Se volverá a intentar al actualizar el directorio.';console.warn('[CLIENTES] Migración histórica pendiente.',error);this.showToast?.(this.clientDirectoryLoadError,'info')}
        return;
      }
      // A listener snapshot that suddenly contains fewer documents can be a
      // partial/stale response. Confirm any shrink from Firestore before it is
      // allowed to replace the last complete server-confirmed directory.
      try{
        const confirmed=await window.db.collection('clientes').get({source:'server'});
        if(version!==this.clientDirectorySnapshotVersion)return;
        const verified=confirmed.docs.map(d=>({id:d.id,...d.data()}));
        // The explicit server read is authoritative: it distinguishes an
        // actual deletion from a short listener delivery. Use its full result.
        this.applyClientDirectoryServerRecords(verified,version);
      }catch(error){
        if(version!==this.clientDirectorySnapshotVersion)return;
        this.clientDirectoryLoading=false;this.clientDirectoryLoadError='No se pudo confirmar el directorio en el servidor; se conserva la última lista confirmada.';
        console.warn('[CLIENTES] Se conservó el último directorio confirmado tras una lectura vacía no verificable.',error);
        this.showToast?.(this.clientDirectoryLoadError,'info');
        if(this.clientsDirectoryOpen)this.renderClientsDirectory?.();
      }
    },
    startClientDirectorySync(){
      if(this.currentUser?.role!=='admin')return;
      if(!this.clientDirectory)this.clientDirectory=[];
      // The Firestore listener keeps the confirmed list current. Avoid merging and
      // sorting the full directory again every time the user returns to Clientes.
      if(this.clientDirectoryUnsubscribe&&this.clientDirectoryServerLoaded)return;
      this.clientDirectory=collectClientDirectoryRecords(this,this.clientDirectoryServerRecords||this.clientDirectory);
      if(!this.clientDirectoryUnsubscribe&&window.db?.collection){try{this.clientDirectoryUnsubscribe=window.db.collection('clientes').onSnapshot(s=>{const records=s.docs.map(d=>({id:d.id,...d.data()}));if(s.metadata?.fromCache){this.clientDirectoryLoadError='Esperando confirmación del servidor para actualizar los clientes.';if(this.clientsDirectoryOpen)this.renderClientsDirectory?.();return}this.acceptClientDirectoryServerSnapshot(records)},e=>{this.clientDirectoryLoading=false;this.clientDirectoryLoadError='No se pudo conectar con el directorio de clientes. Revisa la conexión e inténtalo nuevamente.';console.warn('[CLIENTES] Directorio no disponible.',e);this.showToast?.(this.clientDirectoryLoadError,'error');if(this.clientsDirectoryOpen)this.renderClientsDirectory?.()})}catch(e){this.clientDirectoryLoading=false;this.clientDirectoryLoadError='No se pudo conectar con el directorio de clientes. Revisa la conexión e inténtalo nuevamente.';console.warn(e)}}
      else if(!window.db?.collection){this.clientDirectoryLoading=false;this.clientDirectoryServerLoaded=false;this.clientDirectoryLoadError='Firestore no está disponible. El directorio no se cargó desde el servidor.';if(this.clientsDirectoryOpen)this.renderClientsDirectory?.()}
    },
    stopClientDirectorySync(){if(this.clientDirectoryUnsubscribe){this.clientDirectoryUnsubscribe();this.clientDirectoryUnsubscribe=null}this.clientsDirectoryOpen=false},
    findDirectoryClient(value){const k=norm(value);if(!k)return null;return (this.clientDirectory||[]).find(c=>norm(c.name)===k||norm(c.condo)===k)||null},
    applyDirectoryClient(c,root=document){if(!c)return;const set=(id,v)=>{const e=root.querySelector('#'+id);if(e&&v)e.value=v};set('task-client',c.name);set('task-phone',c.phone);set('task-address',c.address);set('task-administrator',c.administrator);const f=root.querySelector('#quote-form');if(f){[['client',c.name],['condo',c.condo],['address',c.address],['phone',c.phone],['email',c.email]].forEach(([k,v])=>{const e=f.elements.namedItem(k);if(e&&v)e.value=v})}},
    addClientAutocomplete(){
      const task=document.getElementById('task-client');if(task){let dl=document.getElementById('directory-client-options');if(!dl){dl=document.createElement('datalist');dl.id='directory-client-options';document.body.appendChild(dl)}dl.innerHTML=(this.clientDirectory||[]).flatMap(c=>[c.name,c.condo].filter(Boolean)).map(x=>'<option value="'+esc(x)+'">').join('');task.setAttribute('list','directory-client-options');if(!task.dataset.directoryBound){task.dataset.directoryBound='1';const apply=()=>{const c=this.findDirectoryClient(task.value);if(c)this.applyDirectoryClient(c)};task.addEventListener('change',apply);task.addEventListener('input',()=>{const c=this.findDirectoryClient(task.value);if(c)this.applyDirectoryClient(c)});}}

      const qf=document.getElementById('quote-form');if(qf){[['q-clients','name'],['q-condos','condo'],['q-addresses','address']].forEach(([id,key])=>{const dl=qf.querySelector('#'+id);if(dl)(this.clientDirectory||[]).forEach(c=>{const v=clean(c[key]);if(v&&!Array.from(dl.options).some(o=>norm(o.value)===norm(v))){const op=document.createElement('option');op.value=v;dl.appendChild(op)}})});}if(qf&&!qf.dataset.directoryBound){qf.dataset.directoryBound='1';const apply=()=>{const v=qf.elements.namedItem('client')?.value||qf.elements.namedItem('condo')?.value;const c=this.findDirectoryClient(v);if(c)this.applyDirectoryClient(c,document)};['client','condo'].forEach(k=>{const e=qf.elements.namedItem(k);e?.addEventListener('input',apply);e?.addEventListener('change',apply)})}
    },
    ensureClientsNav(){const nav=document.getElementById('orders-view-navigation');if(!nav||nav.querySelector('[data-order-view=clients]'))return;const b=document.createElement('button');b.type='button';b.dataset.orderView='clients';b.innerHTML='<i data-lucide="users-round"></i><span>Clientes</span>';b.onclick=()=>this.openClientsDirectory();nav.appendChild(b);if(window.lucide)lucide.createIcons()},
    ensureClientDirectoryActions(){const host=document.getElementById('clients-view-container');if(!host||host.dataset.clientActionsBound==='1')return;host.dataset.clientActionsBound='1';host.addEventListener('click',event=>{const edit=event.target.closest('[data-client-edit]');if(edit){event.preventDefault();this.showClientEditor(edit.dataset.clientEdit);return}const remove=event.target.closest('[data-client-delete]');if(remove){event.preventDefault();this.deleteClientRecord(remove.dataset.clientDelete)}})},
    async deleteClientRecord(id){
      if(this.currentUser?.role!=='admin')return this.showToast?.('Solo el administrador puede eliminar clientes.','error');
      const client=(this.clientDirectory||[]).find(item=>String(item.id)===String(id));
      if(!client)return this.showToast?.('No se encontró el cliente seleccionado.','error');
      if(!this.clientDirectoryServerLoaded)return this.showToast?.('Espera a que el directorio termine de sincronizarse antes de eliminar.','info');
      if(!window.db?.collection||!navigator.onLine)return this.showToast?.('No hay conexión con la base de datos. El cliente no se eliminó.','error');
      const sourceIds=[...new Set([String(id),...(client._sourceIds||[]).map(String)])];
      const duplicateNote=sourceIds.length>1?` Se encontraron ${sourceIds.length} registros repetidos y se eliminarán del directorio.`:'';
      const confirmed=await this.showSystemConfirm(`¿Deseas eliminar a ${client.name} del directorio de clientes?${duplicateNote} Las órdenes y cotizaciones existentes conservarán sus datos.`,{title:'Eliminar cliente',confirmText:'Eliminar cliente',icon:'trash'});
      if(!confirmed)return;
      try{
        const batch=window.db.batch();sourceIds.forEach(docId=>batch.delete(window.db.collection('clientes').doc(docId)));await batch.commit();
        this.clientDirectorySnapshotVersion++;
        this.clientDirectoryServerRecords=(this.clientDirectoryServerRecords||[]).filter(item=>!sourceIds.includes(String(item.id)));
        this.clientDirectoryServerCount=this.clientDirectoryServerRecords.length;
        this.clientDirectory=collectClientDirectoryRecords(this,this.clientDirectoryServerRecords);
        try{const legacy=JSON.parse(localStorage.getItem('spem_clients_v1')||'[]');if(Array.isArray(legacy)){const remaining=legacy.filter(item=>String(item.id||'')!==String(id)&&norm(item.name||item.client||item.clientName)!==norm(client.name));localStorage.setItem('spem_clients_v1',JSON.stringify(remaining))}}catch{}
        this.refreshClientDirectoryUI();
        this.showToast?.('Cliente eliminado del directorio.','success');
      }catch(error){console.warn('[CLIENTES] No se pudo eliminar el cliente.',error);this.showToast?.('No se pudo eliminar el cliente. Inténtalo nuevamente.','error')}
    },
    openClientsDirectory(){if(this.currentUser?.role!=='admin')return;this.quoteArchiveInlineOpen=false;this.technicalReportsArchiveOpen=false;this.showArchivedTasks=false;this.showDocumentControl=false;this.clientsDirectoryOpen=true;document.getElementById('tasks-container')?.classList.add('hidden');document.getElementById('quotes-view-container')?.classList.add('hidden');document.getElementById('reports-view-container')?.classList.add('hidden');document.getElementById('clients-view-container')?.classList.remove('hidden');this.ensureClientDirectoryActions();this.renderClientsDirectory();this.retryClientDirectoryMigration()},
    closeClientsDirectory(){this.clientsDirectoryOpen=false;document.getElementById('clients-view-container')?.classList.add('hidden');document.getElementById('tasks-container')?.classList.remove('hidden');this.renderTasks()},
    renderClientsDirectory(){
      if(!this.clientsDirectoryOpen)return;const host=document.getElementById('clients-view-container');if(!host)return;host.classList.remove('hidden');this.ensureClientDirectoryActions();this.clientDirectory=collectClientDirectoryRecords(this,this.clientDirectoryServerRecords||this.clientDirectory);if(this.clientDirectoryLoading&&!this.clientDirectoryServerLoaded&&!(this.clientDirectory||[]).length){host.innerHTML='<section class="clients-loading-state"><div class="clients-empty">Cargando directorio completo desde el servidor…</div></section>';document.getElementById('orders-view-title')&&(document.getElementById('orders-view-title').textContent='Clientes');this.ensureClientsNav();document.getElementById('section-admin-audit-log')?.classList.add('hidden');return}const searchEl=document.getElementById('clients-search'),searchValue=searchEl?.value||'',restoreSearch=!!searchEl&&document.activeElement===searchEl,searchCaret=restoreSearch?searchEl.selectionStart:null;const term=norm(searchValue);const records=Array.isArray(this.clientDirectory)?this.clientDirectory:[];const list=records.filter(c=>!term||[c.name,c.condo,c.documentNumber,c.address,c.email,c.phone].some(v=>norm(v).includes(term))).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'es'));const loadError=!this.clientDirectoryServerLoaded&&this.clientDirectoryLoadError&&!records.length;
      const emptyMessage=this.clientDirectoryServerLoaded&&records.length===0?'El servidor confirmó 0 clientes. Si acabas de importar el Excel, revisa el resultado de importación y vuelve a verificar.':'No hay clientes con esos datos. Agrega un contacto o importa el Excel.';
       host.innerHTML='<section id="clients-directory"><div class="clients-head"><div><h3>Directorio de clientes</h3><p>Contactos centralizados para órdenes y cotizaciones.</p></div><div class="clients-actions clients-header-actions"><button type="button" onclick="app.exportClientsDirectory()">Exportar CSV</button><button class="primary" type="button" onclick="app.showClientEditor()">＋ Agregar cliente</button></div></div><div class="clients-tools"><input id="clients-search" type="search" name="client-directory-search-query" role="searchbox" aria-autocomplete="none" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" inputmode="search" data-form-type="other" data-lpignore="true" data-1p-ignore="true" placeholder="Buscar por nombre, documento, condominio o contacto…" value="'+esc(searchValue)+'"><button type="button" onclick="app.pickClientsImport()">Importar Excel</button></div><div class="clients-count">'+(loadError?'No se pudo confirmar la carga del servidor':list.length+' de '+records.length+' clientes')+'</div><div class="clients-list">'+(loadError?'<div class="clients-empty">'+esc(this.clientDirectoryLoadError)+' Los datos solo se muestran después de confirmarlos en el servidor.</div>':list.length?list.map((c,index)=>'<article class="client-card" data-client-search="'+esc([c.name,c.condo,c.documentNumber,c.address,c.email,c.phone,c.administrator].filter(Boolean).join(' '))+'"><small class="client-index">Cliente '+(index+1)+'</small><b>'+esc(c.name)+'</b>'+(c.condo?'<span>Condominio: '+esc(c.condo)+'</span>':'')+(c.documentNumber?'<span>Documento: '+esc(c.documentNumber)+'</span>':'')+(c.address?'<span>Dirección: '+esc(c.address)+'</span>':'')+(c.phone?'<span>Teléfono: '+esc(c.phone)+'</span>':'')+(c.email?'<span>Correo: '+esc(c.email)+'</span>':'')+'<div class="client-card-actions"><button type="button" data-client-edit="'+esc(c.id)+'"><i data-lucide="pencil"></i><span>Editar</span></button><button type="button" data-client-delete="'+esc(c.id)+'" aria-label="Eliminar '+esc(c.name)+'"><i data-lucide="trash-2"></i><span>Eliminar</span></button></div></article>').join(''):'<div class="clients-empty">'+emptyMessage+'</div>')+'</div></section>';
      document.getElementById('orders-view-title')&&(document.getElementById('orders-view-title').textContent='Clientes');document.getElementById('filtered-count')&&(document.getElementById('filtered-count').textContent=String((this.clientDirectory||[]).length));this.ensureClientsNav();document.getElementById('section-admin-audit-log')?.classList.add('hidden');if(window.lucide)lucide.createIcons({root:host});if(restoreSearch){const next=document.getElementById('clients-search');next?.focus({preventScroll:true});if(searchCaret!==null)next?.setSelectionRange(searchCaret,searchCaret)}
    },
    filterClientDirectory(){const input=document.getElementById('clients-search'),term=norm(input?.value||'');let shown=0;document.querySelectorAll('#clients-directory .client-card[data-client-search]').forEach(card=>{const visible=!term||norm(card.dataset.clientSearch||'').includes(term);card.hidden=!visible;if(visible)shown++});const root=document.getElementById('clients-directory'),total=(this.clientDirectory||[]).length,count=root?.querySelector('.clients-count');if(count)count.textContent=shown+' de '+total+' clientes';if(root){root.dataset.clientSourceCount=String(total);root.dataset.clientRenderedCount=String(shown)}let empty=document.getElementById('clients-search-empty');const list=document.querySelector('#clients-directory .clients-list');if(list){if(term&&shown===0){if(!empty){empty=document.createElement('div');empty.id='clients-search-empty';empty.className='clients-empty';empty.textContent='No se encontraron clientes con esa búsqueda.';list.appendChild(empty)}empty.hidden=false}else if(empty)empty.hidden=true}},
    showClientEditor(id){const c=(this.clientDirectory||[]).find(x=>String(x.id)===String(id))||{};let box=document.getElementById('client-editor');if(!box){box=document.createElement('div');box.id='client-editor';document.body.appendChild(box)}document.body.appendChild(box);box.className='client-editor-overlay';const placeholders={name:'Nombre o razón social',condo:'Nombre del conjunto o proyecto',documentNumber:'NIT o documento',address:'Dirección principal',phone:'Número de contacto',email:'correo@empresa.com',administrator:'Nombre del contacto'};box.innerHTML='<section class="client-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="client-editor-heading"><div class="client-editor-title task-modal-header bg-brand-dark text-white px-4 sm:px-5 py-3 flex items-center justify-between border-b-2 border-brand-lime shrink-0"><div class="client-editor-heading flex items-center gap-2"><img src="assets/media/spem-logo.png" class="app-modal-brand" alt="" aria-hidden="true"><h3 id="client-editor-heading">'+(id?'Editar cliente':'Agregar Cliente')+'</h3></div><button type="button" class="text-slate-400 hover:text-white p-1" aria-label="Cerrar" onclick="app.closeClientEditor()"><i data-lucide="x" class="w-5 h-5"></i></button></div><form class="client-card client-editor-form" onsubmit="app.saveClientForm(event)"><div class="clients-fields">'+[['name','Razón social'],['condo','Condominio'],['documentNumber','Documento'],['address','Dirección'],['phone','Teléfono'],['email','Correo'],['administrator','Contacto / administrador']].map(([k,l])=>'<label><span>'+l+'</span><input name="'+k+'" placeholder="'+placeholders[k]+'" value="'+esc(c[k]||'')+'" '+(k==='name'?'required':'')+'></label>').join('')+'</div><input type="hidden" name="id" value="'+esc(id||'')+'"><input type="hidden" name="sourceIds" value="'+esc(JSON.stringify(c._sourceIds||[id].filter(Boolean)))+'"><div class="clients-actions"><button type="button" onclick="app.closeClientEditor()" class="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold text-xs">Cancelar</button><button class="primary px-5 py-2 bg-brand-dark hover:bg-black text-white rounded-xl font-bold flex items-center gap-2 shadow text-xs" type="submit"><i data-lucide="save" class="w-4 h-4 text-brand-lime"></i> Guardar Cliente</button></div></form></section>';box.onclick=e=>{if(e.target===box)this.closeClientEditor()};box.classList.remove('hidden');if(window.lucide)window.lucide.createIcons();box.querySelector('input[name=name]')?.focus({preventScroll:true})},
    closeClientEditor(){const box=document.getElementById('client-editor');if(box){box.classList.add('hidden');box.replaceChildren()}},
    async saveClientForm(e){e.preventDefault();const f=e.currentTarget,o=Object.fromEntries(new FormData(f));const ok=await this.saveClientRecord(o);if(ok){this.closeClientEditor();this.showToast('Cliente guardado en el directorio.','success');this.startClientDirectorySync();if(!window.db)this.renderClientsDirectory()}else this.showToast('No se pudo guardar el cliente. Inténtalo nuevamente.','error')},
    async retryClientDirectoryMigration(){if(!this.clientDirectoryServerLoaded||!navigator.onLine)return;try{const base=this.clientDirectoryServerRecords||[],migrated=await this.migrateLegacyClientsToFirestore(base);if(!migrated.length)return;this.clientDirectorySnapshotVersion++;this.applyClientDirectoryServerRecords([...base,...migrated],this.clientDirectorySnapshotVersion);this.showToast('Se sincronizaron '+migrated.length+' clientes históricos con la base de datos.','success')}catch(error){console.warn('[CLIENTES] No se completó la sincronización histórica.',error);this.showToast('Aún no se pudieron sincronizar los clientes históricos. Inténtalo de nuevo cuando haya conexión.','error')}},
    async pickClientsImport(){let i=document.getElementById('clients-import-file');if(!i){i=document.createElement('input');i.id='clients-import-file';i.type='file';i.accept='.xlsx,.xls,.csv';i.hidden=true;document.body.appendChild(i);i.addEventListener('change',()=>this.importClientsFile(i.files?.[0]))}i.value='';i.click()},
    async importClientsFile(file){
      if(!file)return;
      const button=[...document.querySelectorAll('#clients-directory button')].find(b=>b.getAttribute('onclick')==='app.pickClientsImport()');
      const oldLabel=button?.textContent;
      if(button){button.disabled=true;button.textContent='Importando…'}
      try{
        if(!window.XLSX){await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';s.onload=resolve;s.onerror=()=>reject(new Error('No se pudo cargar el lector Excel. Revisa tu conexión e inténtalo otra vez.'));document.head.appendChild(s)})}
        const data=await file.arrayBuffer(),book=XLSX.read(data,{type:'array'}),rows=book.SheetNames.flatMap(name=>XLSX.utils.sheet_to_json(book.Sheets[name],{defval:'',raw:false}));
        const key=x=>norm(x).replace(/[^a-z0-9]/g,'');
        const mapped=rows.map(r=>{const o={};Object.entries(r).forEach(([k,v])=>{const n=key(k);if(n.includes('condominio')||n.includes('conjunto')||n.includes('edificio')||n.includes('proyecto'))o.condo=clean(v);else if(n.includes('contacto')||n.includes('administrador'))o.administrator=clean(v);else if(n.includes('razonsocial')||n==='nombre'||n==='cliente'||n.includes('nombrecliente')||n.includes('empresa'))o.name=clean(v);else if(n.includes('documento')||n.includes('nit')||n==='cc'||n.includes('identificacion'))o.documentNumber=clean(v);else if(n.includes('direccion'))o.address=clean(v);else if(n.includes('correo')||n.includes('email'))o.email=clean(v);else if(n.includes('telefono')||n.includes('celular'))o.phone=clean(v)});return o}).filter(x=>x.name||x.condo);
        if(!mapped.length){this.showToast('El archivo no contiene una columna reconocible de nombre/razón social.','error');return}
        if(!(await this.showSystemConfirm('Se encontraron '+mapped.length+' filas con clientes. Los contactos que ya existan se omitirán y solo se agregarán los nuevos. ¿Continuar?',{title:'Importar clientes',confirmText:'Importar',icon:'warning'})))return;
        const docKey=c=>clean(c.documentNumber||c.document).replace(/\D/g,'');
        const nameKey=c=>norm(c.name),locationKey=c=>nameKey(c)+'|'+norm(c.address||c.condo);
        if(!window.db?.collection||!navigator.onLine)throw new Error('Firestore no está disponible. La importación no se guardó.');
        const snap=await window.db.collection('clientes').get({source:'server'}),existing=snap.docs.map(d=>({id:d.id,...d.data()}));
        const sameClient=(a,b)=>areDuplicateClientRecords(normalizeDirectoryClient(a),normalizeDirectoryClient(b));
        const fresh=[];
        for(const c of mapped){if(existing.some(item=>sameClient(item,c))||fresh.some(item=>sameClient(item,c)))continue;fresh.push(c)}
        if(!fresh.length){this.clientDirectorySnapshotVersion++;this.clientDirectoryServerRecords=existing;this.clientDirectoryServerLoaded=true;this.clientDirectory=collectClientDirectoryRecords(this,existing);this.clientDirectoryServerCount=existing.length;this.clientDirectoryLoading=false;this.clientDirectoryLoadError='';if(this.clientsDirectoryOpen)this.renderClientsDirectory();this.showToast('Firestore confirmó '+existing.length+' clientes; no había registros nuevos para agregar.','info');return}
        for(let offset=0;offset<fresh.length;offset+=400){const batch=window.db.batch();fresh.slice(offset,offset+400).forEach(c=>batch.set(window.db.collection('clientes').doc(this.clientRecordId(c)),{...c,updatedAt:Date.now(),importedAt:Date.now()},{merge:true}));await batch.commit()}
        const confirmedSnapshot=await window.db.collection('clientes').get({source:'server'});
        const confirmedRecords=confirmedSnapshot.docs.map(d=>({id:d.id,...d.data()}));
        const confirmedIds=new Set(confirmedRecords.map(client=>String(client.id)));
        const missing=fresh.filter(client=>!confirmedIds.has(this.clientRecordId(client)));
        if(missing.length)throw new Error('Firestore no confirmó '+missing.length+' registros importados.');
        this.clientDirectorySnapshotVersion++;this.clientDirectoryServerRecords=confirmedRecords;this.clientDirectoryServerLoaded=true;this.clientDirectory=collectClientDirectoryRecords(this,confirmedRecords);this.clientDirectoryServerCount=confirmedRecords.length;this.clientDirectoryLoading=false;this.clientDirectoryLoadError='';
        this.startClientDirectorySync();if(this.clientsDirectoryOpen)this.renderClientsDirectory();this.showToast('Firestore confirmó '+confirmedRecords.length+' clientes; se agregaron '+fresh.length+' nuevos y '+(mapped.length-fresh.length)+' repetidos se omitieron.','success')
      }catch(e){console.error('[CLIENTES] Importación fallida.',e);this.showToast('No se pudo importar el archivo. Revisa tu conexión y que el archivo tenga el formato esperado.','error')}
      finally{if(button){button.disabled=false;button.textContent=oldLabel||'Importar Excel'}}
    },    exportClientsDirectory(){const rows=this.clientDirectory||[];if(!rows.length)return this.showToast('No hay clientes para exportar.','info');const cols=['name','condo','documentNumber','address','email','phone','administrator'],csv=[cols.join(','),...rows.map(r=>cols.map(k=>'"'+String(r[k]||'').replace(/"/g,'""')+'"').join(','))].join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download='clientes-serviportones.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)},
    ensureChatLauncherVisible(){if(window.SPEM_CHAT_ENABLED===false||!this.currentUser||document.body.classList.contains('seasonal-login-visible'))return;const launcher=document.getElementById('chat-floating-button-container');if(launcher?.classList.contains('hidden'))launcher.classList.remove('hidden')},
    scrollChatToLatest(){const el=document.getElementById('chat-messages-container');if(el)el.scrollTop=el.scrollHeight},
    initMobileChatFix(){
      if(window.SPEM_CHAT_ENABLED===false)return;
      const calc=()=>{const vv=window.visualViewport;if(!vv)return;const kb=Math.max(0,window.innerHeight-vv.height-vv.offsetTop);document.documentElement.style.setProperty('--app-mobile-keyboard-height',kb+'px');document.documentElement.style.setProperty('--app-visual-viewport-height',vv.height+'px');document.documentElement.style.setProperty('--app-visual-viewport-offset-top',vv.offsetTop+'px');document.body.classList.toggle('mobile-keyboard-open',kb>120)};
      window.visualViewport?.addEventListener('resize',calc);window.visualViewport?.addEventListener('scroll',calc);window.addEventListener('resize',calc);calc();
      const input=document.getElementById('chat-input-text');if(input&&!input.dataset.latestBinding){input.dataset.latestBinding='1';input.addEventListener('focus',()=>setTimeout(()=>{this.scrollChatToLatest();calc()},180))}
      const launcher=document.getElementById('chat-launcher-button');if(launcher&&!launcher.dataset.mobileToggleFix){launcher.dataset.mobileToggleFix='1';launcher.addEventListener('click',e=>{if(window.innerWidth>=640)return;e.preventDefault();e.stopImmediatePropagation();const modal=document.getElementById('chat-window-modal');if(!modal)return;const wasOpen=!modal.classList.contains('hidden');this.toggleChatWindow();this.ensureChatLauncherVisible?.();if(wasOpen){document.activeElement?.blur?.()}else{requestAnimationFrame(()=>{const field=document.getElementById('chat-input-text');if(field)field.focus({preventScroll:true});this.scrollChatToLatest?.()})}},true)}
      const orig=this.selectChatConversation;if(!this.__mobileLatestWrapped&&orig){this.__mobileLatestWrapped=true;this.selectChatConversation=function(...args){const r=orig.apply(this,args);this.ensureChatLauncherVisible?.();if(window.innerWidth<640){document.getElementById('chat-window-modal')?.classList.remove('hidden');this.markMessagesAsRead?.();requestAnimationFrame(()=>{this.scrollChatToLatest();const f=document.getElementById('chat-input-text');if(f)f.focus({preventScroll:true});setTimeout(()=>this.scrollChatToLatest(),250);setTimeout(()=>this.scrollChatToLatest(),650)})}return r}}
      const render=this.renderChatMessages;if(render&&!this.__mobileLatestRenderWrapped){this.__mobileLatestRenderWrapped=true;this.renderChatMessages=function(...args){const el=document.getElementById('chat-messages-container'),near=!el||el.scrollHeight-el.scrollTop-el.clientHeight<160;const r=render.apply(this,args);if(window.innerWidth<640&&near)requestAnimationFrame(()=>this.scrollChatToLatest());return r}}
    }
  };
  const install=()=>{
    const AppClass=window.app?.constructor;if(!window.app||!AppClass?.prototype||window.app.__mobileClientModule47)return false;window.app.__mobileClientModule47=true;Object.assign(AppClass.prototype,patch);Object.assign(window.app,patch);
    const p=AppClass.prototype;
    const keepLauncherVisible=(method,flag)=>{const original=p[method];if(!original||p[flag])return;p[flag]=true;p[method]=function(...args){const result=original.apply(this,args);this.ensureChatLauncherVisible?.();requestAnimationFrame(()=>this.ensureChatLauncherVisible?.());return result}}
    keepLauncherVisible('toggleChatWindow','__persistentChatLauncherToggle');
    keepLauncherVisible('openDirectWorkerChat','__directChatLauncherVisible');
    keepLauncherVisible('showDashboardView','__dashboardChatLauncherVisible')
    const showClientEditor=p.showClientEditor;
    if(showClientEditor&&!showClientEditor.__structuredClientEditor47){const structured=function(...args){const result=showClientEditor.apply(this,args);const form=document.querySelector('#client-editor .client-editor-form'),fields=form?.querySelector('.clients-fields');if(!fields||fields.dataset.structured==='1')return result;fields.dataset.structured='1';form.classList.remove('client-card');const labels=Array.from(fields.querySelectorAll(':scope > label'));const groups=[{key:'identity',title:'Identificación',names:['name','documentNumber']},{key:'location',title:'Ubicación',names:['condo','address']},{key:'contact',title:'Contacto',names:['phone','email','administrator']}];fields.replaceChildren(...groups.map(group=>{const section=document.createElement('section');section.className='client-editor-section';section.dataset.section=group.key;const heading=document.createElement('h4');heading.className='client-editor-section-heading';heading.textContent=group.title;const grid=document.createElement('div');grid.className='client-editor-section-grid';labels.filter(label=>group.names.includes(label.querySelector('input')?.name)).forEach(label=>grid.appendChild(label));section.append(heading,grid);return section}));return result};structured.__structuredClientEditor47=true;p.showClientEditor=structured}
    const getTaskClients=p.getRegisteredTaskClients;
    if(getTaskClients&&!getTaskClients.__directoryClients47){const merged=function(...args){const clients=new Map();for(const client of getTaskClients.apply(this,args)||[]){const name=clean(client?.name);if(name)clients.set(norm(name),{...client,name})}for(const client of this.clientDirectory||[]){const name=clean(client?.name);if(name){const key=norm(name),existing=clients.get(key)||{};clients.set(key,{...existing,...client,name,phone:client.phone||existing.phone||'',address:client.address||existing.address||'',administrator:client.administrator||existing.administrator||''})}}return [...clients.values()].sort((a,b)=>a.name.localeCompare(b.name,'es',{sensitivity:'base'}))};merged.__directoryClients47=true;p.getRegisteredTaskClients=merged}
    const login=p.handleLogin;if(login)p.handleLogin=async function(...a){const r=await login.apply(this,a);if(!this.currentUser||document.getElementById('view-dashboard')?.classList.contains('hidden'))return r;for(const hook of ['startClientDirectorySync','initMobileChatFix','addClientAutocomplete']){try{this[hook]?.()}catch(error){console.warn('[LOGIN] Se omitió una inicialización secundaria:',hook,error)}}return r};
    const show=p.showDashboardView;if(show)p.showDashboardView=function(...a){const r=show.apply(this,a);this.startClientDirectorySync();this.initMobileChatFix();return r};
    const save=p.handleSaveTask;if(save)p.handleSaveTask=async function(...a){const c={name:document.getElementById('task-client')?.value,address:document.getElementById('task-address')?.value,phone:document.getElementById('task-phone')?.value,administrator:document.getElementById('task-administrator')?.value};const before=new Map((this.tasks||[]).map(t=>[String(t.id),JSON.stringify([t.client||t.clientName,t.address,t.phone,t.administrator])]));const r=await save.apply(this,a);if(r===false)return r;const changed=(this.tasks||[]).some(t=>{if(norm(t.client||t.clientName)!==norm(c.name)||norm(t.address)!==norm(c.address))return false;return !before.has(String(t.id))||before.get(String(t.id))!==JSON.stringify([t.client||t.clientName,t.address,t.phone,t.administrator])});if(c.name&&changed&&!(await this.saveClientRecord(c)))this.showToast?.('La orden se guardó, pero no se pudo guardar el cliente en el directorio. Verifica la conexión y vuelve a intentarlo.','error');return r};
    ['showArchivedOrdersView','showActiveOrdersView'].forEach(k=>{const fn=p[k];if(fn)p[k]=function(...a){this.clientsDirectoryOpen=false;return fn.apply(this,a)}});
    const openDocs=p.openDocumentControl;if(openDocs)p.openDocumentControl=function(...a){this.clientsDirectoryOpen=false;this.quoteArchiveInlineOpen=false;this.showArchivedTasks=false;return openDocs.apply(this,a)};
    const openQuotes=p.openQuotesArchive;if(openQuotes)p.openQuotesArchive=function(...a){this.clientsDirectoryOpen=false;this.showDocumentControl=false;this.showArchivedTasks=false;return openQuotes.apply(this,a)};
    const openClients=p.openClientsDirectory;if(openClients)p.openClientsDirectory=function(...a){this.showDocumentControl=false;this.quoteArchiveInlineOpen=false;this.showArchivedTasks=false;return openClients.apply(this,a)};
    // The quote module already persists its client through saveClientRecord.
    const qopen=p.openQuoteForm;if(qopen)p.openQuoteForm=function(...a){const r=qopen.apply(this,a);this.addClientAutocomplete();return r};

    window.app.startClientDirectorySync();window.app.initMobileChatFix();window.app.addClientAutocomplete();
    return true;
  };
  const ensureClientsAction = () => {
    const nav=document.getElementById('orders-view-navigation');
    if(!nav||nav.querySelector('[data-order-view="clients"]'))return;
    const b=document.createElement('button');b.type='button';b.dataset.orderView='clients';b.setAttribute('aria-label','Abrir directorio de clientes');b.innerHTML='<i data-lucide="users-round"></i><span>Clientes</span>';b.addEventListener('click',()=>{if(window.app?.openClientsDirectory){window.app.openClientsDirectory();return}if(install()&&window.app?.openClientsDirectory){window.app.openClientsDirectory();return}window.app?.showToast?.('No se pudo abrir el directorio de clientes.','error')});nav.appendChild(b);if(window.lucide)window.lucide.createIcons();
  };
  const containsClientsNavigation = node => node?.nodeType === Node.ELEMENT_NODE && (
    node.id === 'orders-view-navigation' || node.querySelector?.('#orders-view-navigation')
  );
  const clientsNavObserver = new MutationObserver(records => {
    const navigationChanged = records.some(record =>
      record.target?.id === 'orders-view-navigation' ||
      [...record.addedNodes, ...record.removedNodes].some(containsClientsNavigation)
    );
    if (navigationChanged) ensureClientsAction();
  });
  clientsNavObserver.observe(document.body,{childList:true,subtree:true});
  ensureClientsAction();
  const boot=()=>{if(install())return;const t=setInterval(()=>{if(install())clearInterval(t)},100);setTimeout(()=>clearInterval(t),60000)};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();

