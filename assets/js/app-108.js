(() => {
  'use strict';

  const advances = [];
  const advancesCollection='prestamos';
  const pendingIndicatorStorageKey='serviportones:loans-pending-indicator:v1';
  let stopAdvanceListener=null,advanceListenerSession='',hasLoadedAdvanceSnapshot=false;
  let historyMode='current',historyWeekKey='',historyPage=0,advanceRevision=0,cachedHistoryRevision=-1,cachedHistoryMovements=[];
  const historyPageSize=25;
  const weekStart=date=>{const value=new Date(date.getFullYear(),date.getMonth(),date.getDate());value.setDate(value.getDate()-((value.getDay()+6)%7));return value;};
  const dateISO=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  const weekEnd=start=>new Date(start.getFullYear(),start.getMonth(),start.getDate()+5);
  let selectedWeekStart=weekStart(new Date());
  const weekLabel=start=>{const end=weekEnd(start),monthA=new Intl.DateTimeFormat('es-CO',{month:'long'}).format(start),monthB=new Intl.DateTimeFormat('es-CO',{month:'long'}).format(end);return start.getMonth()===end.getMonth()?`${start.getDate()}–${end.getDate()} de ${monthA}, ${end.getFullYear()}`:`${start.getDate()} de ${monthA} – ${end.getDate()} de ${monthB}, ${end.getFullYear()}`;};
  const pesos=value=>'$ '+new Intl.NumberFormat('es-CO',{maximumFractionDigits:0}).format(value);
  const esc=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const employeeAvatar=name=>({Alexis:'A',JP:'J',Luis:'L'})[name]||String(name||'?').slice(0,1).toUpperCase();
  const initialsForName=name=>{const value=String(name||'?').trim(),parts=value.split(/\s+/).filter(Boolean);if(parts.length>1)return`${parts[0][0]}${parts[parts.length-1][0]}`.toLocaleUpperCase('es');if(/^[A-Z]{2,3}$/.test(value))return value.slice(0,2);return employeeAvatar(value).toLocaleUpperCase('es');};
  const registeredWorkers=()=>{
    const unique=new Map();
    [...(Array.isArray(window.app?.workers)?window.app.workers:[]),...(Array.isArray(window.app?.loanOnlyWorkers)?window.app.loanOnlyWorkers:[])].forEach(worker=>{
      if(!worker||worker.active===false||worker.deleted===true||worker.deletedAt)return;
      const id=String(worker.id||'').trim(),name=String(worker.fullName||worker.username||'').trim();
      if(!id||!name||unique.has(id))return;
      unique.set(id,{id,name,username:String(worker.username||'').trim(),photo:String(worker.photo||''),type:worker.type==='employee_no_access'?'employee_no_access':'worker'});
    });
    return [...unique.values()].sort((a,b)=>a.name.localeCompare(b.name,'es'));
  };
  const workerAvatarMarkup=(worker,className='adv-worker-choice-avatar')=>`<span class="${className}">${worker.photo?`<img src="${esc(worker.photo)}" alt="" loading="lazy">`:esc(initialsForName(worker.name))}</span>`;
  const loanWorkerProfile=item=>{const id=String(item?.workerId||item?.employeeId||'').trim(),workers=[...(Array.isArray(window.app?.workers)?window.app.workers:[]),...(Array.isArray(window.app?.loanOnlyWorkers)?window.app.loanOnlyWorkers:[])],record=id?workers.find(worker=>String(worker?.id||'').trim()===id):null,name=String(record?.fullName||record?.username||item?.worker||'').trim();return{id,name,username:String(record?.username||'').trim(),photo:String(record?.photo||'')};};
  const loanAvatarMarkup=item=>{const worker=loanWorkerProfile(item);return workerAvatarMarkup({...worker,name:worker.name||item?.worker||'?'},'adv-avatar');};
  const normalizeWorkerName=value=>{const name=String(value||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('es-CO');return name==='alexi'?'alexis':name;};
  const workerGroupKey=item=>{const workerId=String(item?.workerId||item?.employeeId||'').trim();return workerId?`id:${workerId}`:`name:${normalizeWorkerName(item?.worker)}`;};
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
  function readPendingIndicator(){try{const value=Number(localStorage.getItem(pendingIndicatorStorageKey));return Number.isFinite(value)&&value>0?Math.floor(value):0;}catch(_){return 0;}}
  function applyPendingIndicator(count,button=document.getElementById('btn-nav-advances')){
    const safeCount=Math.max(0,Math.floor(Number(count)||0));
    try{localStorage.setItem(pendingIndicatorStorageKey,String(safeCount));}catch(_){/* El indicador persistente es una mejora; Firestore sigue siendo la fuente de verdad. */}
    const badge=button?.querySelector('b');
    if(badge){badge.textContent=String(safeCount);badge.hidden=safeCount===0;}
    button?.classList.toggle('has-pending',safeCount>0);
  }

  function renderAgenda(){
    const byDay=new Map();
    advances.forEach(item=>{const iso=String(item.dateISO||'');if(item.status!=='Pendiente'||loanBalance(item)<=0)return;const bucket=byDay.get(iso)||[];bucket.push(item);byDay.set(iso,bucket);});
    return Array.from({length:6},(_,day)=>{
      const date=new Date(selectedWeekStart.getFullYear(),selectedWeekStart.getMonth(),selectedWeekStart.getDate()+day),iso=dateISO(date),name=new Intl.DateTimeFormat('es-CO',{weekday:'long'}).format(date).replace(/^./,letter=>letter.toLocaleUpperCase('es-CO')),label=new Intl.DateTimeFormat('es-CO',{day:'2-digit',month:'short'}).format(date).replace('.','');
      const records=byDay.get(iso)||[];
      return `<section class="adv-day"><header><div><b>${name}</b><span>${label}</span></div><small>${records.length} ${records.length===1?'préstamo':'préstamos'}</small></header>${records.length?records.map(item=>{const age=loanAgeWeeks(item),ageLabel=loanAgeLabel(age),paid=loanPaid(item),worker=loanWorkerProfile(item);return `<article class="adv-entry"><div class="adv-entry-top">${loanAvatarMarkup(item)}<b>${esc(worker.name||item.worker)}</b><span class="adv-entry-status">Pendiente</span></div><button type="button" class="adv-delete-button" data-delete-advance="${esc(item.id)}" title="Eliminar préstamo" aria-label="Eliminar préstamo de ${esc(item.worker)} por ${pesos(loanBalance(item))}"><i data-lucide="trash-2" aria-hidden="true"></i></button><strong>${pesos(loanBalance(item))}</strong><p>${paid?`Abonado: ${pesos(paid)}${item.note?' · '+esc(item.note):''}`:esc(item.note||'')}</p>${ageLabel?`<small class="adv-age-badge">${esc(ageLabel)}</small>`:''}</article>`}).join(''):'<div class="adv-day-empty"><span>—</span><small>Sin préstamos</small></div>'}</section>`;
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
      const key=workerGroupKey(item),workerId=String(item.workerId||item.employeeId||'').trim(),profile=loanWorkerProfile(item),current=grouped.get(key)||{key,workerId,worker:profile.name||(key==='name:alexis'?'Alexis':String(item.worker||'').trim()),amount:0,count:0,oldestWeeks:0};current.amount+=loanBalance(item);current.count++;current.oldestWeeks=Math.max(current.oldestWeeks,loanAgeWeeks(item));grouped.set(key,current);
    });
    return [...grouped.values()].sort((a,b)=>a.worker.localeCompare(b.worker,'es'));
  }

  function loanDateLabel(item){
    const iso=String(item?.dateISO||'');
    if(/^\d{4}-\d{2}-\d{2}$/.test(iso))return `${iso.slice(8,10)}/${iso.slice(5,7)}/${iso.slice(0,4)}`;
    const start=loanStartDate(item);
    return start&&!Number.isNaN(start.getTime())?new Intl.DateTimeFormat('es-CO',{day:'2-digit',month:'2-digit',year:'numeric'}).format(start):String(item?.date||'—');
  }

  function renderWorkerLoanDetails(root,person){
    const loans=advances.filter(item=>workerGroupKey(item)===person.key&&item.status==='Pendiente'&&loanBalance(item)>0).sort((a,b)=>{
      const dateOrder=(loanStartDate(a)?.getTime()||0)-(loanStartDate(b)?.getTime()||0);
      return dateOrder||((Number(a.createdAt)||0)-(Number(b.createdAt)||0));
    });
    const total=loans.reduce((sum,item)=>sum+loanBalance(item),0),matches=total===person.amount;
    if(!matches)console.error('[PRÉSTAMOS] El detalle no coincide con el resumen del trabajador.',{worker:person.worker,summary:person.amount,detail:total});
    const rows=loans.map(item=>`<article class="adv-loan-detail-row"><time data-label="Fecha">${esc(loanDateLabel(item))}</time><span class="adv-loan-detail-note" data-label="Motivo">${esc(item.note||'—')}</span><strong data-label="Valor original">${pesos(Number(item.amount)||0)}</strong><b class="${item.status==='Pendiente'?'is-pending':''}" data-label="Pendiente">${pesos(loanBalance(item))}</b><em class="${item.status==='Pendiente'?'is-pending':''}" data-label="Estado">${esc(item.status||'Pendiente')}</em></article>`).join('');
    root.querySelector('[data-adv-details-body]').innerHTML=`<div class="adv-loan-details-summary"><span>PRÉSTAMOS PENDIENTES</span><b>${loans.length} ${loans.length===1?'préstamo':'préstamos'}</b></div>${matches?'':`<p class="adv-loan-details-warning" role="alert">El detalle suma ${pesos(total)} y el resumen muestra ${pesos(person.amount)}. Hay una diferencia de ${pesos(Math.abs(total-person.amount))}.</p>`}<div class="adv-loan-details-list"><div class="adv-loan-detail-head"><span>FECHA</span><span>MOTIVO</span><span>VALOR ORIGINAL</span><span>PENDIENTE</span><span>ESTADO</span></div>${rows||'<div class="adv-loan-details-empty">No hay préstamos pendientes para mostrar.</div>'}</div><footer class="adv-loan-details-footer"><span>Total pendiente</span><b>${pesos(total)}</b></footer>`;
  }

  function openWorkerDetails(root,details){
    if(!details||!root.contains(details)||root.hidden)return;
    const identity=details.dataset.loanDetails,person=pendingByWorker().find(item=>item.workerId?item.workerId===identity:item.key===identity);
    if(!person)return;
    const modal=root.querySelector('[data-adv-details-modal]');
    root.dataset.openDetailsKey=person.key;
    root.querySelector('[data-adv-details-worker]').textContent=person.worker;
    renderWorkerLoanDetails(root,person);
    modal.hidden=false;
    if(window.lucide)lucide.createIcons({root:modal});
  }

  function renderWorkerOptions(root,query=''){
    const host=root.querySelector('[data-worker-options]');
    if(!host)return;
    const term=String(query||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
    const rows=registeredWorkers().filter(worker=>!term||`${worker.name} ${worker.username}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').includes(term));
    host.innerHTML=rows.length?rows.map(worker=>`<button class="adv-worker-option" type="button" role="option" aria-selected="${root.querySelector('[data-adv-form]')?.elements.workerId.value===worker.id}" data-worker-option="${esc(worker.id)}" data-worker-name="${esc(worker.name)}">${workerAvatarMarkup(worker)}<span class="adv-worker-option-copy"><b>${esc(worker.name)}</b><small>${worker.username?`@${esc(worker.username)} · `:''}${worker.type==='employee_no_access'?'Empleado sin acceso':'Trabajador'}</small></span><span class="adv-worker-option-check" aria-hidden="true">✓</span></button>`).join(''):'<div class="adv-worker-options-empty">No hay trabajadores que coincidan.</div>';
  }

  function setWorkerPickerOpen(root,open){
    const menu=root.querySelector('[data-worker-options]'),field=root.querySelector('[data-adv-form] [name="worker"]');
    if(!menu)return;
    if(open)renderWorkerOptions(root,field?.dataset.workerId? '' : field?.value||'');
    menu.hidden=!open;
    field?.setAttribute('aria-expanded',String(open));
  }

  function selectRegisteredWorker(root,id){
    const worker=registeredWorkers().find(item=>item.id===String(id));
    if(!worker)return;
    const form=root.querySelector('[data-adv-form]'),field=form?.elements.worker,idField=form?.elements.workerId,avatar=root.querySelector('[data-worker-selected-avatar]');
    if(!form||!field||!idField)return;
    field.value=worker.name;field.dataset.workerId=worker.id;field.dataset.workerName=worker.name;idField.value=worker.id;
    root.querySelector('[data-worker-control]')?.classList.add('has-selection');
    if(avatar){avatar.innerHTML=workerAvatarMarkup(worker,'adv-worker-choice-avatar');avatar.hidden=false;}
    setWorkerPickerOpen(root,false);
  }

  function renderPending(){
    const rows=pendingByWorker();
    return rows.length?rows.map(person=>`<article class="adv-pending-row">${loanAvatarMarkup({workerId:person.workerId,worker:person.worker})}<div class="adv-pending-person"><div class="adv-pending-name"><b>${esc(person.worker)}</b><button type="button" class="adv-details-button" data-loan-details="${esc(person.workerId||person.key)}" data-tooltip-label="Detalle" data-professional-tooltip="true" aria-label="Ver detalles de préstamos de ${esc(person.worker)}" title="Detalle"><i data-lucide="eye" aria-hidden="true"></i></button></div><small>${person.count} ${person.count===1?'préstamo pendiente':'préstamos pendientes'}${person.oldestWeeks?` · ${loanAgeLabel(person.oldestWeeks)}`:''}</small></div><strong>${pesos(person.amount)}</strong><div class="adv-pending-actions"><button type="button" class="adv-payment-button" data-advance-payment="${esc(person.key)}">Abonos</button><button type="button" class="adv-discount-button" data-discount-worker="${esc(person.key)}">Descontar</button></div></article>`).join(''):'<div class="adv-pending-empty"><span class="adv-empty-check"><i data-lucide="check" aria-hidden="true"></i></span><b>Todo al día</b><small>No hay préstamos pendientes por descontar.</small></div>';
  }

  function timestampMs(value){if(value&&typeof value.toDate==='function')return value.toDate().getTime();if(value instanceof Date)return value.getTime();const number=Number(value);return Number.isFinite(number)&&number>0?number:0;}
  function isoFromValue(value){
    const text=String(value||'');if(/^\d{4}-\d{2}-\d{2}$/.test(text))return text;
    const ms=timestampMs(value);if(ms)return dateISO(new Date(ms));
    const spanish=text.trim().match(/^(\d{1,2})\s+([a-záéíóúñ]{3,})\.?\s+(\d{4})$/i);
    if(spanish){const month=spanish[2].toLocaleLowerCase('es').slice(0,3),months={ene:0,feb:1,mar:2,abr:3,may:4,jun:5,jul:6,ago:7,sep:8,oct:9,nov:10,dic:11};if(month in months)return dateISO(new Date(Number(spanish[3]),months[month],Number(spanish[1]),12));}
    return '';
  }
  function weekKeyForISO(iso){return /^\d{4}-\d{2}-\d{2}$/.test(String(iso||''))?dateISO(weekStart(new Date(`${iso}T12:00:00`))):'';}
  function movementDateISO(item,kind,payment){
    if(kind==='Abono')return isoFromValue(payment?.dateISO)||isoFromValue(payment?.createdAt)||isoFromValue(payment?.date);
    if(kind==='Descuento'||kind==='Descontado')return isoFromValue(item?.discountedAt)||isoFromValue(item?.updatedAt)||isoFromValue(item?.createdAt)||isoFromValue(item?.dateISO);
    return isoFromValue(item?.dateISO)||isoFromValue(item?.createdAt)||isoFromValue(item?.date);
  }
  function collectMovements(onlyWeek=''){
    const movements=[];
    advances.forEach(item=>{
      const worker=loanWorkerProfile(item).name||item.worker,loanAmount=Math.max(0,Number(item.amount)||0),add=(movement,iso)=>{movement.weekKey=weekKeyForISO(iso);if(!onlyWeek||movement.weekKey===onlyWeek)movements.push(movement);};
      const loanISO=movementDateISO(item,'Préstamo');
      add({worker,amount:loanAmount,remaining:loanAmount,date:item.date||loanISO||'',note:item.note||'',createdAt:timestampMs(item.createdAt),type:'Préstamo'},loanISO);
      let remaining=loanAmount;
      loanAbonos(item).forEach(payment=>{const amount=Math.max(0,Number(payment.amount)||0);remaining=Math.max(0,remaining-amount);const recordedRemaining=payment.remaining==null?remaining:Math.max(0,Number(payment.remaining)||0),iso=movementDateISO(item,'Abono',payment);add({worker,amount,remaining:recordedRemaining,date:payment.date||payment.dateISO||iso||'',note:payment.note||'',createdAt:timestampMs(payment.createdAt),type:'Abono'},iso);});
      if(item.status==='Descontado'&&Number(item.discountedAmount)>0){const iso=movementDateISO(item,'Descuento');add({worker,amount:Number(item.discountedAmount),remaining:0,date:item.discountedAt||item.date||iso||'',note:item.note||'',createdAt:timestampMs(item.updatedAt)||timestampMs(item.createdAt),type:'Descuento'},iso);}
      else if(item.status==='Descontado'&&!loanAbonos(item).length){const iso=movementDateISO(item,'Descontado');add({worker,amount:loanAmount,remaining:0,date:item.discountedAt||item.date||iso||'',note:item.note||'',createdAt:timestampMs(item.updatedAt)||timestampMs(item.createdAt),type:'Descontado'},iso);}
    });
    movements.sort((a,b)=>b.createdAt-a.createdAt||String(b.weekKey).localeCompare(String(a.weekKey)));
    return movements;
  }
  function allHistoryMovements(){if(cachedHistoryRevision!==advanceRevision){cachedHistoryMovements=collectMovements();cachedHistoryRevision=advanceRevision;}return cachedHistoryMovements;}
  function historyWeekLabel(key){return weekLabel(weekStart(new Date(`${key}T12:00:00`)));}
  function renderHistory(root){
    const currentKey=dateISO(weekStart(new Date())),history=historyMode==='archive',all=history?allHistoryMovements():[],keys=history?[...new Set(all.map(item=>item.weekKey).filter(key=>key&&key<currentKey))].sort((a,b)=>b.localeCompare(a)):[];
    if(history&&!keys.includes(historyWeekKey))historyWeekKey=keys[0]||'';
    const selectedKey=history?historyWeekKey:currentKey,movements=history?(selectedKey?all.filter(item=>item.weekKey===selectedKey):[]):collectMovements(currentKey);
    const pageCount=Math.max(1,Math.ceil(movements.length/historyPageSize));historyPage=Math.min(historyPage,pageCount-1);
    const rows=movements.slice(historyPage*historyPageSize,(historyPage+1)*historyPageSize);
    const select=root.querySelector('[data-history-week]');
    if(select){const options=keys.length?keys.map(key=>`<option value="${key}"${key===historyWeekKey?' selected':''}>${esc(historyWeekLabel(key))}</option>`).join(''):'<option value="">No hay semanas anteriores</option>';if(select.innerHTML!==options)select.innerHTML=options;}
    const archiveButton=root.querySelector('[data-history-mode="archive"]');if(archiveButton){archiveButton.disabled=!keys.length;archiveButton.setAttribute('aria-pressed',String(history));}
    const currentButton=root.querySelector('[data-history-mode="current"]');if(currentButton)currentButton.setAttribute('aria-pressed',String(!history));
    const picker=root.querySelector('[data-history-week-picker]');if(picker)picker.hidden=!history;
    const pagination=root.querySelector('[data-history-pagination]');if(pagination){pagination.hidden=movements.length<=historyPageSize;pagination.querySelector('[data-history-page-label]').textContent=`${historyPage+1} / ${pageCount}`;pagination.querySelector('[data-history-page="-1"]').disabled=historyPage===0;pagination.querySelector('[data-history-page="1"]').disabled=historyPage>=pageCount-1;}
    const container=root.querySelector('.adv-history-rows');if(!container)return;
    container.innerHTML=rows.length?rows.map(item=>`<article class="adv-history-row"><time>${esc(item.date)}</time><b class="adv-history-worker">${esc(item.worker)}</b><span class="adv-history-note">${esc(item.note||'—')}</span><span class="adv-history-amount">${pesos(item.amount)}</span><span class="adv-history-remaining${Number(item.remaining)<=0?' is-settled':''}">${pesos(item.remaining)}</span><em class="${item.type==='Abono'?'is-abono':item.type==='Préstamo'?'is-loan':'is-paid'}">${esc(item.type)}</em></article>`).join(''):`<div class="adv-history-empty">${history?(keys.length?'No hay movimientos para esta semana.':'Aún no hay semanas anteriores para consultar.'):'No hay movimientos en la semana actual.'}</div>`;
  }

  function refreshPreview(root,{persistIndicator=hasLoadedAdvanceSnapshot}={}){
    advanceRevision++;cachedHistoryRevision=-1;
    root.querySelector('.adv-agenda').innerHTML=renderAgenda();
    root.querySelector('.adv-pending-list').innerHTML=renderPending();
    renderHistory(root);
    const pendingCount=pendingByWorker().length;
    const navButton=document.getElementById('btn-nav-advances');
    if(persistIndicator)applyPendingIndicator(pendingCount,navButton);
    const total=root.querySelector('.adv-pending-total');
    if(total)total.textContent=pesos(advances.filter(item=>item.status==='Pendiente').reduce((sum,item)=>sum+loanBalance(item),0));
    if(window.lucide){lucide.createIcons({root:root.querySelector('.adv-agenda')});lucide.createIcons({root:root.querySelector('.adv-pending-list')});}
  }

  function showAdvanceError(message){window.app?.showToast?.(message,'error');}
  function describeFirestoreError(error){const code=String(error?.code||'error-sin-código'),message=String(error?.message||'Firestore no devolvió una descripción.').replace(/\s+/g,' ').trim().slice(0,180);return `${code}: ${message}`;}
  function listenForAdvances(root){
    const db=window.db;
    const user=window.app?.currentUser;
    if(!db?.collection||user?.role!=='admin')return false;
    const session=String(user.authSessionId||user.username||'admin');
    if(stopAdvanceListener&&advanceListenerSession===session)return true;
    if(stopAdvanceListener){stopAdvanceListener();stopAdvanceListener=null;}
    advanceListenerSession=session;
    hasLoadedAdvanceSnapshot=false;
    let active=true,initialized=false;
    const recordsById=new Map();
    const unsubscribe=db.collection(advancesCollection).onSnapshot(snapshot=>{
      if(!active||String(window.app?.currentUser?.authSessionId||window.app?.currentUser?.username||'')!==session)return;
      if(!initialized){snapshot.docs.forEach(doc=>{if(doc.metadata?.hasPendingWrites)return;const data=doc.data()||{};recordsById.set(doc.id,{id:doc.id,...data,note:String(data.note||'')});});initialized=true;}
      else{
        advances.forEach(item=>recordsById.set(item.id,item));
        snapshot.docChanges().forEach(change=>{
          if(change.type==='removed'){recordsById.delete(change.doc.id);return;}
          if(change.doc.metadata?.hasPendingWrites)return;
          const data=change.doc.data()||{};recordsById.set(change.doc.id,{id:change.doc.id,...data,note:String(data.note||'')});
        });
      }
      if(initialized){advances.splice(0,advances.length,...recordsById.values());}
      hasLoadedAdvanceSnapshot=true;
      refreshPreview(root);
    },error=>{
      if(!active)return;
      active=false;stopAdvanceListener=null;advanceListenerSession='';hasLoadedAdvanceSnapshot=false;
      console.error('[PRÉSTAMOS] No se pudieron cargar los registros de Firebase.',error);
      showAdvanceError(`No se pudieron cargar los préstamos desde Firestore (${describeFirestoreError(error)}).`);
    });
    stopAdvanceListener=()=>{active=false;unsubscribe?.();};
    return true;
  }

  function install(){
    const financeEntry=document.getElementById('admin-finance-entry'),settings=document.getElementById('btn-nav-settings');
    if(!financeEntry||!settings||document.getElementById('btn-nav-advances'))return false;
    const button=document.createElement('button');
    button.id='btn-nav-advances';button.type='button';button.className='advances-nav-button';button.setAttribute('aria-label','Préstamos');button.title='Préstamos';button.innerHTML='<i data-lucide="hand-coins" aria-hidden="true"></i><span>Préstamos</span><b hidden>0</b>';applyPendingIndicator(readPendingIndicator(),button);
    financeEntry.prepend(button);
    const root=document.createElement('div');root.id='advances-preview-root';root.className='advances-preview-root';root.hidden=true;
    root.innerHTML=`<div class="adv-backdrop" data-adv-close></div><section class="adv-window" role="dialog" aria-modal="true" aria-labelledby="adv-title">
      <header class="adv-header"><div class="adv-brand"><span class="adv-brand-icon"><i data-lucide="hand-coins" aria-hidden="true"></i></span><div><span class="adv-kicker">CONTROL FINANCIERO · PERSONAL</span><h1 id="adv-title">Préstamos</h1><p>Préstamos entregados y descuentos del equipo</p></div></div><button class="adv-close" type="button" data-adv-close aria-label="Cerrar Préstamos">×</button></header>
       <div class="adv-content"><div class="adv-toolbar"><div><span class="adv-section-kicker">SEMANA LABORAL</span><h2 class="adv-week-label">${weekLabel(selectedWeekStart)}</h2></div><div class="adv-toolbar-actions"><button type="button" class="adv-quiet-button" data-week-shift="-1" aria-label="Semana anterior">‹</button><button type="button" class="adv-quiet-button" data-week-shift="1" aria-label="Semana siguiente">›</button><button type="button" class="adv-primary-button" data-adv-new><i data-lucide="plus" aria-hidden="true"></i> Nuevo préstamo</button></div></div>
      <div class="adv-week-note"><i data-lucide="info" aria-hidden="true"></i><span>Los saldos pendientes se conservan entre semanas; registra abonos para reducirlos.</span></div>
       <div class="adv-main-grid"><div class="adv-agenda">${renderAgenda()}</div><aside class="adv-pending-panel"><header><span class="adv-section-kicker">SEGUIMIENTO</span><h2>Pendientes por descontar</h2><p>Los abonos reducen el saldo y el remanente sigue pendiente para la próxima semana.</p></header><div class="adv-pending-list">${renderPending()}</div><footer><span>Total pendiente</span><b class="adv-pending-total">${pesos(advances.filter(item=>item.status==='Pendiente').reduce((sum,item)=>sum+loanBalance(item),0))}</b></footer></aside></div>
      <section class="adv-history"><header class="adv-subsection-heading"><div><span class="adv-section-kicker">BITÁCORA</span><h2>Historial de préstamos, abonos y descuentos</h2></div><span class="adv-demo-label">FIREBASE</span></header><div class="adv-history-controls"><div class="adv-history-tabs"><button type="button" data-history-mode="current" aria-pressed="true">Semana actual</button><button type="button" data-history-mode="archive" aria-pressed="false" disabled>HISTÓRICO</button></div><label class="adv-history-week-picker" data-history-week-picker hidden><span>Semana</span><select data-history-week aria-label="Seleccionar semana histórica"><option value="">No hay semanas anteriores</option></select></label></div><div class="adv-history-table"><div class="adv-history-head" aria-hidden="true"><span>FECHA</span><span>TRABAJADOR</span><span>OBSERVACIÓN</span><span>ABONO / DESCUENTO</span><span>RESTANTE</span><span>MOVIMIENTO</span></div><div class="adv-history-rows"><div class="adv-history-empty">Cargando movimientos…</div></div></div><div class="adv-history-pagination" data-history-pagination hidden><button type="button" data-history-page="-1" aria-label="Página anterior">‹</button><span data-history-page-label>1 / 1</span><button type="button" data-history-page="1" aria-label="Página siguiente">›</button></div></section>
      <p class="adv-preview-footnote"><i data-lucide="cloud" aria-hidden="true"></i> Los préstamos, abonos y descuentos se guardan en Firebase; los saldos pendientes se conservan entre semanas.</p></div></section>
      <div class="adv-child-modal" data-adv-form-modal hidden><div class="adv-child-backdrop" data-adv-form-close></div><section class="adv-child-card" role="dialog" aria-modal="true" aria-labelledby="adv-form-title"><header><span class="adv-child-icon"><i data-lucide="wallet" aria-hidden="true"></i></span><div><h2 id="adv-form-title">Nuevo préstamo</h2><p>Registra un préstamo para la semana seleccionada.</p></div><button type="button" data-adv-form-close aria-label="Cerrar formulario">×</button></header><form data-adv-form><label>Trabajador<div class="adv-worker-picker" data-worker-picker><div class="adv-worker-control" data-worker-control><span class="adv-worker-selected-avatar" data-worker-selected-avatar hidden></span><input name="worker" type="text" maxlength="100" placeholder="Busca y selecciona un trabajador" autocomplete="off" readonly aria-readonly="true" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="adv-worker-options" required><input name="workerId" type="hidden"></div><div class="adv-worker-options" id="adv-worker-options" data-worker-options role="listbox" hidden></div></div></label><label>Fecha<input name="date" type="date" value="2026-12-11" min="2026-12-07" max="2026-12-12" required></label><label>Valor prestado<input name="amount" type="number" min="1" step="1" placeholder="$ 0" required></label><label>Observación (opcional)<input name="note" maxlength="160" placeholder="Motivo o detalle"></label><footer><button type="button" class="adv-form-cancel" data-adv-form-close>Cancelar</button><button type="submit" class="adv-primary-button"><i data-lucide="check" aria-hidden="true"></i> Registrar préstamo</button></footer></form></section></div>
       <div class="adv-child-modal" data-adv-abono-modal hidden><div class="adv-child-backdrop" data-adv-abono-close></div><section class="adv-child-card adv-confirm-card" role="dialog" aria-modal="true" aria-labelledby="adv-abono-title"><header><span class="adv-child-icon"><i data-lucide="hand-coins" aria-hidden="true"></i></span><div><h2 id="adv-abono-title">Registrar abono</h2><p>El abono se resta del saldo; lo que quede seguirá pendiente para la próxima semana.</p></div><button type="button" data-adv-abono-close aria-label="Cerrar abono">×</button></header><form class="adv-abono-form" data-adv-abono-form><dl><div><dt>Empleado</dt><dd data-abono-worker></dd></div><div><dt>Saldo pendiente</dt><dd data-abono-balance></dd></div></dl><label>Valor del abono<input name="amount" type="number" min="1" step="1" placeholder="$ 0" required></label><label>Observación (opcional)<input name="note" maxlength="160" placeholder="Detalle del abono"></label><footer><button type="button" class="adv-form-cancel" data-adv-abono-close>Cancelar</button><button type="submit" class="adv-confirm-button">Registrar abono</button></footer></form></section></div>
       <div class="adv-child-modal" data-adv-confirm-modal hidden><div class="adv-child-backdrop" data-adv-confirm-close></div><section class="adv-child-card adv-confirm-card" role="dialog" aria-modal="true" aria-labelledby="adv-confirm-title"><header><span class="adv-child-icon is-red"><i data-lucide="circle-alert" aria-hidden="true"></i></span><div><h2 id="adv-confirm-title">Confirmar descuento</h2><p>Verifica el anticipo antes de marcarlo.</p></div><button type="button" data-adv-confirm-close aria-label="Cerrar confirmación">×</button></header><p class="adv-confirm-copy">¿Desea registrar este descuento?</p><dl><div><dt>Empleado</dt><dd data-confirm-worker></dd></div><div><dt>Saldo que se descontará</dt><dd data-confirm-amount></dd></div></dl><footer><button type="button" class="adv-form-cancel" data-adv-confirm-close>Cancelar</button><button type="button" class="adv-confirm-button" data-confirm-discount>Confirmar</button></footer></section></div>
      <div class="adv-child-modal" data-adv-delete-modal hidden><div class="adv-child-backdrop" data-adv-delete-close></div><section class="adv-child-card adv-confirm-card" role="dialog" aria-modal="true" aria-labelledby="adv-delete-title"><header><span class="adv-child-icon is-red"><i data-lucide="trash-2" aria-hidden="true"></i></span><div><h2 id="adv-delete-title">Eliminar anticipo</h2><p>Este préstamo se eliminará de Firebase.</p></div><button type="button" data-adv-delete-close aria-label="Cerrar confirmación">×</button></header><p class="adv-confirm-copy">¿Desea eliminar este anticipo?</p><dl><div><dt>Empleado</dt><dd data-delete-worker></dd></div><div><dt>Valor</dt><dd data-delete-amount></dd></div></dl><footer><button type="button" class="adv-form-cancel" data-adv-delete-close>Cancelar</button><button type="button" class="adv-delete-confirm-button" data-confirm-delete>Eliminar</button></footer></section></div>
      <div class="adv-child-modal adv-details-modal" data-adv-details-modal hidden><div class="adv-child-backdrop" data-adv-details-close></div><section class="adv-child-card adv-details-card" role="dialog" aria-modal="true" aria-labelledby="adv-details-title"><header><span class="adv-child-icon"><i data-lucide="eye" aria-hidden="true"></i></span><div><h2 id="adv-details-title">Detalle de préstamos</h2><p data-adv-details-worker></p></div><button type="button" data-adv-details-close aria-label="Cerrar detalle">×</button></header><div class="adv-details-body" data-adv-details-body></div></section></div>`;
    document.body.appendChild(root);
    updateWeekControls(root);
    const dashboard=document.getElementById('view-dashboard');
    const syncAdvanceListener=()=>{
      if(dashboard&&!dashboard.classList.contains('hidden')&&window.app?.currentUser?.role==='admin'){listenForAdvances(root);return;}
      if(stopAdvanceListener){stopAdvanceListener();stopAdvanceListener=null;advanceListenerSession='';advances.splice(0,advances.length);historyMode='current';historyWeekKey='';historyPage=0;refreshPreview(root,{persistIndicator:false});}
      root.hidden=true;
    };
    if(dashboard){new MutationObserver(syncAdvanceListener).observe(dashboard,{attributes:true,attributeFilter:['class']});}
    syncAdvanceListener();
    let selectedWorkerKey='',selectedWorkerLabel='',selectedDeleteId='';
    const closeModal=selector=>{const modal=root.querySelector(selector);if(modal)modal.hidden=true;};
    document.addEventListener('pointerdown',event=>{
      if(button.contains(event.target))return;
      if(root.hidden||event.target.closest?.('#advances-preview-root .adv-window')||root.querySelector('.adv-child-modal:not([hidden])'))return;
      root.hidden=true;
    },true);
    button.addEventListener('click',()=>{if(!root.hidden){root.hidden=true;root.querySelectorAll('.adv-child-modal').forEach(modal=>modal.hidden=true);return;}window.__spemLockFinancePage?.();listenForAdvances(root);selectedWeekStart=weekStart(new Date());updateWeekControls(root);refreshPreview(root);root.hidden=false;if(window.lucide)lucide.createIcons({root});});
    const workerField=root.querySelector('[data-adv-form] [name="worker"]'),workerControl=root.querySelector('[data-worker-control]'),workerForm=root.querySelector('[data-adv-form]');
    window.__spemRefreshLoanWorkerOptions=()=>{if(root.hidden)return;const menu=root.querySelector('[data-worker-options]');if(menu&&!menu.hidden)renderWorkerOptions(root,workerField?.value||'');};
    workerField?.addEventListener('focus',()=>setWorkerPickerOpen(root,true));
    workerField?.addEventListener('click',()=>setWorkerPickerOpen(root,true));
    workerControl?.addEventListener('click',()=>setWorkerPickerOpen(root,true));
    workerForm?.addEventListener('reset',()=>{
      workerField.dataset.workerId='';workerField.dataset.workerName='';workerForm.elements.workerId.value='';
      workerControl?.classList.remove('has-selection');
      const avatar=root.querySelector('[data-worker-selected-avatar]');if(avatar){avatar.hidden=true;avatar.innerHTML='';}
      setWorkerPickerOpen(root,false);
    });
    const activateWorkerDetails=event=>{
      const details=event.target instanceof Element?event.target.closest('[data-loan-details]'):null;
      if(!details||!root.contains(details)||root.hidden)return false;
      event.preventDefault();event.stopImmediatePropagation();openWorkerDetails(root,details);return true;
    };
    const openNewLoanForm=()=>{
      if(root.hidden)return;
      const modal=root.querySelector('[data-adv-form-modal]');
      if(!modal||!modal.hidden)return;
      workerForm?.reset();
      setWorkerPickerOpen(root,false);
      updateWeekControls(root);
      modal.hidden=false;
      if(window.lucide)lucide.createIcons({root:modal});
    };
    const activateNewLoanForm=event=>{
      const trigger=event.target instanceof Element?event.target.closest('[data-adv-new]'):null;
      if(!trigger||!root.contains(trigger)||root.hidden)return false;
      event.preventDefault();event.stopImmediatePropagation();openNewLoanForm();return true;
    };
    document.addEventListener('pointerdown',activateWorkerDetails,true);
    document.addEventListener('click',event=>{if(event.detail===0)activateWorkerDetails(event);},true);
    document.addEventListener('pointerdown',activateNewLoanForm,true);
    document.addEventListener('click',event=>{if(event.detail===0)activateNewLoanForm(event);},true);
    root.addEventListener('click',async event=>{
      if(!event.target.closest?.('[data-worker-picker]')&&!event.target.closest?.('[data-adv-new]'))setWorkerPickerOpen(root,false);
      const workerOption=event.target.closest?.('[data-worker-option]');
      if(workerOption&&root.contains(workerOption)){event.preventDefault();selectRegisteredWorker(root,workerOption.dataset.workerOption);return;}
      if(event.target.closest('[data-adv-close]')){root.hidden=true;root.querySelectorAll('.adv-child-modal').forEach(modal=>modal.hidden=true);return;}
      const weekShift=event.target.closest('[data-week-shift]');if(weekShift){const next=new Date(selectedWeekStart.getFullYear(),selectedWeekStart.getMonth(),selectedWeekStart.getDate()+Number(weekShift.dataset.weekShift)*7);selectedWeekStart=weekStart(next);updateWeekControls(root);root.querySelector('.adv-agenda').innerHTML=renderAgenda();if(window.lucide)lucide.createIcons({root:root.querySelector('.adv-agenda')});return;}
      const historyTab=event.target.closest('[data-history-mode]');if(historyTab){if(historyTab.disabled)return;historyMode=historyTab.dataset.historyMode;historyPage=0;renderHistory(root);return;}
      const historyPageButton=event.target.closest('[data-history-page]');if(historyPageButton){historyPage+=Number(historyPageButton.dataset.historyPage);renderHistory(root);return;}
      if(event.target.closest('[data-adv-form-close]')){closeModal('[data-adv-form-modal]');setWorkerPickerOpen(root,false);return;}
      if(event.target.closest('[data-adv-abono-close]')){closeModal('[data-adv-abono-modal]');return;}
      if(event.target.closest('[data-adv-confirm-close]')){closeModal('[data-adv-confirm-modal]');return;}
      if(event.target.closest('[data-adv-details-close]')){closeModal('[data-adv-details-modal]');delete root.dataset.openDetailsKey;return;}
      const abono=event.target.closest('[data-advance-payment]');
      if(abono){selectedWorkerKey=abono.dataset.advancePayment;const person=pendingByWorker().find(item=>item.key===selectedWorkerKey),form=root.querySelector('[data-adv-abono-form]');if(!person||!form)return;selectedWorkerLabel=person.worker;form.reset();form.elements.amount.max=String(person.amount);root.querySelector('[data-abono-worker]').textContent=selectedWorkerLabel;root.querySelector('[data-abono-balance]').textContent=pesos(person.amount);root.querySelector('[data-adv-abono-modal]').hidden=false;if(window.lucide)lucide.createIcons({root:root.querySelector('[data-adv-abono-modal]')});form.elements.amount.focus({preventScroll:true});return;}
      const discount=event.target.closest('[data-discount-worker]');
      if(discount){selectedWorkerKey=discount.dataset.discountWorker;const person=pendingByWorker().find(item=>item.key===selectedWorkerKey);selectedWorkerLabel=person?.worker||'';root.querySelector('[data-confirm-worker]').textContent=selectedWorkerLabel;root.querySelector('[data-confirm-amount]').textContent=pesos(person?.amount||0);root.querySelector('[data-adv-confirm-modal]').hidden=false;if(window.lucide)lucide.createIcons({root:root.querySelector('[data-adv-confirm-modal]')});return;}
      const removeAdvance=event.target.closest('[data-delete-advance]');
      if(removeAdvance){selectedDeleteId=removeAdvance.dataset.deleteAdvance;const item=advances.find(record=>record.id===selectedDeleteId&&record.status==='Pendiente');if(item){root.querySelector('[data-delete-worker]').textContent=item.worker;root.querySelector('[data-delete-amount]').textContent=pesos(loanBalance(item));root.querySelector('[data-adv-delete-modal]').hidden=false;if(window.lucide)lucide.createIcons({root:root.querySelector('[data-adv-delete-modal]')});}return;}
      if(event.target.closest('[data-adv-delete-close]')){closeModal('[data-adv-delete-modal]');return;}
      if(event.target.closest('[data-confirm-delete]')){
        const item=advances.find(record=>record.id===selectedDeleteId&&record.status==='Pendiente');
        if(!item)return;
        const db=window.db;
        if(!db?.collection||window.app?.currentUser?.role!=='admin')return showAdvanceError('Se requiere conexión y acceso de administrador para eliminar el préstamo.');
        const confirmButton=root.querySelector('[data-confirm-delete]');confirmButton.disabled=true;
        try{await db.collection(advancesCollection).doc(item.id).delete();const index=advances.findIndex(record=>record.id===item.id);if(index>=0)advances.splice(index,1);selectedDeleteId='';closeModal('[data-adv-delete-modal]');refreshPreview(root,{persistIndicator:true});}
        catch(error){console.error('[PRÉSTAMOS] No se pudo eliminar el registro.',error);showAdvanceError('No se pudo eliminar en Firebase. El registro se conservó.');}
        finally{confirmButton.disabled=false;}
        return;
      }
      if(event.target.closest('[data-confirm-discount]')){
        const rows=advances.filter(item=>workerGroupKey(item)===selectedWorkerKey&&item.status==='Pendiente'&&loanBalance(item)>0);
        const db=window.db;
        if(!rows.length)return closeModal('[data-adv-confirm-modal]');
        if(!db?.collection||window.app?.currentUser?.role!=='admin')return showAdvanceError('Se requiere conexión y acceso de administrador para registrar el descuento.');
        const confirmButton=root.querySelector('[data-confirm-discount]');confirmButton.disabled=true;
        const discountedAt=new Intl.DateTimeFormat('es-CO',{day:'2-digit',month:'short',year:'numeric'}).format(new Date()).replace('.','');
      try{const batch=db.batch(),now=Date.now(),closing=rows.map(item=>({item,balance:loanBalance(item)}));closing.forEach(({item,balance})=>batch.update(db.collection(advancesCollection).doc(item.id),{status:'Descontado',balance:0,paidAmount:Number(item.amount)||0,discountedAmount:balance,discountedAt,updatedAt:now}));await batch.commit();closing.forEach(({item,balance})=>{item.status='Descontado';item.balance=0;item.paidAmount=Number(item.amount)||0;item.discountedAmount=balance;item.discountedAt=discountedAt;item.updatedAt=now;});closeModal('[data-adv-confirm-modal]');refreshPreview(root,{persistIndicator:true});}
        catch(error){console.error('[PRÉSTAMOS] No se pudo registrar el descuento.',error);showAdvanceError('No se pudo guardar el descuento en Firebase. Los préstamos siguen pendientes.');}
        finally{confirmButton.disabled=false;}
      }
    });
    root.addEventListener('change',event=>{if(event.target.matches('[data-history-week]')){historyWeekKey=event.target.value;historyPage=0;renderHistory(root);}});
    root.querySelector('[data-adv-abono-form]').addEventListener('submit',async event=>{
      event.preventDefault();const form=event.currentTarget,amount=Number(form.elements.amount.value),note=String(form.elements.note.value||'').trim();
      if(!Number.isFinite(amount)||amount<=0)return showAdvanceError('Ingresa un valor de abono mayor que cero.');
      const rows=advances.filter(item=>workerGroupKey(item)===selectedWorkerKey&&item.status==='Pendiente'&&loanBalance(item)>0),db=window.db;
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
        committedUpdates.forEach(({item,update})=>Object.assign(item,update));closeModal('[data-adv-abono-modal]');form.reset();refreshPreview(root,{persistIndicator:true});window.app?.showToast?.('Abono registrado. El saldo restante continúa pendiente.','success');
      }catch(error){console.error('[PRÉSTAMOS] No se pudo registrar el abono.',error);showAdvanceError(error?.message==='ABONO_EXCEEDS_BALANCE'?'El saldo cambió y el abono supera lo que queda pendiente. Actualicé la información; verifica el saldo e inténtalo otra vez.':'No se pudo guardar el abono en Firebase. El saldo se conservó.');}
      finally{submitButton.disabled=false;}
    });
    root.querySelector('[data-adv-form]').addEventListener('submit',async event=>{
      event.preventDefault();const form=event.currentTarget,data=new FormData(form),iso=String(data.get('date')),date=new Date(`${iso}T12:00:00`),worker=String(data.get('worker')).trim(),workerId=String(data.get('workerId')||'').trim(),amount=Number(data.get('amount')),note=String(data.get('note')||'').trim();if(!worker||!amount)return;if(!workerId)return showAdvanceError('Selecciona un trabajador registrado para guardar su identificación correctamente.');
      const db=window.db;
      if(!db?.collection||window.app?.currentUser?.role!=='admin')return showAdvanceError('Se requiere conexión y acceso de administrador para guardar el préstamo.');
      const submitButton=form.querySelector('[type="submit"]');submitButton.disabled=true;
      const day=(date.getDay()+6)%7,dateLabel=new Intl.DateTimeFormat('es-CO',{day:'2-digit',month:'short'}).format(date).replace('.','');
      const collection=db.collection(advancesCollection);form.dataset.pendingAdvanceId=form.dataset.pendingAdvanceId||collection.doc().id;const ref=collection.doc(form.dataset.pendingAdvanceId),now=Date.now(),record={id:ref.id,day,date:dateLabel,dateISO:iso,year:String(date.getFullYear()),worker,workerId,amount,balance:amount,paidAmount:0,abonos:[],note,status:'Pendiente',createdAt:now,updatedAt:now};
      try{await ref.set(record);const existingIndex=advances.findIndex(item=>item.id===record.id);if(existingIndex>=0)advances[existingIndex]=record;else advances.push(record);delete form.dataset.pendingAdvanceId;closeModal('[data-adv-form-modal]');form.reset();updateWeekControls(root);refreshPreview(root,{persistIndicator:true});window.app?.showToast?.('Préstamo guardado y confirmado en Firestore.','success');}
      catch(error){console.error('[PRÉSTAMOS] No se pudo guardar el préstamo.',error);showAdvanceError(`Firestore no confirmó el préstamo (${describeFirestoreError(error)}). No se registró; conserva los datos del formulario e inténtalo de nuevo.`);}
      finally{submitButton.disabled=false;}
    });
    const dateField=root.querySelector('[data-adv-form] [name="date"]');
    dateField?.addEventListener('click',()=>{try{dateField.showPicker?.();}catch(_){/* El navegador puede abrir su selector nativo con el clic del campo. */}});
    document.addEventListener('keydown',event=>{if(event.key!=='Escape'||root.hidden)return;const abono=root.querySelector('[data-adv-abono-modal]'),confirm=root.querySelector('[data-adv-confirm-modal]'),form=root.querySelector('[data-adv-form-modal]'),remove=root.querySelector('[data-adv-delete-modal]'),details=root.querySelector('[data-adv-details-modal]');if(!details.hidden)closeModal('[data-adv-details-modal]');else if(!remove.hidden)closeModal('[data-adv-delete-modal]');else if(!abono.hidden)closeModal('[data-adv-abono-modal]');else if(!confirm.hidden)closeModal('[data-adv-confirm-modal]');else if(!form.hidden)closeModal('[data-adv-form-modal]');else{root.hidden=true;}});
    if(window.lucide)lucide.createIcons({root});return true;
  }

  if(!install()){const observer=new MutationObserver(()=>{if(install())observer.disconnect();});observer.observe(document.body,{childList:true,subtree:true});window.setTimeout(()=>observer.disconnect(),30000);}
})();
