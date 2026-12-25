import {api,scoped} from './api.js';
import {trainerPicker} from './trainer-picker.js';
import {payMethods,payButtonText} from './pay-methods.js';
import {rentalCard,TECH,loading,payState} from './maket.js';
import {correctionMark,correctionButtons} from './journal.js';
import {$,$$,esc,key,money,dateKey,time,fullDate,zonedISO,option,statusText,paymentText,methodText,modal,closeModal,toast,errorBox,clearError,busy,hoursText,avatarHtml,techNote,subscriptionLabel,plural,tidy} from './ui.js';

const DRAFT='sol-live-booking-draft';
export const clearDraft=()=>{try{sessionStorage.removeItem(DRAFT);}catch{}};
function readDraft(){try{return JSON.parse(sessionStorage.getItem(DRAFT)||'null')||{};}catch{return {};}}
function writeDraft(d){try{sessionStorage.setItem(DRAFT,JSON.stringify(d));}catch{}}
// ТЗ 19.12.2026: «13–19 декабря», «19 по 20 декабря» (dates are studio-local YYYY-MM-DD).
const dayMonth=iso=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(`${iso}T12:00:00Z`));
const fullDay=iso=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${iso}T12:00:00Z`));
function spanText(a,b,po=false){if(a===b)return dayMonth(a);const sameMonth=a.slice(0,7)===b.slice(0,7);return po?`${sameMonth?a.slice(8).replace(/^0/,''):dayMonth(a)} по ${dayMonth(b)}`:`${sameMonth?a.slice(8).replace(/^0/,''):dayMonth(a)}–${dayMonth(b)}`;}
export function createBookingUI(ctx) {
  // ТЗ 17.12.2026: the trainer's subscriptions that do not pay this rental — collapsed, at most three, with the reason.
  const unavailableHtml=list=>list?.length?`<details class="sub-unavail"><summary>Не подходят · ${Math.min(3,list.length)}</summary><ul>${list.slice(0,3).map(u=>`<li><span>${esc(u.name)}${u.number?` · № ${esc(String(u.number).padStart(6,'0'))}`:''}</span><span class="small muted">${esc(u.reason)} · осталось ${esc(hoursText(u.remainingMinutes))}</span></li>`).join('')}</ul></details>`:'';
  const zone=ctx.config.studio.timezone,currency=ctx.config.currencyCode;
  // 23.10.2026: staff change a booking from one compact card — time, duration,
  // clients and price are inputs that recalculate each other live; the server
  // checks the room, the turnover and opening hours on every preview.
  async function afterCommit(message,booking) {
    closeModal();toast(message);
    // 21.10.2026: staff stay on the journal of that day, refreshed, with a confirmation.
    if(booking?.id&&ctx.config.capabilities.manageAll){ctx.lastBooking=booking;ctx.showDay?.(booking);return;}
    if(booking?.id){ctx.lastBooking=booking;ctx.revealBooking(booking);return;}
    // A committed mutation remains successful even if the next read fails.
    try {await ctx.refresh();} catch {toast(`${message} Расписание обновится после восстановления связи.`);}
  }
  function open(booking=null,preset={}) {
    let saved=booking?{}:readDraft();
    const validSaved=typeof saved?.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(saved.date)&&saved.date>=dateKey(new Date(),zone)&&ctx.config.rooms.some(r=>r.active&&r.code===saved.roomCode)&&Number.isInteger(saved.durationMinutes)&&Number.isInteger(saved.clientCount);
    if(!validSaved)saved={};
    const explicit=Object.fromEntries(Object.entries(preset).filter(([name,value])=>name!=='restoreDraft'&&value));
    const draft=preset.restoreDraft?{...explicit,...saved}:{...saved,...explicit};
    const rooms=ctx.config.rooms.filter(r=>r.active),room=booking?.roomCode||draft.roomCode||rooms[0]?.code||'';
    const staff=!!ctx.config.capabilities.manageAll,custom=ctx.config.capabilities.customDuration;
    // ТЗ 15.11.2026: staff confirm a waitlist hold for a trainer (e.g. one not signed in yet).
    const holdId=staff&&!booking?preset.waitlistEntryId||'':'';
    const startHolder=!staff?'trainer':booking?booking.holder:draft.holder||(ctx.trainers.length?'trainer':'guest');
    // Regulation §4: pay with a subscription when one fits; chosen per preview.
    const heldSubscription=booking?.subscription&&!booking.subscription.returned?booking.subscription:null;
    let payMode=booking?(heldSubscription?'subscription':'single'):null,subChoice=heldSubscription?.id||'',options=[],applied=null,unavailable=[];
    const manualDiscount=booking?.discounts?.find(x=>x.kind==='manual')||null;
    let quote=null,quotePromise=null,generation=0,slotGeneration=0,sending=false,requestKey=draft.requestKey||key(),fingerprint=draft.fingerprint||'',active=true;
    const selTrainer=booking?.trainerId||draft.trainerId||preset.trainerId||'';
    const durationText=n=>n<60?`${n} мин`:durationLabel(n);
    const staffMarkup=()=>`<form id="booking-form" class="bk-form">
      <div class="holder-switch" hidden>${['trainer','guest','none'].map(v=>`<input type="radio" name="holder" value="${v}"${v===startHolder?' checked':''}>`).join('')}</div>
      <div class="bk-rows">
        <div class="bk-row bk-row-top"><span class="bk-label">Тренер</span><div id="trainer-field"><select name="trainerId" hidden>${option('','')}${ctx.trainers.map(t=>option(t.id,t.name,t.id===selTrainer)).join('')}</select><div id="bk-trainer"></div></div></div>
        <div id="guest-fields" class="two-fields"><label>Имя и фамилия<input name="guestName" maxlength="100" autocomplete="off" value="${esc(booking?.guestName||draft.guestName||'')}"></label><label>Телефон <span class="optional">необязательно</span><input name="guestPhone" type="tel" maxlength="32" autocomplete="off" inputmode="tel" value="${esc(booking?.guestPhone||draft.guestPhone||'')}"></label></div>
        <label class="bk-row"><span class="bk-label">Дата</span><input type="date" name="date" value="${esc(booking?dateKey(booking.startsAt,zone):draft.date||dateKey(new Date(),zone))}" required></label>
        <label class="bk-row"><span class="bk-label">Зал</span><select name="roomCode" required>${rooms.map(r=>option(r.code,r.name,r.code===room)).join('')}</select></label>
        <div class="bk-row bk-row-top" id="bk-clients"><span class="bk-label">Количество клиентов</span><div class="bk-row-field"><select name="clientSelect" aria-label="Количество клиентов"></select><input type="number" name="clientCount" min="1" step="1" inputmode="numeric" value="${booking?.clientCount||draft.clientCount||1}" required aria-label="Свое количество клиентов" hidden></div></div>
        <div id="room-preview" hidden></div><p id="capacity-note" hidden></p>
        <label class="bk-row"><span class="bk-label">Длительность</span><select name="durationMinutes" required></select></label>
        ${custom?`<label class="bk-row" id="custom-duration" hidden><span class="bk-label">Минут</span><input type="number" name="customDuration" min="${custom.min}" max="${custom.max}" step="${custom.step}" inputmode="numeric"></label>`:''}
      </div>
      <div class="bk-section" id="bk-time"><span class="bk-label">Время</span><div id="slots" class="bk-slots" role="group" aria-label="Время начала"></div><button id="retry-slots" class="text-button small" type="button">Обновить свободное время</button></div>
      <div id="late-change" class="late-change" hidden></div>
      <div class="bk-extras">
        <label class="check-row bk-toggle"><input type="checkbox" id="bk-discount-on"${manualDiscount?' checked':''}><span>Добавить скидку</span></label>
        <div class="bk-extra" id="bk-discount"${manualDiscount?'':' hidden'}><div class="two-fields"><label>Размер скидки<span class="inline-fields"><input name="discountValue" type="number" min="0" step="0.01" inputmode="decimal" value="${manualDiscount?manualDiscount.amountMinor/100:''}"><select name="discountKind" aria-label="Тип скидки">${option('fixed','руб.',true)}${option('percent','%')}</select></span></label><label>Причина скидки<input name="discountReason" maxlength="500" value="${esc(manualDiscount?.reason||'')}" placeholder="Например: постоянный тренер"></label></div></div>
        <button type="button" class="text-button small bk-add" id="bk-note-on"${booking?.notes?' hidden':''}>＋ Добавить комментарий</button>
        <label class="bk-extra" id="bk-note"${booking?.notes?'':' hidden'}>Комментарий<textarea name="notes" maxlength="2000" rows="2">${esc(booking?.notes||'')}</textarea></label>
        <details class="bk-more"><summary>Еще настройки</summary><div class="bk-more-body"><label class="exact-start">Точное время начала <span class="optional">нестандартное, шаг 5 мин.</span><input type="time" name="exactStart" step="300"></label>${ctx.config.bookingPolicy.manualPriceOverrideEnabled&&ctx.config.capabilities.manageAll?`<div class="two-fields"><label>Своя стоимость, руб.<input name="manualPrice" type="number" min="0" step="0.01" inputmode="decimal"></label><label>Причина<input name="manualPriceReason" maxlength="500"></label></div>`:''}</div></details>
      </div>
      <div id="payment-choice" class="payment-choice" hidden></div>
      <div class="bk-total"><div id="quote-summary"><p class="muted">Выберите время — покажем стоимость.</p></div></div>
      <div id="booking-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="close-booking">Отмена</button><button type="submit" class="primary" id="confirm-booking">${booking?'Сохранить изменения':'Создать бронирование'}</button></div></form>`;
    const d=modal(booking?'Изменить бронирование':staff?'Новое бронирование':'Забронировать зал',staff?staffMarkup():`<form id="booking-form">${booking?rentalCard(booking,zone,{flags:false}):''}
      <div class="mk-two"><label>Зал<select name="roomCode" required>${rooms.map(r=>option(r.code,r.name,r.code===room)).join('')}</select></label><label>Дата<input type="date" name="date" value="${esc(booking?dateKey(booking.startsAt,zone):draft.date||dateKey(new Date(),zone))}" required></label></div><div id="room-preview" hidden></div>
      <div class="mk-two"><label>Длительность<select name="durationMinutes" required></select></label><label>Клиенты<input type="number" name="clientCount" min="1" step="1" inputmode="numeric" value="${booking?.clientCount||draft.clientCount||1}" required></label></div><p class="mutedtext" id="capacity-note"></p>
      <div class="icebox groupSOL"><strong>Время</strong><div id="slots" class="chipsSOL timesSOL" role="group" aria-label="Время начала"></div><button id="retry-slots" class="solLink" type="button">Обновить свободное время</button></div><div id="late-change" class="late-change" hidden></div>
      ${TECH}<label>Комментарий для студии<textarea name="notes" maxlength="2000" rows="2" placeholder="Например, нужен дополнительный инвентарь">${esc(booking?.notes||'')}</textarea></label><label>Промокод<input name="promoCode" maxlength="32" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Необязательно"></label>
      <div class="icebox pnote" id="quote-summary" aria-live="polite"><p>Выберите свободное время, и мы покажем точную стоимость.</p></div><div id="payment-choice" class="payment-choice" hidden></div>
      <div id="booking-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="close-booking">Назад</button><button type="submit" class="primary" id="confirm-booking">${booking?'Сохранить изменения':'Подтвердить бронирование'}</button></div></form>`,{wide:true,onClose:()=>{active=false;++generation;++slotGeneration;}});
    const form=$('#booking-form'),fields=form.elements;let startsAt=booking?.startsAt||draft.startsAt||'';
    $('#close-booking').onclick=closeModal;
    // 20.10.2026: staff pick the trainer by name or the last 4 phone digits.
    let picker=null;
    if(staff){
      const EXTRAS=[{id:'__none',label:'Без привязки к тренеру'},{id:'__guest',label:'Без аккаунта: указать имя'}];
      picker=trainerPicker($('#bk-trainer'),{trainers:ctx.trainers,extras:EXTRAS,placeholder:'Имя или телефон',value:startHolder==='none'?'__none':startHolder==='guest'?'__guest':fields.trainerId.value,onChange:id=>{const holder=id==='__none'?'none':id==='__guest'?'guest':'trainer';form.querySelector(`[name="holder"][value="${holder}"]`).checked=true;fields.trainerId.value=holder==='trainer'?id:'';holderFields();fields.trainerId.dispatchEvent(new Event('change'));}});
    }
    const duration=()=>fields.durationMinutes.value==='custom'?Number(fields.customDuration?.value):Number(fields.durationMinutes.value);
    function values(){return {roomCode:fields.roomCode.value,date:fields.date.value,durationMinutes:duration(),clientCount:Number(fields.clientCount.value)};}
    const holderKind=()=>staff?form.querySelector('[name="holder"]:checked').value:'trainer';const guestMode=()=>holderKind()!=='trainer';
    function holderFields(){if(!staff)return;const guest=holderKind()==='guest';$('#guest-fields').hidden=!guest;fields.trainerId.required=false;fields.guestName.required=guest;fields.guestName.minLength=guest?2:0;}
    // ТЗ 25.12.2026 «Резидентство»: a forced change may keep the regularity of the original hour. Staff only, off by default.
    const keepable=staff&&booking&&booking.holder==='trainer'&&booking.trainerId&&ctx.config.capabilities.residency;
    function keepRow(){const box=$('#keep-regularity');if(!box)return;const v=values();
      const moved=Boolean(startsAt)&&(Date.parse(startsAt)!==Date.parse(booking.startsAt)||v.roomCode!==booking.roomCode||v.durationMinutes!==booking.durationMinutes||v.clientCount!==booking.clientCount);
      box.hidden=!moved;}
    function mountKeep(){const late=$('#late-change');if(!keepable||!late)return;const from=booking.regularityKept?.original||booking,name=ctx.config.rooms.find(r=>r.code===from.roomCode)?.name||from.roomCode;
      const weekday=new Intl.DateTimeFormat('ru-RU',{weekday:'long',timeZone:zone}).format(new Date(from.startsAt)),end=new Date(Date.parse(from.startsAt)+from.durationMinutes*60000);
      late.insertAdjacentHTML('afterend',`<section id="keep-regularity" class="keep-reg" hidden><h3>Резидентство</h3><label class="keep-switch"><span>Сохранить регулярность</span><input type="checkbox" role="switch" name="keepOn"></label>${booking.regularityKept?'<p class="small muted">При прошлом переносе регулярность сохранена. Если не включить, эта аренда будет считаться по новым параметрам.</p>':''}<div id="keep-body" hidden><p class="keep-slot"><span class="small muted">Исходный час</span><strong>${esc(name)} · ${esc(weekday)}, ${time(from.startsAt,zone)}–${time(end,zone)}</strong></p><label>Причина изменения<textarea name="keepReason" rows="2" minlength="3" maxlength="500"></textarea></label><p class="small muted">Изменение не повлияет на регулярность постоянного часа после завершения аренды.</p></div></section>`);
      fields.keepOn.onchange=()=>{$('#keep-body').hidden=!fields.keepOn.checked;fields.keepReason.required=fields.keepOn.checked;changed();if(fields.keepOn.checked)fields.keepReason.focus();};fields.keepReason.oninput=changed;}
    const keeping=()=>Boolean($('#keep-regularity'))&&!$('#keep-regularity').hidden&&fields.keepOn.checked;
    function persist(){keepRow();if(!booking)writeDraft({...values(),startsAt,requestKey,fingerprint,...(staff?{holder:holderKind(),trainerId:fields.trainerId.value,guestName:fields.guestName.value,guestPhone:fields.guestPhone.value}:{})});}
    // 21.10.2026: the button stays usable; pressing it checks the form and
    // names what is missing next to the field (it was disabled until a fresh
    // price arrived, and every edit disabled it again).
    function invalidate(){++generation;quote=null;quotePromise=null;$('#confirm-booking').dataset.quoteReady='false';$('#quote-summary').innerHTML='<p class="muted">Выберите время — покажем стоимость.</p>';clearError($('#booking-error'));clearFieldErrors();}
    function clearFieldErrors(){$$('.field-error',form).forEach(e=>e.remove());}
    function fieldError(anchor,message){const host=typeof anchor==='string'?$(anchor):anchor;if(!host)return errorBox($('#booking-error'),new Error(message));host.querySelector(':scope > .field-error')?.remove();host.insertAdjacentHTML('beforeend',`<p class="field-error" role="alert">${esc(message)}</p>`);host.scrollIntoView({block:'center',behavior:'smooth'});}
    function configureRoom(initial=false){
      const r=rooms.find(r=>r.code===fields.roomCode.value),services=ctx.config.services.filter(s=>s.roomCode===r?.code),selected=initial?(booking?.durationMinutes||draft.durationMinutes||60):duration();
      const durations=[...new Set(services.map(s=>s.durationMinutes))].sort((a,b)=>a-b),list=durations.length?durations:ctx.config.durations;
      const nonStandard=custom&&Number.isInteger(selected)&&!list.includes(selected);
      fields.durationMinutes.innerHTML=list.map(n=>option(n,staff?durationText(n):hoursText(n),n===selected)).join('')+(custom?option('custom',staff?'Другая длительность':'Другая длительность…',nonStandard):'');
      if(nonStandard)fields.customDuration.value=selected;customToggle();
      const image=r?.imageUrl||({mat1:'/sol-stand/assets/mat1.jpg',mat2:'/sol-stand/assets/mat2.jpg',reformer1:'/sol-stand/assets/reformer1.jpg',split_reformer:'/sol-stand/assets/split_reformer.jpg'}[r?.code]);
      $('#room-preview').innerHTML=`${image&&/^\/(?!\/)/.test(image)?`<img src="${esc(image)}" alt="${esc(r.name)}" loading="lazy">`:''}<div><strong>${esc(r?.name||'Зал')}</strong><p class="small muted">Вместимость: ${r?.physicalMaxCapacity||'—'}.</p></div>`;
      constrain();
    }
    function customToggle(){if(!custom)return;const on=fields.durationMinutes.value==='custom';$('#custom-duration').hidden=!on;fields.customDuration.required=on;if(on&&!fields.customDuration.value)fields.customDuration.value=45;}
    // ТЗ 03.11.2026: MAT rooms also take any number typed by staff; REFORMER 1 is always 1.
    function staffClients(){const s=nearestService(ctx.config.services.filter(x=>x.roomCode===fields.roomCode.value),duration()),min=s?.minPartySize||1,max=s?.maxPartySize||1,any=fields.roomCode.value.startsWith('MAT_');
      let cur=Number(fields.clientCount.value)||min;if(!any)cur=Math.max(min,Math.min(max,cur));fields.clientCount.value=cur;const other=any&&cur>max;
      const list=Array.from({length:max-min+1},(_,i)=>min+i);fields.clientSelect.innerHTML=list.map(n=>option(n,String(n),!other&&n===cur)).join('')+(any?option('other','Другое количество',other):'');
      fields.clientSelect.disabled=list.length===1&&!any;fields.clientCount.hidden=!other;}
    function constrain(){if(staff)return staffClients();const s=nearestService(ctx.config.services.filter(s=>s.roomCode===fields.roomCode.value),duration()),r=rooms.find(r=>r.code===fields.roomCode.value);fields.clientCount.min=s?.minPartySize||1;fields.clientCount.max=s?.maxPartySize||r?.physicalMaxCapacity||20;fields.clientCount.value=Math.max(Number(fields.clientCount.min),Math.min(Number(fields.clientCount.max),Number(fields.clientCount.value)||1));const fixed=Number(fields.clientCount.min)===Number(fields.clientCount.max),stepper=$('#bk-stepper');if(stepper)stepper.hidden=fixed;
      $('#capacity-note').textContent=fixed?`${fields.clientCount.min} ${Number(fields.clientCount.min)===1?'клиент':'клиента'} — так устроен этот зал.`:`От ${fields.clientCount.min} до ${fields.clientCount.max} клиентов.`;
      $$('[data-step]',form).forEach(b=>{b.disabled=b.dataset.step==='-1'?Number(fields.clientCount.value)<=Number(fields.clientCount.min):Number(fields.clientCount.value)>=Number(fields.clientCount.max);});}
    // ТЗ 15.11.2026: a busy time chosen by staff — the form adds the trainer to the waitlist.
    let waitAt='';
    function setWait(at){waitAt=at;const btn=$('#confirm-booking');if(!btn)return;
      if(at){startsAt='';invalidate();btn.textContent='Добавить в лист ожидания';$('#quote-summary').innerHTML=`<p class="quote-date">${esc(fullDate(at,zone))}</p><p class="quote-time">${time(at,zone)} — занято</p><p class="small muted">Тренер встанет в лист ожидания. Если время освободится, оно закрепится за ним и придет уведомление — бронь он подтвердит сам.</p>`;}
      else btn.textContent=booking?'Сохранить изменения':'Создать бронирование';}
    async function loadSlots(){
      if(!active)return;invalidate();const gen=++slotGeneration;const v=values();persist();$('#slots').innerHTML='<p role="status">Ищем свободное время…</p>';
      if(!v.date||!v.roomCode||!v.durationMinutes||!Number.isInteger(v.clientCount)){ $('#slots').innerHTML='<p>Заполните зал, дату и количество участников.</p>';return; }
      try {const params={...v};if(booking)params.excludeBookingId=booking.id;if(holdId)params.waitlistEntryId=holdId;const result=await api(scoped(`/availability?${new URLSearchParams(params)}`));if(!active||gen!==slotGeneration)return;
        // The rental's own time stays offered even if the schedule has changed since.
        if(booking&&v.date===dateKey(booking.startsAt,zone)&&v.roomCode===booking.roomCode&&v.durationMinutes===booking.durationMinutes&&!result.slots.some(s=>Date.parse(s.startsAt)===Date.parse(booking.startsAt)))result.slots=[{startsAt:booking.startsAt},...result.slots].sort((a,b)=>a.startsAt.localeCompare(b.startsAt));
        // ТЗ 15.11.2026: staff also see busy time (dim) — to add a trainer to the waitlist.
        const shown=staff&&!booking?[...result.slots,...(result.busy||[])].sort((a,b)=>a.startsAt.localeCompare(b.startsAt)):result.slots;
        $('#slots').innerHTML=shown.length?shown.map(s=>s.busy?`<button type="button" class="slot is-busy" data-busy="${esc(s.startsAt)}" aria-pressed="${s.startsAt===waitAt}" aria-label="${esc(time(s.startsAt,zone))} — занято, лист ожидания">${esc(s.label||time(s.startsAt,zone))}</button>`:`<button type="button" class="slot" data-start="${esc(s.startsAt)}" aria-pressed="${s.startsAt===startsAt}">${esc(s.label||time(s.startsAt,zone))}</button>`).join('')+(staff&&!booking&&result.busy?.length?'<p class="small muted slot-legend">Серым — занято: можно записать тренера в лист ожидания.</p>':''):`<div class="empty-slots"><strong>${result.generalOpensAt?`Общая запись откроется ${fullDate(result.generalOpensAt,zone)}, ${time(result.generalOpensAt,zone)}`:result.dayStatus==='closed'?'Студия закрыта':result.dayStatus==='unset'?'День еще не открыт для бронирования':'Нет свободных интервалов'}</strong><p>Попробуйте другой зал, дату или длительность.</p></div>`;
        $$('[data-busy]',d).forEach(b=>b.onclick=()=>{setWait(b.dataset.busy);$$('[data-start],[data-busy]',d).forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
        $$('[data-start]',d).forEach(b=>b.onclick=()=>{setWait('');$$('[data-busy]',d).forEach(x=>x.setAttribute('aria-pressed','false'));if(startsAt!==b.dataset.start)changed();startsAt=b.dataset.start;if(fields.exactStart)fields.exactStart.value='';$$('[data-start]',d).forEach(x=>x.setAttribute('aria-pressed',String(x===b)));persist();getQuote();});
        if(waitAt)setWait((result.busy||[]).some(s=>s.startsAt===waitAt)?waitAt:'');
        const matching=result.slots.find(s=>Date.parse(s.startsAt)===Date.parse(startsAt));if(matching){startsAt=matching.startsAt;$$('[data-start]',d).forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.start===startsAt)));await getQuote();}else{startsAt='';persist();}
      }catch(e){if(active&&gen===slotGeneration){$('#slots').innerHTML='<p>Не удалось загрузить свободное время.</p>';errorBox($('#booking-error'),e);}}
    }
    function selection(){const v=values();const b={roomCode:v.roomCode,startsAt,durationMinutes:v.durationMinutes,clientCount:v.clientCount};if(fields.manualPrice?.value!==' '&&fields.manualPrice?.value){b.manualPriceMinor=Math.round(Number(fields.manualPrice.value)*100);b.manualPriceReason=fields.manualPriceReason.value.trim();}if(staff&&!guestMode()&&fields.trainerId?.value)b.trainerId=fields.trainerId.value;if(holdId&&b.trainerId===preset.trainerId&&b.roomCode===preset.roomCode&&Date.parse(b.startsAt)===Date.parse(preset.startsAt)&&b.durationMinutes===preset.durationMinutes)b.waitlistEntryId=holdId;
      const code=fields.promoCode?.value.trim().toUpperCase();if(code)b.promoCode=code;
      const dv=Number(fields.discountValue?.value||0);if(dv>0)b.manualDiscount={kind:fields.discountKind.value,value:Math.round(dv*100),reason:fields.discountReason.value.trim()};return b;}
    const usingSubscription=()=>payMode==='subscription'&&!guestMode()&&options.some(o=>o.id===subChoice)&&!(fields.manualPrice?.value);
    let techOn=heldSubscription?.substitution==='studio_technical';
    const techAllowed=()=>staff&&!guestMode()&&['SPLIT_REFORMER','REFORMER_1'].includes(fields.roomCode.value);
    function paymentFields(){if(usingSubscription())return {useSubscription:true,subscriptionId:subChoice,...(techAllowed()&&techOn?{substitution:'studio_technical'}:{})};return heldSubscription?{useSubscription:false}:{};}
    const dayLabel=iso=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(`${iso}T12:00:00Z`));
    function renderPayment(){const box=$('#payment-choice');if(!box)return;box.hidden=(!options.length&&!unavailable.length&&!heldSubscription&&!techAllowed())||guestMode();if(box.hidden){box.innerHTML='';return;}
      const techBox=techAllowed()?`<label class="check-row small"><input type="checkbox" name="technical"${techOn?' checked':''}><span>${fields.roomCode.value==='REFORMER_1'?'Техническая замена студией — REFORMER 1 по абонементу MAT без доплаты':'Техническая замена студией — SPLIT REFORMER по абонементу REFORMER 1 или MAT без доплаты'}</span></label>`:'';
      if(!options.length){box.innerHTML=`<p class="eyebrow">ОПЛАТА</p>${techBox}${unavailableHtml(unavailable)}<p class="small muted">${techOn?'У тренера нет абонемента REFORMER 1 или MAT с остатком на эту дату.':heldSubscription?'Абонемент не подходит для новых параметров: часы вернутся, аренда станет разовой оплатой.':'Подходящих абонементов нет.'}</p>`;
        box.querySelector('[name="technical"]')?.addEventListener('change',e=>{techOn=e.target.checked;changed();getQuote();});return;}
      const technical=techOn;
      box.innerHTML=`<p class="eyebrow">ОПЛАТА</p><label class="check-row"><input type="radio" name="payMode" value="subscription"${usingSubscription()?' checked':''}><span>Абонементом</span></label>${options.length>1?`<select name="subscriptionChoice" aria-label="Абонемент">${options.map(o=>option(o.id,`${subscriptionLabel(o)} · до ${dayLabel(o.expiresOn)}`,o.id===subChoice)).join('')}</select>`:`<p class="small muted">${esc(subscriptionLabel(options[0]))} · до ${esc(dayLabel(options[0].expiresOn))}</p>`}${techBox}${unavailableHtml(unavailable)}<label class="check-row"><input type="radio" name="payMode" value="single"${usingSubscription()?'':' checked'}><span>Разовая оплата в студии</span></label>`;
      $$('[name="payMode"]',box).forEach(r=>r.onchange=()=>{payMode=r.value;changed();getQuote();});
      box.querySelector('[name="subscriptionChoice"]')?.addEventListener('change',e=>{subChoice=e.target.value;changed();getQuote();});
      box.querySelector('[name="technical"]')?.addEventListener('change',e=>{techOn=e.target.checked;changed();getQuote();});}
    function getQuote(){quotePromise=computeQuote();return quotePromise;}
    async function computeQuote(){invalidate();const gen=generation;if(!startsAt){if(waitAt)setWait(waitAt);return;}$('#quote-summary').innerHTML='<p role="status">Рассчитываем стоимость…</p>';
      try {const body=selection();if(booking)body.bookingId=booking.id;if(techAllowed()&&techOn)body.substitution='studio_technical';let result=await api(scoped('/booking-preview'),{method:'POST',body});if(!active||gen!==generation)return;
        options=guestMode()?[]:result.subscription?.options||[];unavailable=guestMode()?[]:result.subscription?.unavailable||[];if(payMode===null)payMode=options.length?'subscription':'single';
        if(options.length&&!options.some(o=>o.id===subChoice))subChoice=options[0].id;
        if(usingSubscription()){result=await api(scoped('/booking-preview'),{method:'POST',body:{...body,...paymentFields()}});if(!active||gen!==generation)return;}
        applied=result.subscription?.applied||null;renderPayment();quote=result.quote;const end=new Date(Date.parse(startsAt)+values().durationMinutes*60000);$('#quote-summary').innerHTML=`<p class="quote-date">${esc(fullDate(startsAt,zone))}</p><p class="quote-time">${time(startsAt,zone)}–${time(end,zone)}</p><p class="muted">${durationLabel(values().durationMinutes)} · клиентов: ${values().clientCount}</p>${applied?`<div class="quote-price">${applied.surchargeMinor?`+ ${money(applied.surchargeMinor,quote.currencyCode)}`:hoursText(applied.minutes||60)}</div><p class="small">Списание ${hoursText(applied.minutes||60)} по абонементу «${esc(applied.parts?.length>1?applied.parts.map(x=>x.name).join('» и «'):applied.name)}»${applied.surchargeMinor?`, доплата ${money(applied.surchargeMinor,quote.currencyCode)}`:', без доплаты'}. Разовая цена — ${money(quote.amountMinor,quote.currencyCode)}</p>`:quote.discountMinor?`<div class="quote-price"><s class="muted small">${money(quote.amountMinor,quote.currencyCode)}</s> ${money(quote.chargeMinor,quote.currencyCode)}</div>`:`<div class="quote-price">${money(quote.amountMinor,quote.currencyCode)}</div>`}${quote.discounts?.length?`<ul class="discount-lines">${quote.discounts.map(x=>`<li>${esc(x.name)}${x.percent?` · ${x.percent}%`:''} <strong>−${money(x.amountMinor,quote.currencyCode)}</strong></li>`).join('')}</ul>`:''}${quote.pricing&&!quote.pricing.standard?`<p class="small muted">${quote.pricing.extraSteps?`Цена по тарифу ${durationLabel(quote.pricing.pricedDurationMinutes)} + ${quote.pricing.extraSteps} × 30 мин.`:`Цена по минутам от тарифа ${durationLabel(quote.pricing.pricedDurationMinutes)}${ctx.config.bufferMinutes?' (с техническими минутами)':''}.`}</p>`:''}${booking?settlementPreview(booking,quote.chargeMinor??quote.amountMinor,currency):''}<p class="small">${policyLabel(quote.cancellationPolicy)}</p>`;renderLate(result.lateChange);$('#confirm-booking').dataset.quoteReady='true';$('#confirm-booking').disabled=!navigator.onLine;}
      catch(e){if(active&&gen===generation){$('#quote-summary').innerHTML='<p class="muted">Стоимость пока не подтверждена.</p>';
        // The reason goes next to the field it is about.
        const target=/DISCOUNT|PROMO/.test(e.code||'')?'#bk-discount':/MANUAL_PRICE/.test(e.code||'')?'.bk-more-body':/SELECTION|CLIENT/.test(e.code||'')?'#bk-clients':'#bk-time';
        if(staff)fieldError(target,e.message);else errorBox($('#booking-error'),e);}}
    }
    function changed(){requestKey=key();fingerprint='';persist();}
    // Regulation §6: a staff move inside 6 hours keeps 20% unless a good reason is given.
    let late=null;
    function renderLate(info){late=info?.required?info:null;const box=$('#late-change');if(!box)return;box.hidden=!late;if(!late){box.innerHTML='';return;}
      box.innerHTML=`<fieldset><legend>Перенос менее чем за 6 часов до начала</legend><label class="check-row"><input type="radio" name="lateDecision" value="fee" checked><span>Удержать 20% — ${money(late.feeMinor,currency)}</span></label><label class="check-row"><input type="radio" name="lateDecision" value="waive"><span>Без удержания — веская причина</span></label><label id="late-reason-field" hidden>Веская причина<textarea name="lateReason" rows="2" maxlength="1000" minlength="5"></textarea></label></fieldset>`;
      const sync=()=>{const waive=fields.lateDecision.value==='waive';$('#late-reason-field').hidden=!waive;fields.lateReason.required=waive;};
      for(const r of box.querySelectorAll('[name="lateDecision"]'))r.addEventListener('change',()=>{sync();changed();});fields.lateReason.addEventListener('input',changed);sync();}
    fields.exactStart?.addEventListener('change',()=>{const v=fields.exactStart.value;if(!v||!fields.date.value)return;startsAt=zonedISO(fields.date.value,v,zone);$$('[data-start]',d).forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.start===startsAt)));changed();persist();getQuote();});
    fields.roomCode.onchange=()=>{if(!booking)startsAt='';changed();configureRoom();loadSlots();};
    // Keep the chosen start when it is still free for the new duration.
    fields.durationMinutes.onchange=()=>{changed();customToggle();constrain();loadSlots();};
    fields.customDuration?.addEventListener('change',()=>{if(!fields.customDuration.checkValidity()){fields.customDuration.reportValidity();return;}changed();constrain();loadSlots();});
    if(staff){for(const radio of form.querySelectorAll('[name="holder"]'))radio.addEventListener('change',()=>{holderFields();changed();getQuote();});fields.guestName.addEventListener('input',changed);fields.guestPhone.addEventListener('input',changed);holderFields();}
    if(staff)fields.clientSelect.onchange=()=>{const v=fields.clientSelect.value;if(v==='other'){fields.clientCount.hidden=false;fields.clientCount.value=Number(fields.clientSelect.options[fields.clientSelect.options.length-2].value)+1;fields.clientCount.focus();}else{fields.clientCount.value=v;fields.clientCount.hidden=true;}fields.clientCount.dispatchEvent(new Event('change'));};
    fields.date.onchange=()=>{startsAt='';changed();loadSlots();};fields.clientCount.onchange=()=>{changed();constrain();loadSlots();};
    fields.manualPrice?.addEventListener('change',()=>{fields.manualPriceReason.required=!!fields.manualPrice.value&&!!ctx.config.bookingPolicy.manualPriceReasonRequired;fields.manualPriceReason.minLength=ctx.config.bookingPolicy.manualPriceReasonMinLength||1;changed();getQuote();});fields.manualPriceReason?.addEventListener('change',()=>{changed();getQuote();});
    for(const input of [fields.date,fields.manualPrice,fields.manualPriceReason].filter(Boolean))input.addEventListener('input',()=>{invalidate();changed();});
    for(const input of [fields.promoCode,fields.discountValue,fields.discountKind,fields.discountReason].filter(Boolean))input.addEventListener('change',()=>{const dv=Number(fields.discountValue?.value||0);if(fields.discountReason){fields.discountReason.required=dv>0;fields.discountReason.minLength=3;}if(fields.discountKind?.value==='percent'&&fields.discountValue)fields.discountValue.max=100;else if(fields.discountValue)fields.discountValue.removeAttribute('max');changed();
      // A discount needs its reason first; the price is asked for once it is there.
      if(dv>0&&(fields.discountReason?.value.trim().length||0)<3){invalidate();if(staff)fieldError('#bk-discount','Укажите причину скидки — от 3 символов. После этого пересчитаем стоимость.');return;}getQuote();});
    $$('[data-step]',form).forEach(b=>b.onclick=()=>{const v=Math.max(Number(fields.clientCount.min)||1,Math.min(Number(fields.clientCount.max)||20,Number(fields.clientCount.value||1)+Number(b.dataset.step)));if(v===Number(fields.clientCount.value))return;fields.clientCount.value=v;fields.clientCount.dispatchEvent(new Event('change'));});
    $('#bk-discount-on')?.addEventListener('change',e=>{$('#bk-discount').hidden=!e.target.checked;if(!e.target.checked){fields.discountValue.value='';fields.discountReason.value='';fields.discountValue.dispatchEvent(new Event('change'));}else fields.discountValue.focus();});
    $('#bk-note-on')?.addEventListener('click',e=>{e.currentTarget.hidden=true;$('#bk-note').hidden=false;fields.notes.focus();});
    fields.notes.oninput=changed;fields.trainerId?.addEventListener('change',()=>{changed();payMode=null;getQuote();});$('#retry-slots').onclick=loadSlots;
    form.onsubmit=async e=>{e.preventDefault();if(sending)return;clearFieldErrors();clearError($('#booking-error'));
      if(staff&&!guestMode()&&!fields.trainerId.value){fieldError('#trainer-field','Выберите тренера или «Без привязки к тренеру».');picker?.focus();return;}
      if(staff&&holderKind()==='guest'&&fields.guestName.value.trim().length<2){fieldError('#guest-fields','Укажите имя арендатора.');fields.guestName.focus();return;}
      if(waitAt){
        if(holderKind()!=='trainer'||!fields.trainerId.value){fieldError('#trainer-field','В лист ожидания можно записать только тренера с аккаунтом.');picker?.focus();return;}
        const v=values(),button=$('#confirm-booking');sending=true;button.disabled=true;
        try{await api(scoped('/waitlist'),{method:'POST',body:{roomCode:v.roomCode,startsAt:waitAt,durationMinutes:v.durationMinutes,clientCount:v.clientCount,trainerId:fields.trainerId.value}});
          clearDraft();closeModal();toast('Тренер добавлен в лист ожидания. Если время освободится, он получит уведомление.');}
        catch(error){errorBox($('#booking-error'),error);}
        finally{sending=false;if(button.isConnected)button.disabled=false;}
        return;}
      if(!startsAt){fieldError(staff?'#bk-time':'#slots','Выберите время начала.');return;}
      const dv=Number(fields.discountValue?.value||0);if(dv>0&&(fields.discountReason?.value.trim().length||0)<3){fieldError('#bk-discount','Укажите причину скидки — от 3 символов.');fields.discountReason.focus();return;}
      if(fields.manualPrice?.value&&ctx.config.bookingPolicy.manualPriceReasonRequired&&(fields.manualPriceReason.value.trim().length<(ctx.config.bookingPolicy.manualPriceReasonMinLength||1))){fieldError('.bk-more-body','Укажите причину своей стоимости.');return;}
      if(late&&fields.lateDecision.value==='waive'&&fields.lateReason.value.trim().length<5){fieldError('#late-change','Опишите вескую причину — от 5 символов.');return;}
      if(keeping()&&fields.keepReason.value.trim().length<3){fieldError('#keep-body','Укажите причину изменения.');fields.keepReason.focus();return;}
      if(!quote){const button=$('#confirm-booking');button.textContent='Считаем стоимость…';await (quotePromise||getQuote());button.textContent=booking?'Сохранить изменения':(staff?'Создать бронирование':'Подтвердить бронирование');if(!quote)return;}
      const body={...selection(),...paymentFields(),notes:fields.notes.value.trim(),source:'app',expectedQuote:{configurationRevisionId:quote.configurationRevisionId,amountMinor:quote.amountMinor,chargeMinor:quote.chargeMinor}};
      if(staff){if(holderKind()==='guest')body.guest={name:fields.guestName.value.trim(),...(fields.guestPhone.value.trim()?{phone:fields.guestPhone.value.trim()}:{})};else if(holderKind()==='none')body.noTrainer=true;else body.trainerId=fields.trainerId.value;}
      if(booking)body.expectedVersion=booking.version;
      if(keeping())body.keepRegularity={reason:fields.keepReason.value.trim()};
      if(late)body.lateChange=fields.lateDecision.value==='waive'?{waive:true,reason:fields.lateReason.value.trim()}:{waive:false};
      sending=true;busy(form,true);const next=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(body))))).map(b=>b.toString(16).padStart(2,'0')).join('');if(fingerprint&&next!==fingerprint)requestKey=key();fingerprint=next;body.requestKey=requestKey;persist();clearError($('#booking-error'));
      try {const result=await api(scoped(booking?`/bookings/${booking.id}`:'/bookings'),{method:booking?'PATCH':'POST',body});clearDraft();await afterCommit(booking?'Изменения сохранены.':staff?`Бронирование создано: ${result.booking.trainerName||'тренер не указан'} · ${time(result.booking.startsAt,zone)}.`:'Зал забронирован. Ждем вас в студии.',result.booking);}
      catch(error){if(active){if(error.status===409){invalidate();if(staff)fieldError('#bk-time',error.message);else errorBox($('#booking-error'),error);loadSlots();}else errorBox($('#booking-error'),error);}}
      finally {sending=false;if(active){busy(form,false);$('#confirm-booking').disabled=!navigator.onLine;}}
    };
    if(booking?.manualPrice&&fields.manualPrice){fields.manualPrice.value=booking.manualPrice.amountMinor/100;fields.manualPriceReason.value=booking.manualPrice.reason||'';form.querySelector('.bk-more').open=true;}
    mountKeep();configureRoom(true);loadSlots();
  }
  // ТЗ 25.12.2026: less than 6 hours before the start a trainer changes only the number of clients in MAT 1 / MAT 2.
  function changeClients(b){
    const s=nearestService(ctx.config.services.filter(x=>x.roomCode===b.roomCode),b.durationMinutes),min=s?.minPartySize||1,max=Math.max(s?.maxPartySize||1,b.clientCount);
    let n=b.clientCount,quote=null,pay={},gen=0,requestKey=key();
    modal('Количество клиентов',`<form id="cc-form">${rentalCard(b,zone,{flags:false})}<div class="cc-row icebox pnote"><div class="stepper" role="group" aria-label="Количество клиентов"><button type="button" data-cc="-1" aria-label="Меньше">−</button><output id="cc-n" aria-live="polite">${n}</output><button type="button" data-cc="1" aria-label="Больше">+</button></div><span class="small muted">В зале до ${max} ${plural(max,'клиента','клиентов','клиентов')}</span></div><dl class="fields icebox" id="cc-money" aria-live="polite"></dl><p class="small muted">До начала меньше 6 часов: дату, время, зал и длительность изменить уже нельзя.</p><div id="cc-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="cc-back">Назад</button><button type="submit" class="primary" id="cc-go" disabled>Сохранить</button></div></form>`);
    const sel=()=>({roomCode:b.roomCode,startsAt:b.startsAt,durationMinutes:b.durationMinutes,clientCount:n}),held=b.subscription&&!b.subscription.returned?b.subscription:null;
    async function price(){const mine=++gen;quote=null;$('#cc-n').textContent=n;$('#cc-go').disabled=true;$$('[data-cc]').forEach(x=>{x.disabled=x.dataset.cc==='-1'?n<=min:n>=max;});clearError($('#cc-error'));
      if(n===b.clientCount){$('#cc-money').innerHTML='';return;}
      try{const body={...sel(),bookingId:b.id};let r=await api(scoped('/booking-preview'),{method:'POST',body});pay={};
        if(held){pay=r.subscription?.options?.some(o=>o.id===held.id)?{useSubscription:true,subscriptionId:held.id}:{useSubscription:false};if(pay.useSubscription)r=await api(scoped('/booking-preview'),{method:'POST',body:{...body,...pay}});}
        if(mine!==gen||!$('#cc-money'))return;quote=r.quote;const total=quote.chargeMinor??quote.amountMinor,left=total-(b.paidMinor||0);
        $('#cc-money').innerHTML=`<div><dt>Стоимость</dt><dd><s class="muted">${money(b.chargeMinor??b.amountMinor,currency)}</s> ${money(total,currency)}</dd></div><div><dt>Оплачено</dt><dd>${money(b.paidMinor||0,currency)}</dd></div><div><dt>${left<0?'Студия вернет':'Останется оплатить'}</dt><dd><strong>${money(Math.abs(left),currency)}</strong></dd></div>`;$('#cc-go').disabled=false;}
      catch(e){if(mine===gen&&$('#cc-error'))errorBox($('#cc-error'),e);}}
    $$('[data-cc]').forEach(x=>x.onclick=()=>{n=Math.max(min,Math.min(max,n+Number(x.dataset.cc)));requestKey=key();price();});$('#cc-back').onclick=()=>detail(b.id);price();
    $('#cc-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;if(!quote||f.getAttribute('aria-busy')==='true')return;busy(f,true);
      try{const r=await api(scoped(`/bookings/${b.id}`),{method:'PATCH',body:{...sel(),...pay,notes:b.notes||'',requestKey,expectedVersion:b.version,expectedQuote:{configurationRevisionId:quote.configurationRevisionId,amountMinor:quote.amountMinor,chargeMinor:quote.chargeMinor}}});await afterCommit('Количество клиентов изменено.',r.booking);}
      catch(error){errorBox($('#cc-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  async function detail(id) {
    let active=true;const d=modal('Бронирование',ctx.config.capabilities.manageAll?'<div class="dialog-loading" role="status">Загружаем бронирование…</div>':loading('Загружаем бронирование…'),{onClose:()=>{active=false;}});
    try {const result=await api(scoped(`/bookings/${encodeURIComponent(id)}`));if(!active)return;renderDetail({...result.booking,discounts:result.discounts||[],giftDiscount:result.giftDiscount||null},result.history||[],result.payments||[]);}
    catch(e){if(active)$('#dialog-body').insertAdjacentHTML('beforeend',`<div class="error" role="alert">${esc(e.message)}</div>`);}
  }
  // ТЗ 25.12.2026 (макет): карточка своей аренды у тренера.
  function trainerDetail(b,history,payments){
    const list=b.discounts||[],line=(k,v)=>`<div><dt>${k}</dt><dd>${v}</dd></div>`,sub=b.subscription,back=b.status==='cancelled'?payments.filter(p=>p.entryType==='refund'&&p.method==='deposit').reduce((n,p)=>n+p.amountMinor,0):0;
    const when=x=>`${esc(fullDate(x,zone))}, ${time(x,zone)}`;
    const pay=b.balanceDueMinor>0&&b.status!=='cancelled',edit=b.canEdit||b.canEditClients;
    return `${rentalCard(b,zone)}${['confirmed'].includes(b.status)?TECH:''}
      <dl class="fields icebox">${line('Тренер',esc(b.trainerName||ctx.session.user.name))}${ctx.residencyUI?.bookingLines(b)||''}${line('Длительность',esc(hoursText(b.durationMinutes)))}${line('Клиентов',b.clientCount)}
      ${list.length?line('Аренда без скидки',money(list.reduce((n,x)=>n+Number(x.amountMinor),Number(b.amountMinor)))):''}${list.map(x=>line(x.kind==='manual'?'Скидка студии':esc(x.name)+(x.percent?` ${String(x.percent).replace('.',',')}%`:''),`−${money(x.amountMinor)}`)).join('')}${line('Стоимость аренды',money(b.amountMinor))}
      ${sub?line('Абонемент',esc((sub.parts?.length>1?sub.parts.map(x=>`${x.name}, ${hoursText(x.minutes)}`).join(' + '):sub.name)+(sub.returned?' · занятие возвращено':'')+(sub.surchargeMinor?` · доплата ${money(sub.surchargeMinor)}`:''))):''}
      ${b.status==='cancelled'?`${b.cancelledAt?line('Отменено',when(b.cancelledAt)):''}${line('Удержание при отмене',money(b.chargeMinor))}`:''}${b.lateChangeFeeMinor>0?line('Удержание за поздний перенос',money(b.lateChangeFeeMinor)):''}
      ${line('Получено с учетом возвратов',money(b.paidMinor))}${b.debtWrittenOffMinor?line('Долг списан',money(b.debtWrittenOffMinor)):''}${line('Осталось оплатить',money(b.balanceDueMinor))}${b.refundDueMinor>0?line('Студия вернет',money(b.refundDueMinor)):''}${back>0?line('Зачислено на депозит',money(back)):''}</dl>
      ${b.refundDueMinor>0?'<div class="icebox pnote">Возврат еще не выполнен. Администратор согласует способ и отметит фактический возврат.</div>':''}
      <div class="guestbox icebox" id="booking-attendees" aria-live="polite">Клиенты на занятии</div>${b.notes?`<div class="icebox pnote"><b>Комментарий</b><br><span class="mk-pre">${esc(b.notes)}</span></div>`:''}
      ${b.status==='confirmed'&&Date.parse(b.startsAt)>Date.now()?`<p class="mutedtext">Изменить бронирование можно не позднее чем за 6 часов до начала аренды.${/^MAT_/.test(b.roomCode)?' Количество клиентов можно изменить до начала аренды.':''}</p>`:''}
      <div class="actions">${b.canEdit?'<button type="button" class="sbutton" id="edit-booking">Изменить</button>':b.canEditClients?'<button type="button" class="sbutton" id="edit-clients">Изменить число клиентов</button>':''}${b.canCancel?'<button type="button" class="sbutton red" id="cancel-booking">Отменить</button>':''}${pay?`<button type="button" class="cta" id="pay-booking-trainer">Оплатить ${money(b.balanceDueMinor)}</button>`:''}<button type="button" class="sbutton" id="booking-chat">Написать студии</button></div><div id="booking-coupon"></div>
      ${payments.length?`<details class="mk-log"><summary>Оплаты и возвраты</summary>${payments.map(p=>`<p><b>${p.entryType==='payment'?'Оплата':'Возврат'} · ${esc(methodText[p.method]||p.method)} · ${money(p.amountMinor)}</b><br>${when(p.createdAt)}</p>`).join('')}</details>`:''}
      ${history.length?`<details class="mk-log"><summary>История изменений</summary>${history.map(h=>`<p><b>${esc(tidy(h.summary||h.action))}</b><br>${esc(h.actorName||'Студия')} · ${when(h.createdAt)}</p>`).join('')}</details>`:''}<div class="number">Номер ${esc(b.id)}</div>`;
  }
  function renderDetail(b,history,payments=[]) {
    const staffView=!!ctx.config.capabilities.manageAll;
    const d=staffView?modal('Бронирование',`<div class="detail-hero"><p class="eyebrow">${esc(b.roomName||b.roomCode)}</p><h3>${esc(fullDate(b.startsAt,zone))}</h3><p class="detail-time">${time(b.startsAt,zone)}–${time(b.endsAt,zone)}</p><span class="badge">${statusText[b.status]||esc(b.status)}</span> <span class="badge payment-${esc(b.paymentStatus)}">${paymentText[b.paymentStatus]||esc(b.paymentStatus)}</span></div>${staffView?'<div id="bd-gift" hidden></div>':''}${techNote(ctx.config)}<dl class="detail-list">${b.holder==='none'?'<div><dt>Тренер</dt><dd>Тренер не указан</dd></div>':b.holder==='guest'?`<div><dt>Арендатор</dt><dd>${esc(b.guestName||b.trainerName)} <span class="badge">без аккаунта</span></dd></div>${b.guestPhone?`<div><dt>Телефон</dt><dd><a href="tel:${esc(b.guestPhone.replace(/[^0-9+]/g,''))}">${esc(b.guestPhone)}</a></dd></div>`:''}`:`<div><dt>Тренер</dt><dd>${staffView&&b.trainerId?`<a class="trainer-pill" href="#/trainers/${esc(b.trainerId)}">${esc(b.trainerName)}${b.trainerPhone4?` · ${esc(b.trainerPhone4)}`:''}</a>`:esc(b.trainerName||ctx.session.user.name)}${b.isNew?' <b class="new-badge" title="Первая аренда в SÕL">NEW</b>':''}</dd></div>`}${ctx.residencyUI?.bookingLines(b)||''}<div><dt>Длительность</dt><dd>${durationLabel(b.durationMinutes)}${b.pricedDurationMinutes&&b.pricedDurationMinutes!==b.durationMinutes&&b.durationMinutes-b.pricedDurationMinutes!==5?` <span class="muted small">· тариф ${durationLabel(b.pricedDurationMinutes)}</span>`:''}</dd></div><div><dt>Клиентов</dt><dd>${b.clientCount}</dd></div>${b.regularityKept?(k=>`<div><dt>Регулярность сохранена</dt><dd>${esc(ctx.config.rooms.find(r=>r.code===k.original.roomCode)?.name||k.original.roomCode)} · ${esc(new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long',timeZone:zone}).format(new Date(k.original.startsAt)))}, ${time(k.original.startsAt,zone)} <span class="muted small">· ${esc(k.byName)}: ${esc(k.reason)}</span></dd></div>`)(b.regularityKept):b.reformerFree&&ctx.config.capabilities.residency?'<div><dt>Регулярность</dt><dd>Не засчитывается: REFORMER 1 был свободен</dd></div>':''}<div><dt>${b.discounts?.length?'Цена без скидки':'Стоимость аренды'}</dt><dd>${money((b.discounts||[]).reduce((sum,x)=>sum+Number(x.amountMinor),Number(b.amountMinor)),currency)}</dd></div>${(b.discounts||[]).map(x=>`<div><dt>${x.kind==='manual'?'Скидка студии':x.kind==='coupon'?`Купон «${esc(x.name)}»`:`Акция «${esc(x.name)}»`}</dt><dd>−${money(x.amountMinor,currency)}${x.reason?` <span class="muted small">· ${esc(x.reason)}</span>`:''}</dd></div>`).join('')}${b.discounts?.length?`<div><dt>Стоимость аренды</dt><dd>${money(b.amountMinor,currency)}</dd></div>`:''}${b.subscription?`<div><dt>Оплата</dt><dd>Абонемент «${esc(b.subscription.parts?.length>1?b.subscription.parts.map(x=>`${x.name}» — ${hoursText(x.minutes)}`).join(' + «'):b.subscription.name)}${b.subscription.parts?.length>1?'':'»'}${b.subscription.returned?' · занятие возвращено':''}${b.subscription.surchargeMinor?` · доплата ${money(b.subscription.surchargeMinor,currency)}`:''}${b.subscription.substitution==='studio_technical'?' · техническая замена студией':b.subscription.substitution==='trainer_upgrade'?' · переход на SPLIT':''}</dd></div>`:''}${b.status==='cancelled'&&b.cancelledByName?`<div><dt>Отменил(а)</dt><dd>${esc(b.cancelledByName)}${b.cancelledAt?` <span class="muted small">· ${esc(fullDate(b.cancelledAt,zone))}, ${time(b.cancelledAt,zone)}</span>`:''}</dd></div>`:''}${b.status==='cancelled'?`<div><dt>Удержание при отмене</dt><dd>${money(b.chargeMinor,currency)}</dd></div>`:''}${b.lateChangeFeeMinor>0?`<div><dt>Удержание за поздний перенос</dt><dd>${money(b.lateChangeFeeMinor,currency)}</dd></div>`:''}${b.penaltyWaiverReason?`<div><dt>Удержание снижено</dt><dd>${esc(b.penaltyWaiverReason)}</dd></div>`:''}<div><dt>Получено с учетом возвратов</dt><dd>${money(b.paidMinor,currency)}</dd></div>${b.debtWrittenOffMinor?`<div><dt>Долг списан</dt><dd>${money(b.debtWrittenOffMinor,currency)}</dd></div>`:''}<div><dt>Осталось оплатить</dt><dd>${money(b.balanceDueMinor,currency)}</dd></div>${b.refundDueMinor>0?`<div class="refund-line"><dt>Студии необходимо вернуть</dt><dd>${money(b.refundDueMinor,currency)}</dd></div>`:''}${(v=>b.status==='cancelled'&&v>0?`<div class="deposit-line"><dt>Зачислено на депозит</dt><dd>${money(v,currency)}</dd></div>`:'')(payments.filter(p=>p.entryType==='refund'&&p.method==='deposit').reduce((n,p)=>n+p.amountMinor,0))}</dl>${b.holder==='guest'?'':'<section class="attendees" id="booking-attendees" aria-live="polite"></section>'}${b.refundDueMinor>0?'<p class="notice">Возврат еще не выполнен. Администратор согласует способ и отметит фактический возврат денег.</p>':''}${staffView?`<div id="bd-residency"></div><div class="note"><h3>Комментарий тренера</h3><p>${b.notes?esc(b.notes):'<span class="muted">—</span>'}</p></div><div class="note note-internal"><h3>Внутренний комментарий <span class="optional">виден только администраторам и владельцу</span></h3><p id="staff-note-text">${b.staffNote?esc(b.staffNote):'<span class="muted">—</span>'}</p><button type="button" class="text-button" id="staff-note-edit">${b.staffNote?'Изменить':'Добавить'}</button></div>`:b.notes?`<div class="note"><h3>Комментарий</h3><p>${esc(b.notes)}</p></div>`:''}${!staffView&&b.status==='confirmed'&&Date.parse(b.startsAt)>Date.now()?`<p class="small muted bd-rule">Изменить бронирование можно не позднее чем за 6 часов до начала аренды.${/^MAT_/.test(b.roomCode)?' Количество клиентов можно изменить до начала аренды.':''}</p>`:''}<div class="action-row">${b.canEdit?'<button class="primary" id="edit-booking">Изменить</button>':b.canEditClients?'<button class="primary" id="edit-clients">Изменить количество клиентов</button>':''}${staffView&&b.holder==='none'&&!b.canEdit?'<button class="secondary" id="assign-trainer">Указать тренера</button>':''}${b.canCancel?'<button class="secondary danger" id="cancel-booking">Отменить</button>':''}${b.canMarkNoShow?'<button class="secondary" id="no-show-booking">Не пришел</button>':''}${ctx.config.capabilities.managePayments&&b.balanceDueMinor>0?'<button class="secondary" id="payment-booking">Оплата</button>':''}${ctx.config.capabilities.managePayments&&(b.paidMinor>0||(b.subscription&&!b.subscription.returned))?'<button class="secondary" id="correct-payment">Исправить оплату</button>':''}${!ctx.config.capabilities.manageAll&&b.holder!=='guest'&&b.balanceDueMinor>0&&b.status!=='cancelled'?`<button class="primary" id="pay-booking-trainer">Оплатить ${money(b.balanceDueMinor,currency)}</button>`:''}${ctx.config.capabilities.managePayments&&ctx.online?.available()&&payments.filter(p=>p.method==='online').reduce((n,p)=>n+(p.entryType==='payment'?p.amountMinor:-p.amountMinor),0)>0?'<button class="secondary" id="online-refund-booking">Вернуть на карту</button>':''}${staffView&&ctx.config.capabilities.managePayments&&b.status==='cancelled'&&b.refundDueMinor>0&&b.holder==='trainer'&&b.trainerId?'<button class="primary" id="to-deposit">Положить на депозит</button>':''}${ctx.config.capabilities.managePayments&&b.refundDueMinor>0?'<button class="secondary" id="refund-booking">Отметить возврат</button>':''}${b.holder==='guest'?'':`<button class="secondary" id="booking-chat">Написать ${ctx.config.capabilities.manageAll?'тренеру':'студии'}</button>`}</div>${payments.length?`<details class="history"><summary>Оплаты и возвраты</summary><ol>${payments.map(p=>`<li><strong>${p.entryType==='payment'?'Оплата':'Возврат'} · ${esc(methodText[p.method]||p.method)} · ${money(p.amountMinor,currency)}</strong><span>${esc(fullDate(p.createdAt,zone))}, ${time(p.createdAt,zone)}</span></li>`).join('')}</ol></details>`:''}${history.length?`<details class="history"><summary>История изменений</summary><ol>${history.map(h=>`<li><strong>${esc(h.summary||h.action)}</strong><span>${esc(h.actorName||'Студия')} · ${esc(fullDate(h.createdAt,zone))}, ${time(h.createdAt,zone)}</span>${correctionMark(h.correction,zone)}${correctionButtons(h)}</li>`).join('')}</ol></details>`:''}<p class="muted small booking-id">Номер ${esc(b.id)}</p>`):modal('Ваша аренда',trainerDetail(b,history,payments));
    // ТЗ 08.12.2026: the trainer's gift discount, marked used right from the booking.
    if(staffView)ctx.lists?.bookingGift($('#bd-gift'),b.giftDiscount,b.id,()=>{ctx.refresh?.();detail(b.id);});
    ctx.residencyUI?.bookingMark($('#bd-residency'),b);ctx.journal?.bind(d,()=>{detail(b.id);ctx.refresh?.();});$('#edit-clients')?.addEventListener('click',()=>changeClients(b));
    $('#assign-trainer')?.addEventListener('click',()=>assignTrainer(b));$('#edit-booking')?.addEventListener('click',()=>open(b));$('#correct-payment')?.addEventListener('click',()=>correctPayment(b));$('#cancel-booking')?.addEventListener('click',()=>cancel(b));$('#payment-booking')?.addEventListener('click',()=>settlement(b,false));$('#no-show-booking')?.addEventListener('click',()=>noShow(b));$('#pay-booking-trainer')?.addEventListener('click',()=>payBooking(b));$('#staff-note-edit')?.addEventListener('click',()=>staffNote(b));$('#online-refund-booking')?.addEventListener('click',()=>ctx.online.refund({target:'booking',id:b.id,suggestedMinor:b.refundDueMinor,title:`${b.roomName||b.roomCode} · ${fullDate(b.startsAt,zone)}, ${time(b.startsAt,zone)}`,after:()=>detail(b.id)}));$('#refund-booking')?.addEventListener('click',()=>settlement(b,true));$('#to-deposit')?.addEventListener('click',()=>toDeposit(b));$('#booking-chat')?.addEventListener('click',()=>{closeModal();ctx.startChat(b.trainerId);});
    ctx.trainerClients?.attendees($('#booking-attendees'),b,()=>detail(b.id));
    // Дополнение №3: «Оплатить» on a reminder card opens the booking straight at the payment.
    if(ctx.routeQuery?.get('pay')==='1'){ctx.routeQuery.delete('pay');$('#pay-booking-trainer')?.click();}
  }
  async function cancel(b){
    let active=true;modal('Отмена аренды','<p role="status">Рассчитываем условия отмены…</p>',{onClose:()=>active=false});
    try{const p=await api(scoped(`/bookings/${b.id}/cancel-preview`),{method:'POST',body:{}});if(!active)return;
      const d=modal('Отменить аренду?',`<form id="cancel-form"><p>${esc(b.roomName||b.roomCode)} · ${esc(fullDate(b.startsAt,zone))} · ${time(b.startsAt,zone)}</p>${p.waivable?`<fieldset class="late-change"><legend>Как отменить</legend><label class="check-row"><input type="radio" name="penaltyChoice" value="keep" checked><span>По правилам отмены — ${p.rule==='started'?(p.subscriptionMinutes.length&&!p.penaltyMinor?'минуты абонемента не возвращаются':'удержание 100%'):p.rule==='late'?'удержание 20%':'удержание за поздний перенос'}${p.penaltyMinor+p.lateChangeFeeMinor?` · ${money(p.penaltyMinor+p.lateChangeFeeMinor,currency)}`:''}</span></label>${p.penaltyMinor?'<label class="check-row"><input type="radio" name="penaltyChoice" value="partial"><span>Удержать часть — уважительная причина</span></label>':''}<label id="keep-field" hidden>Удержать, руб.<input type="number" name="keepPenalty" min="0" max="${Math.max(0,p.penaltyMinor-1)/100}" step="0.01" inputmode="decimal"></label><label class="check-row"><input type="radio" name="penaltyChoice" value="waive"><span>Без удержания — полная отмена, оплаченное возвращается полностью</span></label></fieldset>`:''}<dl class="detail-list fields icebox" id="cancel-money"></dl><p class="notice" id="cancel-notice">${p.rule==='started'?'Аренда уже началась: стоимость не возвращается и не переносится на депозит.':p.refundDueMinor>0?'Отмена освободит зал. Депозит и кэшбэк вернутся сразу, остальное вернет администратор.':'После подтверждения время станет доступно другим тренерам.'}</p><label><span id="reason-label">Причина отмены${ctx.config.capabilities.manageAll?'':' (необязательно)'}</span><textarea name="reason" maxlength="1000" ${ctx.config.capabilities.manageAll?'required minlength="3"':''} rows="2"></textarea></label><div id="cancel-residency"></div><div id="cancel-error" class="error" hidden></div><div class="dialog-footer"><button class="secondary" type="button" id="keep-booking">${ctx.config.capabilities.manageAll?'Оставить бронь':'Оставить'}</button><button class="primary danger-fill" type="submit">${ctx.config.capabilities.manageAll?'Подтвердить отмену':'Отменить аренду'}</button></div></form>`);$('#keep-booking').onclick=()=>detail(b.id);
      const ruleNotice=$('#cancel-notice').textContent;ctx.residencyUI?.cancelMark($('#cancel-residency'),b);
      const cf=$('#cancel-form'),choice=()=>p.waivable?cf.elements.penaltyChoice.value:'keep',waiving=()=>choice()!=='keep';
      const kept=()=>choice()==='partial'?Math.round(Number(cf.elements.keepPenalty.value||0)*100):choice()==='waive'?0:p.penaltyMinor;
      const showMoney=()=>{if(p.waivable)$('#keep-field').hidden=choice()!=='partial';if(cf.elements.keepPenalty)cf.elements.keepPenalty.required=choice()==='partial';
        const fee=choice()==='waive'?0:p.lateChangeFeeMinor,charge=kept()+fee,net=p.paidMinor||0,m={refundDueMinor:Math.max(0,net-charge),balanceDueMinor:Math.max(0,charge-net)};const hoursBack=p.subscriptionMinutes.length&&(p.subscriptionMinutesReturned||choice()!=='keep');const RULE={free:`Бесплатная отмена: за ${p.windowHours} ${plural(p.windowHours,'час','часа','часов')} до начала`,subscription:'Абонемент: бесплатная отмена до начала занятия',late:`Менее ${p.windowHours} часов до начала: удержание 20%`,started:'Аренда началась: удержание 100%'};
        $('#cancel-money').innerHTML=`<div><dt>Стоимость бронирования</dt><dd>${money(p.amountMinor,currency)}</dd></div><div><dt>Правило</dt><dd>${esc(RULE[p.rule])}</dd></div><div><dt>Удержание</dt><dd>${money(kept(),currency)}</dd></div>${fee?`<div><dt>Удержание за поздний перенос</dt><dd>${money(fee,currency)}</dd></div>`:''}<div><dt>Возврат</dt><dd>${money(m.refundDueMinor,currency)}</dd></div><div><dt>Задолженность</dt><dd>${money(m.balanceDueMinor,currency)}</dd></div>${p.subscriptionMinutes.map(u=>`<div><dt>${hoursBack?'Вернется на абонемент':'Минуты не возвращаются'}${u.number?` № ${String(u.number).padStart(6,'0')}`:''}</dt><dd>${esc(hoursText(u.minutes))}</dd></div>`).join('')}`;
        $('#cancel-notice').textContent=choice()==='waive'?(net>0?'Отмена без удержания: оплаченное возвращается полностью. Депозит и кэшбэк вернутся сразу, остальное отметьте кнопкой «Отметить возврат».':'Отмена без удержания: ничего не списывается.'):ruleNotice;$('#reason-label').textContent=choice()==='waive'?'Причина отмены без удержания (обязательно)':choice()==='partial'?'Причина снижения удержания':'Причина отмены';cf.elements.reason.minLength=waiving()?5:(ctx.config.capabilities.manageAll?3:0);};
      for(const r of cf.querySelectorAll('[name="penaltyChoice"]'))r.addEventListener('change',showMoney);cf.elements.keepPenalty?.addEventListener('input',showMoney);showMoney();
      let requestKey=key(),fingerprint='';cf.onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;if(f.getAttribute('aria-busy')==='true')return;const reason=f.elements.reason.value.trim(),waive=waiving(),keep=kept(),fp=`${choice()}|${keep}|${reason}`;if(fingerprint&&fingerprint!==fp)requestKey=key();let mark=null;try{mark=ctx.residencyUI?.cancelMarkCheck($('#cancel-residency'));}catch(error){errorBox($('#cancel-error'),error);return;}fingerprint=fp;busy(f,true);clearError($('#cancel-error'));try{const r=await api(scoped(`/bookings/${b.id}/cancel`),{method:'POST',body:{requestKey,expectedVersion:p.version,expectedPenaltyMinor:keep,reason,...(waive?{waivePenalty:true}:{}),...(choice()==='partial'?{keepPenaltyMinor:keep}:{})}});await ctx.residencyUI?.saveCancelMark(b.id,mark);await afterCommit('Аренда отменена.',r.booking);}catch(error){errorBox($('#cancel-error'),error);}finally{if(f.isConnected)busy(f,false);}};
    }catch(e){if(active)$('#dialog-body').insertAdjacentHTML('beforeend',`<div class="error" role="alert">${esc(e.message)}</div>`);}
  }
  function assignTrainer(b){
    modal('Указать тренера','<div id="assign-picker"></div><div class="error" id="assign-error" hidden></div>');
    trainerPicker($('#assign-picker'),{trainers:ctx.trainers,onChange:async id=>{if(!id)return;try{const r=await api(scoped(`/bookings/${b.id}/assign-trainer`),{method:'POST',body:{trainerId:id,expectedVersion:b.version}});await afterCommit('Тренер указан.',r.booking);}catch(e){errorBox($('#assign-error'),e);}}}).focus();
  }
  // ТЗ 03.11.2026 §3.3: a wrong payment is reversed and the right one booked; no real refund runs.
  async function correctPayment(b){
    let o;try{o=await api(scoped(`/bookings/${b.id}/payment-correction`));}catch(e){toast(e.message);return;}
    const num=n=>n?` № ${String(n).padStart(6,'0')}`:'';
    const label=p=>p.kind==='money'?`${methodText[p.method]||p.method} — ${money(p.amountMinor,currency)}`:`Абонемент${num(p.number)} «${p.name}» — ${hoursText(p.minutes)}`;
    const parts=o.parts.filter(p=>p.correctable);
    const d=modal('Исправить оплату',`<form id="correct-form" class="compact-form">${o.parts.some(p=>!p.correctable)?'<p class="small muted">Онлайн-оплата исправляется только через возврат платежа.</p>':''}${parts.length?`<label>Что исправить<select name="part">${parts.map((p,i)=>`<option value="${i}">${esc(label(p))}</option>`).join('')}</select></label><label id="correct-amount-field">Сумма, руб.<input name="amount" type="number" min="1" step="1" inputmode="numeric"></label><label>Правильный способ<select name="to">${['cash','card','transfer'].map(m=>`<option value="${m}">${methodText[m]}</option>`).join('')}${o.hasTrainer?`<option value="deposit">Депозит (доступно ${money(o.depositMinor,currency)})</option><option value="cashback">Кэшбэк (доступно ${money(o.cashbackMinor,currency)})</option>`:''}${o.subscriptions.map(u=>`<option value="sub:${esc(u.id)}">Абонемент${num(u.number)} «${esc(u.name)}», остаток ${esc(hoursText(u.remainingMinutes))}</option>`).join('')}<option value="none">Не оплачено</option></select></label><label id="correct-ref-field" hidden>Номер перевода<input name="reference" maxlength="200"></label><label>Причина исправления<textarea name="reason" required minlength="3" maxlength="500" rows="2"></textarea></label><p class="notice">Ошибочная операция будет отменена, остатки пересчитаны. Реальный возврат через платежную систему не запускается.</p><div class="error" id="correct-error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="correct-no">Отмена</button><button class="primary" type="submit">Исправить</button></div>`:'<p>Исправлять нечего: по этой брони нет оплат.</p><div class="dialog-footer"><button type="button" class="secondary" id="correct-no">Закрыть</button></div>'}</form>${o.corrections.length?`<h3 class="small">История исправлений</h3><ul class="correction-list">${o.corrections.map(c=>`<li><span>${esc(fullDate(c.createdAt,zone))}, ${time(c.createdAt,zone)} · ${esc(c.actorName)}</span><span class="muted">${esc(c.reason)}</span></li>`).join('')}</ul>`:''}`);
    d.querySelector('#correct-no').onclick=()=>detail(b.id);
    const f=$('#correct-form');if(!parts.length)return;
    const sync=()=>{const p=parts[Number(f.elements.part.value)],money_=p.kind==='money';$('#correct-amount-field').hidden=!money_;f.elements.amount.required=money_;if(money_){f.elements.amount.value=p.amountMinor/100;f.elements.amount.max=p.amountMinor/100;}
      for(const opt of f.elements.to.options)opt.disabled=money_?opt.value===p.method:opt.value===`sub:${p.subscriptionId}`;if(f.elements.to.selectedOptions[0]?.disabled)f.elements.to.value=[...f.elements.to.options].find(x=>!x.disabled).value;syncRef();};
    const syncRef=()=>{const t=f.elements.to.value==='transfer';$('#correct-ref-field').hidden=!t;f.elements.reference.required=t;};
    f.elements.part.onchange=sync;f.elements.to.onchange=syncRef;sync();
    const requestKey=key();f.onsubmit=async e=>{e.preventDefault();if(f.getAttribute('aria-busy')==='true')return;const p=parts[Number(f.elements.part.value)],v=f.elements.to.value;busy(f,true);clearError($('#correct-error'));
      try{const r=await api(scoped(`/bookings/${b.id}/payment-correction`),{method:'POST',body:{requestKey,expectedVersion:o.version,reason:f.elements.reason.value.trim(),from:p.kind==='money'?{kind:'money',method:p.method,amountMinor:Math.round(Number(f.elements.amount.value)*100)}:{kind:'subscription',subscriptionId:p.subscriptionId},to:v.startsWith('sub:')?{method:'subscription',subscriptionId:v.slice(4)}:{method:v,...(v==='transfer'?{reference:f.elements.reference.value.trim()}:{})}}});await afterCommit('Оплата исправлена.',r.booking);}
      catch(error){errorBox($('#correct-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  // ТЗ 24.11.2026: a cancelled, paid rental — what is due back goes onto the trainer's deposit in one step.
  // The amount is the refund due: the cancellation charge stays with the studio, subscription minutes are not money.
  function toDeposit(b){
    const sum=b.refundDueMinor;
    modal('Положить на депозит?',`<p>${esc(b.trainerName||'Тренер')}${b.trainerPhone4?` · ${esc(b.trainerPhone4)}`:''}</p><p>На депозит тренера будет зачислено <strong>${money(sum,currency)}</strong> — сумма к возврату по этой отмене (удержание по правилам отмены не возвращается).</p><div id="dep-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="dep-no">Отмена</button><button type="button" class="primary" id="dep-yes">Зачислить ${money(sum,currency)}</button></div>`);
    $('#dep-no').onclick=()=>detail(b.id);
    $('#dep-yes').onclick=async e=>{e.currentTarget.disabled=true;
      try{await api(scoped(`/bookings/${b.id}/refunds`),{method:'POST',body:{requestKey:key(),expectedVersion:b.version,parts:[{method:'deposit',amountMinor:sum}],note:'Положено на депозит после отмены'}});toast('Зачислено на депозит тренера.');detail(b.id);ctx.refresh?.();}
      catch(error){e.currentTarget.disabled=false;errorBox($('#dep-error'),error);}};
  }
  // §7: one payment split between methods; refunds may go onto the deposit.
  async function settlement(b,refund){
    let due=refund?b.refundDueMinor:b.balanceDueMinor;const trainer=b.holder!=='guest';
    // ТЗ 16.11.2026: staff may pay a rental with the trainer's subscription.
    const subPossible=!refund&&trainer&&b.trainerId&&!b.subscription&&!(b.paidMinor>0);let subOptions=[],subUnavailable=[],subChosen=null;
    let wallet={depositMinor:0,cashbackMinor:0},cashbackPaid=0;
    modal(refund?'Зафиксировать возврат':'Отметить оплату','<p role="status">Загружаем данные…</p>');
    try{if(trainer)wallet=(await api(scoped(`/wallets/${b.trainerId}`))).wallet;
      if(refund){const d=await api(scoped(`/bookings/${b.id}`));cashbackPaid=d.payments.reduce((n,p)=>n+(p.method==='cashback'?(p.entryType==='payment'?p.amountMinor:-p.amountMinor):0),0);}}
    catch(e){$('#dialog-body').insertAdjacentHTML('beforeend',`<div class="error" role="alert">${esc(e.message)}</div>`);return;}
    const rows=[['cash','Наличные'],['card','Карта'],['transfer','Банковский перевод'],
      ...(trainer?[['deposit',refund?'На депозит тренера':`Депозит · доступно ${money(wallet.depositMinor,currency)}`]]:[]),
      ...(trainer&&(refund?cashbackPaid>0:wallet.cashbackMinor>0)?[['cashback',refund?`На кэшбэк · не больше ${money(cashbackPaid,currency)}`:`Кэшбэк · доступно ${money(wallet.cashbackMinor,currency)}`]]:[])];
    modal(refund?'Зафиксировать возврат':'Отметить оплату',`<form id="settlement-form"><p class="notice">${refund?'Сначала верните деньги тренеру — эта запись только фиксирует возврат. Возврат на депозит зачисляется сразу.':'Отмечайте только деньги, которые студия уже получила. Оплату можно разделить между способами.'}</p>${!refund&&ctx.config.onlinePayments&&due>=100?`<div class="pay-link-box"><button type="button" class="secondary" id="copy-pay-link">Скопировать ссылку</button><p class="small muted">Ссылка на онлайн-оплату ${money(due,currency)} для тренера. Бронь станет «Оплачено» сама после оплаты.</p><input id="pay-link-text" readonly hidden aria-label="Ссылка на оплату"></div>`:''}${subPossible?'<div id="sub-pay" class="sub-pay" hidden></div>':''}<p>${refund?'К возврату':'К оплате'}: <strong id="due-sum">${money(due,currency)}</strong></p><div class="split-rows">${rows.map(([m,label],i)=>`<label class="split-row"><span>${esc(label)}</span><input name="part-${m}" type="number" min="0" step="0.01" inputmode="decimal" value="${i===0?due/100:''}" aria-label="${esc(label)}, руб."></label>`).join('')}</div><label id="reference-label" hidden>Номер или назначение перевода<input name="reference" maxlength="200"></label><p class="split-total" id="split-total"></p><label>Комментарий<input name="note" maxlength="1000"></label><div id="settlement-error" class="error" hidden></div><div class="dialog-footer"><button type="submit" class="primary">${refund?'Возврат выполнен':'Оплата получена'}</button></div></form>`);
    // ТЗ 14.11.2026: copying the link marks nothing as paid.
    $('#copy-pay-link')?.addEventListener('click',async e=>{const btn=e.currentTarget;btn.disabled=true;try{const r=await api(scoped(`/bookings/${b.id}/payment-link`),{method:'POST',body:{}});const out=$('#pay-link-text');out.value=r.url;out.hidden=false;try{await navigator.clipboard.writeText(r.url);toast('Ссылка на оплату скопирована');}catch{out.select();toast('Скопируйте ссылку из поля ниже');}}catch(err){toast(err.message);}finally{btn.disabled=false;}});
    const f=$('#settlement-form'),parts=()=>rows.map(([m])=>({method:m,amountMinor:Math.round(Number(f.elements[`part-${m}`].value||0)*100)})).filter(p=>p.amountMinor>0);
    const sync=()=>{const total=parts().reduce((n,p)=>n+p.amountMinor,0),transfer=parts().some(p=>p.method==='transfer');$('#reference-label').hidden=!transfer;f.elements.reference.required=transfer;
      $('#split-total').textContent=`Итого: ${money(total,currency)}${total<due&&total>0?` · останется ${money(due-total,currency)}`:''}`;$('#split-total').classList.toggle('over',total>due);};
    f.addEventListener('input',sync);sync();let requestKey=key(),fingerprint='';
    if(subPossible){(async()=>{try{
      const sel={roomCode:b.roomCode,startsAt:b.startsAt,durationMinutes:b.durationMinutes,clientCount:b.clientCount,bookingId:b.id,trainerId:b.trainerId};
      // ТЗ 26.11.2026: SPLIT REFORMER given for a busy REFORMER 1 — staff tick «Техническая замена».
      const canTech=ctx.config.capabilities.manageAll&&['SPLIT_REFORMER','REFORMER_1'].includes(b.roomCode)&&b.clientCount===1;let technical=false;
      // ТЗ 19.12.2026: frozen subscriptions that fit are listed too (blue «Заморожен» + the freeze).
      const load=async()=>{const r=await api(scoped(`/bookings/${b.id}/subscription-choices?frozen=1${technical?'&technical=1':''}`));subOptions=r.options||[];subUnavailable=r.unavailable||[];};
      await load();
      const box=$('#sub-pay');if(!box||(!subOptions.length&&!canTech))return;box.hidden=false;
      const paint=()=>{
      const after=o=>o.parts?.length>1?o.parts.map(p=>`«${p.name}»: сейчас ${hoursText(p.remainingMinutes)}, спишется ${hoursText(p.minutes)}, останется ${hoursText(Math.max(0,p.remainingMinutes-p.minutes))}`).join('; '):`сейчас ${hoursText(o.remainingMinutes)} · спишется ${hoursText(o.minutes)} · останется ${hoursText(Math.max(0,o.remainingMinutes-o.minutes))}`;
      box.innerHTML=`<fieldset class="late-change"><legend>Абонемент тренера</legend>${canTech?`<label class="check-row tech-row"><input type="checkbox" id="tech-sub"${technical?' checked':''}><span><strong>Техническая замена</strong><br><span class="small muted">${b.roomCode==='REFORMER_1'?'Техническая замена зала — часы спишутся с абонемента MAT без доплаты.':'Зал занят — тренер получил SPLIT REFORMER. Часы спишутся с абонемента REFORMER 1 или MAT без доплаты.'}</span></span></label>`:''}<label class="check-row"><input type="radio" name="subPay" value="" checked><span>Не использовать</span></label>${subOptions.length?'':`<p class="small muted">${technical?'У тренера нет действующего абонемента REFORMER 1 или MAT с остатком на эту дату.':'Подходящих абонементов нет.'}</p>`}${subOptions.map(o=>`<label class="check-row"><input type="radio" name="subPay" value="${esc(o.id)}"><span><strong>${esc(subscriptionLabel(o))}</strong>${o.freeze?` <span class="badge badge-frozen">Заморожен</span> <span class="small frozen-span">${esc(spanText(o.freeze.startsOn,o.freeze.endsOn))}</span>`:''}<br><span class="small muted">${esc(after(o))}${o.surchargeMinor?` · доплата ${money(o.surchargeMinor,currency)} другими способами`:''}</span>${o.substitution==='studio_technical'?`<br><span class="small tech-mark">Техническая замена: ${esc(o.name)} → SPLIT REFORMER</span>`:''}<br><span class="small">Клиент: ${o.clientNames?.length?esc(o.clientNames.join(', ')):'<span class="muted">Клиент не указан</span>'}</span>${o.staffNote?`<br><span class="small sub-staff-note">Комментарий: ${esc(o.staffNote)}</span>`:''}</span></label>`).join('')}${unavailableHtml(subUnavailable)}</fieldset>`;
      $$('[name="subPay"]',box).forEach(r=>r.onchange=async()=>{subChosen=subOptions.find(o=>o.id===r.value)||null;
        due=subChosen?subChosen.surchargeMinor:b.balanceDueMinor;$('#due-sum').textContent=money(due,currency);
        rows.forEach(([m],k)=>{f.elements[`part-${m}`].value=k===0&&due>0?due/100:'';});sync();
});
      $('#tech-sub',box)?.addEventListener('change',async e=>{technical=e.target.checked;subChosen=null;due=b.balanceDueMinor;$('#due-sum').textContent=money(due,currency);
        rows.forEach(([m],k)=>{f.elements[`part-${m}`].value=k===0&&due>0?due/100:'';});sync();try{await load();}catch(err){toast(err.message);}paint();});};
      paint();
    }catch{}})();}
    f.onsubmit=async e=>{e.preventDefault();if(f.getAttribute('aria-busy')==='true')return;const list=parts(),total=list.reduce((n,p)=>n+p.amountMinor,0);clearError($('#settlement-error'));
      if(subChosen){
        if(total>due){errorBox($('#settlement-error'),new Error('Сумма больше доплаты.'));return;}
        // ТЗ 19.12.2026: a rental on a freeze day — confirm what happens to the rest of the freeze. Closing it changes nothing.
        let freezeMode;
        if(subChosen.freeze?.interrupts){freezeMode=await askFreeze(subChosen,f);if(!freezeMode)return;}
        busy(f,true);
        try{let booking=(await api(scoped(`/bookings/${b.id}/subscription-payment`),{method:'POST',body:{requestKey,expectedVersion:b.version,subscriptionId:subChosen.id,...(subChosen.substitution==='studio_technical'?{substitution:'studio_technical'}:{}),...(freezeMode?{freezeMode}:{})}})).booking;
          if(list.length&&booking.balanceDueMinor>0){const reference=f.elements.reference.value.trim();booking=(await api(scoped(`/bookings/${b.id}/payments`),{method:'POST',body:{requestKey:key(),expectedVersion:booking.version,parts:list.map(p=>p.method==='transfer'?{...p,reference}:p),...(f.elements.note.value.trim()?{note:f.elements.note.value.trim()}:{})}})).booking;}
          await afterCommit(booking.balanceDueMinor>0?`Списано с абонемента. Осталось оплатить ${money(booking.balanceDueMinor,currency)}`:'Оплачено абонементом.',booking);}
        catch(error){errorBox($('#settlement-error'),error);}finally{if(f.isConnected)busy(f,false);}
        return;
      }
      if(!list.length){errorBox($('#settlement-error'),new Error('Укажите сумму хотя бы для одного способа.'));return;}
      if(total>due){errorBox($('#settlement-error'),new Error(`Сумма больше, чем ${refund?'к возврату':'к оплате'}.`));return;}
      const reference=f.elements.reference.value.trim(),body={expectedVersion:b.version,parts:list.map(p=>p.method==='transfer'?{...p,reference}:p),...(f.elements.note.value.trim()?{note:f.elements.note.value.trim()}:{})};
      const fp=JSON.stringify(body);if(fingerprint&&fp!==fingerprint)requestKey=key();fingerprint=fp;body.requestKey=requestKey;busy(f,true);
      try{const r=await api(scoped(`/bookings/${b.id}/${refund?'refunds':'payments'}`),{method:'POST',body});await afterCommit(refund?'Возврат записан.':'Оплата записана.',r.booking);}catch(error){errorBox($('#settlement-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  // ТЗ 19.12.2026: «Абонемент заморожен» — continue the freeze after the visit day or end it.
  // Shown over the payment form; «Отмена» brings the form back untouched.
  function askFreeze(o,form){
    return new Promise(resolve=>{
      const z=o.freeze,host=document.createElement('section');host.className='freeze-ask';host.setAttribute('role','group');host.setAttribute('aria-labelledby','fa-title');
      host.innerHTML=`<header class="fa-head"><span class="fa-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2M4 10.5l3.4.3L6 14M20 10.5l-3.4.3L18 14M4 13.5l3.4-.3M20 13.5l-3.4-.3"/></svg></span><h3 id="fa-title">Абонемент заморожен</h3></header>
        <p>При списании аренды заморозка будет прервана на день посещения. Выберите, что делать с оставшимися днями заморозки.</p>
        <div class="fa-card"><strong>${esc(o.name)}</strong><span class="small muted">Абонемент № ${esc(String(o.number||'').padStart(6,'0'))}</span>
          <div class="fa-row"><span class="small muted">Текущая заморозка</span><strong>${esc(spanText(z.startsOn,z.endsOn))}</strong></div>
          <div class="fa-row"><span class="small muted">Списание за аренду</span><strong>${esc(hoursText(o.minutes))}</strong></div></div>
        <label class="fa-opt"><input type="radio" name="freezeMode" value="continue" checked><strong>Продолжить заморозку</strong><span class="small muted">С ${esc(spanText(z.continue.startsOn,z.continue.endsOn,true))} включительно</span><span class="small muted">Абонемент действует до ${esc(fullDay(z.continue.expiresOn))}</span></label>
        <label class="fa-opt"><input type="radio" name="freezeMode" value="end"><strong>Завершить заморозку</strong><span class="small muted">Не возобновлять заморозку после посещения · вернется дней: ${z.end.returnsDays}</span><span class="small muted">Абонемент действует до ${esc(fullDay(z.end.expiresOn))}</span></label>
        <div class="fa-row fa-rest"><span>Остаток после списания</span><strong>${esc(hoursText(Math.max(0,o.remainingMinutes-o.minutes)))}</strong></div>
        <button type="button" class="primary fa-go" id="fa-go">Подтвердить оплату</button><button type="button" class="text-button fa-cancel" id="fa-cancel">Отмена</button>`;
      form.hidden=true;form.before(host);host.querySelector('#fa-go').focus();
      const done=v=>{host.remove();form.hidden=false;resolve(v);};
      host.querySelector('#fa-cancel').onclick=()=>done(null);
      host.querySelector('#fa-go').onclick=()=>done(host.querySelector('[name="freezeMode"]:checked').value);
    });
  }
  // ТЗ 17.11.2026: the internal comment of staff on a rental.
  function staffNote(b){
    modal('Внутренний комментарий',`<form id="sn-form"><p class="muted small">Виден только администраторам и владельцу. Тренер его не видит, в уведомления он не попадает.</p><label>Комментарий<textarea name="note" rows="4" maxlength="2000">${esc(b.staffNote||'')}</textarea></label><div id="sn-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="sn-cancel">Назад</button><button type="submit" class="primary">Сохранить</button></div></form>`);
    $('#sn-cancel').onclick=()=>detail(b.id);
    $('#sn-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);try{await api(scoped(`/bookings/${b.id}/staff-note`),{method:'PUT',body:{note:f.elements.note.value.trim()}});toast('Комментарий сохранен.');detail(b.id);}catch(error){errorBox($('#sn-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  // A trainer pays their own rental from the deposit and cashback.
  // ТЗ 15.11.2026: one «Оплатить» opens the same methods as when booking:
  // subscription, online, deposit, cashback, cash — combined, the rest recounted.
  async function payBooking(b){
    modal('Оплата аренды',loading('Загружаем способы оплаты…'));
    let wallet={depositMinor:0,cashbackMinor:0},options=[];
    try{wallet=(await api(scoped('/wallets/me'))).wallet;}catch{}
    const sel={roomCode:b.roomCode,startsAt:b.startsAt,durationMinutes:b.durationMinutes,clientCount:b.clientCount,bookingId:b.id};
    // A subscription can take over only a rental nothing has been paid for yet.
    // ТЗ 17.11.2026: a subscription pays any unpaid rental of the trainer (also moved from YCLIENTS).
    if(!(b.paidMinor>0)&&!b.subscription){try{options=(await api(scoped(`/bookings/${b.id}/subscription-choices`))).options||[];}catch{}}
    const due=b.balanceDueMinor;
    modal('Оплата аренды',`${rentalCard(b,zone,{flags:false})}<p class="mutedtext">К оплате · ${money(due)}</p><div class="plans"><div class="payhead"><h2>Способ оплаты</h2></div><p class="payhint">Накопленные средства спишутся первыми, остаток оплатите одним способом.</p><div id="bp-methods"></div><div id="bp-total" class="icebox tally" aria-live="polite"></div></div>
      <div id="bp-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="bp-back">Назад</button><button type="button" class="primary" id="bp-go" disabled>Оплатить</button></div>`);
    let sending=false;const label=p=>payButtonText(p,currency,p.restMethod==='cash'&&!p.cashbackMinor&&!p.depositMinor&&!p.subscription?'Оплачу наличными в студии':'Оплатить');
    const pm=payMethods($('#bp-methods'),{price:due,wallet,online:ctx.online?.available(),onlineMethods:ctx.online?.methods()||[],savedCards:ctx.online?.cards?.()||[],subscriptions:options,currency,summary:$('#bp-total'),onChange:p=>{const g=$('#bp-go');if(g&&!sending){g.disabled=!p.ready;g.textContent=label(p);}}});
    // ТЗ 15.11.2026: «Назад» returns to the booking card; nothing is charged.
    $('#bp-back').onclick=()=>{if(!sending)detail(b.id);};
    $('#bp-go').onclick=async e=>{const p=pm.plan(),button=e.currentTarget;if(sending||!p.ready)return;sending=true;button.disabled=true;button.textContent='Оплачиваем…';clearError($('#bp-error'));
      let booking=b;
      try{
        if(p.subscription)booking=(await api(scoped(`/bookings/${b.id}/subscription-payment`),{method:'POST',body:{requestKey:key(),expectedVersion:b.version,subscriptionId:p.subscription.id}})).booking;
        let left=booking.balanceDueMinor;const parts=[];
        for(const [method,amount] of [['cashback',p.cashbackMinor],['deposit',p.depositMinor]]){const take=Math.min(amount,left);if(take>0){parts.push({method,amountMinor:take});left-=take;}}
        if(parts.length)booking=(await api(scoped(`/bookings/${b.id}/wallet-payments`),{method:'POST',body:{requestKey:key(),expectedVersion:booking.version,parts}})).booking;
        if(p.restMethod==='online'&&booking.balanceDueMinor>=100){button.textContent='Переходим к оплате…';ctx.online.pay({purpose:'booking',bookingId:b.id},button,p.onlineMethod,p.onlineExtra);return;}
        await afterCommit(booking.balanceDueMinor>0?(p.restMethod==='cash'?`Осталось ${money(booking.balanceDueMinor,currency)} — оплатите наличными в студии. До подтверждения администратором статус «Ожидает оплаты».`:'Оплата принята частично.'):'Аренда оплачена.',booking);
      }catch(error){sending=false;button.disabled=false;button.textContent=label(pm.plan());errorBox($('#bp-error'),error);if(booking!==b)toast('Часть оплаты уже прошла — откройте бронь, чтобы увидеть остаток.');}
    };
  }
  function block(date,room=''){
    modal('Закрыть время для бронирования',`<form id="block-form"><p class="muted">Технический перерыв, уборка или мероприятие. Закрытие поверх действующей аренды недоступно.</p><label>Зал<select name="roomCode">${option('','Все залы')}${ctx.config.rooms.filter(r=>r.active).map(r=>option(r.code,r.name,r.code===room)).join('')}</select></label><div class="two-fields"><label>Начало<input name="start" type="datetime-local" value="${date}T09:00" required></label><label>Окончание<input name="end" type="datetime-local" value="${date}T10:00" required></label></div><p class="muted small">Время студии: ${esc(zone)}</p><label>Повторять<select name="repeatWeeks">${option('1','Не повторять',true)}${[2,4,8,12,26].map(n=>option(String(n),`Каждую неделю, ${n} нед.`)).join('')}</select></label><label>Причина<textarea name="reason" minlength="3" maxlength="1000" required rows="2"></textarea></label><div id="block-error" class="error" hidden></div><div class="dialog-footer"><button class="primary" type="submit">Закрыть время</button></div></form>`);const f=$('#block-form');let requestKey=key(),fingerprint='';
    f.onsubmit=async e=>{e.preventDefault();if(f.getAttribute('aria-busy')==='true')return;const [sd,st]=f.elements.start.value.split('T'),[ed,et]=f.elements.end.value.split('T');const body={roomCode:f.elements.roomCode.value||null,startsAt:zonedISO(sd,st,zone),endsAt:zonedISO(ed,et,zone),reason:f.elements.reason.value.trim(),...(Number(f.elements.repeatWeeks.value)>1?{repeatWeeks:Number(f.elements.repeatWeeks.value)}:{})};if(Date.parse(body.endsAt)<=Date.parse(body.startsAt)){errorBox($('#block-error'),new Error('Окончание должно быть позже начала.'));return;}const fp=JSON.stringify(body);if(fingerprint&&fingerprint!==fp)requestKey=key();fingerprint=fp;body.requestKey=requestKey;busy(f,true);try{const r=await api(scoped('/blocks'),{method:'POST',body});await afterCommit(r.count>1?`Время закрыто на ${r.count} нед.`:'Время закрыто для бронирования.');}catch(error){errorBox($('#block-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  function showBlock(b){if(!b)return;modal('Время закрыто',`<p><strong>${esc(b.roomCode?ctx.config.rooms.find(r=>r.code===b.roomCode)?.name||b.roomCode:'Все залы')}</strong></p><p>${esc(fullDate(b.startsAt,zone))} ${time(b.startsAt,zone)} — ${esc(fullDate(b.endsAt,zone))} ${time(b.endsAt,zone)}</p>${b.reason?`<p class="note">${esc(b.reason)}</p>`:''}<div id="unblock-error" class="error" hidden></div>${b.seriesId?'<p class="small muted">Повторяется каждую неделю.</p>':''}${ctx.config.capabilities.manageBlocks?`<div class="dialog-footer">${b.seriesId?'<button class="secondary" id="unblock-series">Открыть это и все следующие</button>':''}<button class="primary" id="unblock">${b.seriesId?'Открыть только это':'Открыть время'}</button></div>`:''}`);
    const unblock=series=>async e=>{e.target.disabled=true;try{await api(scoped(`/blocks/${b.id}`),{method:'DELETE',body:{requestKey:key(),...(series?{series:true}:{})}});await afterCommit(series?'Время снова доступно с этой недели.':'Время снова доступно для бронирования.');}catch(error){errorBox($('#unblock-error'),error);e.target.disabled=false;}};
    $('#unblock')?.addEventListener('click',unblock(false));$('#unblock-series')?.addEventListener('click',unblock(true));}
  function noShow(b){
    modal('Отметить неявку',`<form id="no-show-form"><p>${esc(b.trainerName||'Тренер')} · ${esc(b.roomName||b.roomCode)} · ${esc(fullDate(b.startsAt,zone))}, ${time(b.startsAt,zone)}</p><p class="notice">Бронь получит статус «Не пришел». Удерживается 100% стоимости аренды. Неоплаченная часть (${money(b.balanceDueMinor||0,currency)}) спишется с депозита, затем с кэшбэка, остаток уведет депозит в минус.</p><div id="no-show-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="keep-show">Назад</button><button class="primary" type="submit">Отметить неявку</button></div></form>`);
    $('#keep-show').onclick=()=>detail(b.id);const requestKey=key();
    $('#no-show-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;if(f.getAttribute('aria-busy')==='true')return;busy(f,true);try{const r=await api(scoped(`/bookings/${b.id}/no-show`),{method:'POST',body:{requestKey,expectedVersion:b.version}});await afterCommit('Неявка отмечена.',r.booking);}catch(error){errorBox($('#no-show-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  return {open,detail,block,showBlock};
}
export function durationLabel(minutes){const h=Math.floor(minutes/60),m=minutes%60;return h?`${h} ч${m?` ${m} мин.`:'.'}`:`${m} мин.`;}
// Mirrors the server's pricing basis for client-count limits of custom durations.
function nearestService(services,minutes){
  const sorted=[...services].sort((a,b)=>a.durationMinutes-b.durationMinutes);let best=sorted[0];
  for(const s of sorted){const d=Math.abs(s.durationMinutes-minutes),c=Math.abs(best.durationMinutes-minutes);if(d<c||(d===c&&s.durationMinutes>best.durationMinutes))best=s;}
  return best;
}
// Money already settled on an edited rental against the new price.
function settlementPreview(b,amountMinor,currency){
  if(!b.paidMinor)return '';const diff=amountMinor-b.paidMinor;
  return `<p class="small settlement-preview">Уже оплачено ${money(b.paidMinor,currency)} ${diff>0?`<strong>Доплата: ${money(diff,currency)}</strong>`:diff<0?`<strong>К возврату: ${money(-diff,currency)}</strong>`:'Доплата не нужна.'}</p>`;
}
function policyLabel(p){
  if(!p||!Number.isFinite(p.trainerPenaltyFreeCancellationMinutes)||!Number.isFinite(p.trainerLateCancellationPenaltyBasisPoints))return 'Перед отменой покажем точный расчет удержания и возврата.';
  const minutes=p.trainerPenaltyFreeCancellationMinutes,cutoff=minutes%60===0?`${minutes/60} ч.`:`${minutes} мин.`,percent=p.trainerLateCancellationPenaltyBasisPoints/100;
  return `Для тренера: бесплатная отмена ${p.trainerCancellationFreeAtCutoff?'не позднее чем':'более чем'} за ${cutoff} до начала. Позже — удержание ${percent}% стоимости. Точный расчет покажем перед отменой.`;
}
