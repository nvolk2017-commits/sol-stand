import {$$,esc,money,hoursText,subscriptionLabel,mk} from './ui.js';

// 08.10.2026: payment methods for a rental or a subscription. Several can be
// combined: cashback first, then the deposit; what is left is paid online or
// in cash to the administrator. A subscription (rentals only) covers the
// rental except a surcharge (extra MAT clients), which other methods pay.
// 12.10.2026, §7: online payment opens a compact list of the methods the
// studio's YooKassa contract accepts; the total sits in its own card.
const ONLINE={
  bank_card:['Банковская карта','<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="3" y="6" width="18" height="12.5" rx="2.2"/><path d="M3 10.2h18M6.5 15h3.5"/></svg>'],
  sbp:['СБП','<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M5 4.5 12 8.5v7L5 19.5Z"/><path d="M19 4.5 12 8.5v7l7 4Z"/></svg>'],
  sberbank:['SberPay','<span class="pm-badge pm-sber">S</span>'],
  tinkoff_bank:['T-Pay','<span class="pm-badge pm-t">T</span>'],
  yoo_money:['ЮMoney','<span class="pm-badge pm-yoo">Ю</span>'],
};
export const onlineLabel=code=>ONLINE[code]?.[0]||'Онлайн';

export function payMethods(host,{price,wallet:rawWallet={depositMinor:0,cashbackMinor:0},online=false,onlineMethods=[],savedCards=[],subscriptions=[],currency='RUB',summary=null,onChange=()=>{}}){
  // A deposit below zero is a debt: it shows as a balance but pays for nothing.
  const wallet={...rawWallet,depositMinor:Math.max(0,rawWallet.depositMinor)};
  const methods=onlineMethods.filter(m=>ONLINE[m]);
  // 10.12.2026: saved cards come first and pay without entering the card; a new card can be remembered.
  const cards=methods.includes('bank_card')?savedCards:[],canSave=methods.includes('bank_card');
  const state={sub:subscriptions[0]?.id||null,useSub:subscriptions.length>0,cashback:false,deposit:false,rest:null,onlineMethod:cards[0]?`saved:${cards[0].id}`:methods[0]||null,save:false};
  const fmt=v=>money(v,currency);
  const look=mk();
  const item=(value,title,hint,{disabled=false}={})=>look?`<label class="icebox method"><input type="checkbox" name="pm" value="${value}"${disabled?' disabled':''}><span>${title}<small>${hint}</small></span><em class="mf-amount" data-amount="${value}"></em></label>`:`<label class="pm${disabled?' is-disabled':''}"><input type="checkbox" name="pm" value="${value}"${disabled?' disabled':''}><span class="pm-text"><strong>${title}</strong><span>${hint}</span></span><span class="pm-amount" data-amount="${value}"></span></label>`;
  // ТЗ 25.12.2026: the trainer's look — the same inputs in the prototype's cards.
  const way=(value,ico,title,small='')=>`<label class="mf-way"><input type="radio" name="pm-online" value="${esc(value)}"${value===state.onlineMethod?' checked':''}><span class="pm-icon" aria-hidden="true">${ico}</span><span>${esc(title)}${small?`<small>${small}</small>`:''}</span></label>`;
  if(look)host.innerHTML=`<div class="methods">
    ${subscriptions.length?`<div class="icebox method mf-pass"><label><input type="checkbox" name="pm" value="subscription"><span>Абонемент${subscriptions.length===1?`<small>${esc(subscriptionLabel(subscriptions[0]))}</small>`:''}</span><em class="mf-amount" data-amount="subscription"></em></label>${subscriptions.length>1?`<div class="mf-ways">${subscriptions.map(s=>`<label class="mf-way"><input type="radio" name="pm-sub" value="${esc(s.id)}"><span>${esc(subscriptionLabel(s))}</span></label>`).join('')}</div>`:''}</div>`:''}
    ${online?item('online','Онлайн',methods.length?methods.map(m=>(m==='bank_card'?'Карта':onlineLabel(m)).replace('-','\u2011')).join(', '):'Картой или через СБП'):''}
    ${online&&(methods.length>1||cards.length)?`<div class="pm-online icebox mf-ways" hidden role="radiogroup" aria-label="Способ онлайн-оплаты">${cards.map(c=>way(`saved:${c.id}`,ONLINE.bank_card[1],c.title,'сохранена')).join('')}${methods.map(m=>way(m,ONLINE[m][1],cards.length&&m==='bank_card'?'Другая карта':ONLINE[m][0])).join('')}</div>`:''}
    ${online&&canSave?'<label class="pm-save mf-save" hidden><input type="checkbox" name="pm-save"><span>Запомнить карту, чтобы не вводить ее заново</span></label>':''}
    ${item('deposit','Депозит',`Остаток · ${fmt(wallet.depositMinor)}`,{disabled:!wallet.depositMinor})}
    ${wallet.cashbackMinor?item('cashback','Кэшбэк',`Накоплено · ${fmt(wallet.cashbackMinor)}`):''}
    ${item('cash','Наличными','Оплата администратору в студии')}
  </div>${summary?'':'<div class="pm-summary icebox tally" aria-live="polite"></div>'}`;
  else host.innerHTML=`<div class="pm-list">
    ${subscriptions.length?`<label class="pm"><input type="checkbox" name="pm" value="subscription"><span class="pm-text"><strong>Абонемент</strong>${subscriptions.length===1?`<span>${esc(subscriptionLabel(subscriptions[0]))}</span>`:`<span class="pm-subs">${subscriptions.map(s=>`<span class="pm-sub"><input type="radio" name="pm-sub" value="${esc(s.id)}"> ${esc(subscriptionLabel(s))}</span>`).join('')}</span>`}</span><span class="pm-amount" data-amount="subscription"></span></label>`:''}
    ${online?item('online','Онлайн',methods.length?methods.map(m=>(m==='bank_card'?'Карта':onlineLabel(m)).replace('-','\u2011')).join(', '):'Картой или через СБП'):''}
    ${online&&(methods.length>1||cards.length)?`<div class="pm-online" hidden role="radiogroup" aria-label="Способ онлайн-оплаты">${cards.map(c=>`<label class="pm-way pm-saved"><input type="radio" name="pm-online" value="saved:${esc(c.id)}"${`saved:${c.id}`===state.onlineMethod?' checked':''}><span class="pm-icon" aria-hidden="true">${ONLINE.bank_card[1]}</span><span>${esc(c.title)}<small>сохранена</small></span></label>`).join('')}${methods.map(m=>`<label class="pm-way"><input type="radio" name="pm-online" value="${m}"${m===state.onlineMethod?' checked':''}><span class="pm-icon" aria-hidden="true">${ONLINE[m][1]}</span><span>${cards.length&&m==='bank_card'?'Другая карта':ONLINE[m][0]}</span></label>`).join('')}</div>`:''}
    ${online&&canSave?`<label class="pm-save" hidden><input type="checkbox" name="pm-save"> Запомнить карту — в следующий раз не вводить ее заново</label>`:''}
    ${item('deposit','Депозит',`Остаток: ${fmt(wallet.depositMinor)}`,{disabled:!wallet.depositMinor})}
    ${wallet.cashbackMinor?item('cashback','Кэшбэк',`Накоплено: ${fmt(wallet.cashbackMinor)}`):''}
    ${item('cash','Наличными','Оплата администратору в студии')}
  </div>${summary?'':'<div class="pm-summary" aria-live="polite"></div>'}`;
  const totalHost=summary||host.querySelector('.pm-summary');
  const box=name=>host.querySelector(`[name="pm"][value="${name}"]`);
  if(box('subscription'))box('subscription').checked=true;
  const subRadios=$$('[name="pm-sub"]',host);if(subRadios[0])subRadios[0].checked=true;
  function plan(){
    const sub=state.useSub?subscriptions.find(s=>s.id===state.sub)||null:null;
    const due=sub?sub.surchargeMinor:price;
    const cashbackMinor=state.cashback?Math.min(wallet.cashbackMinor,due):0;
    const depositMinor=state.deposit?Math.min(wallet.depositMinor,due-cashbackMinor):0;
    const rest=due-cashbackMinor-depositMinor;
    const restMethod=rest>0?state.rest:null;
    const ready=rest===0||Boolean(restMethod);
    const online=restMethod==='online',saved=online&&String(state.onlineMethod||'').startsWith('saved:')?state.onlineMethod.slice(6):null;
    const onlineMethod=online&&!saved?state.onlineMethod:null;
    return {subscription:sub,due,cashbackMinor,depositMinor,rest,restMethod,ready,onlineMethod,
      onlineExtra:saved?{savedMethodId:saved}:onlineMethod==='bank_card'&&state.save?{saveCard:true}:{}};
  }
  function render(){
    const p=plan(),set=(k,v)=>{const e=host.querySelector(`[data-amount="${k}"]`);if(e)e.textContent=v;};
    set('subscription',p.subscription?`−${hoursText(p.subscription.minutes)}`:'');
    set('cashback',p.cashbackMinor?`−${fmt(p.cashbackMinor)}`:'');set('deposit',p.depositMinor?`−${fmt(p.depositMinor)}`:'');
    set('online',p.restMethod==='online'?fmt(p.rest):'');set('cash',p.restMethod==='cash'?fmt(p.rest):'');
    const ways=host.querySelector('.pm-online');if(ways)ways.hidden=p.restMethod!=='online';
    const save=host.querySelector('.pm-save');if(save)save.hidden=!(p.restMethod==='online'&&state.onlineMethod==='bank_card');
    const lines=[p.subscription?['Абонемент',`спишется ${p.subscription.parts?.length>1?p.subscription.parts.map(x=>`${hoursText(x.minutes)} с «${x.name}»`).join(' и '):`${hoursText(p.subscription.minutes)}${p.subscription.remainingMinutes!=null?`, останется ${hoursText(Math.max(0,p.subscription.remainingMinutes-p.subscription.minutes))}`:''}`}${p.subscription.surchargeMinor?`, доплата ${fmt(p.subscription.surchargeMinor)}`:''}`]:null,
      p.cashbackMinor?['Кэшбэк',`−${fmt(p.cashbackMinor)}`]:null,p.depositMinor?['Депозит',`−${fmt(p.depositMinor)}`]:null,
      p.restMethod==='cash'?['Наличными в студии',fmt(p.rest)]:null].filter(Boolean);
    const now=p.restMethod==='online'?p.rest:0;
    if(look){const line=(a,b,cls='')=>`<div class="row${cls}"><span>${esc(a)}</span><strong>${esc(b)}</strong></div>`;
      totalHost.innerHTML=`${p.rest>0&&!p.restMethod?`<p class="due">Осталось оплатить ${fmt(p.rest)} — выберите ${online?'онлайн или наличными':'наличными'}.</p>`:''}${summary?line('Стоимость',fmt(price),' mf-line'):''}${lines.map(([a,b])=>line(a,b,' mf-line')).join('')}${line(now?'К оплате сейчас':p.restMethod==='cash'?'Сейчас не списывается':'К оплате',fmt(now))}`;
      onChange(p);return;}
    totalHost.innerHTML=`${summary?`<div class="pay-line"><span>Стоимость</span><span>${fmt(price)}</span></div>`:''}${lines.map(([a,b])=>`<div class="pay-line"><span>${esc(a)}</span><span>${esc(b)}</span></div>`).join('')}
      ${p.rest>0&&!p.restMethod?`<p class="pm-left">Осталось оплатить ${fmt(p.rest)} — выберите онлайн или наличными.</p>`:''}
      <div class="pay-line pay-sum"><span>${now?'К оплате сейчас':p.restMethod==='cash'?'Сейчас ничего не списывается':'К оплате'}</span><strong>${fmt(now)}</strong></div>`;
    onChange(p);
  }
  host.addEventListener('change',e=>{
    const t=e.target;
    if(t.name==='pm-sub'){state.sub=t.value;state.useSub=true;if(box('subscription'))box('subscription').checked=true;}
    else if(t.name==='pm-online')state.onlineMethod=t.value;
    else if(t.name==='pm-save')state.save=t.checked;
    else if(t.name==='pm'){
      if(t.value==='subscription')state.useSub=t.checked;
      else if(t.value==='cashback')state.cashback=t.checked;
      else if(t.value==='deposit')state.deposit=t.checked;
      else if(t.value==='online'||t.value==='cash'){const other=box(t.value==='online'?'cash':'online');if(t.checked&&other)other.checked=false;state.rest=t.checked?t.value:null;}
    }
    render();
  });
  render();
  return {plan};
}
// The pay button says what happens: «Оплатить N руб.» online, otherwise a confirmation.
export const payButtonText=(p,currency,fallback)=>p.restMethod==='online'&&p.rest>0?`Оплатить ${money(p.rest,currency)}`:fallback;
const mkCards=(cards,canSave)=>{const way=(v,ico,title,small,on)=>`<label class="mf-way"><input type="radio" name="pay-way" value="${esc(v)}"${on?' checked':''}><span class="pm-icon" aria-hidden="true">${ico}</span><span>${esc(title)}${small?`<small>${small}</small>`:''}</span></label>`;
  return `<div class="icebox mf-ways topup-ways" role="radiogroup" aria-label="Способ оплаты">${cards.map((c,i)=>way(`saved:${c.id}`,ONLINE.bank_card[1],c.title,'сохранена',!i)).join('')}${canSave?way('bank_card',ONLINE.bank_card[1],cards.length?'Другая карта':'Банковская карта','',!cards.length):''}${way('',ONLINE.sbp[1],'СБП и другие','',!cards.length&&!canSave)}</div>${canSave?'<label class="pm-save mf-save"><input type="checkbox" name="pay-save"><span>Запомнить карту, чтобы не вводить ее заново</span></label>':''}`;};
// 10.12.2026: one radio list for a payment outside the plan (deposit top-up).
export const savedCardsField=(cards,{canSave=true}={})=>mk()?mkCards(cards,canSave):`<div class="pm-online topup-ways" role="radiogroup" aria-label="Способ оплаты">${cards.map((c,i)=>`<label class="pm-way pm-saved"><input type="radio" name="pay-way" value="saved:${esc(c.id)}"${i?'':' checked'}><span class="pm-icon" aria-hidden="true">${ONLINE.bank_card[1]}</span><span>${esc(c.title)}<small>сохранена</small></span></label>`).join('')}${canSave?`<label class="pm-way"><input type="radio" name="pay-way" value="bank_card"${cards.length?'':' checked'}><span class="pm-icon" aria-hidden="true">${ONLINE.bank_card[1]}</span><span>${cards.length?'Другая карта':'Банковская карта'}</span></label>`:''}<label class="pm-way"><input type="radio" name="pay-way" value=""${cards.length||canSave?'':' checked'}><span class="pm-icon" aria-hidden="true">${ONLINE.sbp[1]}</span><span>СБП и другие</span></label></div>${canSave?'<label class="pm-save"><input type="checkbox" name="pay-save"> Запомнить карту — в следующий раз не вводить ее заново</label>':''}`;
export function savedCardsChoice(form){const v=form.querySelector('[name=pay-way]:checked')?.value||'';if(v.startsWith('saved:'))return {method:null,extra:{savedMethodId:v.slice(6)}};if(v==='bank_card')return {method:'bank_card',extra:form.elements['pay-save']?.checked?{saveCard:true}:{}};return {method:null,extra:{}};}
