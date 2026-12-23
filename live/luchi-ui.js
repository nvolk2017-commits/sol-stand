import {api,scoped} from './api.js';
import {$,$$,esc,key,money,fullDate,time,modal,closeModal,toast,errorBox,clearError,busy,plural} from './ui.js';

// ТЗ 22.12.2026 «Лучи»: the bonus balance of a trainer or a client, the Киоск, orders and coupons.
// The same screen serves both roles; the studio's side is kiosk-ui.js.
export const num=v=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(v);
export const rays=v=>`${num(v)} ${Number.isInteger(Math.abs(v))?plural(v,'Луч','Луча','Лучей'):'Луча'}`;
const PATHS={ray:'<circle cx="12" cy="12" r="3.6"/><path d="M12 3v3.2M12 17.8V21M3 12h3.2M17.8 12H21M5.6 5.6l2.3 2.3M16.1 16.1l2.3 2.3M18.4 5.6l-2.3 2.3M7.9 16.1l-2.3 2.3"/>',
  shake:'<path d="M6.5 9.5h11l-1.3 10a1.5 1.5 0 0 1-1.5 1.3H9.3a1.5 1.5 0 0 1-1.5-1.3Z"/><path d="M5.5 9.5a6.5 4.8 0 0 1 13 0Z"/><path d="M12.5 4.7 13.6 2l2.9-.6"/>',season:'<path d="M5 9h11v5.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5Z"/><path d="M16 11h1.6a2.2 2.2 0 0 1 0 4.5H16M8.5 6.5c0-1.2 1-1.3 1-2.5M12 6.5c0-1.2 1-1.3 1-2.5"/>',
  bar:'<path d="M6 8h12v8H6Z"/><path d="M6 8 3 7l1 2.5L3 12l1 2.5L3 17l3-1M18 8l3-1-1 2.5 1 2.5-1 2.5 1 2.5-3-1M9.5 11h5M9.5 13.5h3"/>',socks:'<path d="M9 3.5h6v8.6l-5.6 6.4a3 3 0 0 1-4.5-4L9 9.7Z"/><path d="M9 6.5h6M12.2 15.3l-3-2.7"/>',
  care:'<path d="M8.5 10h7a1.5 1.5 0 0 1 1.5 1.5V19a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19v-7.5A1.5 1.5 0 0 1 8.5 10Z"/><path d="M10 10V7h4v3M12 7V4h3.5M7 14h10"/>',gift:'<path d="M4.5 9h15v4h-15ZM6 13v7.5h12V13M12 9v11.5"/><path d="M12 9C9 9 7.5 7.8 7.5 6.3S9 4 10 4.5 12 9 12 9Zm0 0c3 0 4.5-1.2 4.5-2.7S15 4 14 4.5 12 9 12 9Z"/>',
  box:'<path d="M4 8l8-4 8 4v8.5l-8 4-8-4Z"/><path d="m4 8 8 4 8-4M12 12v8.5"/>',coupon:'<path d="M4 7h16v3.5a1.7 1.7 0 0 0 0 3.3V17H4v-3.2a1.7 1.7 0 0 0 0-3.3Z"/><path d="M10 10.2h.01M14 14h.01M14 10l-4 4.2"/>'};
export const lcIcon=(name,size=24)=>`<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]||PATHS.box}</svg>`;
export const ORDER_STATUS={pending:'Ожидает выдачи',issued:'Выдан',cancelled:'Отменён',expired:'Истёк срок резерва',returned:'Возвращён'};
export const goodsName=o=>`${o.productName}${o.variantName?` · ${o.variantName}`:''}`;
export const productPic=(p,icon)=>p.photo?`<img src="${esc(p.photo)}" alt="" loading="lazy" decoding="async">`:`<span class="lc-noimg">${lcIcon(icon||'box',44)}</span>`;
const fail=e=>`<div class="error" role="alert">${esc(e.message)}</div>`;
export const historyRows=(entries,zone,{staff=false}={})=>entries.map(e=>`<li class="lc-line"><span><strong>${esc(e.label)}</strong><span class="small muted">${esc(fullDate(e.createdAt,zone))}, ${time(e.createdAt,zone)}${e.startsAt?` · ${esc(e.roomName||'')}, ${esc(fullDate(e.startsAt,zone))}`:''}${e.trainerName?` · ${esc(e.trainerName)}`:''}${staff?` · ${esc(e.actorName)}`:''}</span>${e.reason?`<span class="small muted">${esc(e.reason)}</span>`:''}</span><strong class="lc-delta${e.amount>0?' is-plus':''}">${e.amount>0?'+':'−'}${num(Math.abs(e.amount))}</strong></li>`).join('');
export function rulesModal(p,role){
  modal('Правила программы «Лучи»',`<div class="lc-rules"><p>Лучи — бонусы SÕL. Их можно потратить в Киоске студии${role==='client'?'':' и на привилегии для аренды'}.</p>
    <h3>Как начисляются</h3><p>${role==='client'?`За каждую тренировку в SÕL, на которой вы были: ${num(p.clientRaysPerHour)} Лучей за час. Например, 60 минут — ${num(p.clientRaysPerHour)}, 90 минут — ${num(p.clientRaysPerHour*1.5)}. Посещение подтверждает тренер, студия может его проверить.`:`${num(p.trainerPercent)}% от суммы, которую вы заплатили за завершённую аренду: 1 200 ₽ — ${num(12*p.trainerPercent)} Лучей. С части, оплаченной прежним кэшбэком, Лучи не начисляются.`}</p>
    <h3>Как потратить</h3><p>Выберите товар в Киоске и подтвердите покупку. Лучи спишутся сразу, товар отложат для вас на ${p.reserveHours} ${plural(p.reserveHours,'час','часа','часов')}. Заберите его у администратора. До выдачи заказ можно отменить — Лучи вернутся полностью. Если не забрать вовремя, они вернутся сами.</p>
    <h3>Важно знать</h3><ul><li>Лучи не сгорают.</li><li>Их нельзя обменять на деньги, купить или передать другому.</li><li>${role==='client'?'Доплатить рублями недостающее нельзя.':'Лучами не оплачиваются аренда, абонементы и долги. Доплатить рублями недостающее нельзя.'}</li><li>После возврата денег или отмены занятия начисление пересчитывается, поэтому баланс может стать меньше нуля. Это не долг: следующие начисления его закроют.</li></ul></div>`);
}

export function createLuchi({role,zone,currency='RUB',openBooking=null}){
  const when=iso=>`${new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:zone}).format(new Date(iso))}, ${time(iso,zone)}`;
  let me=null,shop=null;

  async function homeCard(host){
    if(!host)return;let r;try{r=await api(scoped('/loyalty/me'));}catch{host.remove();return;}
    if(!host.isConnected)return;if(!r.enabled){host.remove();return;}
    host.hidden=false;
    host.innerHTML=`<a class="lc-home" href="#/luchi"><span class="lc-home-ico">${lcIcon('ray',26)}</span><span class="lc-home-text"><strong>${esc(rays(r.balance))}</strong><span class="small muted">${r.pendingOrders?`${r.pendingOrders} ${plural(r.pendingOrders,'заказ ждёт','заказа ждут','заказов ждут')} вас в студии`:'Потратьте их в Киоске SÕL'}</span></span><span class="go">Подробнее</span></a>`;
  }

  async function mount(host,{tab='kiosk',order=null}={}){
    host.innerHTML='<p role="status" class="muted">Загружаем…</p>';
    try{me=await api(scoped('/loyalty/me'));}catch(e){host.innerHTML=fail(e);return;}
    if(!host.isConnected)return;
    if(!me.enabled){host.innerHTML=`<section class="card lc-soon"><span class="lc-home-ico">${lcIcon('ray',26)}</span><h2>Скоро здесь появятся Лучи</h2><p class="muted">Бонусы за ${role==='client'?'посещение тренировок':'завершённые аренды'}, которые можно потратить в Киоске SÕL. Мы сообщим о запуске.</p></section>`;return;}
    const tabs=[['kiosk','Киоск'],['orders','Мои покупки'],...(role==='trainer'?[['coupons','Мои купоны']]:[]),['history','История']];
    if(order)tab='orders';if(!tabs.some(([k])=>k===tab))tab='kiosk';
    host.innerHTML=`<section class="card lc-balance"><div><h2>На балансе</h2><p class="lc-sum" id="lc-sum">${num(me.balance)}</p></div><p class="small muted">${role==='client'?`${num(me.programme.clientRaysPerHour)} Лучей за час тренировки, на которой вы были.`:`${num(me.programme.trainerPercent)}% с каждой завершённой оплаченной аренды.`} Не сгорают. <button type="button" class="text-button lc-rules-link" id="lc-rules">Правила</button></p>${me.balance<0?'<p class="small lc-minus">Баланс ниже нуля из-за возврата оплаты. Это не долг — следующие начисления его закроют.</p>':''}</section>
      <div class="seg seg-scroll" role="tablist">${tabs.map(([k,l])=>`<a role="tab" href="#" data-lc="${k}" aria-selected="${k===tab}">${l}</a>`).join('')}</div><div id="lc-body"></div>`;
    $('#lc-rules').onclick=()=>rulesModal(me.programme,role);
    const show=()=>({kiosk,orders,coupons,history})[tab]($('#lc-body'));
    $$('[data-lc]',host).forEach(a=>a.onclick=e=>{e.preventDefault();tab=a.dataset.lc;$$('[data-lc]',host).forEach(x=>x.setAttribute('aria-selected',String(x===a)));show();});
    show();if(order)openOrder(order,show);
  }
  const setBalance=v=>{if(me)me.balance=v;if(shop)shop.balance=v;const e=$('#lc-sum');if(e)e.textContent=num(v);};

  // ---- Киоск ----
  async function kiosk(box){
    box.innerHTML='<p role="status" class="muted">Загружаем товары…</p>';
    try{shop=await api(scoped('/kiosk'));}catch(e){box.innerHTML=fail(e);return;}
    if(!box.isConnected)return;
    let cat='';const cats=shop.categories.filter(c=>shop.products.some(p=>p.categoryId===c.id)),icon=p=>shop.categories.find(c=>c.id===p.categoryId)?.icon;
    const chips=[['','Всё'],...cats.map(c=>[c.id,c.name]),...(shop.privileges.length?[['priv','Привилегии']]:[])];
    const card=p=>{const a=p.variants.filter(v=>v.available>0),low=Math.min(...(a.length?a:p.variants).map(v=>v.priceRays)),many=new Set(p.variants.map(v=>v.priceRays)).size>1;
      return `<button type="button" class="lc-item${a.length?'':' is-out'}" data-p="${esc(p.id)}"><span class="lc-pic">${productPic(p,icon(p))}</span><strong>${esc(p.name)}</strong><span class="lc-price">${many?'от ':''}${esc(rays(low))}</span><span class="small muted">${!a.length?'Нет в наличии':low>shop.balance?`Не хватает ${num(low-Math.max(0,shop.balance))}`:p.variants.length>1?`${p.variants.length} ${plural(p.variants.length,'вариант','варианта','вариантов')}`:'В наличии'}</span></button>`;};
    const draw=()=>{
      const list=shop.products.filter(p=>!cat||p.categoryId===cat),priv=shop.privileges.length&&(!cat||cat==='priv');
      box.innerHTML=`${chips.length>2?`<div class="chip-row lc-chips">${chips.map(([k,l])=>`<button type="button" class="chip" data-cat="${esc(k)}" aria-pressed="${k===cat}">${esc(l)}</button>`).join('')}</div>`:''}
        ${list.length?`<div class="lc-grid">${list.map(card).join('')}</div>`:cat==='priv'?'':'<p class="muted">Товары скоро появятся.</p>'}
        ${priv?`<h2 class="lc-sub">Привилегии SÕL</h2><div class="lc-privs">${shop.privileges.map(p=>`<button type="button" class="lc-coupon" data-priv="${esc(p.id)}"><span><strong>${esc(p.name)}</strong><span class="small">${esc(p.description)}</span></span><span class="lc-coupon-side"><b>−${num(p.percent)}%</b><span class="small">${esc(rays(p.priceRays))}</span></span></button>`).join('')}</div>`:''}`;
      $$('[data-cat]',box).forEach(b=>b.onclick=()=>{cat=b.dataset.cat;draw();});
      $$('[data-p]',box).forEach(b=>b.onclick=()=>productModal(shop.products.find(p=>p.id===b.dataset.p),icon(shop.products.find(p=>p.id===b.dataset.p)),()=>kiosk(box)));
      $$('[data-priv]',box).forEach(b=>b.onclick=()=>privilegeModal(shop.privileges.find(p=>p.id===b.dataset.priv),()=>kiosk(box)));
    };
    draw();
  }
  function productModal(p,icon,done){
    let v=p.variants.find(x=>x.available>0)||p.variants[0],n=1,requestKey=key();
    const draw=()=>{
      const total=v.priceRays*n,short=total-shop.balance,out=v.available<1;
      modal(p.name,`<div class="lc-product"><span class="lc-pic lc-pic-big">${productPic(p,icon)}</span>${p.description?`<p>${esc(p.description)}</p>`:''}
        ${p.variants.length>1?`<div class="chips">${p.variants.map(x=>`<button type="button" class="chip-option" data-v="${esc(x.id)}" aria-pressed="${x===v}"${x.available<1?' data-out':''}>${esc(x.name||'Обычный')}${x.available<1?' — нет':''}</button>`).join('')}</div>`:v.name?`<p class="muted">${esc(v.name)}</p>`:''}
        <div class="lc-qty"><span>Количество</span><span class="lc-step"><button type="button" class="secondary" id="lc-less" aria-label="Меньше"${n<2?' disabled':''}>−</button><output>${n}</output><button type="button" class="secondary" id="lc-more" aria-label="Больше"${n>=v.available?' disabled':''}>+</button></span></div>
        <div class="pay-line"><span>Спишется</span><strong>${esc(rays(total))}</strong></div><div class="pay-line"><span>${short>0?'Не хватает':'Останется на балансе'}</span><span>${esc(rays(short>0?short:-short))}</span></div>
        <div id="lc-error" class="error" hidden></div><button type="button" class="primary big" id="lc-buy"${out||short>0?' disabled':''}>${out?'Нет в наличии':'Купить за Лучи'}</button></div>`);
      $$('[data-v]').forEach(b=>b.onclick=()=>{v=p.variants.find(x=>x.id===b.dataset.v);n=1;requestKey=key();draw();});
      $('#lc-less').onclick=()=>{n--;requestKey=key();draw();};$('#lc-more').onclick=()=>{n++;requestKey=key();draw();};
      $('#lc-buy').onclick=confirmBuy;
    };
    const confirmBuy=()=>{
      modal('Подтвердите покупку',`<p><strong>${esc(p.name)}${v.name?` · ${esc(v.name)}`:''}</strong>${n>1?` × ${n}`:''}</p><p class="muted">Спишем ${esc(rays(v.priceRays*n))} и отложим товар на ${shop.reserveHours} ${plural(shop.reserveHours,'час','часа','часов')}. Заберите его у администратора студии.</p><div id="lc-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="lc-back">Назад</button><button type="button" class="primary" id="lc-yes">Подтвердить</button></div>`);
      $('#lc-back').onclick=draw;
      $('#lc-yes').onclick=async e=>{const b=e.currentTarget;b.disabled=true;b.textContent='Оформляем…';clearError($('#lc-error'));
        try{const r=await api(scoped('/kiosk/orders'),{method:'POST',body:{requestKey,itemId:v.id,quantity:n,expectedUnitRays:v.priceRays}});setBalance(r.balance);
          modal('Заказ оформлен',`<div class="lc-done"><p class="lc-done-no">№ ${r.order.number}</p><p><strong>${esc(goodsName(r.order))}</strong>${n>1?` × ${n}`:''}</p><p>Заберите у администратора до <strong>${esc(when(r.order.reserveUntil))}</strong>.</p><p class="small muted">Если не успеете, Лучи вернутся на баланс сами.</p><button type="button" class="primary big" id="lc-ok">Понятно</button></div>`,{onClose:done});
          $('#lc-ok').onclick=closeModal;}
        catch(error){errorBox($('#lc-error'),error);b.disabled=false;b.textContent='Подтвердить';if(error.code==='PRICE_CHANGED'||error.code==='OUT_OF_STOCK'||error.code==='ITEM_UNAVAILABLE'){b.disabled=true;done();}}};
    };
    draw();
  }
  function privilegeModal(p,done){
    const short=p.priceRays-shop.balance,requestKey=key();
    modal(`${p.name} −${num(p.percent)}%`,`<p>${esc(p.description)}. Скидка считается от полной стоимости, с доплатой за дополнительных клиентов.</p><ul class="lc-terms"><li>${p.validDays?`Действует ${p.validDays} ${plural(p.validDays,'день','дня','дней')} после покупки.`:'Без срока действия.'}</li><li>Один купон — одна бронь. Не сочетается с другими скидками и абонементом.</li><li>Вернётся при бесплатной отмене или отмене студией. При платной отмене купон считается использованным.</li></ul>
      <div class="pay-line"><span>Спишется</span><strong>${esc(rays(p.priceRays))}</strong></div><div class="pay-line"><span>${short>0?'Не хватает':'Останется на балансе'}</span><span>${esc(rays(Math.abs(short)))}</span></div><div id="lc-error" class="error" hidden></div><button type="button" class="primary big" id="lc-buy"${short>0?' disabled':''}>Купить купон</button>`);
    $('#lc-buy').onclick=async e=>{const b=e.currentTarget;b.disabled=true;clearError($('#lc-error'));
      try{const r=await api(scoped('/loyalty/coupons'),{method:'POST',body:{requestKey,privilegeId:p.id}});if(r.balance!==undefined)setBalance(r.balance);
        modal('Купон ваш',`<div class="lc-done"><p class="lc-code">${esc(r.coupon.code)}</p><p>Выберите его в поле «Промокод», когда будете бронировать зал. Он хранится в «Моих купонах».</p><button type="button" class="primary big" id="lc-ok">Понятно</button></div>`,{onClose:done});$('#lc-ok').onclick=closeModal;}
      catch(error){errorBox($('#lc-error'),error);b.disabled=false;}};
  }

  // ---- Заказы ----
  async function orders(box){
    box.innerHTML='<p role="status" class="muted">Загружаем…</p>';
    let r;try{r=await api(scoped('/kiosk/orders'));}catch(e){box.innerHTML=fail(e);return;}if(!box.isConnected)return;
    const row=o=>`<li><button type="button" class="session-line as-button" data-o="${esc(o.id)}"><span><strong>${esc(goodsName(o))}${o.quantity>1?` × ${o.quantity}`:''}</strong><span class="small muted">№ ${o.number} · ${o.status==='pending'?`заберите до ${esc(when(o.reserveUntil))}`:`${ORDER_STATUS[o.status].toLowerCase()} ${esc(when(o.closedAt||o.issuedAt||o.createdAt))}`}</span></span><span>${num(o.totalRays)}</span></button></li>`;
    const now=r.orders.filter(o=>o.status==='pending'),past=r.orders.filter(o=>o.status!=='pending');
    box.innerHTML=r.orders.length?`${now.length?`<section class="card"><h2 class="card-label">Ждут вас в студии</h2><ul class="session-lines">${now.map(row).join('')}</ul></section>`:''}${past.length?`<section class="card"><h2 class="card-label">Прошлые</h2><ul class="session-lines">${past.map(row).join('')}</ul></section>`:''}`:'<p class="muted">Покупок пока нет. Загляните в Киоск.</p>';
    $$('[data-o]',box).forEach(b=>b.onclick=()=>openOrder(b.dataset.o,()=>orders(box)));
  }
  async function openOrder(id,done){
    let o;try{o=(await api(scoped(`/kiosk/orders/${id}`))).order;}catch(e){toast(e.message);return;}
    modal(`Заказ № ${o.number}`,`<dl class="detail-list"><div><dt>Товар</dt><dd>${esc(goodsName(o))}${o.quantity>1?` × ${o.quantity}`:''}</dd></div><div><dt>Списано</dt><dd>${esc(rays(o.totalRays))}</dd></div><div><dt>Куплено</dt><dd>${esc(when(o.createdAt))}</dd></div>${o.status==='pending'?`<div><dt>Забрать до</dt><dd>${esc(when(o.reserveUntil))}</dd></div>`:''}<div><dt>Статус</dt><dd>${ORDER_STATUS[o.status]}</dd></div>${o.closeReason?`<div><dt>Причина</dt><dd>${esc(o.closeReason)}</dd></div>`:''}</dl><div id="lc-error" class="error" hidden></div>${o.canCancel?'<div class="dialog-footer"><button type="button" class="secondary danger" id="lc-cancel">Отменить заказ</button></div>':''}`);
    $('#lc-cancel')?.addEventListener('click',async e=>{const b=e.currentTarget;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent=`Вернуть ${rays(o.totalRays)}?`;return;}b.disabled=true;
      try{const r=await api(scoped(`/kiosk/orders/${id}/cancel`),{method:'POST',body:{}});setBalance(r.balance);closeModal();toast('Заказ отменён, Лучи вернулись.');done?.();}catch(error){errorBox($('#lc-error'),error);b.disabled=false;}});
  }

  // ---- Купоны ----
  async function coupons(box){
    box.innerHTML='<p role="status" class="muted">Загружаем…</p>';
    let r;try{r=await api(scoped('/loyalty/coupons'));}catch(e){box.innerHTML=fail(e);return;}if(!box.isConnected)return;
    const row=c=>`<article class="lc-coupon${c.status==='available'?'':' is-used'}"><span><strong>${esc(c.name)}</strong><span class="small">${esc(c.description)}${c.expiresAt?` · до ${esc(fullDate(c.expiresAt,zone))}`:''}</span><code>${esc(c.code)}</code>${c.status==='used'?`<button type="button" class="text-button lc-used" data-b="${esc(c.bookingId)}">${esc(c.roomName||'')}, ${esc(when(c.bookingStartsAt))}${c.discountMinor?` · скидка ${money(c.discountMinor,currency)}`:''}</button>`:''}</span><span class="lc-coupon-side"><b>−${num(c.percent)}%</b>${c.status==='available'?`<button type="button" class="text-button" data-copy="${esc(c.code)}">Скопировать</button>`:`<span class="small">${c.status==='used'?'Использован':'Срок истёк'}</span>`}</span></article>`;
    box.innerHTML=r.coupons.length?`<div class="lc-privs">${r.coupons.map(row).join('')}</div>`:'<p class="muted">Купонов пока нет. Их можно купить в Киоске, в разделе «Привилегии».</p>';
    $$('[data-copy]',box).forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.copy);toast('Промокод скопирован.');}catch{toast(b.dataset.copy);}});
    $$('[data-b]',box).forEach(b=>b.onclick=()=>openBooking?.(b.dataset.b));
  }
  async function history(box){await mountHistory(box,'/loyalty/me/history',{zone,openBooking});}
  return {mount,homeCard};
}

export async function mountHistory(box,path,{zone,staff=false,openBooking=null}={}){
  const KINDS=[['','Все'],['accruals','Начисления'],['spent','Списания'],['refunds','Возвраты'],['corrections','Корректировки']];let kind='',cursor=null;
  box.innerHTML=`<div class="chip-row lc-chips">${KINDS.map(([k,l])=>`<button type="button" class="chip" data-k="${k}" aria-pressed="${!k}">${l}</button>`).join('')}</div><section class="card"><ul class="session-lines" data-list></ul><button type="button" class="text-button" data-next hidden>Показать ещё</button></section>`;
  const list=$('[data-list]',box),next=$('[data-next]',box);
  const load=async more=>{const params=new URLSearchParams({...(kind?{kind}:{}),...(more&&cursor?{cursor}:{})});if(!more)list.innerHTML='<li class="muted small">Загружаем…</li>';
    try{const r=await api(scoped(`${path}?${params}`));if(!list.isConnected)return;if(!more)list.innerHTML='';list.insertAdjacentHTML('beforeend',historyRows(r.entries,zone,{staff})||(more?'':'<li class="muted small">Операций пока нет.</li>'));cursor=r.nextCursor;next.hidden=!cursor;}catch(e){list.innerHTML=`<li>${fail(e)}</li>`;}};
  next.onclick=()=>load(true);
  $$('[data-k]',box).forEach(b=>b.onclick=()=>{kind=b.dataset.k;$$('[data-k]',box).forEach(x=>x.setAttribute('aria-pressed',String(x===b)));load(false);});
  await load(false);
}
