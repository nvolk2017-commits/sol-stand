import {api,scoped} from './api.js';
import {$,esc,key,money,modal,closeModal,toast,errorBox,clearError,busy} from './ui.js';

// Stage 8: online payments (YooKassa) and refunds to the card.
export function createOnline(ctx){
  const currency=ctx.config.currencyCode;
  const available=()=>Boolean(ctx.config.onlinePayments);
  // 12.10.2026, §7: the methods of the studio's YooKassa contract.
  const methods=()=>ctx.config.onlineMethods||[];

  // Creates the payment on the server and sends the person to the YooKassa page.
  // 13.10.2026: when the answer was lost (timeout, network) the next tap reuses
  // the same request key, so the server returns that payment, not a new one.
  const unsettled=new Map();
  // 10.12.2026: saved cards (titles only — the card itself stays with YooKassa).
  let cards=[];
  async function loadCards(){
    if(!available()||ctx.config.capabilities?.manageAll)return cards=[];
    try{cards=(await api(scoped('/saved-cards'))).cards||[];}catch{}
    return cards;
  }
  loadCards();
  async function removeCard(id){await api(scoped(`/saved-cards/${encodeURIComponent(id)}`),{method:'DELETE'});await loadCards();}
  // `extra`: {saveCard:true} to remember the card, or {savedMethodId} to pay with a saved one.
  async function pay(body,button,method=null,extra={}){
    if(button)button.disabled=true;
    const payload={...body,...(method&&!extra?.savedMethodId?{method}:{}),...(extra||{})},sig=JSON.stringify(payload),requestKey=unsettled.get(sig)||key();
    try{const r=await api(scoped('/online-payments'),{method:'POST',body:{...payload,requestKey}});unsettled.delete(sig);
      // A saved card is charged without the YooKassa page: the result page shows the outcome.
      if(r.confirmationUrl)location.assign(r.confirmationUrl);else{closeModal();location.hash=`#/pay/${r.payment.id}`;}}
    catch(error){if(['TIMEOUT','NETWORK'].includes(error.code))unsettled.set(sig,requestKey);else unsettled.delete(sig);if(error.code==='SAVED_CARD_REFUSED'||error.code==='CARD_NOT_FOUND')loadCards();toast(error.message);if(button)button.disabled=false;}
  }

  // Return page after YooKassa: confirm the result with the server.
  async function returnPage(container,id){
    container.innerHTML=`<section class="paper-card narrow-card pay-result" aria-live="polite"><p class="eyebrow">ОНЛАЙН-ОПЛАТА</p><h1 id="pay-title">Проверяем оплату…</h1><p class="muted" id="pay-text">Это займет несколько секунд.</p><div id="pay-actions" class="action-row"></div></section>`;
    const links={booking:p=>`#/bookings/${p.bookingId}`,subscription:()=>'#/subscriptions',subscription_due:()=>'#/subscriptions',deposit:()=>'#/wallet'};
    const labels={booking:'Открыть бронь',subscription:'Мои абонементы',subscription_due:'Мои абонементы',deposit:'Кошелек'};
    for(let attempt=0;attempt<20;attempt++){
      let p;try{p=(await api(scoped(`/online-payments/${encodeURIComponent(id)}`))).payment;}catch(e){$('#pay-title').textContent='Не удалось проверить оплату';$('#pay-text').textContent=e.message;return;}
      if(!container.isConnected)return;
      if(p.status==='succeeded'){
        $('#pay-title').textContent='Оплата прошла';
        $('#pay-text').textContent=`${money(p.amountMinor,currency)} · ${p.description}${p.methodTitle?` · ${p.methodTitle}`:''}.${p.receipt?' Чек придет на почту.':''}`;
        $('#pay-actions').innerHTML=`<a class="button primary" href="${links[p.purpose](p)}">${labels[p.purpose]}</a>`;ctx.refresh?.();loadCards();return;
      }
      if(p.status==='canceled'){
        $('#pay-title').textContent='Оплата не прошла';$('#pay-text').textContent=`${p.cancellationReason||'Платеж отменен.'} Деньги не списаны.`;
        $('#pay-actions').innerHTML=`<a class="button secondary" href="${links[p.purpose](p)}">${labels[p.purpose]}</a>`;return;
      }
      await new Promise(r=>setTimeout(r,Math.min(1500+attempt*500,5000)));
    }
    $('#pay-title').textContent='Ждем подтверждения банка';
    $('#pay-text').textContent='Как только банк подтвердит оплату, она появится в приложении и придет уведомление. Повторно платить не нужно.';
  }

  // Staff: one button, an explicit confirmation, money goes back to the card.
  async function refund({target,id,suggestedMinor,title,after}){
    let availableMinor;
    try{availableMinor=(await api(scoped(`/online-refunds/available?${new URLSearchParams({target,id})}`))).availableMinor;}catch(e){toast(e.message);return;}
    if(!availableMinor){toast('Онлайн-оплат для возврата нет: эти деньги приняты наличными, картой в студии или переводом.');return;}
    const amount=Math.min(availableMinor,suggestedMinor>0?suggestedMinor:availableMinor);
    modal('Возврат на карту',`<form id="online-refund-form"><p>${esc(title)}</p><p class="small muted">Оплачено онлайн и доступно к возврату: ${money(availableMinor,currency)} Деньги вернутся на карту, с которой платили, обычно за 1–3 дня.</p><label>Сумма возврата, руб.<input name="amount" type="number" min="0.01" max="${availableMinor/100}" step="0.01" required value="${amount/100}"></label><div id="refund-confirm" class="refund-confirm" hidden><p><strong>Точно оформить возврат денежных средств?</strong></p><p class="small" id="refund-sum"></p></div><div id="online-refund-error" class="error" hidden></div><div class="dialog-footer"><button class="secondary" type="button" id="refund-cancel">Отмена</button><button class="primary danger-fill" type="submit" id="refund-submit">Оформить возврат</button></div></form>`);
    const f=$('#online-refund-form');let confirming=false;const requestKey=key();
    $('#refund-cancel').onclick=closeModal;
    f.elements.amount.oninput=()=>{confirming=false;$('#refund-confirm').hidden=true;$('#refund-submit').textContent='Оформить возврат';};
    f.onsubmit=async e=>{e.preventDefault();if(f.getAttribute('aria-busy')==='true')return;clearError($('#online-refund-error'));
      const amountMinor=Math.round(Number(f.elements.amount.value)*100);
      if(!confirming){confirming=true;$('#refund-sum').textContent=`${money(amountMinor,currency)} вернутся на карту.`;$('#refund-confirm').hidden=false;$('#refund-submit').textContent='Да, вернуть';return;}
      busy(f,true);
      try{const r=await api(scoped('/online-refunds'),{method:'POST',body:{target,id,amountMinor,requestKey}});closeModal();
        toast(r.refunds.every(x=>x.status==='succeeded')?`Возврат ${money(r.totalMinor,currency)} оформлен.`:`Возврат ${money(r.totalMinor,currency)} отправлен в банк — подтвердится автоматически.`);after?.();}
      catch(error){errorBox($('#online-refund-error'),error);confirming=false;$('#refund-confirm').hidden=true;$('#refund-submit').textContent='Оформить возврат';}
      finally{if(f.isConnected)busy(f,false);}};
  }
  return {available,methods,pay,returnPage,refund,cards:()=>cards,loadCards,removeCard};
}
