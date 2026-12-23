import {api,scoped} from './api.js';
import {$,$$,esc,option,modal,closeModal,toast,errorBox,busy,dateKey,addDays} from './ui.js';

// ТЗ 16.11.2026: «Расписание администраторов» — one month calendar of shifts.
// The owner adds, changes and removes shifts; administrators only look.
const MONTHS=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const WEEK=['ПН','ВТ','СР','ЧТ','ПТ','СБ','ВС'];
const addMonths=(ym,n)=>{const [y,m]=ym.split('-').map(Number);const d=new Date(Date.UTC(y,m-1+n,1));return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}`;};
const daysIn=ym=>{const [y,m]=ym.split('-').map(Number);return new Date(Date.UTC(y,m,0)).getUTCDate();};

export function createShifts(ctx){
  const zone=ctx.config.studio.timezone;
  const state={month:dateKey(new Date(),zone).slice(0,7),selected:dateKey(new Date(),zone),data:null};
  const hm=iso=>new Intl.DateTimeFormat('ru-RU',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(iso));
  const dayTitle=d=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',weekday:'long',timeZone:'UTC'}).format(new Date(`${d}T12:00:00Z`));
  const first=n=>String(n||'').trim().split(/\s+/)[0];
  // ТЗ 22.11.2026: every administrator keeps one soft colour (set on the server).
  const tone=s=>s.color==null?'':` sh-c${s.color}`;
  let host=null;

  async function mount(container){
    host=container;
    container.innerHTML=`<section class="page-heading"><div><p class="eyebrow">НАСТРОЙКИ</p><h1>Расписание администраторов</h1><p class="muted">Смены всей команды. Изменять расписание может только владелец; администратор получает уведомление о своей смене и напоминание накануне в 20:00.</p></div></section><div id="sh-month"></div><div id="sh-day"></div>`;
    await load();
  }
  async function load(){
    const from=`${state.month}-01`,to=`${state.month}-${String(daysIn(state.month)).padStart(2,'0')}`;
    try{state.data=await api(scoped(`/admin-shifts?${new URLSearchParams({from,to})}`));}catch(e){if(host?.isConnected)$('#sh-month').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
    draw();
  }
  const ofDay=d=>(state.data?.shifts||[]).filter(s=>dateKey(s.startsAt,zone)===d);
  function draw(){
    if(!host?.isConnected)return;
    const [y,m]=state.month.split('-').map(Number),lead=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7,today=dateKey(new Date(),zone);
    const cells=Array.from({length:lead},()=>'<span class="sh-cell is-empty"></span>').concat(Array.from({length:daysIn(state.month)},(_,i)=>{const d=`${state.month}-${String(i+1).padStart(2,'0')}`,list=ofDay(d);
      return `<button type="button" class="sh-cell${d===state.selected?' is-selected':''}${d===today?' is-today':''}" data-day="${d}" aria-label="${esc(dayTitle(d))}${list.length?`, смен: ${list.length}`:''}"><span class="sh-num">${i+1}</span>${list.slice(0,3).map(s=>`<span class="sh-chip${tone(s)}">${esc(first(s.name))} ${hm(s.startsAt)}–${hm(s.endsAt)}</span>`).join('')}${list.length>3?`<span class="sh-more">+${list.length-3}</span>`:''}</button>`;}));
    const legend=(state.data?.colors||[]).filter(c=>(state.data?.shifts||[]).some(s=>s.userId===c.userId));
    $('#sh-month').innerHTML=`<section class="card sh-card"><div class="tc-month-head"><button type="button" class="tc-nav" data-m="-1" aria-label="Предыдущий месяц">‹</button><strong>${MONTHS[m-1]} ${y} г.</strong><button type="button" class="tc-nav" data-m="1" aria-label="Следующий месяц">›</button></div><div class="sh-week">${WEEK.map(w=>`<span>${w}</span>`).join('')}</div><div class="sh-grid">${cells.join('')}</div>${legend.length?`<div class="sh-legend">${legend.map(c=>`<span class="sh-key sh-c${c.color}">${esc(c.name)}</span>`).join('')}</div>`:''}</section>`;
    $$('[data-m]').forEach(b=>b.onclick=()=>{state.month=addMonths(state.month,Number(b.dataset.m));state.selected=`${state.month}-01`;load();});
    $$('[data-day]').forEach(b=>b.onclick=()=>{state.selected=b.dataset.day;draw();});
    const list=ofDay(state.selected),edit=state.data?.canEdit;
    $('#sh-day').innerHTML=`<div class="day-head"><div><h2>${esc(dayTitle(state.selected))}</h2><p class="small muted">${list.length?`Смен: ${list.length}`:'Смен нет'}</p></div></div>
      ${list.length?`<ul class="session-lines sh-list">${list.map(s=>`<li class="session-line sh-line${tone(s)}"><span><strong>${esc(s.name)}</strong><span class="small muted">${hm(s.startsAt)}–${hm(s.endsAt)}${s.note?` · ${esc(s.note)}`:''}</span></span>${edit?`<span class="sh-actions"><button type="button" class="text-button" data-edit="${esc(s.id)}">Изменить</button><button type="button" class="text-button danger-text" data-del="${esc(s.id)}">Удалить</button></span>`:''}</li>`).join('')}</ul>`:''}
      ${edit?'<button type="button" class="primary big" id="sh-add">Добавить смену</button>':''}`;
    $('#sh-add')?.addEventListener('click',()=>form(null));
    $$('[data-edit]').forEach(b=>b.onclick=()=>form(list.find(s=>s.id===b.dataset.edit)));
    $$('[data-del]').forEach(b=>b.onclick=()=>remove(list.find(s=>s.id===b.dataset.del)));
  }
  function form(shift){
    const staff=state.data?.staff||[],d=shift?dateKey(shift.startsAt,zone):state.selected;
    modal(shift?'Изменить смену':'Новая смена',`<form id="sh-form"><label>Администратор<select name="userId" required>${staff.map(m=>option(m.id,m.phone4?`${m.name} · ${m.phone4}`:m.name,m.id===shift?.userId)).join('')}</select></label><label>Дата<input type="date" name="date" required value="${esc(d)}"></label><div class="two-fields"><label>Начало<input type="time" name="start" required value="${esc(shift?hm(shift.startsAt):'10:00')}"></label><label>Окончание<input type="time" name="end" required value="${esc(shift?hm(shift.endsAt):'22:00')}"></label></div><label>Комментарий <span class="optional">необязательно</span><input name="note" maxlength="500" value="${esc(shift?.note||'')}"></label><p class="small muted">Администратор получит уведомление о смене и напоминание накануне в 20:00.</p><div id="sh-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="sh-cancel">Отмена</button><button type="submit" class="primary">${shift?'Сохранить':'Добавить'}</button></div></form>`);
    $('#sh-cancel').onclick=closeModal;
    $('#sh-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);
      const body={userId:f.elements.userId.value,date:f.elements.date.value,start:f.elements.start.value,end:f.elements.end.value,...(f.elements.note.value.trim()?{note:f.elements.note.value.trim()}:{})};
      try{await api(scoped(shift?`/admin-shifts/${shift.id}`:'/admin-shifts'),{method:shift?'PATCH':'POST',body});closeModal();toast(shift?'Смена изменена.':'Смена добавлена.');state.selected=body.date;state.month=body.date.slice(0,7);await load();}
      catch(error){errorBox($('#sh-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  function remove(shift){
    modal('Удалить смену?',`<p>${esc(shift.name)} · ${hm(shift.startsAt)}–${hm(shift.endsAt)}</p><p class="muted small">Администратор получит уведомление об отмене смены.</p><div id="sh-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="sh-no">Оставить</button><button type="button" class="primary danger-fill" id="sh-yes">Удалить</button></div>`);
    $('#sh-no').onclick=closeModal;
    $('#sh-yes').onclick=async e=>{e.currentTarget.disabled=true;try{await api(scoped(`/admin-shifts/${shift.id}`),{method:'DELETE'});closeModal();toast('Смена удалена.');await load();}catch(error){e.currentTarget.disabled=false;errorBox($('#sh-error'),error);}};
  }
  return {mount};
}
