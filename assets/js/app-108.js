(() => {
  'use strict';

  const advances = [];
  const advancesCollection='prestamos';
  const weekdays=[['Lunes','07 dic'],['Martes','08 dic'],['Miércoles','09 dic'],['Jueves','10 dic'],['Viernes','11 dic'],['Sábado','12 dic']];
  const pesos=value=>'$ '+new Intl.NumberFormat('es-CO',{maximumFractionDigits:0}).format(value);
  const esc=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const employeeAvatar=name=>({Alexis:'A',JP:'J',Luis:'L'})[name]||String(name||'?').slice(0,1).toUpperCase();

  function renderAgenda(){
    return weekdays.map(([name,date],day)=>{
      const records=advances.filter(item=>item.day===day&&item.status==='Pendiente');
      return `<section class="adv-day"><header><div><b>${name}</b><span>${date}</span></div><small>${records.length} ${records.length===1?'anticipo':'anticipos'}</small></header>${records.length?records.map(item=>`<article class="adv-entry"><div class="adv-entry-top"><span class="adv-avatar">${esc(employeeAvatar(item.worker))}</span><b>${esc(item.worker)}</b><span class="adv-entry-status">${esc(item.status)}</span></div><button type="button" class="adv-delete-button" data-delete-advance="${esc(item.id)}" title="Eliminar anticipo" aria-label="Eliminar anticipo de ${esc(item.worker)} por ${pesos(item.amount)}"><i data-lucide="trash-2" aria-hidden="true"></i></button><strong>${pesos(item.amount)}</strong><p>${esc(item.note)}</p></article>`).join(''):'<div class="adv-day-empty"><span>—</span><small>Sin anticipos</small></div>'}</section>`;
    }).join('');
  }

  function pendingByWorker(){
    const grouped=new Map();
    advances.filter(item=>item.status==='Pendiente').forEach(item=>{
      const current=grouped.get(item.worker)||{worker:item.worker,amount:0,count:0};current.amount+=item.amount;current.count++;grouped.set(item.worker,current);
    });
    return [...grouped.values()].sort((a,b)=>a.worker.localeCompare(b.worker,'es'));
  }

  function renderPending(){
    const rows=pendingByWorker();
    return rows.length?rows.map(person=>`<article class="adv-pending-row"><span class="adv-avatar">${esc(employeeAvatar(person.worker))}</span><div class="adv-pending-person"><b>${esc(person.worker)}</b><small>${person.count} ${person.count===1?'anticipo pendiente':'anticipos pendientes'}</small></div><strong>${pesos(person.amount)}</strong><button type="button" class="adv-discount-button" data-discount-worker="${esc(person.worker)}">Descontar</button></article>`).join(''):'<div class="adv-pending-empty"><span class="adv-empty-check"><i data-lucide="check" aria-hidden="true"></i></span><b>Todo al día</b><small>No hay anticipos pendientes por descontar.</small></div>';
  }

  function renderHistory(){
    const items=advances.filter(item=>item.status==='Descontado').slice().reverse();
    return items.length?items.map(item=>`<article class="adv-history-row"><time>${item.date} · ${item.year}</time><div class="adv-history-person"><b>${esc(item.worker)}</b><span>${esc(item.note)}</span></div><strong>${pesos(item.amount)}</strong><em class="is-paid">Descontado</em></article>`).join(''):'<div class="adv-history-empty">Los anticipos descontados aparecerán aquí.</div>';
  }

  function refreshPreview(root){
    root.querySelector('.adv-agenda').innerHTML=renderAgenda();
    root.querySelector('.adv-pending-list').innerHTML=renderPending();
    root.querySelector('.adv-history-rows').innerHTML=renderHistory();
    const pendingCount=advances.filter(item=>item.status==='Pendiente').length;
    const badge=document.querySelector('#btn-nav-advances b');
    const navButton=document.getElementById('btn-nav-advances');
    if(badge){badge.textContent=String(pendingCount);badge.hidden=pendingCount===0;}
    navButton?.classList.toggle('has-pending',pendingCount>0);
    const total=root.querySelector('.adv-pending-total');
    if(total)total.textContent=pesos(advances.filter(item=>item.status==='Pendiente').reduce((sum,item)=>sum+item.amount,0));
    if(window.lucide)lucide.createIcons({root});
  }

  function showAdvanceError(message){window.app?.showToast?.(message,'error');}
  function listenForAdvances(root){
    const db=window.db;
    if(!db?.collection||window.app?.currentUser?.role!=='admin')return;
    db.collection(advancesCollection).onSnapshot(snapshot=>{
      const records=snapshot.docs.map(doc=>({id:doc.id,...doc.data(),note:String(doc.data()?.note||'')}));
      advances.splice(0,advances.length,...records);
      refreshPreview(root);
    },error=>{
      console.error('[PRÉSTAMOS] No se pudieron cargar los registros de Firebase.',error);
      showAdvanceError('No se pudieron cargar los préstamos desde Firebase. Revisa la conexión y los permisos.');
    });
  }

  function install(){
    const financeEntry=document.getElementById('admin-finance-entry'),settings=document.getElementById('btn-nav-settings');
    if(!financeEntry||!settings||document.getElementById('btn-nav-advances'))return false;
    const button=document.createElement('button');
    button.id='btn-nav-advances';button.type='button';button.className='advances-nav-button';button.setAttribute('aria-label','Préstamos');button.title='Préstamos';button.innerHTML='<i data-lucide="hand-coins" aria-hidden="true"></i><span>Préstamos</span><b hidden>0</b>';
    financeEntry.prepend(button);
    const root=document.createElement('div');root.id='advances-preview-root';root.className='advances-preview-root';root.hidden=true;
    root.innerHTML=`<div class="adv-backdrop" data-adv-close></div><section class="adv-window" role="dialog" aria-modal="true" aria-labelledby="adv-title">
      <header class="adv-header"><div class="adv-brand"><span class="adv-brand-icon"><i data-lucide="hand-coins" aria-hidden="true"></i></span><div><span class="adv-kicker">CONTROL FINANCIERO · PERSONAL</span><h1 id="adv-title">Préstamos</h1><p>Préstamos entregados y descuentos del equipo</p></div></div><button class="adv-close" type="button" data-adv-close aria-label="Cerrar Préstamos">×</button></header>
      <div class="adv-content"><div class="adv-toolbar"><div><span class="adv-section-kicker">SEMANA LABORAL</span><h2>7 – 12 de diciembre, 2026</h2></div><div class="adv-toolbar-actions"><button type="button" class="adv-quiet-button" aria-label="Semana anterior">‹</button><button type="button" class="adv-quiet-button" aria-label="Semana siguiente">›</button><button type="button" class="adv-primary-button" data-adv-new><i data-lucide="plus" aria-hidden="true"></i> Nuevo préstamo</button></div></div>
      <div class="adv-week-note"><i data-lucide="info" aria-hidden="true"></i><span>Los anticipos pendientes permanecen aquí hasta confirmar su descuento.</span></div>
      <div class="adv-main-grid"><div class="adv-agenda">${renderAgenda()}</div><aside class="adv-pending-panel"><header><span class="adv-section-kicker">SEGUIMIENTO</span><h2>Pendientes por descontar</h2><p>El saldo se conserva hasta registrar el descuento.</p></header><div class="adv-pending-list">${renderPending()}</div><footer><span>Total pendiente</span><b class="adv-pending-total">${pesos(advances.filter(item=>item.status==='Pendiente').reduce((sum,item)=>sum+item.amount,0))}</b></footer></aside></div>
      <section class="adv-history"><header class="adv-subsection-heading"><div><span class="adv-section-kicker">BITÁCORA</span><h2>Historial de descuentos</h2></div><span class="adv-demo-label">FIREBASE</span></header><div class="adv-history-table"><div class="adv-history-rows">${renderHistory()}</div></div></section>
      <p class="adv-preview-footnote"><i data-lucide="cloud" aria-hidden="true"></i> Los préstamos y descuentos se guardan en Firebase y permanecen disponibles al volver a abrir la aplicación.</p></div></section>
      <div class="adv-child-modal" data-adv-form-modal hidden><div class="adv-child-backdrop" data-adv-form-close></div><section class="adv-child-card" role="dialog" aria-modal="true" aria-labelledby="adv-form-title"><header><span class="adv-child-icon"><i data-lucide="wallet" aria-hidden="true"></i></span><div><h2 id="adv-form-title">Nuevo préstamo</h2><p>Registra un préstamo para la semana seleccionada.</p></div><button type="button" data-adv-form-close aria-label="Cerrar formulario">×</button></header><form data-adv-form><label>Trabajador<input name="worker" type="text" maxlength="100" placeholder="Nombre del trabajador" autocomplete="off" required></label><label>Fecha<input name="date" type="date" value="2026-12-11" min="2026-12-07" max="2026-12-12" required></label><label>Valor prestado<input name="amount" type="number" min="1" step="1" placeholder="$ 0" required></label><label>Observación (opcional)<input name="note" maxlength="160" placeholder="Motivo o detalle"></label><footer><button type="button" class="adv-form-cancel" data-adv-form-close>Cancelar</button><button type="submit" class="adv-primary-button"><i data-lucide="check" aria-hidden="true"></i> Registrar préstamo</button></footer></form></section></div>
      <div class="adv-child-modal" data-adv-confirm-modal hidden><div class="adv-child-backdrop" data-adv-confirm-close></div><section class="adv-child-card adv-confirm-card" role="dialog" aria-modal="true" aria-labelledby="adv-confirm-title"><header><span class="adv-child-icon is-red"><i data-lucide="circle-alert" aria-hidden="true"></i></span><div><h2 id="adv-confirm-title">Confirmar descuento</h2><p>Verifica el anticipo antes de marcarlo.</p></div><button type="button" data-adv-confirm-close aria-label="Cerrar confirmación">×</button></header><p class="adv-confirm-copy">¿Desea registrar este descuento?</p><dl><div><dt>Empleado</dt><dd data-confirm-worker></dd></div><div><dt>Valor</dt><dd data-confirm-amount></dd></div></dl><footer><button type="button" class="adv-form-cancel" data-adv-confirm-close>Cancelar</button><button type="button" class="adv-confirm-button" data-confirm-discount>Confirmar</button></footer></section></div>
      <div class="adv-child-modal" data-adv-delete-modal hidden><div class="adv-child-backdrop" data-adv-delete-close></div><section class="adv-child-card adv-confirm-card" role="dialog" aria-modal="true" aria-labelledby="adv-delete-title"><header><span class="adv-child-icon is-red"><i data-lucide="trash-2" aria-hidden="true"></i></span><div><h2 id="adv-delete-title">Eliminar anticipo</h2><p>Este préstamo se eliminará de Firebase.</p></div><button type="button" data-adv-delete-close aria-label="Cerrar confirmación">×</button></header><p class="adv-confirm-copy">¿Desea eliminar este anticipo?</p><dl><div><dt>Empleado</dt><dd data-delete-worker></dd></div><div><dt>Valor</dt><dd data-delete-amount></dd></div></dl><footer><button type="button" class="adv-form-cancel" data-adv-delete-close>Cancelar</button><button type="button" class="adv-delete-confirm-button" data-confirm-delete>Eliminar</button></footer></section></div>`;
    document.body.appendChild(root);
    listenForAdvances(root);
    let selectedWorker='',selectedDeleteId='';
    const closeModal=selector=>{const modal=root.querySelector(selector);if(modal)modal.hidden=true;};
    document.addEventListener('pointerdown',event=>{
      if(button.contains(event.target))return;
      if(root.hidden||event.target.closest?.('#advances-preview-root .adv-window')||root.querySelector('.adv-child-modal:not([hidden])'))return;
      root.hidden=true;document.body.classList.remove('advances-preview-open');
    },true);
    button.addEventListener('click',()=>{if(!root.hidden){root.hidden=true;root.querySelectorAll('.adv-child-modal').forEach(modal=>modal.hidden=true);document.body.classList.remove('advances-preview-open');return;}root.hidden=false;document.body.classList.add('advances-preview-open');if(window.lucide)lucide.createIcons({root});});
    root.addEventListener('click',async event=>{
      if(event.target.closest('[data-adv-close]')){root.hidden=true;root.querySelectorAll('.adv-child-modal').forEach(modal=>modal.hidden=true);document.body.classList.remove('advances-preview-open');return;}
      if(event.target.closest('[data-adv-new]')){root.querySelector('[data-adv-form-modal]').hidden=false;if(window.lucide)lucide.createIcons({root:root.querySelector('[data-adv-form-modal]')});root.querySelector('[name="worker"]')?.focus({preventScroll:true});return;}
      if(event.target.closest('[data-adv-form-close]')){closeModal('[data-adv-form-modal]');return;}
      if(event.target.closest('[data-adv-confirm-close]')){closeModal('[data-adv-confirm-modal]');return;}
      const discount=event.target.closest('[data-discount-worker]');
      if(discount){selectedWorker=discount.dataset.discountWorker;const amount=pendingByWorker().find(item=>item.worker===selectedWorker)?.amount||0;root.querySelector('[data-confirm-worker]').textContent=selectedWorker;root.querySelector('[data-confirm-amount]').textContent=pesos(amount);root.querySelector('[data-adv-confirm-modal]').hidden=false;if(window.lucide)lucide.createIcons({root:root.querySelector('[data-adv-confirm-modal]')});}
      const removeAdvance=event.target.closest('[data-delete-advance]');
      if(removeAdvance){selectedDeleteId=removeAdvance.dataset.deleteAdvance;const item=advances.find(record=>record.id===selectedDeleteId&&record.status==='Pendiente');if(item){root.querySelector('[data-delete-worker]').textContent=item.worker;root.querySelector('[data-delete-amount]').textContent=pesos(item.amount);root.querySelector('[data-adv-delete-modal]').hidden=false;if(window.lucide)lucide.createIcons({root:root.querySelector('[data-adv-delete-modal]')});}return;}
      if(event.target.closest('[data-adv-delete-close]')){closeModal('[data-adv-delete-modal]');return;}
      if(event.target.closest('[data-confirm-delete]')){
        const item=advances.find(record=>record.id===selectedDeleteId&&record.status==='Pendiente');
        if(!item)return;
        const db=window.db;
        if(!db?.collection||window.app?.currentUser?.role!=='admin')return showAdvanceError('Se requiere conexión y acceso de administrador para eliminar el préstamo.');
        const confirmButton=root.querySelector('[data-confirm-delete]');confirmButton.disabled=true;
        try{await db.collection(advancesCollection).doc(item.id).delete();const index=advances.findIndex(record=>record.id===item.id);if(index>=0)advances.splice(index,1);selectedDeleteId='';closeModal('[data-adv-delete-modal]');refreshPreview(root);}
        catch(error){console.error('[PRÉSTAMOS] No se pudo eliminar el registro.',error);showAdvanceError('No se pudo eliminar en Firebase. El registro se conservó.');}
        finally{confirmButton.disabled=false;}
        return;
      }
      if(event.target.closest('[data-confirm-discount]')){
        const rows=advances.filter(item=>item.worker===selectedWorker&&item.status==='Pendiente');
        const db=window.db;
        if(!rows.length)return closeModal('[data-adv-confirm-modal]');
        if(!db?.collection||window.app?.currentUser?.role!=='admin')return showAdvanceError('Se requiere conexión y acceso de administrador para registrar el descuento.');
        const confirmButton=root.querySelector('[data-confirm-discount]');confirmButton.disabled=true;
        const discountedAt=new Intl.DateTimeFormat('es-CO',{day:'2-digit',month:'short',year:'numeric'}).format(new Date()).replace('.','');
        try{const batch=db.batch();rows.forEach(item=>batch.update(db.collection(advancesCollection).doc(item.id),{status:'Descontado',discountedAt,updatedAt:Date.now()}));await batch.commit();rows.forEach(item=>{item.status='Descontado';item.discountedAt=discountedAt;});closeModal('[data-adv-confirm-modal]');refreshPreview(root);}
        catch(error){console.error('[PRÉSTAMOS] No se pudo registrar el descuento.',error);showAdvanceError('No se pudo guardar el descuento en Firebase. Los préstamos siguen pendientes.');}
        finally{confirmButton.disabled=false;}
      }
    });
    root.querySelector('[data-adv-form]').addEventListener('submit',async event=>{
      event.preventDefault();const form=event.currentTarget,data=new FormData(form),iso=String(data.get('date')),date=new Date(`${iso}T12:00:00`),worker=String(data.get('worker')).trim(),amount=Number(data.get('amount')),note=String(data.get('note')||'').trim();if(!worker||!amount)return;
      const db=window.db;
      if(!db?.collection||window.app?.currentUser?.role!=='admin')return showAdvanceError('Se requiere conexión y acceso de administrador para guardar el préstamo.');
      const submitButton=form.querySelector('[type="submit"]');submitButton.disabled=true;
      const day=(date.getDay()+6)%7,dateLabel=new Intl.DateTimeFormat('es-CO',{day:'2-digit',month:'short'}).format(date).replace('.','');
      const collection=db.collection(advancesCollection);form.dataset.pendingAdvanceId=form.dataset.pendingAdvanceId||collection.doc().id;const ref=collection.doc(form.dataset.pendingAdvanceId),now=Date.now(),record={id:ref.id,day,date:dateLabel,dateISO:iso,year:String(date.getFullYear()),worker,amount,note,status:'Pendiente',createdAt:now,updatedAt:now};
      try{await ref.set(record);const existingIndex=advances.findIndex(item=>item.id===record.id);if(existingIndex>=0)advances[existingIndex]=record;else advances.push(record);delete form.dataset.pendingAdvanceId;closeModal('[data-adv-form-modal]');form.reset();form.elements.date.value='2026-12-11';refreshPreview(root);}
      catch(error){console.error('[PRÉSTAMOS] No se pudo guardar el préstamo.',error);showAdvanceError('No se pudo guardar en Firebase. El préstamo no se registró; inténtalo de nuevo.');}
      finally{submitButton.disabled=false;}
    });
    const dateField=root.querySelector('[data-adv-form] [name="date"]');
    dateField?.addEventListener('click',()=>{try{dateField.showPicker?.();}catch(_){/* El navegador puede abrir su selector nativo con el clic del campo. */}});
    document.addEventListener('keydown',event=>{if(event.key!=='Escape'||root.hidden)return;const confirm=root.querySelector('[data-adv-confirm-modal]'),form=root.querySelector('[data-adv-form-modal]'),remove=root.querySelector('[data-adv-delete-modal]');if(!remove.hidden)closeModal('[data-adv-delete-modal]');else if(!confirm.hidden)closeModal('[data-adv-confirm-modal]');else if(!form.hidden)closeModal('[data-adv-form-modal]');else{root.hidden=true;document.body.classList.remove('advances-preview-open');}});
    if(window.lucide)lucide.createIcons({root});return true;
  }

  if(!install()){const observer=new MutationObserver(()=>{if(install())observer.disconnect();});observer.observe(document.body,{childList:true,subtree:true});window.setTimeout(()=>observer.disconnect(),30000);}
})();
