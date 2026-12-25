import {api,scoped} from './api.js';
import {$,$$,esc,key,fullDate,time,modal,closeModal,toast,errorBox,clearError,busy,dateKey,addDays} from './ui.js';

// ТЗ 03.11.2026 «Режим работы»: a month of dates, each open, not open yet or closed.
const WEEK=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const WEEK_FULL=['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'];
const STATUS={open:'Открыто',unset:'Не открыто для бронирования',closed:'Закрыто'};
const monthName=m=>new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${m}-01T12:00:00Z`));
const shiftMonth=(m,n)=>{const [y,mo]=m.split('-').map(Number),d=new Date(Date.UTC(y,mo-1+n,1));return d.toISOString().slice(0,7);};
const lastDay=m=>{const [y,mo]=m.split('-').map(Number);return new Date(Date.UTC(y,mo,0)).getUTCDate();};
const isoDay=d=>new Date(`${d}T12:00:00Z`).getUTCDay()||7;

export function mountSchedule(panel,ctx){
  const zone=ctx.config.studio.timezone,today=dateKey(new Date(),zone);
  const rooms=ctx.config.rooms.filter(r=>r.active);
  const state={month:today.slice(0,7),days:new Map(),template:[],selecting:false,picked:new Set(),generation:0};
  const dayOf=d=>state.days.get(d)||{date:d,status:'unset',closures:[]};
  async function load(){
    const g=++state.generation,from=`${state.month}-01`,to=`${state.month}-${String(lastDay(state.month)).padStart(2,'0')}`;
    try{const r=await api(scoped(`/schedule-days?${new URLSearchParams({from,to})}`));if(g!==state.generation||!panel.isConnected)return;
      state.days=new Map(r.days.map(d=>[d.date,d]));state.template=r.template;draw();}
    catch(e){if(panel.isConnected)panel.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
  }
  function draw(){
    const first=isoDay(`${state.month}-01`),n=lastDay(state.month);
    const cells=Array.from({length:n},(_,i)=>{const date=`${state.month}-${String(i+1).padStart(2,'0')}`,d=dayOf(date),past=date<today;
      return `<button type="button" class="sc-day is-${d.status}${date===today?' is-today':''}${past?' is-past':''}${state.picked.has(date)?' is-picked':''}" data-date="${date}" ${past?'disabled':''} aria-label="${esc(fullDate(`${date}T12:00:00Z`,'UTC'))}: ${esc(STATUS[d.status])}"><strong>${i+1}</strong>${d.status==='open'?`<span>${esc(d.opensAt)}</span><span>${esc(d.closesAt)}</span>`:''}${d.closures?.length?'<i aria-hidden="true"></i>':''}${d.rooms?.length?`<em class="sc-rooms" title="Отдельные настройки залов: ${d.rooms.length}">${d.rooms.length} ${d.rooms.length===1?'зал':'зала'}</em>`:''}</button>`;}).join('');
    panel.innerHTML=`<section class="paper-card sc"><div class="sc-head"><button type="button" class="round-btn" id="sc-prev" aria-label="Предыдущий месяц">‹</button><h2>${esc(monthName(state.month))}</h2><button type="button" class="round-btn" id="sc-next" aria-label="Следующий месяц">›</button><button type="button" class="secondary small" id="sc-now">Текущий месяц</button></div>
      <div class="sc-week">${WEEK.map(w=>`<span>${w}</span>`).join('')}</div><div class="sc-grid"><span style="grid-column:span ${first-1};display:${first>1?'block':'none'}"></span>${cells}</div>
      <div class="sc-legend"><span><i class="is-open"></i>Открыто</span><span><i class="is-unset"></i>Не открыто для бронирования</span><span><i class="is-closed"></i>Закрыто</span></div></section>
      <section class="paper-card"><h2>Массовая настройка</h2><div class="sc-actions"><button type="button" class="secondary" id="sc-fill">Заполнить по графику</button><button type="button" class="secondary" id="sc-select" aria-pressed="${state.selecting}">${state.selecting?'Закончить выбор':'Выбрать дни'}</button><button type="button" class="secondary" id="sc-template">Стандартный график</button></div>
      ${state.selecting?`<div class="sc-bulk"><p class="small muted">Выбрано дней: ${state.picked.size}</p><div class="sc-actions"><button type="button" class="primary" id="sc-open" ${state.picked.size?'':'disabled'}>Открыть по графику</button><button type="button" class="secondary" id="sc-close" ${state.picked.size?'':'disabled'}>Закрыть</button><button type="button" class="secondary" id="sc-copy" ${state.picked.size?'':'disabled'}>Скопировать день</button></div></div>`:''}</section>`;
    $('#sc-prev').onclick=()=>{state.month=shiftMonth(state.month,-1);load();};$('#sc-next').onclick=()=>{state.month=shiftMonth(state.month,1);load();};$('#sc-now').onclick=()=>{state.month=today.slice(0,7);load();};
    $$('.sc-day',panel).forEach(b=>b.onclick=()=>{const date=b.dataset.date;if(state.selecting){state.picked.has(date)?state.picked.delete(date):state.picked.add(date);draw();}else openDay(date);});
    $('#sc-select').onclick=()=>{state.selecting=!state.selecting;if(!state.selecting)state.picked.clear();draw();};
    $('#sc-fill').onclick=fillDialog;$('#sc-template').onclick=templateDialog;
    $('#sc-open')?.addEventListener('click',()=>submit({dates:[...state.picked],status:'open',useTemplate:true,bulk:true}));
    $('#sc-close')?.addEventListener('click',()=>submit({dates:[...state.picked],status:'closed',bulk:true}));
    $('#sc-copy')?.addEventListener('click',copyDialog);
  }
  // Saves; a warning about edited dates or existing rentals asks first.
  async function submit(body,{onDone,path='/schedule-days'}={}){
    let r;try{r=await api(scoped(path),{method:'POST',body});}catch(e){toast(e.message);return false;}
    if(r.needsConfirmation){
      if(r.edited?.length){const d=modal('Есть измененные вручную даты',`<p>Дат с индивидуальными настройками: ${r.edited.length}. Перезаписать их?</p><div class="dialog-footer"><button class="secondary" type="button" id="sc-skip">Пропустить их</button><button class="primary" type="button" id="sc-over">Перезаписать</button></div>`);
        d.querySelector('#sc-skip').onclick=()=>submit({...body,overwriteEdited:false},{onDone});d.querySelector('#sc-over').onclick=()=>submit({...body,overwriteEdited:true},{onDone});return false;}
      const d=modal('Есть бронирования',`<p>Изменение затрагивает бронирований: ${r.conflicts.length}. Они не отменятся и останутся занятыми, оплаты не изменятся. Проверьте и урегулируйте их отдельно.</p><ul class="sc-conflicts">${r.conflicts.map(c=>`<li><a href="#/bookings/${esc(c.id)}">${esc(fullDate(c.startsAt,zone))}, ${time(c.startsAt,zone)}–${time(c.endsAt,zone)} · ${esc(c.roomName)} · ${esc(c.holder)}</a></li>`).join('')}</ul><div class="dialog-footer"><button class="secondary" type="button" id="sc-no">Отмена</button><button class="primary" type="button" id="sc-yes">Все равно сохранить</button></div>`);
      d.querySelector('#sc-no').onclick=closeModal;d.querySelector('#sc-yes').onclick=()=>submit({...body,confirmConflicts:true},{onDone,path});return false;}
    closeModal();toast(r.skipped?`Сохранено дней: ${r.saved}, пропущено: ${r.skipped}.`:'Сохранено.');state.picked.clear();state.selecting=false;await load();onDone?.();return true;
  }
  function openDay(date){
    const d=dayOf(date),week=state.template.find(t=>t.isoWeekday===isoDay(date));let closures=(d.closures||[]).map(c=>({start:c.start,end:c.end}));
    const row=(c,i)=>`<div class="sc-closure" data-i="${i}"><label>Начало<input type="time" data-f="start" value="${esc(c.start)}" required></label><label>Конец<input type="time" data-f="end" value="${esc(c.end)}" required></label><button type="button" class="round-btn" data-del="${i}" aria-label="Удалить интервал">×</button></div>`;
    modal(fullDate(`${date}T12:00:00Z`,'UTC'),`<form id="sc-form" class="compact-form"><label>Статус дня<select name="status">${Object.entries(STATUS).map(([k,l])=>`<option value="${k}" ${k===d.status?'selected':''}>${l}</option>`).join('')}</select></label><div id="sc-open-fields"><div class="two-fields"><label>Начало<input type="time" name="opensAt" value="${esc(d.opensAt||week?.opensAt||'10:00')}"></label><label>Конец<input type="time" name="closesAt" value="${esc(d.closesAt||week?.closesAt||'22:00')}"></label></div><h3 class="small">Дополнительные интервалы закрытия</h3><div id="sc-closures"></div><button type="button" class="text-button" id="sc-add">+ Добавить интервал закрытия</button></div>${d.rooms?.length?`<p class="small muted">Сохранение дня применится ко всем залам: отдельные настройки залов (${d.rooms.length}) сбросятся.</p>`:''}<div class="error" id="sc-error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="sc-cancel">Отмена</button><button class="primary" type="submit">Сохранить для всех залов</button></div></form>
      <section class="sc-room-list"><h3 class="small">Отдельные залы</h3><p class="small muted">Открыть, закрыть или задать свое время одному залу. Остальные залы не изменятся.</p>${rooms.map(r=>{const own=(d.rooms||[]).find(x=>x.roomCode===r.code);return `<button type="button" class="sc-room" data-room="${esc(r.code)}"><strong>${esc(r.name)}</strong><span class="small ${own?'':'muted'}">${own?own.status==='open'?`${esc(own.opensAt)}–${esc(own.closesAt)}`:'Закрыт':d.status==='open'?`Как у студии · ${esc(d.opensAt)}–${esc(d.closesAt)}`:'Как у студии'}</span><span class="chev">›</span></button>`;}).join('')}</section>`);
    $$('.sc-room').forEach(b=>b.onclick=()=>openRoom(date,b.dataset.room));
    const f=$('#sc-form'),box=$('#sc-closures');
    const collect=()=>{closures=$$('.sc-closure',box).map(x=>({start:x.querySelector('[data-f=start]').value,end:x.querySelector('[data-f=end]').value}));};
    const paint=()=>{box.innerHTML=closures.map(row).join('');$$('[data-del]',box).forEach(b=>b.onclick=()=>{collect();closures.splice(Number(b.dataset.del),1);paint();});};
    const sync=()=>{$('#sc-open-fields').hidden=f.elements.status.value!=='open';};
    f.elements.status.onchange=sync;sync();paint();
    $('#sc-add').onclick=()=>{collect();closures.push({start:'14:00',end:'15:00'});paint();};$('#sc-cancel').onclick=closeModal;
    f.onsubmit=async e=>{e.preventDefault();collect();const status=f.elements.status.value;
      if(status==='open'&&f.elements.opensAt.value>=f.elements.closesAt.value){errorBox($('#sc-error'),new Error('Время закрытия должно быть позже открытия.'));return;}clearError($('#sc-error'));
      await submit({dates:[date],status,...(status==='open'?{opensAt:f.elements.opensAt.value,closesAt:f.elements.closesAt.value,closures}:{})});};
  }
  // ТЗ 20.11.2026: one room on one date.
  function openRoom(date,code){
    const d=dayOf(date),room=rooms.find(r=>r.code===code),own=(d.rooms||[]).find(x=>x.roomCode===code),week=state.template.find(t=>t.isoWeekday===isoDay(date));
    const current=own?own.status:'studio';
    modal(`${room.name} · ${fullDate(`${date}T12:00:00Z`,'UTC')}`,`<form id="sc-room-form" class="compact-form"><fieldset class="sc-room-mode"><legend class="sr-only">Режим зала</legend>
      <label class="check-row"><input type="radio" name="mode" value="studio" ${current==='studio'?'checked':''}><span>Как у студии${d.status==='open'?` (${esc(d.opensAt)}–${esc(d.closesAt)})`:d.status==='closed'?' (закрыто)':' (день не открыт)'}</span></label>
      <label class="check-row"><input type="radio" name="mode" value="open" ${current==='open'?'checked':''}><span>Свое время</span></label>
      <label class="check-row"><input type="radio" name="mode" value="closed" ${current==='closed'?'checked':''}><span>Закрыт на этот день</span></label></fieldset>
      <div class="two-fields" id="sc-room-hours"><label>Начало<input type="time" name="opensAt" value="${esc(own?.opensAt||d.opensAt||week?.opensAt||'10:00')}"></label><label>Конец<input type="time" name="closesAt" value="${esc(own?.closesAt||d.closesAt||week?.closesAt||'22:00')}"></label></div>
      <div class="error" id="sc-room-error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="sc-room-no">Отмена</button><button class="primary" type="submit">Сохранить</button></div></form>`);
    const f=$('#sc-room-form'),sync=()=>{$('#sc-room-hours').hidden=f.elements.mode.value!=='open';};
    $$('[name=mode]',f).forEach(x=>x.onchange=sync);sync();$('#sc-room-no').onclick=closeModal;
    f.onsubmit=async e=>{e.preventDefault();const status=f.elements.mode.value;
      if(status==='open'&&f.elements.opensAt.value>=f.elements.closesAt.value){errorBox($('#sc-room-error'),new Error('Время закрытия должно быть позже открытия.'));return;}clearError($('#sc-room-error'));
      await submit({date,roomCode:code,status,...(status==='open'?{opensAt:f.elements.opensAt.value,closesAt:f.elements.closesAt.value}:{})},{path:'/schedule-room-day'});};
  }
  function fillDialog(){
    const from=`${state.month}-01`<today?today:`${state.month}-01`,to=`${state.month}-${String(lastDay(state.month)).padStart(2,'0')}`;
    modal('Заполнить по графику',`<form id="sc-fill-form" class="compact-form"><p class="small muted">Выбранные даты откроются для бронирования по стандартному графику. Остальные будущие даты останутся закрытыми для записи.</p><div class="two-fields"><label>С<input type="date" name="from" min="${today}" value="${from}" required></label><label>По<input type="date" name="to" min="${today}" value="${to}" required></label></div><div class="error" id="sc-fill-error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="sc-fill-no">Отмена</button><button class="primary" type="submit">Открыть даты</button></div></form>`);
    $('#sc-fill-no').onclick=closeModal;$('#sc-fill-form').onsubmit=e=>{e.preventDefault();const f=e.currentTarget,dates=[];for(let d=f.elements.from.value;d<=f.elements.to.value&&dates.length<400;d=addDays(d,1))dates.push(d);
      if(!dates.length){errorBox($('#sc-fill-error'),new Error('Проверьте даты.'));return;}submit({dates,status:'open',useTemplate:true,bulk:true});};
  }
  function copyDialog(){
    modal('Скопировать настройки дня',`<form id="sc-copy-form" class="compact-form"><label>Какой день скопировать<input type="date" name="source" required></label><p class="small muted">Настройки перейдут на выбранные дни: ${state.picked.size}.</p><div class="error" id="sc-copy-error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="sc-copy-no">Отмена</button><button class="primary" type="submit">Скопировать</button></div></form>`);
    $('#sc-copy-no').onclick=closeModal;$('#sc-copy-form').onsubmit=async e=>{e.preventDefault();const source=e.currentTarget.elements.source.value;
      try{const r=await api(scoped(`/schedule-days?${new URLSearchParams({from:source,to:source})}`)),d=r.days[0]||{status:'unset'};
        await submit({dates:[...state.picked],status:d.status,bulk:true,...(d.status==='open'?{opensAt:d.opensAt,closesAt:d.closesAt,closures:d.closures.map(c=>({start:c.start,end:c.end}))}:{})});}
      catch(error){errorBox($('#sc-copy-error'),error);}};
  }
  function templateDialog(){
    const rows=WEEK_FULL.map((name,i)=>{const t=state.template.find(x=>x.isoWeekday===i+1)||{};return `<div class="sc-template" data-day="${i+1}"><strong>${name}</strong><input type="time" data-f="opensAt" value="${esc(t.opensAt||'10:00')}" aria-label="${name}: начало"><input type="time" data-f="closesAt" value="${esc(t.closesAt||'22:00')}" aria-label="${name}: конец"><label class="check-row"><input type="checkbox" data-f="closed" ${t.closed?'checked':''}><span>Выходной</span></label></div>`;}).join('');
    modal('Стандартный график',`<form id="sc-t-form" class="compact-form"><p class="small muted">Шаблон для массового заполнения. Сам по себе он никакие даты не открывает.</p>${rows}<div class="error" id="sc-t-error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="sc-t-no">Отмена</button><button class="primary" type="submit">Сохранить</button></div></form>`);
    $('#sc-t-no').onclick=closeModal;$('#sc-t-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);
      const week=$$('.sc-template',f).map(r=>{const closed=r.querySelector('[data-f=closed]').checked;return {isoWeekday:Number(r.dataset.day),closed,...(closed?{}:{opensAt:r.querySelector('[data-f=opensAt]').value,closesAt:r.querySelector('[data-f=closesAt]').value})};});
      try{const r=await api(scoped('/schedule-template'),{method:'PUT',body:{week}});state.template=r.template;closeModal();toast('График сохранен.');}catch(error){errorBox($('#sc-t-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  load();
}
