import {api,scoped} from './api.js';
import {$,$$,esc,key,money,fullDate,time,option,modal,closeModal,toast,errorBox,clearError,busy,dateKey,paymentText,hoursText,plural,backButton,chargeRules,SUB_ART} from './ui.js';
import {payMethods,payButtonText} from './pay-methods.js';
import {trainerPicker,trainerLabel} from './trainer-picker.js';

// Regulation §4–5: trainer subscriptions (абонементы).
const STATUS={active:'Действует',scheduled:'Начнётся позже',frozen:'Заморожен',pending:'Ожидает оплаты',exhausted:'Часы закончились',expired:'Истёк',cancelled:'Отменён',deleted:'Удалён'};
// 07.10.2026: cards of the three room groups.
const GROUPS=[['MAT','MAT','/sol-stand/assets/subscriptions/mat.webp'],['REFORMER_1','REFORMER 1','/sol-stand/assets/subscriptions/reformer-1.webp'],['SPLIT_REFORMER','SPLIT REFORMER','/sol-stand/assets/subscriptions/split-reformer.webp']];
const POPULAR_HOURS=10;
// ТЗ 17.12.2026: one registry — four tabs by the lifecycle; the hours left are shown apart and never replace the status.
const TABS=[['active','Активные'],['scheduled','Запланированные'],['frozen','Замороженные'],['archive','Архив']];
const ATTENTION=[['','Все'],['expiring','Срок истекает'],['low','Мало часов'],['debt','Долг'],['error','Ошибка данных']];
const lifecycleOf=s=>s.lifecycle||s.status;
export const tabOf=s=>{const lc=lifecycleOf(s);return ['expired','cancelled','deleted'].includes(lc)||(s.hoursOut&&lc!=='pending')?'archive':lc==='scheduled'?'scheduled':lc==='frozen'?'frozen':'active';};
const daysTo=(iso,today)=>iso?Math.round((Date.parse(`${iso}T12:00:00Z`)-Date.parse(`${today}T12:00:00Z`))/864e5):null;
export const attentionOf=(s,today)=>{const out=[],tab=tabOf(s),d=daysTo(s.expiresOn,today);
  if(tab!=='archive'&&d!=null&&d>=0&&d<=7)out.push('expiring');
  if(tab!=='archive'&&!s.hoursOut&&s.remainingMinutes<=120)out.push('low');
  if(s.balanceDueMinor>0&&lifecycleOf(s)!=='deleted')out.push('debt');
  if(s.remainingMinutes<0||s.usedMinutes>s.creditMinutes||(!s.notStarted&&!s.expiresOn&&tab!=='archive'))out.push('error');
  return out;};
// 23.10.2026: MAT subscriptions are priced for one client.
const MAT_NOTE='Стоимость абонемента рассчитана на занятия с 1 клиентом. Каждый дополнительный клиент оплачивается отдельно по действующему прайсу SÕL.';
const numberText=s=>`№ ${String(s.number||'').padStart(6,'0')}`;
const matNote=group=>group==='MAT'?`<p class="notice small mat-note">${MAT_NOTE}</p>`:'';
const hoursLabel=h=>`${String(h).replace('.',',')} ${plural(Math.ceil(h),'час','часа','часов')}`;
const SUBSTITUTION={studio_technical:'Техническая замена студией',trainer_upgrade:'Переход на SPLIT с доплатой',split_to_reformer:'SPLIT-абонемент в REFORMER 1'};
const day=iso=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${iso}T12:00:00Z`));
const plusDays=(iso,n)=>new Date(Date.parse(`${iso}T12:00:00Z`)+n*864e5).toISOString().slice(0,10);
// ТЗ 19.12.2026: the freeze staff can change — the one on now, else the next one.
const editableFreeze=s=>{if(['deleted','cancelled'].includes(s.status)||!s.expiresOn)return null;const t=new Date().toISOString().slice(0,10);return (s.freezes||[]).filter(f=>f.endsOn>=t).sort((a,b)=>a.startsOn.localeCompare(b.startsOn))[0]||null;};

export function createSubscriptions(ctx){
  const staff=!!ctx.config.capabilities.manageAll,payments=!!ctx.config.capabilities.managePayments,currency=ctx.config.currencyCode,zone=ctx.config.studio.timezone;
  let host=null,products=[],productNote='',filter={trainerId:'',tab:'active',attention:''},generation=0,filterPicker=null;

  async function mount(container){
    if(!staff)return trainerMount(container);
    host=container;const gen=++generation;
    container.innerHTML=`<section class="page-heading"><div><p class="eyebrow">${staff?'ПРОДАЖИ И ОСТАТКИ':'ВАШИ ЗАНЯТИЯ'}</p><h1>Абонементы</h1><p class="muted">${staff?'Продажа, оплата и заморозка.':'Остаток занятий, срок действия и заморозка. Абонемент списывается при бронировании подходящего зала.'}</p></div>${staff?'<div class="action-row"><button class="primary" id="sell-subscription">Продать абонемент</button></div>':''}</section>${staff?`<div class="subscription-filters"><div class="sub-filter-trainer"><span class="bk-label">Тренер</span><div id="subscription-trainer"></div></div><label>Требуют внимания<select id="subscription-attention">${ATTENTION.map(([k,l])=>option(k,l,filter.attention===k)).join('')}</select></label></div><div class="seg sub-tabs" role="tablist">${TABS.map(([k,l])=>`<a role="tab" href="#" data-stab="${k}" aria-selected="${filter.tab===k}">${l}<span class="sub-tab-n" data-n="${k}"></span></a>`).join('')}</div>`:''}<div id="subscription-list" class="subscription-list"><p role="status">Загружаем абонементы…</p></div>`;
    $('#sell-subscription')?.addEventListener('click',()=>sell(false));
    if($('#subscription-trainer'))filterPicker=trainerPicker($('#subscription-trainer'),{trainers:ctx.trainers,value:filter.trainerId,allowAll:true,onChange:id=>{filter.trainerId=id;load();}});
    $('#subscription-attention')?.addEventListener('change',e=>{filter.attention=e.target.value;load();});
    $$('[data-stab]').forEach(a=>a.onclick=e=>{e.preventDefault();filter.tab=a.dataset.stab;$$('[data-stab]').forEach(x=>x.setAttribute('aria-selected',String(x===a)));load();});
    if(staff&&$('#subscription-list')){$('#subscription-list').insertAdjacentHTML('beforebegin','<label class="search-field sub-search"><span class="sr-only">Поиск абонемента</span><input type="search" id="subscription-q" placeholder="Номер, тренер или клиент"></label>');$('#subscription-q').oninput=e=>{filter.q=e.target.value.trim();load();};}
    try{({products,note:productNote=''}=await api(scoped('/subscription-products')));}catch{products=[];productNote='';}
    if(gen===generation)load();
  }
  async function load(){
    const gen=++generation,list=$('#subscription-list');if(!list)return;
    try{
      const params=new URLSearchParams(staff&&filter.trainerId?{trainerId:filter.trainerId}:{});
      const {subscriptions}=await api(scoped(`/trainer-subscriptions${params.size?`?${params}`:''}`));if(gen!==generation||!list.isConnected)return;
      const q=(filter.q||'').toLowerCase(),found=q?subscriptions.filter(s=>numberText(s).includes(q)||(s.trainerName||'').toLowerCase().includes(q)||(s.clientNames||[]).some(n=>n.toLowerCase().includes(q))):subscriptions;
      const today=dateKey(new Date(),zone);
      // The attention filter looks through every tab (a debt may sit on an archived subscription).
      const shown=staff?found.filter(s=>filter.attention?attentionOf(s,today).includes(filter.attention):q||tabOf(s)===filter.tab).sort((a,b)=>(b.status==='pending')-(a.status==='pending'))
        :found.filter(s=>tabOf(s)!=='archive'||s.balanceDueMinor>0);
      if(staff)for(const [k] of TABS){const el=$(`[data-n="${k}"]`);if(el){const n=found.filter(s=>tabOf(s)===k).length;el.textContent=n?` ${n}`:'';}}
      list.innerHTML=shown.length?shown.map(card).join('')+(staff?'':buySection()):empty();
      $$('[data-buy]',list).forEach(button=>button.onclick=()=>{const p=products.find(x=>x.id===button.dataset.buy);modal('Купить абонемент',`<p><strong>${esc(p.name)}</strong></p><p>${p.visits} занятий · ${money(p.priceMinor,currency)}</p><p class="small muted">Абонемент начнёт действовать с сегодняшнего дня. Оплата картой или СБП на странице ЮKassa.</p><div class="dialog-footer"><button class="secondary" type="button" id="buy-cancel">Отмена</button><button class="primary" type="button" id="buy-go">Перейти к оплате</button></div>`);$('#buy-cancel').onclick=closeModal;$('#buy-go').onclick=e=>ctx.online.pay({purpose:'subscription',productId:p.id},e.currentTarget);});
      $$('[data-subscription]',list).forEach(button=>button.onclick=()=>action(button.dataset.action,subscriptions.find(s=>s.id===button.dataset.subscription)));
      // ТЗ 21.11.2026: «Открыть абонемент» from a money operation scrolls to it.
      if(ctx.subscriptionFocus){const el=document.getElementById(`sub-${ctx.subscriptionFocus}`);ctx.subscriptionFocus=null;if(el){el.scrollIntoView({block:'center'});el.classList.add('is-focus');}}
    }catch(e){if(gen===generation)list.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
  }
  function empty(){
    if(staff)return '<div class="empty-state"><h2>Абонементов пока нет</h2><p class="muted">Продайте абонемент или перенесите остаток тренера из YCLIENTS.</p></div>';
    return `<div class="empty-state"><h2>У вас пока нет абонементов</h2><p class="muted">${ctx.online?.available()?'Купите абонемент онлайн ниже или у администратора студии.':'Купить абонемент можно у администратора студии.'} Абонемент действует 60 дней, его можно заморозить до 7 дней.</p></div>${buySection()}`;
  }
  // Stage 8: the trainer buys a subscription online (or sees the price list).
  // ТЗ 25.12.2026: the saving against the current price per hour; the server leaves it out when there is none.
  const saving=p=>p.savingMinor>0?`<span class="package-save">выгода ${money(p.savingMinor,currency)} · −${p.discountPercent}%</span>`:'';
  const priceNote=()=>productNote?`<p class="small muted price-note">${esc(productNote)}</p>`:'';
  function buySection(){
    const list=products.filter(p=>p.active!==false);if(!list.length)return '';
    const online=ctx.online?.available();
    return `<section class="paper-card buy-subscriptions"><h2>${online?'Купить абонемент онлайн':'Абонементы студии'}</h2><ul class="product-list">${list.map(p=>`<li><span>${esc(p.name)}<span class="small muted"> · ${p.visits} занятий</span>${saving(p)}</span><strong>${money(p.priceMinor,currency)}</strong>${online?`<button class="secondary" type="button" data-buy="${esc(p.id)}">Купить</button>`:''}</li>`).join('')}</ul>${priceNote()}${online?'<p class="small muted">Оплата картой или СБП на странице ЮKassa. Абонемент появится здесь сразу после оплаты.</p>':''}</section>`;
  }
  function card(s){
    const percent=Math.round(100*Math.max(0,s.remainingMinutes)/s.creditMinutes),canFreeze=['active','frozen','scheduled'].includes(s.status)&&s.freezeDaysLeft>0&&!s.notStarted;
    return `<article class="subscription-card status-${esc(s.status)}" id="sub-${esc(s.id)}"><header><div><p class="eyebrow">${staff?esc(trainerLabel(ctx.trainers.find(t=>t.id===s.trainerId)||{name:s.trainerName})):(s.source==='transfer'?'ПЕРЕНЕСЁН ИЗ YCLIENTS':'АБОНЕМЕНТ')}${staff&&s.source==='self'?' · КУПЛЕН В ПРИЛОЖЕНИИ':''}</p><h2>${esc(s.name)}</h2><p class="sub-number">Абонемент ${esc(numberText(s))}</p>${s.clientNames?.length?`<p class="small muted">Клиенты: ${s.clientNames.map(esc).join(', ')}</p>`:''}</div><span class="badge-col"><span class="badge">${STATUS[lifecycleOf(s)]||esc(lifecycleOf(s))}</span>${s.hoursOut&&!['deleted','cancelled','pending'].includes(lifecycleOf(s))?'<span class="badge badge-soft">Часы закончились</span>':''}</span></header>${SUB_ART[s.roomGroup]?`<img class="sub-card-art" src="${esc(SUB_ART[s.roomGroup])}" alt="" loading="lazy">`:''}
      <div class="visits"><strong>${esc(hoursText(s.remainingMinutes))}</strong><span>из ${esc(hoursText(s.creditMinutes))} осталось</span></div><div class="meter" role="img" aria-label="Осталось ${esc(hoursText(s.remainingMinutes))} из ${esc(hoursText(s.creditMinutes))}"><span style="width:${percent}%"></span></div>${s.status==='pending'?'<p class="notice small">Заявка тренера: абонемент начнёт действовать, когда будет отмечена полная оплата.</p>':''}
      <dl class="detail-list"><div><dt>Действует</dt><dd>${s.notStarted?'с первого посещения':`${esc(day(s.startsOn))} — ${esc(day(s.expiresOn))}`}</dd></div><div><dt>Заморозка</dt><dd>осталось ${s.freezeDaysLeft} из ${s.freezeDaysTotal} дн.</dd></div>${s.freezes.map(f=>`<div><dt>Заморожен</dt><dd>${esc(day(f.startsOn))} — ${esc(day(f.endsOn))} <button class="text-button" data-subscription="${esc(s.id)}" data-action="unfreeze:${esc(f.id)}">Снять</button></dd></div>`).join('')}${s.chargeMinor?`<div><dt>Стоимость</dt><dd>${money(s.chargeMinor,currency)} · ${esc(paymentText[s.paymentStatus]||'')}</dd></div>`:''}${s.balanceDueMinor>0?`<div><dt>Осталось оплатить</dt><dd>${money(s.balanceDueMinor,currency)}</dd></div>`:''}</dl>
      <div class="action-row">${staff&&editableFreeze(s)?`<button class="primary" data-subscription="${esc(s.id)}" data-action="edit-freeze">Изменить заморозку</button>`:''}${canFreeze?`<button class="secondary" data-subscription="${esc(s.id)}" data-action="freeze">Заморозить</button>`:''}${staff&&payments&&s.balanceDueMinor>0?`<button class="${s.status==='pending'?'primary':'secondary'}" data-subscription="${esc(s.id)}" data-action="pay">Отметить оплату</button>`:''}${staff&&s.status==='pending'?`<button class="text-button" data-subscription="${esc(s.id)}" data-action="cancel-request">Отменить заявку</button>`:''}${staff&&payments&&ctx.online?.available()&&s.paidMinor>0?`<button class="secondary" data-subscription="${esc(s.id)}" data-action="card-refund">Вернуть на карту</button>`:''}<button class="text-button" data-subscription="${esc(s.id)}" data-action="history">История списаний</button>${staff&&!['deleted','cancelled'].includes(s.status)?`<button class="text-button" data-subscription="${esc(s.id)}" data-action="expiry">Изменить срок действия</button>`:''}${staff&&!['deleted','cancelled'].includes(s.status)?`<button class="text-button danger-text" data-subscription="${esc(s.id)}" data-action="delete">Удалить абонемент</button>`:''}</div></article>`;
  }
  function action(name,s){if(!s)return;if(name==='expiry')changeExpiry(s,load);else if(name==='delete')removeSubscription(s);else if(name==='cancel-request')cancelRequest(s,load);else if(name==='freeze')freeze(s);else if(name==='edit-freeze')editFreeze(s);else if(name==='pay')pay(s);else if(name==='history')history(s);else if(name==='card-refund')ctx.online.refund({target:'subscription',id:s.id,suggestedMinor:s.paidMinor,title:`${s.trainerName} · ${s.name}`,after:load});else if(name.startsWith('unfreeze:'))unfreeze(s,name.slice(9));}
  const reload=()=>staff?load():host?.isConnected?trainerMount(host):null;
  const after=async message=>{closeModal();toast(message);await reload();};

  function sell(transfer){
    const today=dateKey(new Date(),zone),active=products.filter(p=>p.active);
    modal(transfer?'Перенести абонемент из YCLIENTS':'Продать абонемент',`<form id="sell-form"><p class="muted">${transfer?'Укажите, сколько часов осталось у тренера (шаг 0,5) и до какой даты действует абонемент в YCLIENTS. Оплата не требуется.':'Срок действия абонемента начинается с первого посещения.'}</p><div class="bk-section" id="sell-trainer-field"><span class="bk-label">Тренер</span><input type="hidden" name="trainerId" value="${esc(filter.trainerId)}"><div id="sell-trainer"></div></div><label>Абонемент<select name="productId" required>${active.map(p=>option(p.id,`${p.name} — ${money(p.priceMinor,currency)}${p.savingMinor>0?` (−${p.discountPercent}%)`:''}`)).join('')}</select></label>${transfer?'':priceNote()}${transfer?`<div class="two-fields"><label>Осталось часов<input name="hoursRemaining" type="number" min="0.5" step="0.5" max="15" inputmode="decimal" required></label><label>Действует до<input name="expiresOn" type="date" min="${today}" required></label></div><label>Комментарий <span class="optional">необязательно</span><input name="note" maxlength="500" value="Перенос из YCLIENTS"></label>`:`${payments?`<fieldset class="late-change"><legend>Оплата</legend><label class="check-row"><input type="radio" name="payNow" value="yes" checked><span>Оплата получена сейчас</span></label><label class="check-row"><input type="radio" name="payNow" value="no"><span>Оплата позже</span></label><div id="sell-payment" class="two-fields"><label>Сумма, ₽<input name="amount" type="number" min="0.01" step="0.01" required></label><label>Способ<select name="method">${option('cash','Наличные')}${option('card','Карта')}${option('transfer','Банковский перевод')}${option('deposit','С депозита тренера')}${ctx.config.onlinePayments?option('link','По ссылке'):''}</select></label></div><div id="sell-link" class="pay-link-box" hidden><button type="button" class="secondary" id="sell-copy-link">Скопировать ссылку на оплату</button><p class="small muted" id="sell-link-hint">Можно только отправить ссылку — абонемент появится у тренера после оплаты. Или нажмите «Продать»: абонемент оформится сразу, а оплата по ссылке погасит его стоимость.</p><input id="sell-link-text" readonly hidden aria-label="Ссылка на оплату"></div><label id="sell-reference" hidden>Номер или назначение перевода<input name="reference" maxlength="200"></label></fieldset>`:''}`}<div id="sell-error" class="error" hidden></div><div class="dialog-footer"><button class="primary" type="submit">${transfer?'Перенести':'Продать'}</button></div></form>`);
    const f=$('#sell-form'),product=()=>products.find(p=>p.id===f.elements.productId.value);
    trainerPicker($('#sell-trainer'),{trainers:ctx.trainers,value:filter.trainerId,onChange:id=>{f.elements.trainerId.value=id;$('#sell-trainer-field .field-error')?.remove();}});
    const sync=()=>{if(transfer){f.elements.hoursRemaining.max=product()?.hours||15;return;}if(!f.elements.payNow)return;const now=f.elements.payNow.value==='yes';$('#sell-payment').hidden=!now;f.elements.amount.required=now;if(now&&!f.elements.amount.dataset.touched)f.elements.amount.value=(product()?.priceMinor||0)/100;const t=now&&f.elements.method.value==='transfer';$('#sell-reference').hidden=!t;f.elements.reference.required=t;};
    // ТЗ 15.11.2026: «По ссылке» — the link only; nothing is sold or marked paid until the trainer pays.
    const linkMode=()=>!transfer&&f.elements.method?.value==='link'&&f.elements.payNow?.value==='yes';
    // ТЗ 17.12.2026: «Продать» stays next to the link — the sale is made now, the link pays it later (no second subscription).
    let linkId=null,soldByLink=false;
    const syncLink=()=>{const on=linkMode();if($('#sell-link'))$('#sell-link').hidden=!on;};
    f.elements.method?.addEventListener('change',syncLink);$$('[name="payNow"]',f).forEach(r=>r.addEventListener('change',syncLink));syncLink();
    $('#sell-copy-link')?.addEventListener('click',async e=>{const btn=e.currentTarget;clearError($('#sell-error'));
      if(!f.elements.trainerId.value){errorBox($('#sell-error'),new Error('Выберите тренера.'));return;}
      const amountMinor=Math.round(Number(f.elements.amount.value)*100);if(!(amountMinor>=100)){errorBox($('#sell-error'),new Error('Укажите сумму от 1 ₽.'));return;}
      btn.disabled=true;try{const r=await api(scoped('/subscription-payment-links'),{method:'POST',body:{trainerId:f.elements.trainerId.value,productId:f.elements.productId.value,amountMinor}});
        linkId=r.linkId||null;const out=$('#sell-link-text');out.value=r.url;out.hidden=false;try{await navigator.clipboard.writeText(r.url);toast('Ссылка скопирована');}catch{out.select();toast('Скопируйте ссылку из поля ниже');}}
      catch(err){errorBox($('#sell-error'),err);}finally{btn.disabled=false;}});
    f.elements.productId.onchange=sync;f.elements.method?.addEventListener('change',sync);f.elements.amount?.addEventListener('input',()=>{f.elements.amount.dataset.touched='1';});$$('[name="payNow"]',f).forEach(r=>r.onchange=sync);sync();
    const requestKey=key();
    f.onsubmit=async e=>{e.preventDefault();if(f.getAttribute('aria-busy')==='true')return;clearError($('#sell-error'));
      if(!f.elements.trainerId.value){$('#sell-trainer-field').insertAdjacentHTML('beforeend','<p class="field-error" role="alert">Выберите тренера — по имени или 4 цифрам телефона.</p>');return;}
      const body={requestKey,trainerId:f.elements.trainerId.value,productId:f.elements.productId.value};
      if(transfer){body.transfer={hoursRemaining:Number(f.elements.hoursRemaining.value),expiresOn:f.elements.expiresOn.value};if(f.elements.note.value.trim())body.note=f.elements.note.value.trim();}
      else if(linkMode()){
        if(soldByLink){closeModal();return;}
        const amountMinor=Math.round(Number(f.elements.amount.value)*100);if(!(amountMinor>=100)){errorBox($('#sell-error'),new Error('Укажите сумму от 1 ₽.'));return;}
        busy(f,true);
        try{const r=await api(scoped('/subscription-sales-by-link'),{method:'POST',body:{requestKey,trainerId:body.trainerId,productId:body.productId,amountMinor,...(linkId?{linkId}:{})}});
          soldByLink=true;filter.trainerId=body.trainerId;filterPicker?.set(body.trainerId);
          if(r.url){linkId=r.linkId;const out=$('#sell-link-text');out.value=r.url;out.hidden=false;try{await navigator.clipboard.writeText(r.url);}catch{out.select();}}
          $('#sell-link-hint').textContent=r.url?'Абонемент продан. Ссылка на оплату скопирована — отправьте её тренеру.':'Абонемент продан. Отправьте тренеру уже скопированную ссылку — оплата погасит его стоимость.';
          $('#sell-copy-link').hidden=true;const submit=f.querySelector('button[type="submit"]');if(submit)submit.textContent='Готово';
          toast('Абонемент продан.');reload();}
        catch(error){errorBox($('#sell-error'),error);}finally{if(f.isConnected)busy(f,false);}
        return;}
      else{if(f.elements.payNow?.value==='yes')body.payment={amountMinor:Math.round(Number(f.elements.amount.value)*100),method:f.elements.method.value,...(f.elements.reference.value.trim()?{reference:f.elements.reference.value.trim()}:{})};}
      busy(f,true);try{await api(scoped('/trainer-subscriptions'),{method:'POST',body});filter.trainerId=body.trainerId;filterPicker?.set(body.trainerId);await after(transfer?'Абонемент перенесён.':'Абонемент продан.');}catch(error){errorBox($('#sell-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  function pay(s){
    modal('Оплата абонемента',`<form id="sub-pay-form"><p>${esc(s.trainerName)} · ${esc(s.name)}</p><p class="notice">Отмечайте только деньги, которые студия уже получила.</p><label>Сумма, ₽<input name="amount" type="number" min="0.01" max="${s.balanceDueMinor/100}" step="0.01" value="${s.balanceDueMinor/100}" required></label><label>Способ<select name="method">${option('cash','Наличные')}${option('card','Карта')}${option('transfer','Банковский перевод')}${option('deposit','С депозита тренера')}</select></label><label id="sub-ref" hidden>Номер или назначение перевода<input name="reference" maxlength="200"></label><div id="sub-pay-error" class="error" hidden></div><div class="dialog-footer"><button class="primary" type="submit">Оплата получена</button></div></form>`);
    const f=$('#sub-pay-form'),sync=()=>{const t=f.elements.method.value==='transfer';$('#sub-ref').hidden=!t;f.elements.reference.required=t;};f.elements.method.onchange=sync;sync();const requestKey=key();
    f.onsubmit=async e=>{e.preventDefault();if(f.getAttribute('aria-busy')==='true')return;busy(f,true);clearError($('#sub-pay-error'));try{await api(scoped(`/trainer-subscriptions/${s.id}/payments`),{method:'POST',body:{requestKey,expectedVersion:s.version,amountMinor:Math.round(Number(f.elements.amount.value)*100),method:f.elements.method.value,...(f.elements.reference.value.trim()?{reference:f.elements.reference.value.trim()}:{})}});await after('Оплата абонемента записана.');}catch(error){errorBox($('#sub-pay-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  function freeze(s){
    const today=dateKey(new Date(),zone),start=today>s.startsOn?today:s.startsOn;
    modal('Заморозить абонемент',`<form id="freeze-form"><p>${esc(s.name)}</p><p class="muted">Доступно дней заморозки: <strong>${s.freezeDaysLeft}</strong>. Срок абонемента продлится на столько же дней. Брони по абонементу на эти даты сначала нужно отменить или перенести.</p><div class="two-fields"><label>С<input name="startsOn" type="date" min="${today}" value="${start}" required></label><label>По<input name="endsOn" type="date" min="${today}" value="${plusDays(start,Math.min(s.freezeDaysLeft,7)-1)}" required></label></div><p class="small muted" id="freeze-days"></p><div id="freeze-error" class="error" hidden></div><div class="dialog-footer"><button class="primary" type="submit">Заморозить</button></div></form>`);
    const f=$('#freeze-form'),count=()=>{const n=Math.round((Date.parse(f.elements.endsOn.value)-Date.parse(f.elements.startsOn.value))/864e5)+1;$('#freeze-days').textContent=n>0?`Будет заморожено дней: ${n}.`:'Дата окончания раньше начала.';return n;};
    f.elements.startsOn.oninput=count;f.elements.endsOn.oninput=count;count();const requestKey=key();
    f.onsubmit=async e=>{e.preventDefault();if(f.getAttribute('aria-busy')==='true')return;const n=count();if(n<1||n>s.freezeDaysLeft){errorBox($('#freeze-error'),new Error(`Можно заморозить не больше ${s.freezeDaysLeft} дн.`));return;}busy(f,true);clearError($('#freeze-error'));try{await api(scoped(`/trainer-subscriptions/${s.id}/freezes`),{method:'POST',body:{requestKey,startsOn:f.elements.startsOn.value,endsOn:f.elements.endsOn.value}});await after('Абонемент заморожен.');}catch(error){errorBox($('#freeze-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  // ТЗ 19.12.2026: «Изменить заморозку» — the dates of the current (or next) freeze, or end it now;
  // the days used and left and the new end of the subscription are shown before saving.
  function editFreeze(s){
    const today=dateKey(new Date(),zone),fz=editableFreeze(s);if(!fz)return;
    const len=(a,b)=>Math.round((Date.parse(`${b}T12:00:00Z`)-Date.parse(`${a}T12:00:00Z`))/864e5)+1;
    const started=fz.startsOn<today,oldLen=len(fz.startsOn,fz.endsOn),others=s.freezeDaysTotal-s.freezeDaysLeft-oldLen,passed=started?len(fz.startsOn,today)-1:0;
    modal('Изменить заморозку',`<form id="ef-form"><p><strong>${esc(s.name)}</strong> · Абонемент ${esc(numberText(s))}</p>
      <dl class="detail-list"><div><dt>Сейчас</dt><dd>${esc(day(fz.startsOn))} — ${esc(day(fz.endsOn))}</dd></div><div><dt>Действует до</dt><dd>${esc(day(s.expiresOn))}</dd></div></dl>
      <div class="two-fields"><label>С<input name="startsOn" type="date" value="${fz.startsOn}" ${started?'disabled':`min="${today}"`} required></label><label>По<input name="endsOn" type="date" min="${started?today:today}" value="${fz.endsOn}" required></label></div>
      ${started?`<p class="small muted">Заморозка идёт с ${esc(day(fz.startsOn))} — дату начала изменить нельзя. Прошло дней: ${passed}.</p>`:''}
      <section class="ef-sum" aria-live="polite" id="ef-sum"></section>
      <div id="ef-error" class="error" hidden></div>
      <div class="dialog-footer"><button type="button" class="secondary" id="ef-end">Завершить заморозку</button><button class="primary" type="submit">Сохранить</button></div></form>`);
    const f=$('#ef-form'),calc=()=>{const a=started?fz.startsOn:f.elements.startsOn.value,b=f.elements.endsOn.value,n=a&&b?len(a,b):0,used=others+n,exp=plusDays(s.expiresOn,n-oldLen);
      $('#ef-sum').innerHTML=n<1?'<p class="error">Дата окончания раньше начала.</p>':`<dl class="detail-list"><div><dt>Дней в этой заморозке</dt><dd>${n}</dd></div><div><dt>Использовано дней заморозки</dt><dd>${used} из ${s.freezeDaysTotal}</dd></div><div><dt>Останется</dt><dd${used>s.freezeDaysTotal?' class="error"':''}>${Math.max(0,s.freezeDaysTotal-used)} дн.</dd></div><div><dt>Абонемент будет действовать до</dt><dd><strong>${esc(day(exp))}</strong></dd></div></dl>`;return {a,b,n,used};};
    f.addEventListener('input',calc);calc();const requestKey=key();
    f.onsubmit=async e=>{e.preventDefault();if(f.getAttribute('aria-busy')==='true')return;const c=calc();clearError($('#ef-error'));
      if(c.n<1)return;if(c.used>s.freezeDaysTotal){errorBox($('#ef-error'),new Error(`Доступно дней заморозки: ${s.freezeDaysTotal-others}.`));return;}
      busy(f,true);try{await api(scoped(`/trainer-subscriptions/${s.id}/freezes/${fz.id}`),{method:'PUT',body:{requestKey,startsOn:c.a,endsOn:c.b}});await after('Заморозка изменена.');}catch(error){errorBox($('#ef-error'),error);}finally{if(f.isConnected)busy(f,false);}};
    $('#ef-end').onclick=async e=>{const back=started?len(today,fz.endsOn):oldLen,exp=plusDays(s.expiresOn,-back);
      if(!confirm(`Завершить заморозку ${started?'сегодня':'(она ещё не началась — будет отменена)'}? Вернётся дней: ${back}. Абонемент будет действовать до ${day(exp)}.`))return;
      e.currentTarget.disabled=true;try{await api(scoped(`/trainer-subscriptions/${s.id}/freezes/${fz.id}/end`),{method:'POST',body:{requestKey:key()}});await after('Заморозка завершена.');}catch(error){errorBox($('#ef-error'),error);e.currentTarget.disabled=false;}};
  }
  async function unfreeze(s,freezeId){
    if(!confirm('Снять заморозку? Неиспользованные дни вернутся.'))return;
    try{await api(scoped(`/trainer-subscriptions/${s.id}/freezes/${freezeId}/end`),{method:'POST',body:{requestKey:key()}});toast('Заморозка снята.');await reload();}catch(e){toast(e.message);}
  }
  // ТЗ 16.11.2026: the full card of a subscription — numbers, hours, dates,
  // payment, freeze, the history; clients may be linked (registered or by name).
  async function history(s,after=null){
    const id=typeof s==='string'?s:s.id;
    let active=true;modal('Абонемент','<p role="status">Загружаем…</p>',{onClose:()=>{active=false;}});
    try{const r=await api(scoped(`/trainer-subscriptions/${id}`));if(!active)return;const x=r.subscription;
      const linked=new Map((r.clients||[]).map(c=>[c.id,c.name]));
      const STATUS_TEXT=STATUS[x.status]||x.status;
      modal(x.name,`${matNote(x.roomGroup)}<p class="sub-number">Абонемент ${esc(numberText(x))} · <span class="badge">${esc(STATUS_TEXT)}</span></p>
        <dl class="detail-list"><div><dt>Тренер</dt><dd>${esc(x.trainerName||'')}</dd></div>
        <div><dt>Часы</dt><dd>осталось ${esc(hoursText(x.remainingMinutes))} из ${esc(hoursText(x.creditMinutes))}${x.priorUsedMinutes?` · ${esc(hoursText(x.priorUsedMinutes))} до переноса`:''}</dd></div>
        <div><dt>Действует</dt><dd>${x.notStarted?'с первого посещения':`${esc(day(x.startsOn))} — ${esc(day(x.expiresOn))}`}</dd></div>
        ${x.chargeMinor?`<div><dt>Стоимость</dt><dd>${money(x.chargeMinor,currency)} · ${esc(paymentText[x.paymentStatus]||'')}</dd></div><div><dt>Оплачено</dt><dd>${money(x.paidMinor||0,currency)}${x.balanceDueMinor?` · осталось ${money(x.balanceDueMinor,currency)}`:''}</dd></div>`:''}
        <div><dt>Заморозка</dt><dd>осталось ${x.freezeDaysLeft} из ${x.freezeDaysTotal} дн.${(x.freezes||[]).map(f=>`<br><span class="small muted">${esc(day(f.startsOn))} — ${esc(day(f.endsOn))}</span>`).join('')}</dd></div></dl>
        ${staff&&!['deleted','cancelled'].includes(x.status)?'<div class="action-row compact"><button type="button" class="text-button" id="sd-expiry">Изменить срок действия</button></div>':''}
        <div class="sub-clients"><strong class="small">Привязанные клиенты (необязательно)</strong><div id="sub-client-list"></div><label class="search-field"><span class="sr-only">Поиск клиента</span><input type="search" id="sub-client-q" placeholder="+ Зарегистрированный клиент: имя или телефон"></label><div id="sub-client-found"></div>
        <p class="small muted">Привязать можно только зарегистрированного клиента. Имя клиента без аккаунта впишите в комментарий администратора.</p></div>
        ${staff?`<div class="note note-internal"><h3>Комментарий администратора <span class="optional">тренер его не видит</span></h3><textarea id="sd-note" rows="3" maxlength="2000" placeholder="Например: клиенты, договорённости">${esc(x.staffNote||'')}</textarea><button type="button" class="secondary small-button" id="sd-note-save">Сохранить комментарий</button></div>`:''}
        ${(r.freezeLog||[]).length?`<h3>Заморозки</h3><ol class="usage-list freeze-log">${r.freezeLog.map(l=>`<li><div><strong>${esc(l.title)}</strong> · ${esc(fullDate(l.createdAt,zone))}, ${time(l.createdAt,zone)}</div><div class="small muted">${esc(l.text)}${l.expiresBefore!==l.expiresAfter&&l.expiresAfter?` · срок до ${esc(day(l.expiresAfter))}${l.expiresBefore?` (было ${esc(day(l.expiresBefore))})`:''}`:''} · ${esc(l.by)}</div></li>`).join('')}</ol>`:''}
        <h3>История списаний</h3>${r.usages.length?`<ol class="usage-list">${r.usages.map(u=>`<li class="${u.returned?'returned':''}"><div><strong>${esc(u.roomName||u.roomCode)}</strong> · ${esc(fullDate(u.startsAt,zone))}, ${time(u.startsAt,zone)}</div><div class="small muted">${u.returned?`Возвращено ${esc(hoursText(u.minutes))} (отмена брони)`:`Списано ${esc(hoursText(u.minutes))}`}${u.surchargeMinor?` · доплата ${money(u.surchargeMinor,currency)}`:''}${u.substitution?` · ${esc(SUBSTITUTION[u.substitution]||u.substitution)}`:''}${u.createdBy?` · оформил(а) ${esc(u.createdBy)}`:''}</div></li>`).join('')}</ol>`:'<p class="muted">Списаний пока не было.</p>'}
        ${r.ledger.length?`<h3>Оплаты</h3><ul class="usage-list">${r.ledger.map(l=>`<li><div>${l.entryType==='payment'?'Оплата':'Возврат'} · ${money(l.amountMinor,currency)} · ${({cash:'наличные',card:'карта',transfer:'перевод',deposit:'депозит',cashback:'кэшбэк',online:'онлайн'})[l.method]||esc(l.method)}</div><div class="small muted">${esc(fullDate(l.createdAt,zone))}</div></li>`).join('')}</ul>`:''}`);
      $('#sd-expiry')?.addEventListener('click',()=>changeExpiry({...x,trainerName:x.trainerName},async()=>{await after?.();history(id,after);}));
      const save=async()=>{try{await api(scoped(`/trainer-subscriptions/${id}/clients`),{method:'PUT',body:{clientIds:[...linked.keys()]}});await after?.();}catch(e){toast(e.message);}};
      $('#sd-note-save')?.addEventListener('click',async()=>{try{await api(scoped(`/trainer-subscriptions/${id}/staff-note`),{method:'PUT',body:{note:$('#sd-note').value.trim()}});toast('Комментарий сохранён.');await after?.();}catch(e){toast(e.message);}});
      const paintClients=()=>{const rows=[...linked].map(([cid,name])=>`<p class="small">${esc(name)} <button type="button" class="text-button small" data-unlink="${esc(cid)}">Убрать</button></p>`);
        $('#sub-client-list').innerHTML=rows.length?rows.join(''):'<p class="small muted">Клиенты не указаны.</p>';
        $$('[data-unlink]').forEach(b=>b.onclick=async()=>{linked.delete(b.dataset.unlink);paintClients();await save();});
};paintClients();
      let timer;$('#sub-client-q').oninput=e=>{clearTimeout(timer);const q=e.target.value.trim();timer=setTimeout(async()=>{if(q.length<2)return;try{const res=await api(scoped(`/registered-clients?${new URLSearchParams({q})}`)),box=$('#sub-client-found');box.innerHTML=res.clients.map(c=>`<button type="button" class="tp-result" data-link="${esc(c.id)}">${esc(c.name)}${c.phone4?` · ${esc(c.phone4)}`:''}</button>`).join('')||'<p class="small muted">Никого не нашли.</p>';$$('[data-link]').forEach(b=>b.onclick=async()=>{const c=res.clients.find(x=>x.id===b.dataset.link);linked.set(c.id,c.name);box.innerHTML='';$('#sub-client-q').value='';paintClients();await save();});}catch{}},250);};
    }catch(e){if(active)$('#dialog-body').insertAdjacentHTML('beforeend',`<div class="error" role="alert">${esc(e.message)}</div>`);}
  }
  // ТЗ 16.11.2026: staff set a new end date; the trainer sees it at once.
  function changeExpiry(s,done){
    modal('Изменить срок действия',`<form id="exp-form"><p>${esc(s.trainerName||'')} · ${esc(s.name)} · ${esc(numberText(s))}</p><p class="muted small">Сейчас: ${s.expiresOn?`до ${esc(day(s.expiresOn))}`:'срок начнётся с первого посещения'}${s.freezeDaysUsed?` (с учётом заморозки ${s.freezeDaysUsed} дн.)`:''}.</p><label>Действует до<input type="date" name="expiresOn" required value="${esc(s.expiresOn||'')}"></label><div id="exp-error" class="error" hidden></div><div class="dialog-footer"><button class="secondary" type="button" id="exp-no">Отмена</button><button class="primary" type="submit">Сохранить</button></div></form>`);
    $('#exp-no').onclick=closeModal;const requestKey=key();
    $('#exp-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);
      try{await api(scoped(`/trainer-subscriptions/${s.id}/expiry`),{method:'POST',body:{requestKey,expiresOn:f.elements.expiresOn.value}});closeModal();toast('Срок действия изменён.');await done?.();}
      catch(error){errorBox($('#exp-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  // ТЗ 15.11.2026: an administrator deletes a subscription.
  function removeSubscription(s){
    modal('Удалить абонемент?',`<p><strong>Вы уверены, что хотите удалить абонемент?</strong></p><p>${esc(s.trainerName||'')} · ${esc(s.name)} · ${esc(numberText(s))}</p><p class="muted small">Абонемент пропадёт из действующих, часы с него больше не спишутся. История оплат и списаний сохранится.${s.status==='pending'?' Деньги, списанные с депозита и кэшбэка, вернутся в кошелёк.':''}</p><div class="dialog-footer"><button class="secondary" type="button" id="del-no">Отмена</button><button class="primary danger-fill" type="button" id="del-yes">Удалить</button></div>`);
    $('#del-no').onclick=closeModal;$('#del-yes').onclick=async e=>{e.currentTarget.disabled=true;try{await api(scoped(`/trainer-subscriptions/${s.id}/delete`),{method:'POST',body:{requestKey:key()}});closeModal();toast('Абонемент удалён.');await load();}catch(err){e.currentTarget.disabled=false;toast(err.message);}};
  }
  async function cancelRequest(s,done){
    modal('Отменить заявку?',`<p>${esc(s.name)}</p><p class="muted">Деньги, списанные с депозита и кэшбэка, вернутся в кошелёк.</p><div class="dialog-footer"><button class="secondary" type="button" id="cr-no">Оставить</button><button class="primary danger-fill" type="button" id="cr-yes">Отменить заявку</button></div>`);
    $('#cr-no').onclick=closeModal;$('#cr-yes').onclick=async()=>{try{await api(scoped(`/trainer-subscriptions/${s.id}/cancel-request`),{method:'POST',body:{requestKey:key()}});closeModal();toast('Заявка отменена.');await done();}catch(e){toast(e.message);}};
  }

  // 23.10.2026: the rule follows the studio's durations and turnover.
  function hoursRule(){
    const b=ctx.config.bufferMinutes,rules=chargeRules(ctx.config);
    // ТЗ 24.11.2026: «Условия использования абонемента».
    void b;void rules;
    return `<section class="hours-rule sub-terms"><h2>Условия использования абонемента</h2>
      <div class="sub-term"><h3>Списание времени</h3><p>Время аренды списывается в соответствии с длительностью бронирования. Последние 5 минут включены в аренду и предусмотрены для освобождения зала и технической проверки.</p></div>
      <hr class="sub-terms-rule">
      <div class="sub-term"><h3>Срок действия — 60 дней</h3><p>С момента первого посещения.</p></div>
      <div class="sub-term"><h3>Заморозка — 7 дней</h3><p>С продлением срока действия абонемента на период заморозки.</p></div></section>`;
  }
  // ---- Trainer (07.10.2026): cards with hours left, the studio's subscriptions, buying ----
  async function trainerMount(container){
    host=container;const gen=++generation;
    container.innerHTML='<section class="page-heading"><div><h1>Абонементы</h1></div></section><div id="my-subs"><p role="status" class="muted">Загружаем абонементы…</p></div>';
    let subscriptions;
    try{[products,subscriptions]=await Promise.all([api(scoped('/subscription-products')).then(r=>{productNote=r.note||'';return r.products;}),api(scoped('/trainer-subscriptions')).then(r=>r.subscriptions)]);}
    catch(e){if(gen===generation)$('#my-subs').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
    if(gen!==generation||!container.isConnected)return;
    const current=subscriptions.filter(s=>['active','scheduled','frozen'].includes(s.status)),pending=subscriptions.filter(s=>s.status==='pending');
    const image=group=>GROUPS.find(g=>g[0]===group)?.[2];
    const mine=s=>{const percent=Math.round(100*Math.max(0,s.remainingMinutes)/s.creditMinutes),canFreeze=['active','frozen','scheduled'].includes(s.status)&&s.freezeDaysLeft>0&&!s.notStarted;
      return `<article class="sub-visual"><div class="sub-art"><img src="${image(s.roomGroup)}" alt="Абонемент ${esc(s.name)}"><div class="sub-bar"><span>${esc(hoursText(s.remainingMinutes))} из ${esc(hoursText(s.creditMinutes))}</span><span class="sub-meter"><span style="width:${percent}%"></span></span></div></div>
        ${matNote(s.roomGroup)}<p class="small muted sub-meta">${s.status==='pending'?`Ожидает оплаты в студии: ${money(s.balanceDueMinor,currency)}. Пользоваться можно после оплаты.`:`${s.notStarted?'Срок действия начнётся с первого посещения':`${STATUS[s.status]||''} до ${esc(day(s.expiresOn))}`}${s.freezes.length?` · заморожен ${esc(day(s.freezes[0].startsOn))} — ${esc(day(s.freezes[0].endsOn))}`:''}`}</p>
        <div class="action-row compact">${s.status==='pending'?`<button class="text-button" data-mine="cancel" data-id="${esc(s.id)}">Отменить заявку</button>`:''}${canFreeze?`<button class="text-button" data-mine="freeze" data-id="${esc(s.id)}">Заморозить</button>`:''}${s.freezes.map(f=>`<button class="text-button" data-mine="unfreeze:${esc(f.id)}" data-id="${esc(s.id)}">Снять заморозку</button>`).join('')}<button class="text-button" data-mine="history" data-id="${esc(s.id)}">История</button></div></article>`;};
    const groups=GROUPS.filter(([g])=>products.some(p=>p.roomGroup===g&&p.active!==false));
    // 23.10.2026: the profile shows the trainer's own subscriptions and one
    // «Купить абонемент» button; choosing and buying is its own screen.
    if(ctx.routeQuery?.get('buy')==='1'){
      container.querySelector('.page-heading').innerHTML=`<div class="title-row">${backButton('subscriptions')}<h1>Купить абонемент</h1></div>`;
      $('#my-subs').innerHTML=`<p class="muted">Выберите зал, затем количество часов.</p><div class="sub-visual-list">${groups.map(([g,name,src])=>`<article class="sub-visual"><div class="sub-art"><img src="${src}" alt="Абонемент ${esc(name)}" loading="lazy"></div>${matNote(g)}<button class="primary big" type="button" data-group="${g}">Выбрать ${esc(name)}</button></article>`).join('')}</div>${hoursRule()}`;
    }else{
      $('#my-subs').innerHTML=`${groups.length?'<a class="button primary big buy-sub-cta" href="#/subscriptions?buy=1">Купить абонемент</a>':''}${current.length||pending.length?`<div class="sub-visual-list">${[...pending,...current].map(mine).join('')}</div>`:'<p class="subs-none">Действующих абонементов пока нет</p>'}`;
    }
    $$('[data-group]').forEach(b=>b.onclick=()=>choosePackage(b.dataset.group));
    $$('[data-mine]').forEach(b=>b.onclick=()=>{const s=subscriptions.find(x=>x.id===b.dataset.id),a=b.dataset.mine;if(a==='cancel')cancelRequest(s,()=>trainerMount(container));else if(a==='freeze')freeze(s);else if(a==='history')history(s);else if(a.startsWith('unfreeze:'))unfreeze(s,a.slice(9));});
  }
  function choosePackage(group){
    const name=GROUPS.find(g=>g[0]===group)?.[1]||group,list=products.filter(p=>p.roomGroup===group&&p.active!==false).sort((a,b)=>a.hours-b.hours);
    modal(`Абонемент ${name}`,`<p class="muted">Выберите количество часов.</p>${matNote(group)}<div class="package-list">${list.map(p=>`<button type="button" class="package${p.hours===POPULAR_HOURS?' is-popular':''}" data-product="${esc(p.id)}"><span class="package-hours">${esc(hoursLabel(p.hours))}</span>${p.hours===POPULAR_HOURS?'<span class="package-tag">Самый популярный</span>':''}<span class="package-price">${money(p.priceMinor,currency)}</span>${saving(p)}</button>`).join('')}</div>${group==='MAT'?priceNote():''}`);
    $$('[data-product]').forEach(b=>b.onclick=()=>payPackage(list.find(p=>p.id===b.dataset.product)));
  }
  async function payPackage(p){
    modal('Оплата абонемента','<p role="status">Загружаем кошелёк…</p>');let wallet={depositMinor:0,cashbackMinor:0};try{wallet=(await api(scoped('/wallets/me'))).wallet;}catch{}
    const price=p.priceMinor;
    modal('Оплата абонемента',`<p><strong>${esc(p.name)}</strong> · ${money(price,currency)}</p>${matNote(p.roomGroup)}<p class="small muted pay-hint">Можно выбрать несколько способов: накопленные средства спишутся первыми, остаток — онлайн или наличными.</p><div id="pkg-methods"></div><div id="pkg-error" class="error" hidden></div><div class="dialog-footer"><button class="primary" type="button" id="pkg-go" disabled>Оформить</button></div>`);
    let sending=false;
    const pm=payMethods($('#pkg-methods'),{price,wallet,online:ctx.online?.available(),onlineMethods:ctx.online?.methods()||[],savedCards:ctx.online?.cards?.()||[],currency,onChange:x=>{const b=$('#pkg-go');if(b&&!sending){b.disabled=!x.ready;b.textContent=payButtonText(x,currency,'Оформить');}}});
    const requestKey=key();
    $('#pkg-go').onclick=async e=>{if(sending)return;const plan=pm.plan(),button=e.currentTarget;if(!plan.ready)return;clearError($('#pkg-error'));
      // Online for the whole price: the subscription appears once YooKassa confirms it.
      if(plan.restMethod==='online'&&!plan.cashbackMinor&&!plan.depositMinor){ctx.online.pay({purpose:'subscription',productId:p.id},button,plan.onlineMethod,plan.onlineExtra);return;}
      sending=true;button.disabled=true;button.textContent='Оформляем…';
      try{const r=await api(scoped('/trainer-subscriptions/purchase'),{method:'POST',body:{requestKey,productId:p.id,depositMinor:plan.depositMinor,cashbackMinor:plan.cashbackMinor}});const s=r.subscription;
        if(plan.restMethod==='online'&&s.balanceDueMinor>=100){ctx.online.pay({purpose:'subscription_due',subscriptionId:s.id},button,plan.onlineMethod,plan.onlineExtra);return;}
        const paid=s.status==='active',part=s.paidMinor>0;
        modal(paid?'Благодарим за оплату':part?'Осталось доплатить':'Ожидаем оплату',`<p>${esc(s.name)}</p><p class="muted">${paid?'Абонемент оплачен. Срок действия абонемента начинается с первого посещения.':`К оплате администратору в студии: <strong>${money(s.balanceDueMinor,currency)}</strong>. Абонементом можно будет пользоваться после оплаты — придёт уведомление. Срок действия начинается с первого посещения.`}</p><div class="dialog-footer"><button class="primary" type="button" id="pkg-done">К абонементам</button><button class="secondary" type="button" id="pkg-home">На главную</button></div>`);
        $('#pkg-done').onclick=()=>{closeModal();if(location.hash!=='#/subscriptions')location.hash='#/subscriptions';else if(host?.isConnected)trainerMount(host);};$('#pkg-home').onclick=()=>{closeModal();ctx.navigate('home');};}
      catch(error){sending=false;button.disabled=false;button.textContent='Оформить';errorBox($('#pkg-error'),error);}};
  }
  ctx.openSubscription=(id,after)=>history(id,after);
  // ТЗ 17.12.2026: «Все абонементы тренера» from the trainer card — the registry filtered by that trainer.
  function openForTrainer(trainerId){filter.trainerId=trainerId;filter.tab='active';filter.attention='';location.hash='#/subscriptions';}
  return {openForTrainer,mount,refresh:()=>host?.isConnected&&staff?load():null};
}
