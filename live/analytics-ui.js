import {api,scoped} from './api.js';
import {$,$$,esc,money,fullDate,time,toast,errorBox,clearError,busy,dateKey,addDays,modal,closeModal,methodText} from './ui.js';

// ТЗ 27.11.2026 «Аналитика» — the owner's financial and management statistics.
// Every number comes from the server, computed from the app's own operations;
// a value the app cannot know is shown as «—», never as 0.
const TABS=[['overview','Обзор'],['finance','Финансы'],['rooms','Залы'],['trainers','Тренеры'],['residency','Резидентство'],['subs','Абонементы'],['waitlist','Лист ожидания'],['extras','Допродажи'],['expenses','Расходы']];
const MONTHS=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
const WEEK=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];

export function createAnalytics(ctx){
  const currency=ctx.config.currencyCode,zone=ctx.config.studio.timezone;
  const m=v=>v==null?'—':money(v,currency),h=min=>min==null?'—':`${String(Math.round(min/6)/10).replace('.',',')} ч`,pct=v=>v==null?'—':`${String(v).replace('.',',')}%`;
  const today=()=>dateKey(new Date(),zone);
  const dayShort=d=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(`${d}T12:00:00Z`));
  const range=(a,b)=>a===b?dayShort(a):a.slice(0,7)===b.slice(0,7)?`${Number(a.slice(8))}–${dayShort(b)}`:`${dayShort(a)} – ${dayShort(b)}`;
  let state={from:`${today().slice(0,8)}01`,to:today(),compare:true,tab:'overview',data:null,heatMode:'load',heatRoom:'ALL',sort:{key:'minutes',dir:-1}};
  try{const saved=JSON.parse(localStorage.getItem('sol-analytics')||'{}');if(saved.tab)state.tab=saved.tab;if(typeof saved.compare==='boolean')state.compare=saved.compare;}catch{}
  const remember=()=>{try{localStorage.setItem('sol-analytics',JSON.stringify({tab:state.tab,compare:state.compare}));}catch{}};
  let generation=0,host=null;

  // Change against the previous period: «+12 400 руб. · +8,9%».
  const delta=(cur,prev,fmt=m)=>{if(!state.compare||cur==null||prev==null)return '';const d=cur-prev,p=prev?Math.round(1000*d/Math.abs(prev))/10:null;
    return `<span class="an-delta ${d>0?'up':d<0?'down':''}">${d>0?'+':d<0?'−':''}${fmt(Math.abs(d))}${p!=null?` · ${d>0?'+':d<0?'−':''}${String(Math.abs(p)).replace('.',',')}%`:''}</span>`;};
  const card=(label,value,sub='',drill='')=>`<${drill?`button type="button" data-drill="${drill}"`:'div'} class="an-card${drill?' is-link':''}"><span class="an-label">${label}</span><strong class="an-value">${value}</strong>${sub?`<span class="an-sub">${sub}</span>`:''}</${drill?'button':'div'}>`;
  const row=(label,value,extra='',drill='')=>`<${drill?`button type="button" data-drill="${drill}"`:'div'} class="an-row${drill?' is-link':''}"><span>${label}</span><span class="an-row-v">${value}${extra}</span></${drill?'button':'div'}>`;
  const table=(head,rows,cls='')=>`<div class="table-scroll"><table class="an-table ${cls}"><thead><tr>${head.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')||`<tr><td colspan="${head.length}" class="muted">Нет данных за период.</td></tr>`}</tbody></table></div>`;
  const tone=p=>p==null?'':p>=80?'t-red':p>=40?'t-orange':'t-green';

  async function mount(container){
    host=container;const g=++generation;
    container.innerHTML=`<section class="page-heading an-head"><div><p class="eyebrow">ВЛАДЕЛЕЦ</p><h1>Аналитика</h1><p class="muted small">Деньги — по дате поступления, выручка и часы — по дате занятия. Время — московское.</p></div></section>
      <div class="an-controls"><div class="an-period"><button type="button" class="secondary small" id="an-today">Сегодня</button><label><span>С</span><input type="date" id="an-from" value="${state.from}"></label><label><span>По</span><input type="date" id="an-to" value="${state.to}"></label></div>
        <div class="an-tools"><label class="check-row an-cmp"><input type="checkbox" id="an-compare"${state.compare?' checked':''}><span>Сравнить с прошлым периодом</span></label><button type="button" class="secondary small" id="an-month">Итоги месяца</button><a class="button secondary small" id="an-export" href="#">Экспорт ↓</a></div></div>
      <div class="seg seg-scroll an-tabs" role="tablist">${TABS.map(([k,l])=>`<a role="tab" href="#" data-tab="${k}" aria-selected="${k===state.tab}">${l}</a>`).join('')}</div>
      <div id="an-body"><p role="status" class="muted">Считаем…</p></div>`;
    const sync=()=>{$('#an-from').value=state.from;$('#an-to').value=state.to;$('#an-export').href=`/api/v1${scoped(`/owner-analytics/export?from=${state.from}&to=${state.to}`)}`;};
    $('#an-today').onclick=()=>{state.from=state.to=today();sync();load();};
    $('#an-from').onchange=e=>{if(!e.target.value)return;state.from=e.target.value;if(state.to<state.from)state.to=state.from;sync();load();};
    $('#an-to').onchange=e=>{if(!e.target.value)return;state.to=e.target.value;if(state.to<state.from)state.from=state.to;sync();load();};
    $('#an-compare').onchange=e=>{state.compare=e.target.checked;remember();draw();};
    $('#an-month').onclick=monthModal;
    $$('[data-tab]',container).forEach(a=>a.onclick=e=>{e.preventDefault();state.tab=a.dataset.tab;remember();$$('[data-tab]',container).forEach(x=>x.setAttribute('aria-selected',String(x===a)));draw();});
    sync();
    async function load(){const mine=++generation;$('#an-body').innerHTML='<p role="status" class="muted">Считаем…</p>';
      try{const d=await api(scoped(`/owner-analytics?${new URLSearchParams({from:state.from,to:state.to,compare:'1'})}`));if(mine!==generation||!host?.isConnected)return;state.data=d;draw();}
      catch(e){if(mine===generation&&host?.isConnected)$('#an-body').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}}
    generation=g;load();
  }

  function draw(){
    const d=state.data,body=$('#an-body');if(!d||!body)return;
    if(state.tab==='residency'){ctx.residencyUI.analytics(body,state);return;}
    const head=`<p class="an-range">${esc(range(d.period.from,d.period.to))}${state.compare?` <span class="muted">· сравнение с ${esc(range(d.previous.from,d.previous.to))}</span>`:''}</p>`;
    body.innerHTML=head+({overview,finance,rooms,trainers,subs,waitlist,extras,expenses})[state.tab](d);
    $$('[data-drill]',body).forEach(b=>b.onclick=()=>drill(b.dataset.drill));
    bind(state.tab,body,d);
  }

  // ---- Обзор ----
  function overview(d){
    const o=d.overview,p=d.previousOverview,planX=d.plans.extra;
    const max=Math.max(1,...d.series.map(s=>s.moneyMinor));
    const bars=d.series.map(s=>{const [y,mo]=s.month.split('-');return `<div class="an-bar${s.partial?' is-partial':''}" title="${esc(m(s.moneyMinor))}"><span class="an-bar-v">${Math.round(s.moneyMinor/100).toLocaleString('ru-RU')}</span><i style="height:${Math.max(2,Math.round(100*s.moneyMinor/max))}%"></i><small>${MONTHS[Number(mo)-1]}${s.partial?'*':''}</small></div>`;}).join('');
    const w=d.waitlist;
    return `<div class="an-grid">
      ${card('Денежные поступления',m(o.moneyMinor),delta(o.moneyMinor,p.moneyMinor),'money')}
      ${card('Заработанная выручка',m(o.earnedMinor),delta(o.earnedMinor,p.earnedMinor),'earned')}
      ${card('Занято часов',`${String(o.hours).replace('.',',')} ч`,delta(o.hours,p.hours,v=>`${String(Math.round(v*10)/10).replace('.',',')} ч`))}
      ${card('Загрузка студии',pct(d.rooms.total.percent),`${h(d.rooms.total.bookedMinutes)} из ${h(d.rooms.total.openMinutes)}`)}
      ${card('Активные тренеры',String(d.trainers.active),`новых: ${d.trainers.new} · вернулись: ${d.trainers.returned}`)}
      ${card('Допродажи',m(o.extraMinor),planX.plan!=null?`${pct(planX.percent)} плана месяца`:delta(o.extraMinor,p.extraMinor))}</div>
      <div class="an-cols"><section class="card"><h2 class="card-label">Динамика денежных поступлений</h2><div class="an-bars">${bars}</div>${d.series.some(s=>s.partial)?'<p class="small muted">* Текущий месяц — неполный.</p>':''}</section>
      <section class="card"><h2 class="card-label">Загрузка залов</h2>${d.rooms.list.map(r=>`<div class="an-meter-row"><span>${esc(r.roomName)}</span><div class="meter ${tone(r.percent)}"><span style="width:${Math.min(100,r.percent||0)}%"></span></div><strong>${pct(r.percent)}</strong></div>`).join('')}</section></div>
      <div class="an-cols"><section class="card"><h2 class="card-label">Лист ожидания</h2>${row('Запрошено',h(w.requestedMinutes))}${row('Предоставлено',h(w.providedMinutes))}${row('Не предоставлено',h(w.unmetMinutes))}${row('Потенциально недополучено',`≈ ${m(w.lostRevenueMinor)}`)}<p class="small muted">Оценка недополученной выручки — по средней цене часа зала за период.</p></section>
      ${plansCard(d)}</div>`;
  }
  const planLine=(label,p)=>`<div class="an-plan"><div class="an-plan-head"><span>${label}</span><strong>${p.plan==null?'план не задан':`${m(p.fact)} / ${m(p.plan)}`}</strong></div>${p.plan==null?'':`<div class="meter t-green"><span style="width:${Math.min(100,p.percent||0)}%"></span></div><div class="an-plan-foot small"><span>${pct(p.percent)} · осталось ${m(p.remainingMinor)}</span><span class="muted">нужно в день: ${m(p.perDayNeededMinor)}</span></div><p class="small an-forecast">Прогноз при текущем темпе: ${m(p.forecastMinor)}</p>`}</div>`;
  const plansCard=d=>{const [y,mo]=d.plans.month.split('-');return `<section class="card"><h2 class="card-label">Планы · ${['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'][Number(mo)-1]} ${y}</h2>${planLine('Денежные поступления',d.plans.money)}${planLine('Допродажи',d.plans.extra)}<button type="button" class="text-button" id="an-plans">Изменить планы</button></section>`;};

  // ---- Финансы ----
  function finance(d){
    const mo=d.money,e=d.earned,b=d.balances,a=d.averages,pm=mo.previous,pe=e.previous;
    return `<div class="an-cols"><section class="card"><h2 class="card-label">Денежные поступления</h2>
        ${row('Разовая аренда',m(mo.rentalMinor),delta(mo.rentalMinor,pm.rentalMinor),'money:rental')}${row('Продажа абонементов',m(mo.subscriptionsMinor),delta(mo.subscriptionsMinor,pm.subscriptionsMinor),'money:subscription')}
        ${row('Пополнение депозитов',m(mo.topupsMinor),delta(mo.topupsMinor,pm.topupsMinor),'money:topup')}${row('Допродажи',m(mo.extraMinor),delta(mo.extraMinor,pm.extraMinor),'money:extra_sale')}
        ${row('Прочие поступления',m(mo.otherInMinor),'','money:other_in')}${row('Возвраты денежных средств',m(mo.refundsMinor),'','money:refunds')}
        <div class="an-row an-total"><span>Всего поступлений</span><span>${m(mo.grossMinor)}</span></div><div class="an-row an-total"><span>За вычетом возвратов</span><span>${m(mo.netMinor)}${delta(mo.netMinor,pm.netMinor)}</span></div>
        <p class="small muted">Оплата депозитом, кэшбэком и абонементом сюда не входит: эти деньги уже учтены, когда их внесли.</p></section>
      <section class="card"><h2 class="card-label">Заработанная выручка</h2>
        ${row('Проведенные аренды',m(e.rentalsMinor),delta(e.rentalsMinor,pe.rentalsMinor),'earned')}${row('Допродажи',m(e.extraMinor))}${row('Удержания при отменах',m(e.retainedMinor))}
        <div class="an-row an-total"><span>Итого</span><span>${m(e.totalMinor)}${delta(e.totalMinor,pe.totalMinor)}</span></div>
        <p class="small muted">Включая оплату абонементом (по стоимости использованного времени), депозитом и смешанную. Будущие оплаченные брони и неиспользованные абонементы — не выручка.</p></section></div>
      <div class="an-cols"><section class="card"><h2 class="card-label">Финансовые остатки на ${esc(dayShort(b.asOf))}</h2>
        ${row('Депозиты тренеров',m(b.depositsMinor))}${row('Неиспользованные часы абонементов',m(b.unusedSubscriptionsMinor),' <span class="muted small">на сегодня</span>')}${row('Оплаченные будущие бронирования',m(b.futurePaidMinor))}${row('Остаток кэшбэка',m(b.cashbackMinor))}${row('Задолженность тренеров',m(b.debtsMinor),' <span class="muted small">на сегодня</span>')}</section>
      <section class="card"><h2 class="card-label">Средние показатели</h2>${row('Поступления в день',m(a.moneyPerDayMinor))}${row('Выручка в день',m(a.earnedPerDayMinor))}${row('Стоимость часа аренды',m(a.earnedPerHourMinor))}<p class="small muted">Дней в расчете: ${a.daysCounted}.</p>
        <h2 class="card-label an-gap">Скидки и специальные условия</h2>${row('Всего скидок',m(d.discounts.totalMinor))}${row('По акциям и промокодам',m(d.discounts.promoMinor))}${row('Индивидуальные',m(d.discounts.manualMinor))}${row('Использованный кэшбэк',m(d.discounts.cashbackUsedMinor))}${row('Бесплатные и бартерные часы',h(d.discounts.freeMinutes))}${row('Технические замены',String(d.discounts.technicalSubstitutions))}
        ${d.discounts.byTrainer.length?`<details class="an-details"><summary>По тренерам · ${d.discounts.byTrainer.length}</summary>${table(['Тренер','Акции','Индивид.','Броней'],d.discounts.byTrainer.map(t=>`<tr><td>${t.trainerId?`<a href="#/trainers/${esc(t.trainerId)}">${esc(t.name)}${t.phone4?` · ${esc(t.phone4)}`:''}</a>`:esc(t.name)}</td><td>${m(t.promoMinor)}</td><td>${m(t.manualMinor)}</td><td>${t.bookings}</td></tr>`))}</details>`:''}</section></div>
      <section class="card"><h2 class="card-label">Отмены</h2><div class="an-grid an-grid-sm">${card('Отменено броней',String(d.cancellations.count),h(d.cancellations.minutes))}${card('Тренерами / сотрудниками',`${d.cancellations.byTrainer} / ${d.cancellations.byStaff}`)}${card('Удержания',m(d.cancellations.retainedMinor))}${card('Возвраты',m(d.cancellations.refundedMinor))}${card('Повторно забронировано',h(d.cancellations.rebookedMinutes))}</div></section>`;
  }

  // ---- Залы + тепловые карты ----
  function rooms(d){
    return `<section class="card">${table(['Зал','Брони','Занято','Доступно','Загрузка','Выручка','Цена часа','Абонемент','Разовая'],d.rooms.list.map(r=>`<tr><td><strong>${esc(r.roomName)}</strong></td><td>${r.bookings}</td><td>${h(r.bookedMinutes)}</td><td>${h(r.openMinutes)}</td><td><span class="an-pill ${tone(r.percent)}">${pct(r.percent)}</span></td><td>${m(r.revenueMinor)}</td><td>${m(r.perHourMinor)}</td><td>${h(r.subscriptionMinutes)}</td><td>${h(r.oneTimeMinutes)}</td></tr>`))}
      <p class="small muted">Загрузка = проведенные часы / доступное время зала с учетом графика, праздничных дней и закрытий. При технической замене часы — по фактическому залу.</p></section>${heatCard(d)}`;
  }
  function heatCard(d,force){
    const mode=force||state.heatMode,codes=Object.keys(d.rooms.heat.rooms),slots=d.rooms.heat.slots,load=mode==='load',room=state.heatRoom;
    let cells;
    if(load){const pick=code=>d.rooms.heat.rooms[code];const list=room==='ALL'?codes:[room];
      cells=WEEK.map((_,wd)=>slots.map((_,i)=>{let o=0,b=0;for(const c of list){const x=pick(c)?.[wd]?.[i];if(x){o+=x.open;b+=x.booked;}}return o?{p:Math.round(100*b/o)}:null;}));}
    else{const src=d.waitlist.heat[room]||d.waitlist.heat.ALL,first=d.rooms.heat.firstSlot;cells=WEEK.map((_,wd)=>slots.map((_,i)=>({n:src[wd][first+i]})));}
    const cls=c=>c==null?'t-off':load?tone(c.p):c.n>=4?'t-red':c.n>=1?'t-orange':'t-green';
    return `<section class="card"><div class="an-heat-head"><h2 class="card-label">${force==='wait'?'Неудовлетворенный спрос':'Тепловая карта'}</h2>${force?'':`<div class="seg an-seg">${[['load','Загрузка'],['wait','Лист ожидания']].map(([k,l])=>`<a href="#" data-heat="${k}" aria-selected="${k===mode}">${l}</a>`).join('')}</div>`}
      <select id="an-heat-room" aria-label="Зал"><option value="ALL">Все залы</option>${codes.map(c=>`<option value="${esc(c)}"${c===room?' selected':''}>${esc(d.rooms.roomNames[c]||c)}</option>`).join('')}</select></div>
      ${slots.length?`<div class="table-scroll"><table class="an-heat"><thead><tr><th></th>${WEEK.map(w=>`<th>${w}</th>`).join('')}</tr></thead><tbody>${slots.map((s,i)=>`<tr><th>${s}</th>${WEEK.map((_,wd)=>{const c=cells[wd][i];return `<td class="${cls(c)}">${c==null?'':load?`${c.p}%`:c.n||''}</td>`;}).join('')}</tr>`).join('')}</tbody></table></div>`:'<p class="muted small">Студия в этот период не работала.</p>'}
      <p class="small muted">${load?'Зеленый — до 39%, оранжевый — 40–79%, красный — от 80% (высокий спрос, мест не хватает). Серый — зал закрыт.':'Число нереализованных заявок на это время: оранжевый — 1–3, красный — 4 и больше.'}</p></section>`;
  }

  // ---- Тренеры ----
  function trainers(d){
    const t=d.trainers,k=state.sort.key,dir=state.sort.dir;
    const list=t.rating.slice().sort((a,b)=>(typeof a[k]==='string'?a[k].localeCompare(b[k]):(a[k]-b[k]))*dir);
    const th=(key,label)=>`<button type="button" class="an-sort${key===k?' is-on':''}" data-sort="${key}">${label}${key===k?(dir<0?' ↓':' ↑'):''}</button>`;
    return `<div class="an-grid">${card('Зарегистрировано',String(t.registered))}${card('Активные',String(t.active),'хотя бы одна проведенная аренда')}${card('Новые',String(t.new),'первая аренда в студии')}${card('Вернулись',String(t.returned),'после перерыва')}${card('Не бронировали',String(t.lost),'были в прошлом периоде')}${card('Возвращаемость',pct(t.retentionPercent),`из ${t.previous.active} тренеров прошлого периода`)}</div>
      <section class="card"><h2 class="card-label">Рейтинг тренеров</h2>${table([th('name','Тренер'),th('minutes','Часы'),th('bookings','Брони'),th('moneyMinor','Поступления'),th('revenueMinor','Выручка'),th('deltaHours','Δ часов')],
        list.map(x=>`<tr class="an-link" data-href="#/trainers/${esc(x.trainerId)}"><td><a href="#/trainers/${esc(x.trainerId)}">${esc(x.name)}${x.phone4?` · ${esc(x.phone4)}`:''}</a>${x.isNew?' <span class="new-badge">NEW</span>':''}</td><td>${String(x.hours).replace('.',',')}</td><td>${x.bookings}</td><td>${m(x.moneyMinor)}</td><td>${m(x.revenueMinor)}</td><td class="${x.deltaHours>0?'up':x.deltaHours<0?'down':''}">${x.deltaHours>0?'+':''}${String(x.deltaHours).replace('.',',')}</td></tr>`),'an-rating')}</section>`;
  }

  // ---- Абонементы ----
  function subs(d){
    const s=d.subscriptions,t=s.total;
    return `<div class="an-grid">${card('Продано',String(t.sold),m(t.soldMinor))}${card('Действуют',String(t.active))}${card('Куплено часов',h(t.boughtMinutes))}${card('Использовано',h(t.usedMinutes),m(t.usedValueMinor))}${card('Осталось',h(t.remainingMinutes),m(t.unusedValueMinor))}${card('Сгорело',h(t.burnedMinutes),m(t.burnedValueMinor))}</div>
      <section class="card">${table(['Вид','Продано','Сумма','Действуют','Куплено','Использовано','Осталось','Сгорело','Остаток, руб.','Сгорело, руб.'],s.byType.map(x=>`<tr><td><strong>${esc(x.name)}</strong></td><td>${x.sold}</td><td>${m(x.soldMinor)}</td><td>${x.active}</td><td>${h(x.boughtMinutes)}</td><td>${h(x.usedMinutes)}</td><td>${h(x.remainingMinutes)}</td><td>${h(x.burnedMinutes)}</td><td>${m(x.unusedValueMinor)}</td><td>${m(x.burnedValueMinor)}</td></tr>`))}
      <p class="small muted">Стоимость времени — по цене конкретного абонемента: 12 ч за 10 700 руб. — час 891,67 руб.. Сгоревшие часы показаны отдельно от выручки за аренды. Остатки и «действуют» — на сегодня.</p></section>`;
  }

  // ---- Лист ожидания ----
  function waitlist(d){
    const w=d.waitlist,grp=(title,list)=>`<section class="card"><h2 class="card-label">${title}</h2>${table(['','Заявок','Реализовано','Не реализовано','Часов не дали'],list.map(x=>`<tr><td>${esc(x.label)}</td><td>${x.requested}</td><td>${x.realized}</td><td>${x.unmet}</td><td>${h(x.unmetMinutes)}</td></tr>`))}</section>`;
    return `<div class="an-grid">${card('Тренеров в листе',String(w.trainers))}${card('Заявок',String(w.requests),`потребностей: ${w.needs}`)}${card('Запрошено часов',h(w.requestedMinutes))}${card('Реализовано',String(w.realized),`${h(w.providedMinutes)} · ${pct(w.realizedPercent)}`)}${card('Не реализовано',String(w.unmet),h(w.unmetMinutes))}${card('Недополучено',`≈ ${m(w.lostRevenueMinor)}`,'ориентировочно')}</div>
      <div class="an-cols"><section class="card"><h2 class="card-label">Статусы заявок</h2>${w.statuses.map(s=>row(esc(s.label),String(s.count))).join('')}<p class="small muted">Ожидают в будущем: ${w.future}. Отказы тренера (${w.refused}) не считаются неудовлетворенным спросом. Несколько залов на одно занятие — одна потребность.</p></section>${grp('По залам',w.byRoom)}</div>
      <div class="an-cols">${grp('По дням недели',w.byWeekday)}${grp('По времени суток',w.byDaypart)}</div><div class="an-cols">${grp('По продолжительности',w.byDuration)}${grp('По тренерам',w.byTrainer.slice(0,30))}</div>
      ${heatCard(d,'wait')}`;
  }

  // ---- Допродажи ----
  function extras(d){
    const x=d.extras;
    return `<div class="an-grid">${card('Сумма допродаж',m(x.revenueMinor))}${card('Продано товаров',`${x.quantity} шт`)}${card('Себестоимость',m(x.costMinor),x.costComplete?'':'у части продаж себестоимость не указана')}${card('Валовая прибыль',m(x.grossProfitMinor))}</div>
      <div class="an-cols"><section class="card"><h2 class="card-label">По товарам</h2>${table(['Товар','Шт','Выручка','Себестоимость','Прибыль'],x.byProduct.map(p=>`<tr><td>${esc(p.name)}</td><td>${p.quantity}</td><td>${m(p.revenueMinor)}</td><td>${m(p.costMinor)}</td><td>${m(p.profitMinor)}</td></tr>`))}</section>
      <section class="card"><h2 class="card-label">По администраторам</h2>${table(['Администратор','Шт','Сумма'],x.byAdmin.map(a=>`<tr><td>${esc(a.name)}</td><td>${a.quantity}</td><td>${m(a.revenueMinor)}</td></tr>`))}<p class="small muted">Себестоимость товаров задается в «Настройки студии → Доп. продажи»; у каждой продажи сохраняется цена и себестоимость на момент продажи.</p></section></div>`;
  }

  // ---- Расходы и финансовый результат ----
  const CATS=[['rent','Аренда помещения'],['salary','Заработная плата'],['taxes','Налоги и взносы'],['utilities','Коммунальные платежи'],['supplies','Расходные материалы'],['goods','Закупка товаров'],['equipment','Оборудование и инвентарь'],['marketing','Реклама и маркетинг'],['software','Обслуживание приложения'],['bank','Банковские комиссии'],['telecom','Интернет и телефония'],['other','Прочие расходы']];
  function expenses(d){
    const e=d.expenses,r=e.result,f=d.period.from,t=d.period.to;
    return `${e.warning?`<p class="notice">${esc(e.warning)}</p>`:''}<div class="an-grid">${card('Денежные поступления',m(r.moneyInMinor))}${card('Денежные выплаты',m(r.moneyOutMinor),'расходы по дате оплаты, прочие расходы и зарплата из кассы')}${card('Чистый денежный поток',m(r.netCashFlowMinor),'не равен прибыли')}${card('Заработанная выручка',m(r.revenueMinor))}${card('Расходы периода',m(r.expensesMinor),`себестоимость товаров ${m(e.cogsMinor)} · амортизация ${m(e.amortizationMinor)}`)}${card('Управленческая прибыль',m(r.profitMinor),`рентабельность ${pct(r.marginPercent)}`)}${card('Точка безубыточности',m(r.breakEvenMinor),'выручка, при которой прибыль = 0')}</div>
      <div class="an-cols"><section class="card"><h2 class="card-label">Добавить расход</h2><form id="ex-form" class="compact-form an-ex-form">
        <label>Статья<select name="category">${CATS.map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select></label>
        <div class="two-fields"><label>Сумма, руб.<input name="amount" type="number" inputmode="decimal" min="0.01" step="0.01" required></label><label>Дата оплаты<input name="paidOn" type="date" required value="${t}"></label></div>
        <div class="two-fields"><label>Период с<input name="periodFrom" type="date" required value="${f}"></label><label>Период по<input name="periodTo" type="date" required value="${t}"></label></div>
        <div class="two-fields"><label>Тип<select name="kind"><option value="opex">Операционный расход</option><option value="capex">Капитальное вложение</option></select></label><label id="ex-amort" hidden>Амортизация, мес.<input name="amort" type="number" min="1" max="240" value="36"></label></div>
        <label>Комментарий<input name="note" maxlength="500"></label><div id="ex-error" class="error" hidden></div><button class="primary" type="submit">Добавить расход</button>
        <p class="small muted">Расход относится к периоду пропорционально дням. Закупка товаров — в выплатах на дату оплаты, в расходах — через себестоимость проданного. Капвложения — равномерной амортизацией.</p></form></section>
      <section class="card"><h2 class="card-label">Расходы периода по статьям</h2>${e.byCategory.length?e.byCategory.map(c=>row(esc(c.label),m(c.amountMinor))).join(''):'<p class="small muted">Нет.</p>'}
        <h2 class="card-label an-gap">Все расходы</h2>${e.list.length?`<ol class="usage-list fin-list">${e.list.map(x=>`<li><div class="entry-row"><strong>${esc(x.categoryLabel)}${x.kind==='capex'?' · капвложение':''}</strong><span>${m(x.amountMinor)} <button type="button" class="xs-del" data-del-exp="${esc(x.id)}" aria-label="Удалить расход">×</button></span></div><div class="small muted">оплачено ${esc(dayShort(x.paidOn))} · период ${esc(range(x.periodFrom,x.periodTo))}${x.note?` · ${esc(x.note)}`:''}</div></li>`).join('')}</ol>`:'<p class="small muted">Расходов пока нет.</p>'}</section></div>`;
  }

  function bind(tab,body,d){
    $('#an-plans',body)?.addEventListener('click',()=>plansModal(d));
    if(tab==='rooms'||tab==='waitlist'){$$('[data-heat]',body).forEach(a=>a.onclick=e=>{e.preventDefault();state.heatMode=a.dataset.heat;const c=a.closest('.card');c.outerHTML=heatCard(d);bind(tab,body,d);});
      const sel=$('#an-heat-room',body);if(sel)sel.onchange=()=>{state.heatRoom=sel.value;const c=sel.closest('.card');c.outerHTML=heatCard(d,tab==='waitlist'?'wait':undefined);bind(tab,body,d);};}
    if(tab==='trainers'){$$('[data-sort]',body).forEach(b=>b.onclick=()=>{const k=b.dataset.sort;state.sort={key:k,dir:state.sort.key===k?-state.sort.dir:(k==='name'?1:-1)};draw();});
      $$('tr[data-href]',body).forEach(tr=>tr.onclick=e=>{if(e.target.closest('a'))return;location.hash=tr.dataset.href;});}
    if(tab==='expenses'){const f=$('#ex-form',body);f.elements.kind.onchange=()=>{$('#ex-amort').hidden=f.elements.kind.value!=='capex';};f.elements.category.onchange=()=>{if(f.elements.category.value==='equipment'){f.elements.kind.value='capex';$('#ex-amort').hidden=false;}};
      f.onsubmit=async e=>{e.preventDefault();busy(f,true);clearError($('#ex-error'));const capex=f.elements.kind.value==='capex';
        try{await api(scoped('/expenses'),{method:'POST',body:{category:f.elements.category.value,kind:f.elements.kind.value,amountMinor:Math.round(Number(f.elements.amount.value)*100),paidOn:f.elements.paidOn.value,periodFrom:f.elements.periodFrom.value,periodTo:f.elements.periodTo.value,...(capex?{amortizationMonths:Number(f.elements.amort.value)||36}:{}),...(f.elements.note.value.trim()?{note:f.elements.note.value.trim()}:{})}});toast('Расход добавлен.');reload();}
        catch(error){errorBox($('#ex-error'),error);if(f.isConnected)busy(f,false);}};
      $$('[data-del-exp]',body).forEach(b=>b.onclick=async()=>{if(!confirm('Удалить расход?'))return;try{await api(scoped(`/expenses/${b.dataset.delExp}`),{method:'DELETE'});toast('Расход удален.');reload();}catch(e){toast(e.message);}});}
  }
  const reload=async()=>{try{state.data=await api(scoped(`/owner-analytics?${new URLSearchParams({from:state.from,to:state.to,compare:'1'})}`));draw();}catch(e){toast(e.message);}};

  // Drill-down: the source operations behind a number.
  function drill(kind){
    const d=state.data;if(!d)return;
    if(kind==='earned'){const L=d.details.revenueLines;
      modal(`Выручка · ${L.length} аренд`,`<ol class="usage-list fin-list">${L.map(l=>`<li><div class="entry-row"><strong>${esc(fullDate(l.startsAt,zone))}, ${time(l.startsAt,zone)} · ${esc(l.roomName)}</strong><span>${m(l.revenueMinor)}</span></div><div class="small muted">${esc(l.holder||'—')}${l.holderPhone4?` · ${esc(l.holderPhone4)}`:''}${l.subscriptionMinutes?` · абонемент ${l.subscriptionMinutes} мин`:''}${l.noShow?' · неявка':''}</div></li>`).join('')||'<li class="muted">Нет.</li>'}</ol>`,{wide:true});return;}
    const [,sub]=kind.split(':'),ops=d.details.moneyOperations.filter(o=>!sub?!['other_out','salary'].includes(o.kind):sub==='refunds'?o.amountMinor<0&&['rental_refund','subscription_refund','withdrawal'].includes(o.kind):o.kind===sub);
    modal(`Операции · ${ops.length}`,`<p class="small muted">Сумма: ${m(ops.reduce((n,o)=>n+o.amountMinor,0))}</p><ol class="usage-list fin-list">${ops.map(o=>`<li><div class="entry-row"><strong>${esc(fullDate(o.at,zone))}, ${time(o.at,zone)} · ${esc(o.kindLabel)}</strong><span class="${o.amountMinor<0?'debit':'credit'}">${m(o.amountMinor)}</span></div><div class="small muted">${esc(o.holder||'')}${o.holderPhone4?` · ${esc(o.holderPhone4)}`:''} · ${esc(methodText[o.method]||o.method)}</div></li>`).join('')||'<li class="muted">Нет.</li>'}</ol>`,{wide:true});
  }

  function plansModal(d){
    const p=d.plans;
    modal('Планы месяца',`<form id="pl-form" class="compact-form"><label>Месяц<input name="month" type="month" value="${p.month}" required></label><label>Денежные поступления, руб.<input name="money" type="number" min="0" step="1" value="${p.money.plan!=null?p.money.plan/100:''}" placeholder="не задан"></label><label>Допродажи, руб.<input name="extra" type="number" min="0" step="1" value="${p.extra.plan!=null?p.extra.plan/100:''}" placeholder="не задан"></label><div id="pl-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="pl-cancel">Отмена</button><button class="primary" type="submit">Сохранить</button></div></form>`);
    $('#pl-cancel').onclick=closeModal;
    $('#pl-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,v=x=>x===''?null:Math.round(Number(x)*100);busy(f,true);
      try{await api(scoped('/plans'),{method:'PUT',body:{month:f.elements.month.value,moneyMinor:v(f.elements.money.value),extraMinor:v(f.elements.extra.value)}});closeModal();toast('Планы сохранены.');reload();}
      catch(error){errorBox($('#pl-error'),error);busy(f,false);}};
  }

  // «Итоги месяца» with «Скопировать» (the financial lines may be left out).
  async function monthModal(){
    const month=state.to.slice(0,7);
    modal('Итоги месяца','<p role="status">Считаем…</p>');
    let s;try{s=await api(scoped(`/owner-analytics/month?month=${month}`));}catch(e){$('#dialog-body').insertAdjacentHTML('beforeend',`<div class="error">${esc(e.message)}</div>`);return;}
    const [y,mo]=month.split('-'),name=`${['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'][Number(mo)-1]} ${y}`;
    const who=t=>t?`${t.name}${t.phone4?` · ${t.phone4}`:''}`:'—';
    const lines=fin=>[`SÕL · итоги: ${name}${s.partial?' (месяц еще идет)':''}`,
      ...(fin?[`Денежные поступления: ${m(s.money)}`,`Заработанная выручка: ${m(s.earned)}`,`Средняя выручка в день: ${m(s.earnedPerDay)}`]:[]),
      `Проведено часов: ${String(s.hours).replace('.',',')}${s.hoursGrowthPercent!=null?` (${s.hoursGrowthPercent>0?'+':''}${String(s.hoursGrowthPercent).replace('.',',')}% к прошлому месяцу)`:''}`,
      `Самый активный тренер: ${who(s.mostActiveTrainer)}`,...(fin?[`Больше всего поступлений: ${who(s.topMoneyTrainer)}`]:[]),
      `Тренеров: активных ${s.activeTrainers}, новых ${s.newTrainers}, вернулись ${s.returnedTrainers}`,
      `Самый загруженный зал: ${s.busiestRoom?`${s.busiestRoom.roomName} (${pct(s.busiestRoom.percent)})`:'—'}`,...(fin?[`Самый доходный зал: ${s.richestRoom?`${s.richestRoom.roomName} (${m(s.richestRoom.revenueMinor)})`:'—'}`,`Лучший день: ${s.bestDay?`${s.bestDay.date.split('-').reverse().join('.')} (${m(s.bestDay.moneyMinor)})`:'—'}`,`Допродажи: ${m(s.extraMinor)}`]:[]),
      `Самый популярный товар: ${s.topProduct?`${s.topProduct.name} (${s.topProduct.quantity} шт)`:'—'}`,
      ...(fin?[`План поступлений: ${s.plans.money.plan!=null?`${pct(s.plans.money.percent)}`:'не задан'}`,`План допродаж: ${s.plans.extra.plan!=null?`${pct(s.plans.extra.percent)}`:'не задан'}`]:[]),
      ...(s.records.length?[`Рекорды: ${s.records.join('; ')}`]:[]),
      `Лист ожидания: тренеров ${s.waitlist.trainers}, реализовано заявок ${s.waitlist.realized}, не предоставлено ${h(s.waitlist.unmetMinutes)}${fin?`, недополучено ≈ ${m(s.waitlist.lostRevenueMinor)}`:''}`];
    const render=fin=>{$('#ms-text').textContent=lines(fin).join('\n');};
    modal(`Итоги · ${name}`,`<pre class="an-summary" id="ms-text"></pre><label class="check-row"><input type="checkbox" id="ms-private"><span>Без финансовых показателей (для команды)</span></label><div class="dialog-footer"><button type="button" class="secondary" id="ms-close">Закрыть</button><button type="button" class="primary" id="ms-copy">Скопировать итоги месяца</button></div>`,{wide:true});
    render(true);$('#ms-private').onchange=e=>render(!e.target.checked);$('#ms-close').onclick=closeModal;
    $('#ms-copy').onclick=async()=>{try{await navigator.clipboard.writeText($('#ms-text').textContent);toast('Итоги скопированы.');}catch{toast('Не удалось скопировать — выделите текст вручную.');}};
  }

  return {mount};
}
