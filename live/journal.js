import {api,scoped} from './api.js';
import {$,$$,esc,time,dateKey,option,modal,closeModal,toast,errorBox,clearError,busy} from './ui.js';
import {createAuditFormat} from './audit-format.js';

// ТЗ 25.12.2026: «Журнал действий» — one compact card per operation, by day, with «Было → Стало», and the owner's
// «Отменить действие» / «Исправить» from the journal, a rental's card or a trainer's history.
const KEEP='sol-correction';
const LINKS={booking:'Открыть бронь',subscription:'Открыть абонемент',account:'Открыть карточку тренера',wallet:'Открыть карточку тренера'};
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;
/** The mark an undone or corrected entry carries; `e.correction` — {kind,byName?,at,reason?}. */
export function correctionMark(c,zone){
  if(!c)return '';
  const at=`${new Intl.DateTimeFormat('ru-RU',{timeZone:zone,day:'numeric',month:'long'}).format(new Date(c.at))}, ${time(c.at,zone)}`;
  return `<p class="jr-mark is-${esc(c.kind)}"><b>${c.kind==='undone'?'Действие отменено':'Исправлено'}</b><span>${c.byName?`${esc(c.byName)} · `:''}${esc(at)}</span>${c.reason?`<span class="jr-reason">${esc(c.reason)}</span>`:''}</p>`;
}
export const correctionButtons=e=>e.canUndo||e.canCorrect?`<div class="jr-actions">${e.canUndo?`<button type="button" class="secondary small" data-jr-undo="${esc(e.id)}">Отменить действие</button>`:''}${e.canCorrect?`<button type="button" class="${e.canUndo?'text-button':'secondary'} small" data-jr-correct="${esc(e.id)}">Исправить</button>`:''}</div>`:'';

export function createJournal(ctx){
  const zone=ctx.config.studio.timezone,fmt=createAuditFormat(zone);
  const day=v=>new Intl.DateTimeFormat('ru-RU',{timeZone:zone,day:'numeric',month:'long'}).format(new Date(v));
  const dayTitle=k=>cap(new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${k}T12:00:00Z`)));
  const date=v=>new Intl.DateTimeFormat('ru-RU',{timeZone:zone,day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(v));
  const table=rows=>`<dl class="jr-diff">${rows.map(x=>`<div><dt>${esc(x.label)}</dt><dd>${'was' in x?`<s>${esc(x.was||'—')}</s><i aria-label="стало">→</i><b>${esc(x.now||'—')}</b>`:esc(x.now)}</dd></div>`).join('')}</dl>`;

  // ---- Undo: what exactly will change, then the reason ----
  async function undoDialog(id,done){
    let alive=true;modal('Отменить действие','<p role="status">Проверяем, что изменится…</p>',{onClose:()=>{alive=false;}});
    let p;try{p=await api(scoped(`/audit-log/${id}/undo`));}catch(e){if(alive)$('#dialog-body').insertAdjacentHTML('beforeend',`<div class="error" role="alert">${esc(e.message)}</div>`);return;}
    if(!alive)return;
    const e=p.entry,head=`<p class="jr-what"><strong>${esc(e.label)}</strong><span class="small muted">${esc(day(e.createdAt))}, ${time(e.createdAt,zone)} · ${esc(e.actorName)}</span></p>`;
    if(p.blocked){const b=p.blocked;
      modal('Отменить сразу не получится',`${head}<p class="notice">${esc(b.message)}</p><div class="dialog-footer">${e.canCorrect?`<button type="button" class="${b.entryId?'secondary':'primary'}" id="jr-fix">Исправить вручную</button>`:'<button type="button" class="secondary" data-close>Закрыть</button>'}${b.entryId?'<button type="button" class="primary" id="jr-next">Посмотреть более позднее действие</button>':''}</div>`);
      $('#jr-next')?.addEventListener('click',()=>undoDialog(b.entryId,done));$('#jr-fix')?.addEventListener('click',()=>correctDialog(id,done));return;}
    const groups=[...new Set(p.changes.map(c=>c.group))];
    modal('Отменить действие',`<form id="jr-form">${head}
      <h3 class="jr-h">Что изменится</h3>${groups.map(g=>`<section class="jr-group">${groups.length>1?`<h4>${esc(g)}</h4>`:''}${table(p.changes.filter(c=>c.group===g).map(c=>({label:c.label,was:c.from,now:c.to})))}</section>`).join('')}
      ${p.keeps?.length?`<p class="small muted">Без изменений: ${p.keeps.map(k=>`${esc(k.label.toLowerCase())} — ${esc(k.value)}`).join(', ')}.</p>`:''}
      ${p.warnings?.length?`<div class="notice jr-warn"><strong>Обратите внимание</strong><ul>${p.warnings.map(w=>`<li>${esc(w)}</li>`).join('')}</ul></div>`:''}
      <label>Причина<textarea name="reason" required minlength="3" maxlength="500" rows="2"></textarea></label>
      <p class="small muted">Запись останется в журнале с отметкой «Действие отменено».</p><div class="error" id="jr-error" hidden></div>
      <div class="dialog-footer"><button type="button" class="secondary" data-close>Не отменять</button><button type="submit" class="primary">Отменить действие</button></div></form>`);
    $('#jr-form').onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget;if(f.getAttribute('aria-busy')==='true')return;busy(f,true);clearError($('#jr-error'));
      try{await api(scoped(`/audit-log/${id}/undo`),{method:'POST',body:{reason:f.elements.reason.value.trim(),signature:p.signature}});closeModal();toast('Действие отменено.');done?.();}
      // Something changed after the preview: show the new one instead of applying the old.
      catch(error){if(error.code==='UNDO_CHANGED'){toast(error.message);undoDialog(id,done);return;}errorBox($('#jr-error'),error);if(f.isConnected)busy(f,false);}};
  }

  // ---- Correct by hand: the owner makes the right operations, then links them to the entry ----
  const read=()=>{try{return JSON.parse(sessionStorage.getItem(KEEP)||'null');}catch{return null;}};
  async function correctDialog(id,done){
    let p;try{p=await api(scoped(`/audit-log/${id}/undo`));}catch(e){toast(e.message);return;}
    const e=p.entry;
    modal('Исправить вручную',`<form id="jr-cform"><p class="jr-what"><strong>${esc(e.label)}</strong><span class="small muted">${esc(day(e.createdAt))}, ${time(e.createdAt,zone)} · ${esc(e.actorName)}</span></p>
      <ol class="jr-steps"><li>Откроется карточка — внесите правильные данные обычными кнопками.</li><li>Нажмите «Готово» внизу экрана: ваши изменения привяжутся к этой записи, она получит отметку «Исправлено».</li></ol>
      <label>Причина<textarea name="reason" required minlength="3" maxlength="500" rows="2"></textarea></label><div class="dialog-footer"><button type="button" class="secondary" data-close>Закрыть</button><button type="submit" class="primary">Перейти к исправлению</button></div></form>`);
    $('#jr-cform').onsubmit=ev=>{ev.preventDefault();
      try{sessionStorage.setItem(KEEP,JSON.stringify({id,label:e.label,since:p.now,reason:ev.currentTarget.elements.reason.value.trim()}));}catch{}
      closeModal();strip(done);openObject(e.entityType,e.entityId);};
  }
  function strip(done){
    $('#jr-strip')?.remove();const s=read();if(!s)return;
    document.body.insertAdjacentHTML('beforeend',`<div class="jr-strip" id="jr-strip" role="region" aria-label="Исправление записи журнала"><span>Исправляем: <b>${esc(s.label)}</b></span><span class="jr-strip-btns"><button type="button" class="text-button" id="jr-drop">Прервать</button><button type="button" class="primary small" id="jr-done">Готово</button></span></div>`);
    const end=()=>{try{sessionStorage.removeItem(KEEP);}catch{}$('#jr-strip')?.remove();};
    $('#jr-drop').onclick=()=>{end();toast('Запись осталась без отметки. Внесённые изменения сохранены.');};
    $('#jr-done').onclick=async ev=>{const b=ev.currentTarget;b.disabled=true;
      try{await api(scoped(`/audit-log/${s.id}/correct`),{method:'POST',body:{reason:s.reason,since:s.since}});end();toast('Запись отмечена как исправленная.');done?.();ctx.refresh?.();}
      catch(e){b.disabled=false;toast(e.message);}};
  }
  function openObject(type,id){
    if(type==='booking')return ctx.openDetail(id);
    if(type==='subscription')return ctx.openSubscription?.(id);
    if(type==='account'||type==='wallet')location.hash=`#/trainers/${id}`;
    else if(type==='gift_discount')location.hash='#/discounts';
  }
  function bind(root,done){
    $$('[data-jr-undo]',root).forEach(b=>b.onclick=()=>undoDialog(b.dataset.jrUndo,done));
    $$('[data-jr-correct]',root).forEach(b=>b.onclick=()=>correctDialog(b.dataset.jrCorrect,done));
    $$('[data-jr-open]',root).forEach(b=>b.onclick=()=>openObject(b.dataset.type,b.dataset.jrOpen));
  }

  // ---- Cards ----
  const LEAD=['status','startsAt','roomName','clientCount','durationMinutes','chargeMinor','paidMinor','expiresOn','depositMinor','balanceDueMinor'];
  function rowsOf(e){
    const u=e.after?.undo;if(u?.changes)return u.changes.map(c=>({label:c.label,was:c.from,now:c.to}));
    // The most telling fields first: the card shows two, the rest are in «Подробнее».
    const drop=o=>{const x={...o};for(const k of ['roomCode','endsAt','trainerPhone4','updatedAt'])delete x[k];return x;},b=drop(e.before),a=drop(e.after),all=[];
    const order=[...LEAD,...Object.keys({...b,...a}).filter(k=>!LEAD.includes(k))];
    const short=v=>`${new Intl.DateTimeFormat('ru-RU',{timeZone:zone,day:'2-digit',month:'2-digit'}).format(new Date(v))} в ${time(v,zone)}`;
    for(const k of order){if(k==='startsAt'&&b.startsAt&&a.startsAt){if(b.startsAt!==a.startsAt)all.push({label:'Начало',was:short(b.startsAt),now:short(a.startsAt)});continue;}const r=fmt.changes(k in b?{[k]:b[k]}:{},k in a?{[k]:a[k]}:{});all.push(...r);}
    return all;
  }
  function lines(e){
    const x={...(e.before||{}),...(e.after||{})},holder=x.trainerName||x.guestName,p4=x.trainerPhone4||e.entityPhone4;
    const who=holder?`${holder}${p4?` · ${p4}`:''}`:e.entityName&&e.entityName!==e.actorName?`${e.entityName}${e.entityPhone4?` · ${e.entityPhone4}`:''}`:'';
    const what=x.startsAt?[x.roomName||x.room,date(x.startsAt),`${time(x.startsAt,zone)}${x.endsAt?`–${time(x.endsAt,zone)}`:''}`].filter(Boolean).join(' · '):[x.roomName||x.room,e.entityType==='subscription'?x.name:''].filter(Boolean).join(' · ');
    return [who,what].filter(Boolean);
  }
  const title=e=>e.after?.undo?`${e.action==='action.undone'?'Отменено':'Исправлено'}: ${(e.after.undo.label||'').replace(/^./,c=>c.toLowerCase())}`:e.label;
  function card(group){
    const main=group.find(e=>e.action==='action.undone'||e.action==='action.corrected')||group.find(e=>e.canUndo)||group.find(e=>e.entityType==='booking')||group[0],rest=group.filter(e=>e!==main);
    const rows=rowsOf(main),changed=rows.filter(r=>'was' in r),shown=changed.slice(0,2),more=rows.filter(r=>!shown.includes(r)),undo=main.after?.undo;
    // The object line itself opens the rental, the subscription or the trainer.
    const about=lines(main),open=LINKS[main.entityType]&&main.entityId?LINKS[main.entityType]:'',subject=about.map((l,i)=>open&&i===about.length-1?`<button type="button" class="jr-open" data-jr-open="${esc(main.entityId)}" data-type="${esc(main.entityType)}" title="${open}"><span>${esc(l)}</span><span aria-hidden="true">›</span></button>`:`<p class="jr-line">${esc(l)}</p>`).join('')||(open?`<button type="button" class="jr-open" data-jr-open="${esc(main.entityId)}" data-type="${esc(main.entityType)}"><span>${open}</span><span aria-hidden="true">›</span></button>`:'');
    const hide=main.canHide?`<button type="button" class="text-button small" data-hide="${esc(main.id)}">Убрать из журнала</button>`:'';
    return `<article class="jr-card${main.correction?' is-closed':''}" data-entry="${esc(main.id)}"><p class="jr-top"><time>${time(main.createdAt,zone)}</time> · ${esc(main.actorName)}</p>
      <h4>${esc(title(main))}</h4>${subject}
      ${shown.map(r=>`<p class="jr-change"><span class="muted">${esc(r.label)}:</span> <s>${esc(r.was||'—')}</s> <i aria-label="стало">→</i> <b>${esc(r.now||'—')}</b></p>`).join('')}
      ${undo?.reason?`<p class="small muted">Причина: ${esc(undo.reason)}</p>`:''}${correctionMark(main.correction,zone)}
      ${more.length||rest.length||main.details||hide?`<details><summary>Подробнее</summary>${main.details?`<p class="small">${esc(main.details)}</p>`:''}${more.length?table(more):''}${rest.length?`<p class="jr-with">В той же операции</p>${rest.map(e=>`<div class="jr-rest"><strong>${esc(title(e))}</strong>${lines(e).map(l=>`<p class="jr-line">${esc(l)}</p>`).join('')}${table(rowsOf(e))}${correctionMark(e.correction,zone)}${e.canUndo?correctionButtons({...e,canCorrect:false}):''}</div>`).join('')}`:''}${undo?.operations?.length?`<p class="jr-with">Чем исправлено</p><ul class="small">${undo.operations.map(o=>`<li>${esc(o.label||o)}</li>`).join('')}</ul>`:''}<p class="small muted">${esc(fmt.actor(main))}</p>${hide}</details>`:''}
      <div class="jr-foot">${correctionButtons(main)}</div></article>`;
  }

  // ---- The page ----
  async function mount(container,{alive,actors,owner}){
    const today=dateKey(new Date(),zone);let cursor=null,entries=[],generation=0,filters={from:today,to:today};
    container.innerHTML=`<section class="page-heading"><div><h1>Журнал действий</h1><p class="muted">Кто, когда и что изменил. По умолчанию — текущий день.</p></div></section><div class="subscription-filters audit-filters"><label>С<input type="date" id="audit-from" value="${today}"></label><label>По<input type="date" id="audit-to" value="${today}"></label><label>Администратор<select id="audit-actor">${option('','Все')}${actors.map(a=>option(a.id,a.name)).join('')}</select></label><label>Операции<select id="audit-finance">${option('','Все')}${option('yes','Финансовые')}${option('no','Нефинансовые')}</select></label><label>Тренер<select id="audit-trainer">${option('','Все')}${ctx.trainers.map(t=>option(t.id,t.name)).join('')}</select></label><label>Раздел<select id="audit-type">${option('','Все')}${option('booking','Брони')}${option('subscription','Абонементы')}${option('wallet','Депозиты')}${option('account','Аккаунты')}${option('settings','Настройки')}${option('reply_template','Шаблоны')}${option('communication','Сообщения')}${option('room_block','Закрытое время')}</select></label>${owner?'<label class="check-row"><input type="checkbox" id="audit-hidden"><span>Убранные записи</span></label>':''}</div><div class="jr-list" id="audit-list"></div><p id="audit-status" role="status" class="muted"></p><button class="secondary" id="audit-more" hidden>Показать ещё</button>`;
    const list=$('#audit-list'),again=()=>load(true,true);
    const draw=()=>{const days=new Map();
      for(const e of entries){const k=dateKey(e.createdAt,zone),g=e.groupKey||e.id;if(!days.has(k))days.set(k,new Map());const m=days.get(k);if(!m.has(g))m.set(g,[]);m.get(g).push(e);}
      list.innerHTML=[...days].map(([k,m])=>`<section class="jr-day"><h3>${esc(dayTitle(k))}</h3>${[...m.values()].map(card).join('')}</section>`).join('');bind(list,again);
      $$('[data-hide]',list).forEach(b=>b.onclick=()=>{modal('Убрать запись?','<p>Запись исчезнет из списка, но защищённая история сохранится.</p><div class="dialog-footer"><button class="secondary" type="button" data-close>Отмена</button><button class="primary" type="button" id="ah-yes">Убрать</button></div>');$('#ah-yes').onclick=async()=>{try{await api(scoped(`/audit-log/${b.dataset.hide}/hide`),{method:'POST',body:{}});closeModal();again();}catch(e){toast(e.message);}};});};
    const load=async(reset,quiet=false)=>{const gen=++generation;if(reset){cursor=null;if(!quiet){entries=[];list.innerHTML='';}}if(!quiet)$('#audit-status').textContent='Загружаем…';
      try{const r=await api(scoped(`/audit-log?${new URLSearchParams({...Object.fromEntries(Object.entries(filters).filter(([,v])=>v)),...(cursor?{cursor}:{})})}`));if(!alive()||gen!==generation)return;
        entries=reset?r.entries:[...entries,...r.entries];cursor=r.nextCursor;draw();$('#audit-more').hidden=!cursor;$('#audit-status').textContent=entries.length?'':'За выбранное время записей нет.';}
      catch(e){if(alive()&&gen===generation)$('#audit-status').textContent=e.message;}};
    const on=(id,name)=>{$(id).onchange=e=>{filters[name]=e.target.value;load(true);};};on('#audit-type','entityType');on('#audit-from','from');on('#audit-to','to');on('#audit-actor','actorId');on('#audit-finance','finance');on('#audit-trainer','trainerId');
    $('#audit-hidden')?.addEventListener('change',e=>{filters.hidden=e.target.checked?'1':'';load(true);});$('#audit-more').onclick=()=>load(false);load(true);
  }
  // A correction started before the page was reloaded is still open.
  if(read())strip();
  return {mount,bind,undo:undoDialog,correct:correctDialog};
}
