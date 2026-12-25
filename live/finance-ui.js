import {api,scoped} from './api.js';
import {$,$$,esc,money,fullDate,time,toast,errorBox,clearError,busy,dateKey,addDays,methodText,modal,closeModal} from './ui.js';
import {rays} from './luchi-ui.js';

// ТЗ 20.11.2026 «Финансы»: «Закрытие смены — деньги», «Оказанные тренировки —
// выручка» and the lists behind «Деньги сегодня» / «Выручка сегодня».
// Administrators and the owner see the same pages and the same numbers.
export function createFinance(ctx){
  const currency=ctx.config.currencyCode,zone=ctx.config.studio.timezone,m=v=>money(v,currency);
  let generation=0;const guard=()=>{const g=++generation;return ()=>g===generation;};
  const today=()=>dateKey(new Date(),zone);
  const q=name=>{const v=ctx.routeQuery?.get(name);return /^\d{4}-\d{2}-\d{2}$/.test(v||'')?v:null;};
  // ТЗ 17.12.2026: «В цель декабря» — the month in the genitive.
  const monthGen=d=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(`${d.slice(0,7)}-15T12:00:00Z`)).replace(/^\d+\s*/,'');
  const dayLong=d=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${d}T12:00:00Z`));
  const who=o=>`${o.holder||'—'}${o.holderPhone4?` · ${o.holderPhone4}`:''}`;
  const whoLink=o=>o.trainerId?`<a class="text-link" href="#/trainers/${esc(o.trainerId)}">${esc(who(o))}</a>`:esc(who(o));
  const signed=v=>`<span class="${v<0?'debit':'credit'}">${v<0?'−':'+'}${m(Math.abs(v))}</span>`;
  const head=(container,title)=>{container.innerHTML=`<section class="page-heading"><div><h1>${esc(title)}</h1></div></section><div id="fx"><p role="status">Загружаем…</p></div>`;};
  const fail=(alive,e)=>{if(alive()&&$('#fx'))$('#fx').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;};
  // ТЗ 03.12.2026: an income or expense entered by mistake is annulled — no counter-operation, the reason is kept.
  const moveRow=(o,can)=>`<li><div class="entry-row"><span><strong>${time(o.at,zone)} · ${esc(o.kindLabel)}</strong></span>${signed(o.amountMinor)}</div><div class="small muted">${o.note?`${esc(o.note)} · `:''}${esc(o.recordedBy||o.holder||'')}${can?` · <button type="button" class="text-link as-link" data-annul="${esc(o.id)}">Аннулировать</button>`:''}</div></li>`;
  function annulDialog(id,done){
    modal('Аннулировать операцию',`<form id="an-form" class="compact-form"><p class="small muted">Операция исчезнет из расходов, поступлений и остатка наличных. Встречная операция не создается; запись с причиной останется в журнале действий.</p>
      <label>Причина<input name="reason" required minlength="3" maxlength="300" value="Ошибочное внесение расхода"></label><div id="an-error" class="error" hidden></div>
      <div class="dialog-footer"><button type="button" class="secondary" id="an-cancel">Отмена</button><button type="submit" class="primary">Аннулировать</button></div></form>`);
    $('#an-cancel').onclick=closeModal;
    $('#an-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);clearError($('#an-error'));
      try{await api(scoped(`/cash-movements/${id}/annul`),{method:'POST',body:{reason:f.elements.reason.value.trim()}});closeModal();toast('Операция аннулирована.');done();}
      catch(error){errorBox($('#an-error'),error);if(f.isConnected)busy(f,false);}};
  }
  const opRow=o=>`<li><div class="entry-row"><span><strong>${time(o.at,zone)} · ${esc(o.kindLabel)}</strong></span>${signed(o.amountMinor)}</div><div class="small muted">${o.trainerId||o.holder?`${whoLink(o)} · `:''}${esc(methodText[o.method]||o.method)}${o.correction?' · исправление оплаты':''}${o.bookingId?` · <button type="button" class="text-link as-link" data-booking="${esc(o.bookingId)}">бронь</button>`:''}</div></li>`;
  const bindBookings=root=>$$('[data-booking]',root).forEach(b=>b.onclick=()=>ctx.openDetail(b.dataset.booking));

  // «Деньги сегодня» → money of any day. ТЗ 21.11.2026: the total with the methods
  // first, then every payment, sale and refund by time; each opens its card.
  // The day is the day the money actually came in or went out.
  const subNo=n=>n?`№ ${String(n).padStart(6,'0')}`:'';
  function opCard(o){
    const row=(l,v)=>v?`<div><dt>${l}</dt><dd>${v}</dd></div>`:'';
    const dt=iso=>`${esc(fullDate(iso,zone))}, ${time(iso,zone)}`;
    const isRefund=o.amountMinor<0;
    modal(o.kindLabel,`<div class="op-card"><p class="op-sum ${isRefund?'debit':'credit'}">${isRefund?'−':'+'}${m(Math.abs(o.amountMinor))}</p>
      <dl class="detail-list">${row('Кто',o.trainerId||o.holder?esc(who(o)):'')}${row('Тип операции',esc(o.kindLabel)+(o.correction?' (исправление оплаты)':''))}
      ${row('Зал',o.roomName?esc(o.roomName):'')}${row('Аренда',o.bookingStartsAt?`${dt(o.bookingStartsAt)}–${time(o.bookingEndsAt,zone)}`:'')}
      ${row('Абонемент',o.subscriptionName?`${esc(o.subscriptionName)} ${subNo(o.subscriptionNumber)}`:'')}
      ${row(o.kind==='topup'||o.kind==='withdrawal'?'Дата и время операции':'Дата и время оплаты',dt(o.at))}
      ${row('Полная стоимость',o.fullMinor!=null?m(o.fullMinor):'')}${row(o.kind.startsWith('rental')||o.kind.startsWith('subscription')?'Оплачено всего':'',o.paidTotalMinor!=null&&o.fullMinor!=null?m(o.paidTotalMinor):'')}
      ${row('Остаток депозита',(o.kind==='topup'||o.kind==='withdrawal')&&o.paidTotalMinor!=null?m(o.paidTotalMinor):'')}
      ${row('Способ оплаты',esc(methodText[o.method]||o.method))}${row('Номер перевода',o.reference?esc(o.reference):'')}${row('Комментарий',o.note?esc(o.note):'')}${row('Провел',o.recordedBy?esc(o.recordedBy):'')}</dl>
      <div class="dialog-footer">${o.bookingId?'<button type="button" class="primary" id="op-booking">Открыть бронирование</button>':''}${o.subscriptionId?'<a class="button primary" id="op-sub" href="#/subscriptions">Открыть абонемент</a>':''}${o.trainerId?`<a class="button secondary" href="#/trainers/${esc(o.trainerId)}">Карточка тренера</a>`:''}</div></div>`);
    $('#op-booking')?.addEventListener('click',()=>{closeModal();ctx.openDetail(o.bookingId);});
    $('#op-sub')?.addEventListener('click',()=>{ctx.subscriptionFocus=o.subscriptionId;closeModal();});
    $$('.op-card a.button').forEach(a=>a.addEventListener('click',()=>closeModal()));
  }
  // ТЗ 22.11.2026: «Один день» / «Период» above the total; both pages look alike.
  const shortDay=d=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(`${d}T12:00:00Z`));
  const periodTitle=(from,to)=>from===to?shortDay(from):from.slice(0,7)===to.slice(0,7)?`${Number(from.slice(8))}–${shortDay(to)}`:`${shortDay(from)} – ${shortDay(to)}`;
  function periodPicker(container,route,onChange){
    const st={from:q('from')||q('date')||today(),to:q('to')||q('date')||q('from')||today()};if(st.to<st.from)st.to=st.from;st.mode=st.from===st.to&&!q('from')?'day':'range';
    container.insertAdjacentHTML('beforeend',`<div class="pp"><div class="pp-switch" role="tablist"><button type="button" role="tab" data-mode="day">Один день</button><button type="button" role="tab" data-mode="range">Период</button></div>
      <div class="pp-dates"><label class="pp-day"><span class="sr-only">Дата</span><input type="date" id="pp-day" max="${today()}"></label><div class="pp-range"><label><span>С</span><input type="date" id="pp-from" max="${today()}"></label><label><span>По</span><input type="date" id="pp-to" max="${today()}"></label></div></div></div>`);
    const sync=()=>{$$('.pp-switch [data-mode]',container).forEach(b=>b.setAttribute('aria-selected',String(b.dataset.mode===st.mode)));$('.pp',container).dataset.mode=st.mode;
      $('#pp-day').value=st.from;$('#pp-from').value=st.from;$('#pp-to').value=st.to;
      history.replaceState(null,'',st.mode==='day'?`#/${route}?date=${st.from}`:`#/${route}?from=${st.from}&to=${st.to}`);onChange(st);};
    $$('.pp-switch [data-mode]',container).forEach(b=>b.onclick=()=>{st.mode=b.dataset.mode;if(st.mode==='day')st.to=st.from;else if(st.from===st.to)st.from=addDays(st.to,-6);sync();});
    $('#pp-day').onchange=e=>{if(!e.target.value)return;st.from=st.to=e.target.value;sync();};
    $('#pp-from').onchange=e=>{if(!e.target.value)return;st.from=e.target.value;if(st.to<st.from)st.to=st.from;sync();};
    $('#pp-to').onchange=e=>{if(!e.target.value)return;st.to=e.target.value;if(st.to<st.from)st.from=st.to;sync();};
    sync();
  }
  const opWhen=(iso,multi)=>multi?`${esc(new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',timeZone:zone}).format(new Date(iso)))}, ${time(iso,zone)}`:time(iso,zone);
  const totalCard=(label,sum,hint,parts)=>`<section class="card fx-total mn-total"><span>${label}</span><strong>${sum}</strong><span class="small muted">${hint}</span>
    ${parts.length?`<div class="tp-methods">${parts.map(([k,v])=>`<span><span class="muted small">${esc(k)}</span><strong>${v}</strong></span>`).join('')}</div>`:''}</section>`;
  async function moneyPage(container){
    const alive=guard();let req=0;
    container.innerHTML=`<section class="page-heading"><div><h1 id="mn-title">Деньги</h1></div></section><div id="pp-host"></div><div id="fx"><p role="status">Загружаем…</p></div>`;
    periodPicker($('#pp-host'),'money',async({from,to})=>{const mine=++req,multi=from!==to;$('#mn-title').textContent=`Деньги · ${periodTitle(from,to)}`;
      try{const r=await api(scoped(multi?`/money-period?${new URLSearchParams({from,to})}`:`/money-day?date=${from}`));if(!alive()||mine!==req)return;const t=r.totals;
        const by={};for(const o of r.operations)by[o.method]=(by[o.method]||0)+o.amountMinor;
        $('#fx').innerHTML=`${totalCard(multi?'Итого за период':'Итого за день',m(t.netMinor),'поступления за вычетом возвратов',Object.entries(by).map(([k,v])=>[methodText[k]||k,m(v)]))}
          <ol class="usage-list list-card fin-list mn-list">${r.operations.map((o,i)=>`<li><button type="button" class="mn-op" data-op="${i}"><span class="entry-row"><strong>${opWhen(o.at,multi)} · ${esc(o.kindLabel)}</strong>${signed(o.amountMinor)}</span><span class="small muted">${o.trainerId||o.holder?`${esc(who(o))} · `:''}${esc(methodText[o.method]||o.method)}${o.roomName?` · ${esc(o.roomName)}`:''}${o.subscriptionName?` · ${esc(o.subscriptionName)}`:''}${o.correction?' · исправление оплаты':''}</span></button></li>`).join('')||`<li class="muted">Денежных операций за ${multi?'этот период':'этот день'} нет.</li>`}</ol>`;
        $$('[data-op]',$('#fx')).forEach(b=>b.onclick=()=>opCard(r.operations[Number(b.dataset.op)]));}
      catch(e){if(mine===req)fail(alive,e);}});
  }

  // «Закрытие смены — деньги».
  async function shiftPage(container){
    const alive=guard();let date=q('date')||today();
    head(container,'Закрытие смены');$('#fx').classList.add('fx-page');
    const draw=async()=>{
      try{const [r,h,pr]=await Promise.all([api(scoped(`/money-day?date=${date}`)),api(scoped(`/shift-closings?${new URLSearchParams({from:addDays(today(),-60),to:today()})}`)),api(scoped('/extra-products')).catch(()=>({products:[]}))]);if(!alive())return;
        const products=pr.products||[],sales=r.sales||[],METHOD={cash:'Наличные',card:'Карта',transfer:'Перевод',link:'По ссылке'};
        const t=r.totals,c=r.closing,line=(label,value,hint='')=>`<div class="fx-line"><span>${label}${hint?`<span class="small muted">${hint}</span>`:''}</span><strong>${value}</strong></div>`;
        $('#fx').innerHTML=`<label class="fx-date">Дата смены<input type="date" id="fx-date" value="${date}" max="${today()}"></label>
          <section class="card"><h2 class="card-label">Поступления и выплаты</h2>
            ${line('Наличные оплаты аренды',m(t.cashRentMinor))}${line('Онлайн-оплаты и эквайринг',m(t.onlineMinor),'карта, перевод, онлайн — по всем видам операций')}
            ${line('Пополнения депозитов',m(t.depositTopupsMinor))}${line('Продажи абонементов',m(t.subscriptionSalesMinor))}
            ${line('Доп. продажи',m(t.extraSalesMinor||0),'товары — отдельно от аренды')}${line('Возвраты денежных средств',m(t.refundsMinor))}${line('Прочие поступления и расходы',m(t.otherInMinor+t.otherOutMinor),`поступления ${m(t.otherInMinor)} · расходы ${m(Math.abs(t.otherOutMinor))}`)}${t.salaryMinor?line('Зарплата администратора',m(t.salaryMinor)):''}
            <div class="fx-line fx-sum"><span>Денежный итог дня</span><strong>${m(t.netMinor)}</strong></div></section>
          <section class="card"><h2 class="card-label">Касса</h2>
            ${line('Остаток на начало',r.openingCashMinor==null?'—':m(r.openingCashMinor),r.openingFrom?`по закрытой смене ${esc(dayLong(r.openingFrom))}`:'закрытых смен еще не было')}
            ${line('Наличные за день',m(t.cashNetMinor))}
            <div class="fx-line fx-sum"><span>Расчетный остаток наличных</span><strong>${m(c?c.expectedCashMinor+(c.withdrawnCashMinor||0):r.expectedCashMinor)}</strong></div>
            ${c?`${line('Забрали наличными',m(c.withdrawnCashMinor||0))}${line('Остаток наличных после изъятия',m(c.expectedCashMinor))}${line('Фактический остаток наличных',m(c.actualCashMinor))}<div class="fx-line"><span>Расхождение</span><strong class="${c.differenceMinor<0?'debit':c.differenceMinor>0?'credit':''}">${c.differenceMinor>0?'+':c.differenceMinor<0?'−':''}${m(Math.abs(c.differenceMinor))}</strong></div>${c.comment?`<p class="small"><strong>Комментарий:</strong> ${esc(c.comment)}</p>`:''}<p class="fx-closed">✓ Смена закрыта ${esc(fullDate(c.closedAt,zone))}, ${time(c.closedAt,zone)} · ${esc(c.closedBy)}</p>`
              :`<div class="compact-form"><label>Забрали наличными, руб.<input form="fx-close" name="withdrawn" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0"></label><p class="small muted" id="fx-left" aria-live="polite"></p><label>Фактический остаток наличных, руб.<input form="fx-close" name="actual" type="number" inputmode="decimal" min="0" step="0.01" required></label><p class="small" id="fx-diff" aria-live="polite"></p></div>`}</section>
          <section class="card xs-card"><h2 class="card-label">Доп. продажи</h2>
            ${sales.length?`<ol class="xs-list">${sales.map(s=>`<li class="xs-row"><span class="xs-name">${esc(s.name)}<span class="small muted"> × ${s.quantity} · ${m(s.unitPriceMinor)} · ${esc(METHOD[s.method]||s.method)} · ${esc(s.createdBy)}</span></span><strong>${m(s.totalMinor)}</strong>${c?'':`<button type="button" class="xs-del" data-del-sale="${esc(s.id)}" aria-label="Удалить продажу">×</button>`}</li>`).join('')}</ol>`:'<p class="small muted">Продаж за смену нет.</p>'}
            <div class="xs-total"><span>Итого доп. продаж</span><strong>${m(t.extraSalesMinor||0)}</strong></div>
            ${c?'':products.length?`<form id="xs-form" class="xs-form"><select name="productId" aria-label="Товар">${products.map(p=>`<option value="${esc(p.id)}" data-price="${p.priceMinor}"${p.available===0?' disabled':''}>${esc(p.name)}${p.available===undefined?'':p.available?` · ${p.available} шт.`:' · нет в наличии'}</option>`).join('')}</select><div class="xs-fields"><label><span>Цена, руб.</span><input name="price" type="number" inputmode="decimal" min="0" step="0.01" required></label><label><span>Кол-во</span><input name="qty" type="number" inputmode="numeric" min="1" max="999" step="1" value="1" required></label><label><span>Оплата</span><select name="method"><option value="cash">Наличные</option><option value="card">Карта</option><option value="transfer">Перевод</option><option value="link">По ссылке</option></select></label></div><div class="xs-actions"><span class="small" id="xs-sum"></span><button class="secondary" type="submit">+ Добавить продажу</button></div><div class="error" id="xs-error" hidden></div></form>`:'<p class="small muted">Товаров нет — владелец добавляет их в «Каталог подарков → Товары».</p>'}</section>
          ${r.kiosk?.items?.length?`<section class="card xs-card"><h2 class="card-label">Выдано за Лучи</h2><p class="small muted">Не деньги: в кассу и выручку не входит.</p><ol class="xs-list">${r.kiosk.items.map(k=>`<li class="xs-row"><span class="xs-name">${esc(k.name)}<span class="small muted"> × ${k.quantity}${k.buyer?` · ${esc(k.buyer)}`:''}${k.issuedBy?` · ${esc(k.issuedBy)}`:''}</span></span><strong>${esc(rays(k.totalRays))}</strong></li>`).join('')}</ol><div class="xs-total"><span>Итого</span><strong>${esc(rays(r.kiosk.totalRays))}</strong></div></section>`:''}
          <section class="card"><h2 class="card-label">Прочие поступления и расходы</h2>${r.movements.length?`<ol class="usage-list fin-list">${r.movements.map(o=>moveRow(o,r.canAnnul)).join('')}</ol>`:'<p class="small muted">Нет. Например: купили воду, внесли размен.</p>'}
            ${(r.annulled||[]).length?`<details class="fx-annulled"><summary>Аннулированы · ${r.annulled.length}</summary><ol class="usage-list fin-list">${r.annulled.map(a=>`<li class="is-annulled"><div class="entry-row"><span><strong>${time(a.at,zone)} · ${esc(a.kindLabel)}</strong></span><s>${signed(a.amountMinor)}</s></div><div class="small muted">${a.note?`${esc(a.note)} · `:''}внес ${esc(a.recordedBy)} · аннулировал ${esc(a.annulledBy)} ${esc(fullDate(a.annulledAt,zone))}, ${time(a.annulledAt,zone)}</div><div class="small">Причина: ${esc(a.reason)}</div></li>`).join('')}</ol></details>`:''}
            ${c?'':`<form id="fx-move" class="compact-form fx-move"><div class="seg-choice"><label class="check-row"><input type="radio" name="direction" value="out" checked><span>Расход</span></label><label class="check-row"><input type="radio" name="direction" value="in"><span>Поступление</span></label><label class="check-row"><input type="radio" name="direction" value="salary"><span>Зарплата администратора</span></label></div><p class="small muted fx-salary-hint" hidden>Сумма, которую вы забрали из кассы как зарплату. Ее видите только вы и владелец; другие администраторы видят лишь остаток наличных.</p><div class="two-fields"><label>Сумма, руб.<input name="amount" type="number" inputmode="decimal" min="0.01" step="0.01" required></label><label id="fx-note-label">За что<input name="note" maxlength="300" required></label></div><div class="error" id="fx-move-error" hidden></div><button class="secondary" type="submit">Добавить наличными</button></form>`}</section>
          <details class="card fx-ops"><summary>Все операции дня · ${r.operations.length}</summary><ol class="usage-list fin-list">${r.operations.map(opRow).join('')||'<li class="muted">Нет.</li>'}</ol></details>
          ${c?'':`<section class="card fx-finish"><form id="fx-close" class="compact-form"><label>Комментарий<span class="small muted field-hint fx-hint">Оставьте важную информацию для администратора следующей смены, чтобы ничего не осталось без внимания</span><textarea name="comment" rows="2" maxlength="1000"></textarea></label><div class="error" id="fx-close-error" hidden></div><button class="primary big" type="submit">Закрыть смену</button></form></section>`}
          <section class="card"><h2 class="card-label">История закрытых смен</h2>${h.closings.length?`<div class="list-card client-list flat">${h.closings.map(x=>`<button type="button" class="client-row as-button" data-day="${x.date}"><span class="client-row-text"><strong>${esc(dayLong(x.date))}</strong><span class="small muted">${esc(x.closedBy)} · ${time(x.closedAt,zone)} · касса ${m(x.actualCashMinor)}${x.withdrawnCashMinor?` · забрали ${m(x.withdrawnCashMinor)}`:''}${x.extraSalesMinor?` · доп. продажи ${m(x.extraSalesMinor)}`:''}${x.comment?' · есть комментарий':''}${x.differenceMinor?` · расхождение ${x.differenceMinor>0?'+':'−'}${m(Math.abs(x.differenceMinor))}`:''}</span></span><span class="sh-rev"><span class="small muted">${x.date===today()?'Выручка на сейчас':'Выручка дня'}</span><strong>${m(x.revenueMinor||0)}</strong><span class="sh-goal">✓ В цель ${esc(monthGen(x.date))}</span></span><span class="chev">›</span></button>`).join('')}</div>`:'<p class="small muted">Пока ни одна смена не закрыта.</p>'}</section>`;
        bindBookings($('#fx'));
        $('#fx-date').onchange=e=>{if(e.target.value){date=e.target.value;draw();}};
        $$('[data-day]').forEach(b=>b.onclick=()=>{date=b.dataset.day;draw();window.scrollTo({top:0,behavior:'smooth'});});
        const f=$('#fx-close');
        if(f){const diff=$('#fx-diff'),left=()=>r.expectedCashMinor-Math.round(Number(f.elements.withdrawn.value||0)*100);
          const calc=()=>{$('#fx-left').textContent=f.elements.withdrawn.value?`Остаток после изъятия: ${m(left())}`:'';const v=Math.round(Number(f.elements.actual.value||0)*100);if(f.elements.actual.value===''){diff.textContent='';return;}const d=v-left();diff.textContent=d===0?'Расхождения нет.':`Расхождение: ${d>0?'+':'−'}${m(Math.abs(d))}`;diff.className=`small ${d<0?'debit':d>0?'credit':''}`;};
          f.elements.actual.oninput=calc;f.elements.withdrawn.oninput=calc;
          f.onsubmit=async e=>{e.preventDefault();busy(f,true);clearError($('#fx-close-error'));
            try{await api(scoped('/shift-closings'),{method:'POST',body:{date,actualCashMinor:Math.round(Number(f.elements.actual.value)*100),...(f.elements.withdrawn.value?{withdrawnCashMinor:Math.round(Number(f.elements.withdrawn.value)*100)}:{}),...(f.elements.comment.value.trim()?{comment:f.elements.comment.value.trim()}:{})}});toast('Смена закрыта.');draw();}
            catch(error){errorBox($('#fx-close-error'),error);if(f.isConnected)busy(f,false);}};}
        // Доп. продажи: the price comes from the owner's list and may be changed here for this sale only.
        const xs=$('#xs-form');
        if(xs){const sum=()=>{const v=Math.round(Number(xs.elements.price.value||0)*100)*Math.max(1,Number(xs.elements.qty.value||1));$('#xs-sum').textContent=`Сумма: ${m(v)}`;};
          const setPrice=()=>{const o=xs.elements.productId.selectedOptions[0];xs.elements.price.value=(Number(o?.dataset.price||0)/100)||'';sum();};
          xs.elements.productId.onchange=setPrice;xs.elements.price.oninput=sum;xs.elements.qty.oninput=sum;setPrice();
          xs.onsubmit=async e=>{e.preventDefault();busy(xs,true);clearError($('#xs-error'));
            try{await api(scoped('/extra-sales'),{method:'POST',body:{date,productId:xs.elements.productId.value,unitPriceMinor:Math.round(Number(xs.elements.price.value)*100),quantity:Number(xs.elements.qty.value),method:xs.elements.method.value}});toast('Продажа добавлена.');draw();}
            catch(error){errorBox($('#xs-error'),error);if(xs.isConnected)busy(xs,false);}};}
        $$('[data-annul]').forEach(b=>b.onclick=()=>annulDialog(b.dataset.annul,draw));
        $$('[data-del-sale]').forEach(b=>b.onclick=()=>{modal('Удалить продажу?','<form id="xs-rm" class="compact-form"><p class="small muted">Сумма уйдет из смены, товар вернется в остаток.</p><label>Причина<input name="reason" required minlength="3" maxlength="500"></label><div id="xs-rm-error" class="error" hidden></div><div class="dialog-footer"><button class="primary" type="submit">Удалить</button></div></form>');const rf=$('#xs-rm');rf.onsubmit=async e=>{e.preventDefault();busy(rf,true);try{await api(scoped(`/extra-sales/${b.dataset.delSale}/remove`),{method:'POST',body:{reason:rf.elements.reason.value.trim()}});closeModal();toast('Продажа удалена.');draw();}catch(error){errorBox($('#xs-rm-error'),error);if(rf.isConnected)busy(rf,false);}};});
        const mv=$('#fx-move');
        if(mv)$$('[name="direction"]',mv).forEach(r=>r.onchange=()=>{const salary=mv.elements.direction.value==='salary';$('.fx-salary-hint',mv).hidden=!salary;$('#fx-note-label').hidden=salary;mv.elements.note.required=!salary;});
        if(mv)mv.onsubmit=async e=>{e.preventDefault();busy(mv,true);clearError($('#fx-move-error'));
          const kind=mv.elements.direction.value,salary=kind==='salary',note=mv.elements.note.value.trim();
          try{await api(scoped('/cash-movements'),{method:'POST',body:{date,direction:salary?'out':kind,amountMinor:Math.round(Number(mv.elements.amount.value)*100),...(note?{note}:{}),...(salary?{category:'salary'}:{})}});toast(salary?'Зарплата записана.':'Записано.');draw();}
          catch(error){errorBox($('#fx-move-error'),error);if(mv.isConnected)busy(mv,false);}};
      }catch(e){fail(alive,e);}
    };
    draw();
  }

  // «Выручка» (ТЗ 22.11.2026: styled as «Деньги»): one line per finished rental,
  // each opens its card. The calculation is the same as before.
  const ways=l=>[l.cashMinor&&'наличные',l.onlineMinor&&'онлайн',l.depositMinor&&'депозит',l.subscriptionMinor&&'абонемент',l.cashbackMinor&&'кэшбэк'].filter(Boolean).join(', ')||(l.dueMinor?'не оплачено':'—');
  const STATUS={paid:'Оплачено',partial:'Частично',unpaid:'Не оплачено'};
  function revenueCard(l){
    const row=(k,v)=>v?`<div><dt>${k}</dt><dd>${v}</dd></div>`:'',mm=v=>v?m(v):'';
    modal('Оказанная тренировка',`<div class="op-card"><p class="op-sum credit">${m(l.revenueMinor)}</p>
      <dl class="detail-list">${row('Кто',l.trainerId||l.holder?esc(who(l)):'')}${row('Зал',esc(l.roomName))}${row('Аренда',`${esc(fullDate(l.startsAt,zone))}, ${time(l.startsAt,zone)}–${time(l.endsAt,zone)}`)}
      ${row('Формат',`${l.durationMinutes} мин · ${l.clientCount} кл.${l.noShow?' · неявка':''}`)}${row('По прайсу',m(l.listPriceMinor))}${row('Скидка',mm(l.discountMinor))}${row('Кэшбэк',mm(l.cashbackMinor))}
      ${row('Наличные',mm(l.cashMinor))}${row('Онлайн',mm(l.onlineMinor))}${row('Депозит',mm(l.depositMinor))}${row('Абонемент',l.subscriptionMinor?`${m(l.subscriptionMinor)} · ${l.subscriptionMinutes} мин${l.subscriptionName?` · ${esc(l.subscriptionName)}`:''}`:'')}
      ${row('Выручка',`<strong>${m(l.revenueMinor)}</strong>`)}${row('Оплата',STATUS[l.paymentStatus]+(l.dueMinor?` · долг ${m(l.dueMinor)}`:''))}</dl>
      <div class="dialog-footer"><button type="button" class="primary" id="rv-booking">Открыть бронирование</button>${l.trainerId?`<a class="button secondary" href="#/trainers/${esc(l.trainerId)}">Карточка тренера</a>`:''}</div></div>`);
    $('#rv-booking').onclick=()=>{closeModal();ctx.openDetail(l.bookingId);};
    $$('.op-card a.button').forEach(a=>a.addEventListener('click',()=>closeModal()));
  }
  async function revenuePage(container){
    const alive=guard();let req=0;
    container.innerHTML=`<section class="page-heading"><div><h1 id="rv-title">Выручка</h1></div></section><div id="pp-host"></div><div id="fx"><p role="status">Загружаем…</p></div>`;
    periodPicker($('#pp-host'),'revenue',async({from,to})=>{const mine=++req,multi=from!==to;$('#rv-title').textContent=`Выручка · ${periodTitle(from,to)}`;
      try{const r=await api(scoped(`/revenue?${new URLSearchParams({from,to})}`));if(!alive()||mine!==req)return;const t=r.totals;
        const parts=[['Наличные',t.cashMinor],['Онлайн',t.onlineMinor],['Депозит',t.depositMinor],['Абонемент',t.subscriptionMinor]].filter(([,v])=>v).map(([k,v])=>[k,m(v)]);
        $('#fx').innerHTML=`${totalCard(multi?'Выручка за период':'Выручка за день',m(t.revenueMinor),`завершенных аренд: ${t.rentals}${t.dueMinor?` · не оплачено ${m(t.dueMinor)}`:''}${t.cashbackMinor?` · кэшбэк ${m(t.cashbackMinor)}`:''}`,parts)}
          <ol class="usage-list list-card fin-list mn-list">${r.lines.map((l,i)=>`<li><button type="button" class="mn-op" data-line="${i}"><span class="entry-row"><strong>${opWhen(l.startsAt,multi)} · ${esc(l.roomName)}</strong><span class="credit">${m(l.revenueMinor)}</span></span><span class="small muted">${l.trainerId||l.holder?`${esc(who(l))} · `:''}${esc(ways(l))}${l.paymentStatus!=='paid'?` · ${STATUS[l.paymentStatus].toLowerCase()}`:''}${l.noShow?' · неявка':''}</span></button></li>`).join('')||`<li class="muted">Завершенных аренд за ${multi?'этот период':'этот день'} нет.</li>`}</ol>
          <p class="small muted fx-note">Кэшбэк — скидка, в выручку не входит; абонемент считается по использованным минутам.</p>`;
        $$('[data-line]',$('#fx')).forEach(b=>b.onclick=()=>revenueCard(r.lines[Number(b.dataset.line)]));}
      catch(e){if(mine===req)fail(alive,e);}});
  }

  // The «Финансы» section of the profile.
  function section(container){
    container.innerHTML=`<section class="page-heading"><div><h1>Финансы</h1></div></section>
      <section class="card row-card"><a class="row-link" href="#/shift-close"><span>Закрытие смены — деньги<span class="small muted row-hint">сколько денег поступило за день и куда</span></span><span class="chev" aria-hidden="true">›</span></a>
      <a class="row-link" href="#/revenue"><span>Оказанные тренировки — выручка<span class="small muted row-hint">одна строка — одна завершенная аренда</span></span><span class="chev" aria-hidden="true">›</span></a>
      <a class="row-link" href="#/finance"><span>Платежи<span class="small muted row-hint">журнал всех оплат</span></span><span class="chev" aria-hidden="true">›</span></a></section>
      ${ctx.config.capabilities.financeReport?`<section class="card fr-card"><h2 class="card-label">Финансовый отчет</h2><p class="small muted">Полный отчет по арендам студии в Excel за выбранный период: каждая аренда, оплаты, возвраты, долги, абонементы и итоги. Доступен только владельцу.</p><button type="button" class="primary" id="fr-open">Сформировать отчет</button></section>`:''}`;
    $('#fr-open')?.addEventListener('click',reportDialog);
    if(ctx.config.capabilities.financeReport)goalCard(container);
    // ТЗ 01.12.2026: payments clients made by trainers' links.
    container.insertAdjacentHTML('beforeend','<section class="card" id="client-pays"><h2 class="card-label">Оплаты клиентов по ссылкам тренеров</h2><p role="status" class="small muted">Загружаем…</p></section>');
    (async()=>{try{const r=await api(scoped('/client-payment-links'));const box=$('#client-pays');if(!box)return;const paid=r.links.filter(l=>l.status==='paid'),open=r.links.filter(l=>l.status==='open');
      box.innerHTML=`<h2 class="card-label">Оплаты клиентов по ссылкам тренеров</h2>${paid.length?`<ol class="usage-list fin-list">${paid.map(l=>`<li><div class="entry-row"><strong><a class="text-link" href="#/trainers/${esc(l.trainerId)}">${esc(l.trainerName)}${l.trainerPhone4?` · ${esc(l.trainerPhone4)}`:''}</a></strong><span class="credit">+${m(l.amountMinor)}</span></div><div class="small muted">${esc(fullDate(l.paidAt,zone))}, ${time(l.paidAt,zone)}${l.clientName?` · клиент ${esc(l.clientName)}`:''}${l.comment?` · ${esc(l.comment)}`:''}</div></li>`).join('')}</ol>`:'<p class="small muted">Оплат по ссылкам пока не было.</p>'}${open.length?`<p class="small muted fx-note">Ожидают оплаты: ${open.length} на ${m(open.reduce((n,l)=>n+l.amountMinor,0))}</p>`:''}`;}catch(e){const box=$('#client-pays');if(box)box.innerHTML=`<div class="error">${esc(e.message)}</div>`;}})();
    if(ctx.config.capabilities.financeReport){container.insertAdjacentHTML('beforeend','<section class="card" id="salary-box"><h2 class="card-label">Выплаты зарплаты администраторам</h2><p role="status" class="small muted">Загружаем…</p></section>');
      (async()=>{try{const r=await api(scoped(`/salary-payouts?from=${addDays(today(),-365)}&to=${today()}`));const box=$('#salary-box');if(!box)return;
        box.innerHTML=`<h2 class="card-label">Выплаты зарплаты администраторам</h2>${r.payouts.length?`<ol class="usage-list fin-list">${r.payouts.map(p=>`<li><div class="entry-row"><strong>${esc(p.name)}</strong><span>${m(p.amountMinor)}</span></div><div class="small muted">${esc(dayLong(p.date))}${p.note&&p.note!=='Зарплата администратора'?` · ${esc(p.note)}`:''}</div></li>`).join('')}</ol><p class="small fx-note">Всего за год: <strong>${m(r.totalMinor)}</strong></p>`:'<p class="small muted">Выплат пока не было.</p>'}`;}catch(e){const box=$('#salary-box');if(box)box.innerHTML=`<div class="error">${esc(e.message)}</div>`;}})();}
  }
  // ТЗ 01.12.2026 (2): the owner sets the revenue goal for a month; administrators see it on the home page.
  function goalCard(container){
    const month=today().slice(0,7);
    const fr=$('.fr-card',container);const html=`<section class="card goal-card" id="goal-card"><h2 class="card-label">Цель выручки</h2>
      <p class="small muted">Выручка от аренды залов за месяц: проведенные аренды за вычетом возвратов, вместе с часами абонементов, без двойного учета. Цель видят все администраторы на главной.</p>
      <form id="goal-form" class="goal-form"><label><span>Месяц</span><input type="month" name="month" value="${month}" required></label><label><span>Цель, руб.</span><input type="number" name="amount" inputmode="numeric" min="0" step="1000" placeholder="Например, 600000"></label>
      <button type="submit" class="primary">Сохранить</button></form><p class="small muted" id="goal-now" role="status"></p><div id="goal-error" class="error" hidden></div></section>`;
    if(fr)fr.insertAdjacentHTML('beforebegin',html);else container.insertAdjacentHTML('beforeend',html);
    const f=$('#goal-form');
    const show=async()=>{try{const g=await api(scoped(`/revenue-goal?month=${f.elements.month.value}`));f.elements.amount.value=g.planMinor==null?'':g.planMinor/100;
      $('#goal-now').textContent=g.planMinor==null?`Цель не задана. Выручка за месяц: ${m(g.factMinor)}.`:`Выручка: ${m(g.factMinor)} из ${m(g.planMinor)} · ${String(g.percent).replace('.',',')}%${g.done?' — цель выполнена':''}`;}catch(e){errorBox($('#goal-error'),e);}};
    f.elements.month.onchange=show;show();
    f.onsubmit=async e=>{e.preventDefault();clearError($('#goal-error'));const v=f.elements.amount.value.trim();busy(f,true);
      try{await api(scoped('/plans'),{method:'PUT',body:{month:f.elements.month.value,revenueMinor:v===''?null:Math.round(Number(v)*100)}});toast(v===''?'Цель убрана.':'Цель сохранена.');await show();}
      catch(error){errorBox($('#goal-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  // ТЗ 24.11.2026: the owner's report — period → Excel; download it or send it by e-mail.
  function reportDialog(){
    const t=today(),from=`${t.slice(0,7)}-01`;
    modal('Финансовый отчет',`<form id="fr-form"><div class="pp-range"><label><span>Дата начала</span><input type="date" name="from" required value="${from}" max="${t}"></label><label><span>Дата окончания</span><input type="date" name="to" required value="${t}"></label></div><div id="fr-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="fr-cancel">Отмена</button><button type="submit" class="primary">Сформировать</button></div></form><div id="fr-ready" hidden></div>`);
    $('#fr-cancel').onclick=closeModal;
    $('#fr-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,p={from:f.elements.from.value,to:f.elements.to.value};clearError($('#fr-error'));
      if(p.to<p.from){errorBox($('#fr-error'),new Error('Дата окончания раньше даты начала.'));return;}
      busy(f,true);
      try{const res=await fetch(`/api/v1${scoped(`/finance-report?${new URLSearchParams(p)}`)}`,{credentials:'same-origin'});
        if(!res.ok){let m='Не удалось сформировать отчет.';try{m=(await res.json()).message||m;}catch{}throw new Error(m);}
        const blob=await res.blob(),name=`SOL-otchet-${p.from}_${p.to}.xlsx`,url=URL.createObjectURL(blob);
        f.hidden=true;const r=$('#fr-ready');r.hidden=false;
        r.innerHTML=`<p class="fr-done">✓ Отчет за ${esc(dayLong(p.from))} — ${esc(dayLong(p.to))} сформирован.</p><a class="button secondary fr-download" href="${url}" download="${esc(name)}">Скачать Excel</a>
          <form id="fr-send" class="compact-form"><label>Электронная почта<input type="email" name="email" required maxlength="200" autocomplete="email" value="${esc(ctx.session.user.email||'')}"></label><div id="fr-send-error" class="error" hidden></div><button type="submit" class="primary">Отправить отчет</button></form><p class="small" id="fr-sent" role="status"></p>`;
        $('#fr-send').onsubmit=async ev=>{ev.preventDefault();const sf=ev.currentTarget;busy(sf,true);clearError($('#fr-send-error'));$('#fr-sent').textContent='';
          try{const x=await api(scoped('/finance-report/send'),{method:'POST',body:{...p,email:sf.elements.email.value.trim()}});$('#fr-sent').textContent=`✓ Отчет отправлен на ${x.email}.`;toast('Отчет отправлен.');}
          catch(error){errorBox($('#fr-send-error'),error);}finally{if(sf.isConnected)busy(sf,false);}};}
      catch(error){errorBox($('#fr-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  return {moneyPage,shiftPage,revenuePage,section};
}
