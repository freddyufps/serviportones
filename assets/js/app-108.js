(() => {
  'use strict';

  const advances = [];
  const advancesCollection='prestamos';
  const weekStart=date=>{const value=new Date(date.getFullYear(),date.getMonth(),date.getDate());value.setDate(value.getDate()-((value.getDay()+6)%7));return value;};
  const dateISO=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  const weekEnd=start=>new Date(start.getFullYear(),start.getMonth(),start.getDate()+5);
  let selectedWeekStart=weekStart(new Date());
  const weekLabel=start=>{const end=weekEnd(start),monthA=new Intl.DateTimeFormat('es-CO',{month:'long'}).format(start),monthB=new Intl.DateTimeFormat('es-CO',{month:'long'}).format(end);return start.getMonth()===end.getMonth()?`${start.getDate()}–${end.getDate()} de ${monthA}, ${end.getFullYear()}`:`${start.getDate()} de ${monthA} – ${end.getDate()} de ${monthB}, ${end.getFullYear()}`;};
  const pesos=value=>'$ '+new Intl.NumberFormat('es-CO',{maximumFractionDigits:0}).format(value);
  const esc=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const employeeAvatar=name=>({Alexis:'A',JP:'J',Luis:'L'})[name]||String(name||'?').slice(0,1).toUpperCase();
  const loanAbonos=item=>Array.isArray(item?.abonos)?item.abonos:[];
  const loanPaid=item=>loanAbonos(item).reduce((sum,payment)=>sum+Math.max(0,Number(payment?.amount)||0),0);
  const loanBalance=item=>Math.max(0,Number.isFinite(Number(item?.balance))?Number(item.balance):(Number(item?.amount)||0)-loanPaid(item));
  function loanStartDate(item){
    const iso=String(item?.dateISO||'');if(/^\d{4}-\d{2}-\d{2}$/.test(iso))return new Date(`${iso}T12:00:00`);
    if(item?.createdAt&&typeof item.createdAt.toDate==='function')return item.createdAt.toDate();
    const created=Number(item?.createdAt);if(Number.isFinite(created)&&created>0)return new Date(created);
    return null;
  }
  function loanAgeWeeks(item){const start=loanStartDate(item);if(!start||Number.isNaN(start.getTime()))return 0;const today=new Date(),startDay=new Date(start.getFullYear(),start.getMonth(),start.getDate()),todayDay=new Date(today.getFullYear(),today.getMonth(),today.getDate());return Math.max(0,Math.floor((todayDay-startDay)/604800000));}
  const loanAgeLabel=weeks=>weeks>0?`${weeks} ${weeks===1?'semana':'semanas'} pendiente${weeks===1?'':'s'}`:'';

  function renderAgenda(){
    return Array.from({length:6},(_,day)=>{
      const date=new Date(selectedWeekStart.getFullYear(),selectedWeekStart.getMonth(),selectedWeekStart.getDate()+day),iso=dateISO(date),name=new Intl.DateTimeFormat('es-CO',{weekday:'long'}).format(date).replace(/^./,letter=>letter.toLocaleUpperCase('es-CO')),label=new Intl.DateTimeFormat('es-CO',{day:'2-digit',month:'short'}).format(date).replace('.','');
      const records=advances.filter(item=>String(item.dateISO||'')===iso&&item.status==='Pendiente'&&loanBalance(item)>0);
      return `<section class="adv-day"><header><div><b>${name}</b><span>${label}</span></div><small>${records.length} ${records.length===1?'préstamo':'préstamos'}</small></header>${records.length?records.map(item=>{const age=loanAgeWeeks(item),ageLabel=loanAgeLabel(age),paid=loanPaid(item);return `<article class="adv-entry"><div class="adv-entry-top"><span class="adv-avatar">${esc(employeeAvatar(item.worker))}</span><b>${esc(item.worker)}</b><span class="adv-entry-status">Pendiente</span></div><button type="button" class="adv-delete-button" data-delete-advance="${esc(item.id)}" title="Eliminar préstamo" aria-label="Eliminar préstamo de ${esc(item.worker)} por ${pesos(loanBalance(item))}"><i data-lucide="trash-2" aria-hidden="true"></i></button><strong>${pesos(loanBalance(item))}</strong><p>${paid?`Abonado: ${pesos(paid)}${item.note?' · '+esc(item.note):''}`:esc(item.note||'')}</p>${ageLabel?`<small class="adv-age-badge">${esc(ageLabel)}</small>`:''}</article>`}).join(''):'<div class="adv-day-empty"><span>—</span><small>Sin préstamos</small></div>'}</section>`;
    }).join('');
  }

  function updateWeekControls(root){
    const heading=root.querySelector('.adv-week-label'),dateField=root.querySelector('[data-adv-form] [name="date"]');
    if(heading)heading.textContent=weekLabel(selectedWeekStart);
    if(dateField){const end=weekEnd(selectedWeekStart),today=dateISO(new Date()),startISO=dateISO(selectedWeekStart),endISO=dateISO(end);dateField.min=startISO;dateField.max=endISO;if(!dateField.value||dateField.value<startISO||dateField.value>endISO)dateField.value=today>=startISO&&today<=endISO?today:startISO;}
  }

  function pendingByWorker(){
    const grouped=new Map();
    advances.filter(item=>item.status==='Pendiente'&&loanBalance(item)>0).forEach(item=>{
      const current=grouped.get(item.worker)||{worker:item.worker,amount:0,count:0,oldestWeeks:0};current.amount+=loanBalance(item);current.count++;current.oldestWeeks=Math.max(current.oldestWeeks,loanAgeWeeks(item));grouped.set(item.worker,current);
    });
    return [...grouped.values()].sort((a,b)=>a.worker.localeCompare(b.worker,'es'));
  }

  function renderPending(){
    const rows=pendingByWorker();
    return rows.length?rows.map(person=>`<article class="adv-pending-row"><span class="adv-avatar">${esc(employeeAvatar(person.worker))}</span><div class="adv-pending-person"><b>${esc(person.worker)}</b><small>${person.count} ${person.count===1?'préstamo pendiente':'préstamos pendientes'}${person.oldestWeeks?` · ${loanAgeLabel(person.oldestWeeks)}`:''}</small></div><strong>${pesos(person.amount)}</strong><div class="adv-pending-actions"><button type="button" class="adv-payment-button" data-advance-payment="${esc(person.worker)}">Abonos</button><button type="button" class="adv-discount-button" data-discount-worker="${esc(person.worker)}">Descontar</button></div></article>`).join(''):'<div class="adv-pending-empty"><span class="adv-empty-check"><i data-lucide="check" aria-hidden="true"></i></span><b>Todo al día</b><small>No hay préstamos pendientes por descontar.</small></div>';
  }

  function renderHistory(){
    const movements=[];
    advances.forEach(item=>{
      let remaining=Number(item.amount)||0;
      loanAbonos(item).forEach(payment=>{const amount=Math.max(0,Number(payment.amount)||0);remaining=Math.max(0,remaining-amount);const recordedRemaining=payment.remaining==null?remaining:Math.max(0,Number(payment.remaining)||0);movements.push({worker:item.worker,amount,remaining:recordedRemaining,date:payment.date||payment.dateISO||'',note:payment.note||'',createdAt:Number(payment.createdAt)||0,type:'Abono'});});
      if(item.status==='Descontado'&&Number(item.discountedAmount)>0)movements.push({worker:item.worker,amount:Number(item.discountedAmount),remaining:0,date:item.discountedAt||item.date||'',note:item.note||'',createdAt:Number(item.updatedAt)||Number(item.createdAt)||0,type:'Descuento'});
      else if(item.status==='Descontado'&&!loanAbonos(item).length)movements.push({worker:item.worker,amount:Number(item.amount)||0,remaining:0,date:item.discountedAt||item.date||'',note:item.note||'',createdAt:Number(item.updatedAt)||Number(item.createdAt)||0,type:'Descontado'});
    });
    movements.sort((a,b)=>b.createdAt-a.createdAt);
    return movements.length?movements.map(item=>`<article class="adv-history-row"><time>${esc(item.date)}</time><b class="adv-history-worker">${esc(item.worker)}</b><span class="adv-history-note">${esc(item.note||'—')}</span><span class="adv-history-amount">${pesos(item.amount)}</span><span class="adv-history-remaining${Number(item.remaining)<=0?' is-settled':''}">${pesos(item.remaining)}</span><em class="${item.type==='Abono'?'is-abono':'is-paid'}">${esc(item.type)}</em></article>`).join(''):'<div class="adv-history-empty">Los abonos y descuentos aparecerán aquí.</div>';
  }

  function refreshPreview(root){
    root.querySelector('.adv-agenda').innerHTML=renderAgenda();
    root.querySelector('.adv-pending-list').innerHTML=renderPending();
    root.querySelector('.adv-history-rows').innerHTML=renderHistory();
    const pendingCount=advances.filter(item=>item.status==='Pendiente'&&loanBalance(item)>0).length;
    const badge=document.querySelector('#btn-nav-advances b');
    const navButton=document.getElementById('btn-nav-advances');
    if(badge){badge.textContent=String(pendingCount);badge.hidden=pendingCount===0;}
    navButton?.classList.toggle('has-pending',pendingCount>0);
    const total=root.querySelector('.adv-pending-total');
    if(total)total.textContent=pesos(advances.filter(item=>item.status==='Pendiente').reduce((sum,item)=>sum+loanBalance(item),0));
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
       <div class="adv-content"><div class="adv-toolbar"><div><span class="adv-section-kicker">SEMANA LABORAL</span><h2 class="adv-week-label">${weekLabel(selectedWeekStart)}</h2></div><div class="adv-toolbar-actions"><button type="button" class="adv-quiet-button" data-week-shift="-1" aria-label="Semana anterior">‹</button><button type="button" class="adv-quiet-button" data-week-shift="1" aria-label="Semana siguiente">›</button><button type="button" class="adv-primary-button" data-adv-new><i data-lucide="plus" aria-hidden="true"></i> Nuevo préstamo</button></div></div>
      <div class="adv-week-note"><i data-lucide="info" aria-hidden="true"></i><span>Los saldos pendientes se conservan entre semanas; registra abonos para reducirlos.</span></div>
       <div class="adv-main-grid"><div class="adv-agenda">${renderAgenda()}</div><aside class="adv-pending-panel"><header><span class="adv-section-kicker">SEGUIMIENTO</span><h2>Pendientes por descontar</h2><p>Los abonos reducen el saldo y el remanente sigue pendiente para la próxima semana.</p></header><div class="adv-pending-list">${renderPending()}</div><footer><span>Total pendiente</span><b class="adv-pending-total">${pesos(advances.filter(item=>item.status==='Pendiente').reduce((sum,item)=>sum+loanBalance(item),0))}</b></footer></aside></div>
      <section class="adv-history"><header class="adv-subsection-heading"><div><span class="adv-section-kicker">BITÁCORA</span><h2>Historial de abonos y descuentos</h2></div><span class="adv-demo-label">FIREBASE</span></header><div class="adv-history-table"><div class="adv-history-head" aria-hidden="true"><span>FECHA</span><span>TRABAJADOR</span><span>OBSERVACIÓN</span><span>ABONO / DESCUENTO</span><span>RESTANTE</span><span>MOVIMIENTO</span></div><div class="adv-history-rows">${renderHistory()}</div></div></section>
      <p class="adv-preview-footnote"><i data-lucide="cloud" aria-hidden="true"></i> Los préstamos, abonos y descuentos se guardan en Firebase; los saldos pendientes se conservan entre semanas.</p></div></section>
      <div class="adv-child-modal" data-adv-form-modal hidden><div class="adv-child-backdrop" data-adv-form-close></div><section class="adv-child-card" role="dialog" aria-modal="true" aria-labelledby="adv-form-title"><header><span class="adv-child-icon"><i data-lucide="wallet" aria-hidden="true"></i></span><div><h2 id="adv-form-title">Nuevo préstamo</h2><p>Registra un préstamo para la semana seleccionada.</p></div><button type="button" data-adv-form-close aria-label="Cerrar formulario">×</button></header><form data-adv-form><label>Trabajador<input name="worker" type="text" maxlength="100" placeholder="Nombre del trabajador" autocomplete="off" required></label><label>Fecha<input name="date" type="date" value="2026-12-11" min="2026-12-07" max="2026-12-12" required></label><label>Valor prestado<input name="amount" type="number" min="1" step="1" placeholder="$ 0" required></label><label>Observación (opcional)<input name="note" maxlength="160" placeholder="Motivo o detalle"></label><footer><button type="button" class="adv-form-cancel" data-adv-form-close>Cancelar</button><button type="submit" class="adv-primary-button"><i data-lucide="check" aria-hidden="true"></i> Registrar préstamo</button></footer></form></section></div>
       <div class="adv-child-modal" data-adv-abono-modal hidden><div class="adv-child-backdrop" data-adv-abono-close></div><section class="adv-child-card adv-confirm-card" role="dialog" aria-modal="true" aria-labelledby="adv-abono-title"><header><span class="adv-child-icon"><i data-lucide="hand-coins" aria-hidden="true"></i></span><div><h2 id="adv-abono-title">Registrar abono</h2><p>El abono se resta del saldo; lo que quede seguirá pendiente para la próxima semana.</p></div><button type="button" data-adv-abono-close aria-label="Cerrar abono">×</button></header><form class="adv-abono-form" data-adv-abono-form><dl><div><dt>Empleado</dt><dd data-abono-worker></dd></div><div><dt>Saldo pendiente</dt><dd data-abono-balance></dd></div></dl><label>Valor del abono<input name="amount" type="number" min="1" step="1" placeholder="$ 0" required></label><label>Observación (opcional)<input name="note" maxlength="160" placeholder="Detalle del abono"></label><footer><button type="button" class="adv-form-cancel" data-adv-abono-close>Cancelar</button><button type="submit" class="adv-confirm-button">Registrar abono</button></footer></form></section></div>
       <div class="adv-child-modal" data-adv-confirm-modal hidden><div class="adv-child-backdrop" data-adv-confirm-close></div><section class="adv-child-card adv-confirm-card" role="dialog" aria-modal="true" aria-labelledby="adv-confirm-title"><header><span class="adv-child-icon is-red"><i data-lucide="circle-alert" aria-hidden="true"></i></span><div><h2 id="adv-confirm-title">Confirmar descuento</h2><p>Verifica el anticipo antes de marcarlo.</p></div><button type="button" data-adv-confirm-close aria-label="Cerrar confirmación">×</button></header><p class="adv-confirm-copy">¿Desea registrar este descuento?</p><dl><div><dt>Empleado</dt><dd data-confirm-worker></dd></div><div><dt>Saldo que se descontará</dt><dd data-confirm-amount></dd></div></dl><footer><button type="button" class="adv-form-cancel" data-adv-confirm-close>Cancelar</button><button type="button" class="adv-confirm-button" data-confirm-discount>Confirmar</button></footer></section></div>
      <div class="adv-child-modal" data-adv-delete-modal hidden><div class="adv-child-backdrop" data-adv-delete-close></div><section class="adv-child-card adv-confirm-card" role="dialog" aria-modal="true" aria-labelledby="adv-delete-title"><header><span class="adv-child-icon is-red"><i data-lucide="trash-2" aria-hidden="true"></i></span><div><h2 id="adv-delete-title">Eliminar anticipo</h2><p>Este préstamo se eliminará de Firebase.</p></div><button type="button" data-adv-delete-close aria-label="Cerrar confirmación">×</button></header><p class="adv-confirm-copy">¿Desea eliminar este anticipo?</p><dl><div><dt>Empleado</dt><dd data-delete-worker></dd></div><div><dt>Valor</dt><dd data-delete-amount></dd></div></dl><footer><button type="button" class="adv-form-cancel" data-adv-delete-close>Cancelar</button><button type="button" class="adv-delete-confirm-button" data-confirm-delete>Eliminar</button></footer></section></div>`;
    document.body.appendChild(root);
    updateWeekControls(root);
    listenForAdvances(root);
    let selectedWorker='',selectedDeleteId='';
    const closeModal=selector=>{const modal=root.querySelector(selector);if(modal)modal.hidden=true;};
    document.addEventListener('pointerdown',event=>{
      if(button.contains(event.target))return;
      if(root.hidden||event.target.closest?.('#advances-preview-root .adv-window')||root.querySelector('.adv-child-modal:not([hidden])'))return;
      root.hidden=true;document.body.classList.remove('advances-preview-open');
    },true);
    button.addEventListener('click',()=>{if(!root.hidden){root.hidden=true;root.querySelectorAll('.adv-child-modal').forEach(modal=>modal.hidden=true);document.body.classList.remove('advances-preview-open');return;}selectedWeekStart=weekStart(new Date());updateWeekControls(root);refreshPreview(root);root.hidden=false;document.body.classList.add('advances-preview-open');if(window.lucide)lucide.createIcons({root});});
    root.addEventListener('click',async event=>{
      if(event.target.closest('[data-adv-close]')){root.hidden=true;root.querySelectorAll('.adv-child-modal').forEach(modal=>modal.hidden=true);document.body.classList.remove('advances-preview-open');return;}
      const weekShift=event.target.closest('[data-week-shift]');if(weekShift){const next=new Date(selectedWeekStart.getFullYear(),selectedWeekStart.getMonth(),selectedWeekStart.getDate()+Number(weekShift.dataset.weekShift)*7);selectedWeekStart=weekStart(next);updateWeekControls(root);refreshPreview(root);return;}
      if(event.target.closest('[data-adv-new]')){updateWeekControls(root);root.querySelector('[data-adv-form-modal]').hidden=false;if(window.lucide)lucide.createIcons({root:root.querySelector('[data-adv-form-modal]')});root.querySelector('[name="worker"]')?.focus({preventScroll:true});return;}
      if(event.target.closest('[data-adv-form-close]')){closeModal('[data-adv-form-modal]');return;}
      if(event.target.closest('[data-adv-abono-close]')){closeModal('[data-adv-abono-modal]');return;}
      if(event.target.closest('[data-adv-confirm-close]')){closeModal('[data-adv-confirm-modal]');return;}
      const abono=event.target.closest('[data-advance-payment]');
      if(abono){selectedWorker=abono.dataset.advancePayment;const person=pendingByWorker().find(item=>item.worker===selectedWorker),form=root.querySelector('[data-adv-abono-form]');if(!person||!form)return;form.reset();form.elements.amount.max=String(person.amount);root.querySelector('[data-abono-worker]').textContent=selectedWorker;root.querySelector('[data-abono-balance]').textContent=pesos(person.amount);root.querySelector('[data-adv-abono-modal]').hidden=false;if(window.lucide)lucide.createIcons({root:root.querySelector('[data-adv-abono-modal]')});form.elements.amount.focus({preventScroll:true});return;}
      const discount=event.target.closest('[data-discount-worker]');
      if(discount){selectedWorker=discount.dataset.discountWorker;const amount=pendingByWorker().find(item=>item.worker===selectedWorker)?.amount||0;root.querySelector('[data-confirm-worker]').textContent=selectedWorker;root.querySelector('[data-confirm-amount]').textContent=pesos(amount);root.querySelector('[data-adv-confirm-modal]').hidden=false;if(window.lucide)lucide.createIcons({root:root.querySelector('[data-adv-confirm-modal]')});return;}
      const removeAdvance=event.target.closest('[data-delete-advance]');
      if(removeAdvance){selectedDeleteId=removeAdvance.dataset.deleteAdvance;const item=advances.find(record=>record.id===selectedDeleteId&&record.status==='Pendiente');if(item){root.querySelector('[data-delete-worker]').textContent=item.worker;root.querySelector('[data-delete-amount]').textContent=pesos(loanBalance(item));root.querySelector('[data-adv-delete-modal]').hidden=false;if(window.lucide)lucide.createIcons({root:root.querySelector('[data-adv-delete-modal]')});}return;}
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
        const rows=advances.filter(item=>item.worker===selectedWorker&&item.status==='Pendiente'&&loanBalance(item)>0);
        const db=window.db;
        if(!rows.length)return closeModal('[data-adv-confirm-modal]');
        if(!db?.collection||window.app?.currentUser?.role!=='admin')return showAdvanceError('Se requiere conexión y acceso de administrador para registrar el descuento.');
        const confirmButton=root.querySelector('[data-confirm-discount]');confirmButton.disabled=true;
        const discountedAt=new Intl.DateTimeFormat('es-CO',{day:'2-digit',month:'short',year:'numeric'}).format(new Date()).replace('.','');
      try{const batch=db.batch(),now=Date.now(),closing=rows.map(item=>({item,balance:loanBalance(item)}));closing.forEach(({item,balance})=>batch.update(db.collection(advancesCollection).doc(item.id),{status:'Descontado',balance:0,paidAmount:Number(item.amount)||0,discountedAmount:balance,discountedAt,updatedAt:now}));await batch.commit();closing.forEach(({item,balance})=>{item.status='Descontado';item.balance=0;item.paidAmount=Number(item.amount)||0;item.discountedAmount=balance;item.discountedAt=discountedAt;item.updatedAt=now;});closeModal('[data-adv-confirm-modal]');refreshPreview(root);}
        catch(error){console.error('[PRÉSTAMOS] No se pudo registrar el descuento.',error);showAdvanceError('No se pudo guardar el descuento en Firebase. Los préstamos siguen pendientes.');}
        finally{confirmButton.disabled=false;}
      }
    });
    root.querySelector('[data-adv-abono-form]').addEventListener('submit',async event=>{
      event.preventDefault();const form=event.currentTarget,amount=Number(form.elements.amount.value),note=String(form.elements.note.value||'').trim();
      if(!Number.isFinite(amount)||amount<=0)return showAdvanceError('Ingresa un valor de abono mayor que cero.');
      const rows=advances.filter(item=>item.worker===selectedWorker&&item.status==='Pendiente'&&loanBalance(item)>0),db=window.db;
      if(!rows.length)return showAdvanceError('Este trabajador ya no tiene saldo pendiente.');
      if(amount>rows.reduce((sum,item)=>sum+loanBalance(item),0))return showAdvanceError('El abono no puede superar el saldo pendiente.');
      if(!db?.collection||!db?.runTransaction||window.app?.currentUser?.role!=='admin')return showAdvanceError('Se requiere conexión y acceso de administrador para registrar el abono.');
      const submitButton=form.querySelector('[type="submit"]');submitButton.disabled=true;
      const now=Date.now(),today=new Date(),dateISO=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`,dateLabel=new Intl.DateTimeFormat('es-CO',{day:'2-digit',month:'short',year:'numeric'}).format(today).replace('.','');let committedUpdates=[];
      try{
        await db.runTransaction(async transaction=>{
          const ordered=rows.slice().sort((a,b)=>(loanStartDate(a)?.getTime()||0)-(loanStartDate(b)?.getTime()||0)),snapshots=[];
          for(const item of ordered)snapshots.push({item,snapshot:await transaction.get(db.collection(advancesCollection).doc(item.id))});
          const current=snapshots.filter(entry=>entry.snapshot.exists&&entry.snapshot.data()?.status==='Pendiente').map(entry=>({item:entry.item,ref:entry.snapshot.ref,data:entry.snapshot.data()}));
          const available=current.reduce((sum,entry)=>sum+loanBalance(entry.data),0);if(amount>available)throw new Error('ABONO_EXCEEDS_BALANCE');
          let remaining=amount;const updates=[];
          for(const entry of current){if(remaining<=0)break;const balance=loanBalance(entry.data);if(balance<=0)continue;const applied=Math.min(balance,remaining),newBalance=balance-applied,abonos=[...loanAbonos(entry.data),{amount:applied,remaining:newBalance,date:dateLabel,dateISO,createdAt:now,note}];remaining-=applied;const update={abonos,balance:newBalance,paidAmount:loanPaid(entry.data)+applied,status:newBalance===0?'Descontado':'Pendiente',updatedAt:now};if(newBalance===0)update.discountedAt=dateLabel;transaction.update(entry.ref,update);updates.push({item:entry.item,update});}
          committedUpdates=updates;
        });
        committedUpdates.forEach(({item,update})=>Object.assign(item,update));closeModal('[data-adv-abono-modal]');form.reset();refreshPreview(root);window.app?.showToast?.('Abono registrado. El saldo restante continúa pendiente.','success');
      }catch(error){console.error('[PRÉSTAMOS] No se pudo registrar el abono.',error);showAdvanceError(error?.message==='ABONO_EXCEEDS_BALANCE'?'El saldo cambió y el abono supera lo que queda pendiente. Actualicé la información; verifica el saldo e inténtalo otra vez.':'No se pudo guardar el abono en Firebase. El saldo se conservó.');}
      finally{submitButton.disabled=false;}
    });
    root.querySelector('[data-adv-form]').addEventListener('submit',async event=>{
      event.preventDefault();const form=event.currentTarget,data=new FormData(form),iso=String(data.get('date')),date=new Date(`${iso}T12:00:00`),worker=String(data.get('worker')).trim(),amount=Number(data.get('amount')),note=String(data.get('note')||'').trim();if(!worker||!amount)return;
      const db=window.db;
      if(!db?.collection||window.app?.currentUser?.role!=='admin')return showAdvanceError('Se requiere conexión y acceso de administrador para guardar el préstamo.');
      const submitButton=form.querySelector('[type="submit"]');submitButton.disabled=true;
      const day=(date.getDay()+6)%7,dateLabel=new Intl.DateTimeFormat('es-CO',{day:'2-digit',month:'short'}).format(date).replace('.','');
      const collection=db.collection(advancesCollection);form.dataset.pendingAdvanceId=form.dataset.pendingAdvanceId||collection.doc().id;const ref=collection.doc(form.dataset.pendingAdvanceId),now=Date.now(),record={id:ref.id,day,date:dateLabel,dateISO:iso,year:String(date.getFullYear()),worker,amount,balance:amount,paidAmount:0,abonos:[],note,status:'Pendiente',createdAt:now,updatedAt:now};
      try{await ref.set(record);const existingIndex=advances.findIndex(item=>item.id===record.id);if(existingIndex>=0)advances[existingIndex]=record;else advances.push(record);delete form.dataset.pendingAdvanceId;closeModal('[data-adv-form-modal]');form.reset();updateWeekControls(root);refreshPreview(root);}
      catch(error){console.error('[PRÉSTAMOS] No se pudo guardar el préstamo.',error);showAdvanceError('No se pudo guardar en Firebase. El préstamo no se registró; inténtalo de nuevo.');}
      finally{submitButton.disabled=false;}
    });
    const dateField=root.querySelector('[data-adv-form] [name="date"]');
    dateField?.addEventListener('click',()=>{try{dateField.showPicker?.();}catch(_){/* El navegador puede abrir su selector nativo con el clic del campo. */}});
    document.addEventListener('keydown',event=>{if(event.key!=='Escape'||root.hidden)return;const abono=root.querySelector('[data-adv-abono-modal]'),confirm=root.querySelector('[data-adv-confirm-modal]'),form=root.querySelector('[data-adv-form-modal]'),remove=root.querySelector('[data-adv-delete-modal]');if(!remove.hidden)closeModal('[data-adv-delete-modal]');else if(!abono.hidden)closeModal('[data-adv-abono-modal]');else if(!confirm.hidden)closeModal('[data-adv-confirm-modal]');else if(!form.hidden)closeModal('[data-adv-form-modal]');else{root.hidden=true;document.body.classList.remove('advances-preview-open');}});
    if(window.lucide)lucide.createIcons({root});return true;
  }

  if(!install()){const observer=new MutationObserver(()=>{if(install())observer.disconnect();});observer.observe(document.body,{childList:true,subtree:true});window.setTimeout(()=>observer.disconnect(),30000);}
})();
