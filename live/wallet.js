import {api,scoped} from './api.js';
import {$,$$,esc,key,money,fullDate,time,option,modal,closeModal,toast,errorBox,clearError,busy,methodText,CLOSE_ICON} from './ui.js';
import {screen,box,row} from './maket.js';
import {savedCardsField,savedCardsChoice} from './pay-methods.js';

// Regulation §7: deposit and 1% cashback.
export function createWallet(ctx){
  const staff=!!ctx.config.capabilities.manageAll,payments=!!ctx.config.capabilities.managePayments,currency=ctx.config.currencyCode,zone=ctx.config.studio.timezone;
  let host=null,generation=0;
  const signed=v=>`${v>0?'+':'−'}${money(Math.abs(v),currency)}`;
  const entryList=entries=>entries.length?`<ol class="usage-list wallet-entries">${entries.map(e=>`<li><div class="entry-row"><strong>${esc(e.label)}</strong><span class="${e.amountMinor>0?'credit':'debit'}">${signed(e.amountMinor)}</span></div><div class="small muted">${e.wallet==='deposit'?'Депозит':'Кэшбэк'}${e.method?` · ${esc(methodText[e.method]||e.method)}`:''}${e.roomName?` · ${esc(e.roomName)}, ${esc(fullDate(e.bookingStartsAt,zone))}`:''} · ${esc(fullDate(e.createdAt,zone))}, ${time(e.createdAt,zone)}${e.note?` · ${esc(e.note)}`:''}</div></li>`).join('')}</ol>`:'<p class="muted">Операций пока не было.</p>';

  async function mount(container){
    host=container;const gen=++generation;
    if(!staff)container.innerHTML=container.dataset.tab?'<div id="wallet-content"></div>':screen('Кошелек','<div id="wallet-content"></div>');
    else
    container.innerHTML=`<section class="page-heading"><div><p class="eyebrow">${staff?'ДЕПОЗИТЫ ТРЕНЕРОВ':'ВАШИ СРЕДСТВА'}</p><h1>Кошелек</h1><p class="muted">${staff?'Пополнение и выдача депозита, кэшбэк тренеров.':''}</p></div></section><div id="wallet-content"><p role="status">Загружаем кошелек…</p></div>`;
    try{
      if(staff){const {wallets}=await api(scoped('/wallets'));if(gen!==generation)return;renderStaff(wallets);}
      else{const [data,me]=await Promise.all([api(scoped('/wallets/me')),api(scoped('/loyalty/me')).catch(()=>null)]);if(gen!==generation)return;renderTrainer(data,Boolean(me?.enabled));}
    }catch(e){if(gen===generation)$('#wallet-content').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
  }
  function renderTrainer({wallet,entries},luchi=false){
    const op=e=>`<div class="solOp"><div class="solPair"><b>${esc(e.label)}</b><span>${signed(e.amountMinor)}</span></div><small>${[e.wallet==='deposit'?'':'Кэшбэк',e.method?esc(methodText[e.method]||e.method):'',e.roomName?`${esc(e.roomName)}, ${esc(fullDate(e.bookingStartsAt,zone))}`:'',`${esc(fullDate(e.createdAt,zone))}, ${time(e.createdAt,zone)}`,e.note?esc(e.note):''].filter(Boolean).join(' · ')}</small></div>`;
    $('#wallet-content').innerHTML=box(`Депозит<strong>${money(wallet.depositMinor)}</strong><button class="cta primarySOL" type="button" id="online-topup">Пополнить депозит</button><p class="walletNote">Депозитом оплачиваются аренда и абонементы.</p>`,'solTint')
      +(wallet.cashbackMinor>0?box(`Кэшбэк${luchi?'':` ${wallet.cashbackPercent}%`}<strong>${money(wallet.cashbackMinor)}</strong><p class="walletNote">${luchi?'Накоплен до запуска «Лучей». Новый не начисляется. Остатком можно оплатить аренду или абонемент.':'Копится отдельно от депозита. Им можно оплатить аренду или абонемент.'}</p>`):'')
      +`<section class="icebox solBox" id="saved-cards" hidden></section>`+box(`<h3>История операций</h3>${entries.length?entries.map(op).join(''):'<p class="walletNote">Операций пока не было.</p>'}`)+box(row('history','История оплат','#/payments'));
    $('#online-topup')?.addEventListener('click',onlineTopup);
    drawCards();
  }
  // 10.12.2026: the trainer's saved cards; removing one asks first.
  async function drawCards(){
    const box=$('#saved-cards');if(!box||!ctx.online?.available())return;
    const cards=await ctx.online.loadCards();if(!box.isConnected)return;
    box.hidden=!cards.length;
    box.innerHTML=`<h2>Сохраненные карты</h2><p class="small muted">Ими оплачивается аренда, абонементы и депозит без ввода карты. Данные карты хранит ЮKassa, в SÕL — только последние цифры.</p><ul class="saved-cards">${cards.map(c=>`<li><span><strong>${esc(c.title)}</strong>${c.expiry?`<span class="small muted"> · до ${esc(c.expiry)}</span>`:''}</span><button class="secondary small-button" type="button" data-card="${esc(c.id)}">Удалить</button></li>`).join('')}</ul>`;
    $$('[data-card]',box).forEach(b=>b.onclick=async()=>{
      if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Точно удалить?';return;}
      b.disabled=true;try{await ctx.online.removeCard(b.dataset.card);toast('Карта удалена.');drawCards();}catch(e){toast(e.message);b.disabled=false;}});
  }
  // 23.10.2026: the trainer tops the deposit up alone — an amount, then online
  // payment; the deposit grows once YooKassa confirms it (exactly once).
  function onlineTopup(){
    if(!ctx.online?.available()){modal('Пополнить депозит','<p>Онлайн-оплата в студии пока не подключена.</p><p class="muted">Пополнить депозит можно у администратора — наличными, картой или переводом.</p><div class="dialog-footer"><button class="secondary" type="button" id="topup-chat">Написать администратору</button><button class="primary" type="button" id="topup-ok">Понятно</button></div>');
      $('#topup-ok').onclick=closeModal;$('#topup-chat').onclick=()=>{closeModal();ctx.startChat?.(ctx.session.user.id);};return;}
    modal('Пополнить депозит',`<form id="online-topup-form"><p class="muted">Оплата картой или СБП на странице ЮKassa. Деньги появятся на депозите сразу после оплаты.</p><div class="chips topup-chips">${[1000,3000,5000,10000].map(v=>`<button type="button" class="chip-option" data-topup="${v}">${money(v*100,currency)}</button>`).join('')}</div><label>Сумма, руб.<input name="amount" type="number" min="100" max="100000" step="1" required value="3000" inputmode="numeric"></label>${savedCardsField(ctx.online.cards(),{canSave:ctx.online.methods().includes('bank_card')})}<div class="dialog-footer"><button class="primary" type="submit">Перейти к оплате</button></div></form>`);
    $$('[data-topup]').forEach(b=>b.onclick=()=>{$('#online-topup-form').elements.amount.value=b.dataset.topup;});
    $('#online-topup-form').onsubmit=e=>{e.preventDefault();const f=e.currentTarget;const w=savedCardsChoice(f);ctx.online.pay({purpose:'deposit',amountMinor:Math.round(Number(f.elements.amount.value)*100)},f.querySelector('[type=submit]'),w.method,w.extra);};
    const ways=$('#online-topup-form');const sync=()=>{const s=ways.querySelector('.pm-save');if(s)s.hidden=ways.querySelector('[name=pay-way]:checked')?.value!=='bank_card';};ways.addEventListener('change',sync);sync();
  }
  function renderStaff(wallets){
    $('#wallet-content').innerHTML=wallets.length?`<div class="wallet-table" role="table" aria-label="Кошельки тренеров"><div class="wallet-row head" role="row"><span role="columnheader">Тренер</span><span role="columnheader">Депозит</span><span role="columnheader">Кэшбэк</span><span role="columnheader"><span class="sr-only">Действия</span></span></div>${wallets.map(w=>`<div class="wallet-row" role="row"><span role="cell"><strong>${esc(w.name)}</strong></span><span role="cell" data-label="Депозит">${money(w.depositMinor,currency)}</span><span role="cell" data-label="Кэшбэк">${money(w.cashbackMinor,currency)}</span><span role="cell" class="action-row">${payments?`<button class="secondary" data-wallet="${esc(w.userId)}" data-action="topup">Пополнить</button>${w.depositMinor>0?`<button class="secondary" data-wallet="${esc(w.userId)}" data-action="withdrawal">Выдать</button>${payments&&ctx.online?.available()?`<button class="secondary" data-wallet="${esc(w.userId)}" data-action="card">На карту</button>`:''}`:''}`:''}<button class="text-button" data-wallet="${esc(w.userId)}" data-action="history">История</button></span></div>`).join('')}</div>`:'<div class="empty-state"><h2>Тренеров пока нет</h2><p class="muted">Кошелек появится у тренера после регистрации.</p></div>';
    $$('[data-wallet]').forEach(b=>b.onclick=()=>{const w=wallets.find(x=>x.userId===b.dataset.wallet);if(b.dataset.action==='history')history(w);else if(b.dataset.action==='card')ctx.online.refund({target:'deposit',id:w.userId,suggestedMinor:w.depositMinor,title:`Депозит · ${w.name}`,after:()=>mount(host)});else move(w,b.dataset.action);});
  }
  async function history(w){
    modal(`Кошелек · ${w.name}`,'<p role="status">Загружаем операции…</p>');
    try{const {wallet,entries}=await api(scoped(`/wallets/${w.userId}`));$('#dialog-body').innerHTML=`<div class="dialog-head shead"><h2 id="dialog-title">Кошелек · ${esc(w.name)}</h2><button type="button" class="icon-button close-btn sbutton" aria-label="Закрыть" data-close>${CLOSE_ICON}</button></div><p>Депозит: <strong>${money(wallet.depositMinor,currency)}</strong> · Кэшбэк: <strong>${money(wallet.cashbackMinor,currency)}</strong></p>${entryList(entries)}`;$('[data-close]').onclick=closeModal;}
    catch(e){$('#dialog-body').insertAdjacentHTML('beforeend',`<div class="error" role="alert">${esc(e.message)}</div>`);}
  }
  function move(w,direction,after=null){
    const topup=direction==='topup';
    modal(topup?'Пополнить депозит':'Выдать деньги с депозита',`<form id="deposit-form"><p>${esc(w.name)} · на депозите ${money(w.depositMinor,currency)}</p><p class="notice">${topup?'Отмечайте только деньги, которые студия уже получила.':'Отмечайте только деньги, которые уже выданы тренеру.'}</p><label>Сумма, руб.<input name="amount" type="number" min="0.01" step="0.01" ${topup?'':`max="${w.depositMinor/100}" value="${w.depositMinor/100}"`} required></label><label>Способ<select name="method">${option('cash','Наличные')}${option('card','Карта')}${option('transfer','Банковский перевод')}</select></label><label id="deposit-ref" hidden>Номер или назначение перевода<input name="reference" maxlength="200"></label><label>Комментарий <span class="optional">необязательно</span><input name="note" maxlength="500"></label><div id="deposit-error" class="error" hidden></div><div class="dialog-footer"><button class="primary" type="submit">${topup?'Пополнить':'Выдать'}</button></div></form>`);
    const f=$('#deposit-form'),sync=()=>{const t=f.elements.method.value==='transfer';$('#deposit-ref').hidden=!t;f.elements.reference.required=t;};f.elements.method.onchange=sync;sync();const requestKey=key();
    f.onsubmit=async e=>{e.preventDefault();if(f.getAttribute('aria-busy')==='true')return;busy(f,true);clearError($('#deposit-error'));
      try{await api(scoped(`/wallets/${w.userId}/${topup?'topups':'withdrawals'}`),{method:'POST',body:{requestKey,amountMinor:Math.round(Number(f.elements.amount.value)*100),method:f.elements.method.value,...(f.elements.reference.value.trim()?{reference:f.elements.reference.value.trim()}:{}),...(f.elements.note.value.trim()?{note:f.elements.note.value.trim()}:{})}});closeModal();toast(topup?'Депозит пополнен.':'Выдача записана.');if(after)after();else if(host?.isConnected)mount(host);}
      catch(error){errorBox($('#deposit-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  // 20.10.2026: the trainer card tops up and pays out the deposit itself.
  return {mount,move,entryList};
}
