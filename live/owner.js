import {api,scoped} from './api.js';
import {$,$$,esc,money,fullDate,time,option,modal,closeModal,toast,errorBox,clearError,busy,dateKey,addDays,zonedISO,hoursText} from './ui.js';
import {durationLabel} from './bookings.js';
import {mountSchedule} from './schedule-calendar.js';
import {mountReminders} from './reminder-settings.js';

// Regulation §8, §14; ТЗ §9: studio settings, promotions and analytics for the owner.
export function createOwner(ctx){
  const caps=ctx.config.capabilities,currency=ctx.config.currencyCode,zone=ctx.config.studio.timezone;
  let generation=0;const guard=()=>{const g=++generation;return ()=>g===generation;};
  const GROUPS={MAT:'MAT 1 / MAT 2',REFORMER_1:'REFORMER 1',SPLIT_REFORMER:'SPLIT REFORMER'};
  const rub=minor=>minor?String(minor/100):'';
  const toMinor=value=>Math.round(Number(String(value).replace(',','.'))*100)||0;
  const when=iso=>`${fullDate(iso,zone)}, ${time(iso,zone)}`;
  const failBox=(container,e)=>{container.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;};

  // ТЗ 03.11.2026: administrators manage the working calendar and reminders.
  function staffSettings(container,startTab,alive){
    if(!alive())return;
    container.innerHTML='<section class="page-heading"><div><h1>Настройки студии</h1></div></section><div class="seg" role="tablist"><a role="tab" href="#" data-t="hours" aria-selected="true">Режим работы</a><a role="tab" href="#" data-t="notifications" aria-selected="false">Уведомления</a></div><div id="settings-panel"></div>';
    const open=t=>{$$('[data-t]',container).forEach(a=>a.setAttribute('aria-selected',String(a.dataset.t===t)));if(t==='notifications')mountReminders($('#settings-panel'));else mountSchedule($('#settings-panel'),ctx);};
    $$('[data-t]',container).forEach(a=>a.onclick=e=>{e.preventDefault();open(a.dataset.t);});open(startTab==='notifications'?'notifications':'hours');
  }
  // ---- Настройки студии ----
  async function settings(container,startTab='hours'){
    const alive=guard();container.innerHTML='<p role="status">Загружаем настройки…</p>';
    if(!caps.settingsManage)return staffSettings(container,startTab,alive);
    let s;try{s=await api(scoped('/settings'));}catch(e){failBox(container,e);return;}if(!alive())return;
    const draft=structuredClone(s);let dirty=false,tab=startTab;
    const serviceOf=(roomCode,minutes)=>{let found=draft.services.find(x=>x.roomCode===roomCode&&x.durationMinutes===minutes);
      if(!found){const room=draft.rooms.find(r=>r.code===roomCode),near=draft.services.find(x=>x.roomCode===roomCode);
        found={roomCode,durationMinutes:minutes,enabled:true,minPartySize:near?.minPartySize||1,maxPartySize:near?.maxPartySize||room.physicalMaxCapacity,basePartySize:near?.basePartySize||1,baseAmountMinor:0,additionalClientAmountMinor:near?.additionalClientAmountMinor||0};
        draft.services.push(found);}
      return found;};
    container.innerHTML=`<section class="page-heading"><div><p class="eyebrow">ВЛАДЕЛЕЦ</p><h1>Настройки студии</h1><p class="muted">Изменения цен, часов и правил действуют для новых броней. Уже созданные брони сохраняют свои условия.</p></div></section>
      <div class="segmented settings-tabs" role="tablist">${[['hours','Режим работы'],['rooms','Залы'],['prices','Цены'],['rules','Правила'],['products','Абонементы'],['extras','Доп. продажи'],['notifications','Уведомления'],['history','История']].map(([k,l])=>`<button role="tab" data-tab="${k}" aria-selected="${k===tab}">${l}</button>`).join('')}</div>
      <div id="settings-panel"></div><div id="settings-error" class="error" hidden></div>
      <div class="sticky-save" id="settings-save" hidden><span>Есть несохраненные изменения</span><button class="secondary" type="button" id="settings-reset">Отменить</button><button class="primary" type="button" id="settings-publish">Сохранить и применить</button></div>`;
    const panel=$('#settings-panel'),fromDay=v=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:ctx.config.studio.timezone}).format(new Date(v)).replace(/\s?г\.$/,'');
    const touch=()=>{dirty=JSON.stringify(strip(draft))!==JSON.stringify(strip(s));$('#settings-save').hidden=!dirty;};
    const strip=x=>({rooms:x.rooms,durations:x.durations,startGridMinutes:x.startGridMinutes,weeklyHours:x.weeklyHours,exceptions:x.exceptions,
      services:x.rooms.filter(r=>r.active).flatMap(r=>x.durations.map(m=>x.services.find(v=>v.roomCode===r.code&&v.durationMinutes===m)||null)),policy:x.policy,studio:x.studio});
    const renders={
      hours(){
        panel.innerHTML='<div id="schedule-host"></div><section class="paper-card"><h2>Параметры бронирования</h2><div class="two-fields"><label>Шаг начала брони<select id="grid">'+[5,10,15,20,30,60].map(m=>option(m,`${m} мин.`,m===draft.startGridMinutes)).join('')+'</select></label></div></section>';
        mountSchedule($('#schedule-host'),ctx);
        $('#grid').onchange=e=>{draft.startGridMinutes=Number(e.target.value);touch();};
      },
      notifications(){mountReminders(panel);},
      extras(){panel.innerHTML='<section class="card row-card"><a class="row-link" href="#/kiosk?tab=goods"><span><strong>Товары и остатки — в каталоге подарков</strong><span class="small muted row-hint">Там же цены в рублях и Лучах, фото и варианты</span></span><span class="chev" aria-hidden="true">›</span></a></section>';},
      rooms(){
        panel.innerHTML=`<section class="paper-card"><h2>Залы</h2><p class="small muted">Выключенный зал пропадает из бронирования; уже созданные брони в нем остаются.</p><div class="settings-table rooms-table" role="table"><div role="row" class="settings-head"><span>Зал</span><span>Название</span><span>Вместимость</span><span>Работает</span></div>${draft.rooms.map(r=>`<div role="row" data-room="${esc(r.code)}"><span class="small muted">${esc(r.code)}</span><input data-name value="${esc(r.name)}" maxlength="80" aria-label="Название ${esc(r.code)}"><input type="number" data-capacity min="1" max="50" title="Вместимость" value="${r.physicalMaxCapacity}" aria-label="Вместимость ${esc(r.code)}"><label class="check-row"><input type="checkbox" data-active${r.active?' checked':''}><span>Да<span class="m-cap"> — зал работает</span></span></label></div>`).join('')}</div></section>
          <section class="paper-card"><h2>Длительности аренды</h2><p class="small muted">Тренеры выбирают из этого списка. Для новой длительности укажите цены на вкладке «Цены».</p><div class="chip-list">${draft.durations.map(m=>`<span class="chip">${esc(durationLabel(m))}<button type="button" class="chip-remove" data-duration="${m}" aria-label="Убрать ${esc(durationLabel(m))}">×</button></span>`).join('')}</div><form id="duration-form" class="inline-fields"><input type="number" name="minutes" min="5" max="480" step="5" required placeholder="Минут, например 40" aria-label="Новая длительность в минутах"><button class="secondary" type="submit">Добавить</button></form></section>`;
        for(const row of $$('[data-room]',panel)){const r=draft.rooms.find(x=>x.code===row.dataset.room);
          row.querySelector('[data-name]').oninput=e=>{r.name=e.target.value;touch();};
          row.querySelector('[data-capacity]').onchange=e=>{r.physicalMaxCapacity=Math.max(1,Number(e.target.value)||1);touch();};
          row.querySelector('[data-active]').onchange=e=>{r.active=e.target.checked;touch();};}
        $$('[data-duration]',panel).forEach(b=>b.onclick=()=>{if(draft.durations.length===1){toast('Нужна хотя бы одна длительность.');return;}draft.durations=draft.durations.filter(m=>m!==Number(b.dataset.duration));touch();renders.rooms();});
        $('#duration-form').onsubmit=e=>{e.preventDefault();const m=Number(e.currentTarget.elements.minutes.value);if(!m||m%5){toast('Длительность — число минут, кратное 5.');return;}if(draft.durations.includes(m))return;draft.durations=[...draft.durations,m].sort((a,b)=>a-b);touch();renders.rooms();toast('Длительность добавлена. Укажите цены на вкладке «Цены».');};
      },
      prices(){
        const active=draft.rooms.filter(r=>r.active);
        // ТЗ 25.12.2026: prices already scheduled for a later date.
        const dates=[...new Set((s.scheduledPrices||[]).map(x=>x.from))].sort();
        const scheduled=dates.map(from=>`<section class="paper-card"><h2>С ${esc(fromDay(from))}</h2><p class="small muted">Эти цены уже заданы и включатся сами. Для аренд с этой даты они действуют и сейчас, в том числе при раннем бронировании.</p><div class="next-prices">${active.map(r=>{const rows=s.scheduledPrices.filter(x=>x.from===from&&x.roomCode===r.code).sort((a,b)=>a.durationMinutes-b.durationMinutes);return rows.length?`<div><h3>${esc(r.name)}</h3><dl>${rows.map(x=>`<div><dt>${esc(durationLabel(x.durationMinutes))}</dt><dd>${money(x.baseAmountMinor,currency)}${x.additionalClientAmountMinor?`<span class="small muted"> +${money(x.additionalClientAmountMinor,currency)} за клиента</span>`:''}</dd></div>`).join('')}</dl></div>`:'';}).join('')}</div></section>`).join('');
        panel.innerHTML=`<section class="paper-card"><h2>Цены аренды</h2><p class="small muted">Цена за базовое число клиентов и доплата за каждого следующего. Новая цена начнет действовать сразу после сохранения; для созданных броней цена не изменится.</p>${active.map(r=>`<h3 class="settings-room">${esc(r.name)}</h3><div class="settings-table prices-table" role="table"><div role="row" class="settings-head"><span>Длительность</span><span>Цена, руб.</span><span>+ клиент, руб.</span><span>Клиентов: мин / база / макс</span><span>В продаже</span></div>${draft.durations.map(m=>{const v=serviceOf(r.code,m);return `<div role="row" data-service="${esc(r.code)}|${m}"><span class="price-label">${esc(r.name)} · ${m} мин.</span><label class="cell"><span class="m-cap">Цена, руб.</span><input type="number" min="0" step="1" data-price placeholder="Цена, руб." value="${rub(v.baseAmountMinor)}" aria-label="Цена ${esc(r.name)} ${m} мин." ${v.baseAmountMinor?'':'class="needs-value"'}></label><label class="cell"><span class="m-cap">+ клиент, руб.</span><input type="number" min="0" step="1" data-extra placeholder="+ клиент, руб." value="${rub(v.additionalClientAmountMinor)||0}" aria-label="Доплата за клиента"></label><span class="m-cap party-cap">Клиентов: мин / база / макс</span><span class="inline-fields"><input type="number" min="1" max="${r.physicalMaxCapacity}" data-min value="${v.minPartySize}" aria-label="Минимум клиентов"><input type="number" min="1" max="${r.physicalMaxCapacity}" data-base value="${v.basePartySize}" aria-label="Клиентов в базовой цене"><input type="number" min="1" max="${r.physicalMaxCapacity}" data-max value="${v.maxPartySize}" aria-label="Максимум клиентов"></span><label class="check-row"><input type="checkbox" data-enabled${v.enabled?' checked':''}><span>Да<span class="m-cap"> — в продаже</span></span></label></div>`;}).join('')}</div>`).join('')}</section>${scheduled}`;
        for(const row of $$('[data-service]',panel)){const [code,m]=row.dataset.service.split('|'),v=serviceOf(code,Number(m));
          const bind=(sel,field,parse)=>{row.querySelector(sel).onchange=e=>{v[field]=parse(e.target);e.target.classList.toggle('needs-value',field==='baseAmountMinor'&&!v[field]);touch();};};
          bind('[data-price]','baseAmountMinor',t=>toMinor(t.value));bind('[data-extra]','additionalClientAmountMinor',t=>toMinor(t.value));
          bind('[data-min]','minPartySize',t=>Number(t.value)||1);bind('[data-base]','basePartySize',t=>Number(t.value)||1);bind('[data-max]','maxPartySize',t=>Number(t.value)||1);
          bind('[data-enabled]','enabled',t=>t.checked);}
      },
      rules(){
        const p=draft.policy;
        panel.innerHTML=`<section class="paper-card narrow-card"><h2>Правила бронирования и отмены</h2>
          <label>Бронировать не позднее чем за<span class="inline-fields"><input type="number" id="advance" min="0" max="10080" step="5" value="${p.minimumAdvanceMinutes}"><span>мин. до начала</span></span></label>
          <label>Тренер меняет бронь не позднее чем за<span class="inline-fields"><input type="number" id="change" min="0" max="168" step="0.5" value="${p.trainerChangeCutoffMinutes/60}"><span>ч.</span></span></label>
          <label>Бесплатная отмена не позднее чем за<span class="inline-fields"><input type="number" id="free" min="0" max="168" step="0.5" value="${p.trainerPenaltyFreeCancellationMinutes/60}"><span>ч.</span></span></label>
          <label>Удержание при поздней отмене или переносе<span class="inline-fields"><input type="number" id="penalty" min="0" max="100" step="1" value="${p.trainerLateCancellationPenaltyBasisPoints/100}"><span>% стоимости</span></span></label>
          <label>Кэшбэк от оплаченной аренды<span class="inline-fields"><input type="number" id="cashback" min="0" max="20" step="0.5" value="${draft.studio.cashbackBasisPoints/100}"><span>%</span></span></label>
          <p class="small muted">Начисляется после завершения аренды и не начисляется на часть, оплаченную кэшбэком. После запуска «Лучей» новый кэшбэк не начисляется: процент Лучей — в «Каталог подарков → Настройки».</p></section>`;
        const num=(id,set)=>{$('#'+id).onchange=e=>{set(Number(e.target.value)||0);touch();};};
        num('advance',v=>{p.minimumAdvanceMinutes=Math.round(v);});num('change',v=>{p.trainerChangeCutoffMinutes=Math.round(v*60);});
        num('free',v=>{p.trainerPenaltyFreeCancellationMinutes=Math.round(v*60);});num('penalty',v=>{p.trainerLateCancellationPenaltyBasisPoints=Math.round(Math.min(100,v)*100);});
        num('cashback',v=>{draft.studio.cashbackBasisPoints=Math.round(Math.min(20,v)*100);});
      },
      products(){
        panel.innerHTML=`<section class="page-heading compact"><div><h2>Каталог абонементов</h2><p class="small muted">Изменения касаются новых продаж; проданные абонементы сохраняют свои условия.</p></div><button class="primary" id="product-new">＋ Новый абонемент</button></section><div class="product-grid">${draft.products.map(p=>`<section class="paper-card product-card${p.active?'':' muted-card'}"><p class="eyebrow">${esc(GROUPS[p.roomGroup]||p.roomGroup)}</p><h3>${esc(p.name)}</h3><p class="kpi-value">${money(p.priceMinor,currency)}</p>${p.nextPriceFrom?`<p class="small price-next">с ${esc(fromDay(p.nextPriceFrom))} — ${money(p.nextPriceMinor,currency)}</p>`:''}<p class="small muted">${esc(hoursText(Math.round(p.hours*60)))} · клиентов: ${p.baseClients} · ${p.validityDays} дн. · заморозка ${p.freezeDays} дн.</p>${p.active?'':'<span class="badge">Не продается</span>'}<button class="secondary" data-product="${esc(p.id)}">Изменить</button></section>`).join('')}</div>`;
        $('#product-new').onclick=()=>productModal(null);
        $$('[data-product]',panel).forEach(b=>b.onclick=()=>productModal(draft.products.find(p=>p.id===b.dataset.product)));
      },
      history(){
        panel.innerHTML=`<section class="paper-card"><h2>Версии настроек</h2><ol class="usage-list">${s.history.map(h=>`<li><div class="entry-row"><strong>Версия ${h.number}${h.active?' <span class="badge">действует</span>':''}</strong><span class="small muted">${h.publishedAt?esc(when(h.publishedAt)):''}</span></div><div class="small muted">${esc(h.author)} · ${esc(h.reason)}</div></li>`).join('')}</ol><p class="small muted">Каждое сохранение создает новую версию. Брони хранят версию, по которой рассчитаны.</p></section>`;
      }};
    function productModal(p){
      modal(p?'Изменить абонемент':'Новый абонемент',`<form id="product-form"><label>Название<input name="name" required minlength="2" maxlength="120" value="${esc(p?.name||'')}"></label><div class="two-fields"><label>Залы<select name="roomGroup">${Object.entries(GROUPS).map(([k,l])=>option(k,l,k===(p?.roomGroup||'MAT'))).join('')}</select></label><label>Часов в пакете<input type="number" name="hours" min="0.5" max="1000" step="0.5" inputmode="decimal" required value="${p?.hours||8}"></label></div><p class="small muted">${draft.studio.bufferMinutes?'Час — занятие 55 минут; бронь на 25 минут списывает полчаса, на 1 ч 25 мин — полтора часа.':'Бронь на 30 минут списывает полчаса, на 1 час — час, на 1 ч 30 мин — полтора часа.'}</p><div class="two-fields"><label>Клиентов в занятии<input type="number" name="baseClients" min="1" max="20" required value="${p?.baseClients||1}"></label></div><div class="two-fields"><label>Цена, руб.<input type="number" name="price" min="0" step="1" required value="${p?rub(p.priceMinor):''}"></label><label>Срок действия, дней<input type="number" name="validityDays" min="1" max="3660" required value="${p?.validityDays||60}"></label></div><label>Заморозка, дней<input type="number" name="freezeDays" min="0" max="366" required value="${p?.freezeDays??7}"></label>${p?`<label class="check-row"><input type="checkbox" name="active"${p.active?' checked':''}><span>Продается</span></label>`:''}<div id="product-error" class="error" hidden></div><div class="dialog-footer"><button class="primary" type="submit">Сохранить</button></div></form>`);
      $('#product-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,el=f.elements;busy(f,true);
        const body={name:el.name.value.trim(),roomGroup:el.roomGroup.value,hours:Number(el.hours.value),baseClients:Number(el.baseClients.value),priceMinor:toMinor(el.price.value),validityDays:Number(el.validityDays.value),freezeDays:Number(el.freezeDays.value),...(p?{active:el.active.checked}:{})};
        try{await api(scoped(p?`/subscription-products/${p.id}`:'/subscription-products'),{method:p?'PATCH':'POST',body});closeModal();toast('Абонемент сохранен.');
          const fresh=await api(scoped('/settings'));s.products=fresh.products;draft.products=structuredClone(fresh.products);renders.products();}
        catch(error){errorBox($('#product-error'),error);}finally{if(f.isConnected)busy(f,false);}};
    }
    const show=name=>{tab=name;$$('[data-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===name)));renders[name]();};
    $$('[data-tab]').forEach(b=>b.onclick=()=>show(b.dataset.tab));show(tab);
    $('#settings-reset').onclick=()=>{Object.assign(draft,structuredClone(s));touch();renders[tab]();};
    $('#settings-publish').onclick=()=>{
      const configChanged=JSON.stringify({...strip(draft),studio:null})!==JSON.stringify({...strip(s),studio:null}),studioChanged=JSON.stringify(draft.studio)!==JSON.stringify(s.studio);
      modal('Сохранить изменения',`<form id="publish-form">${configChanged?'<p>Будет создана новая версия настроек. Она применится к новым броням сразу; созданные брони не изменятся.</p><label>Что изменилось<textarea name="reason" required minlength="3" maxlength="500" rows="2" placeholder="Например: новые цены с октября"></textarea></label>':'<p>Изменятся техперерыв и кэшбэк. Техперерыв применится к новым броням, кэшбэк — к еще не начисленным.</p>'}<div id="publish-error" class="error" hidden></div><div class="dialog-footer"><button class="primary" type="submit">Сохранить</button></div></form>`);
      $('#publish-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);
        try{
          if(configChanged){const active=draft.rooms.filter(r=>r.active).map(r=>r.code);
            const services=active.flatMap(code=>draft.durations.map(m=>serviceOf(code,m)));
            const r=await api(scoped('/settings/publish'),{method:'POST',body:{expectedRevisionId:s.revision.id,reason:f.elements.reason.value.trim(),rooms:draft.rooms,durations:draft.durations,startGridMinutes:draft.startGridMinutes,weeklyHours:draft.weeklyHours,exceptions:draft.exceptions,services,policy:draft.policy}});
            if(r.outcome==='published')toast(`Опубликована версия ${r.revisionNumber}.`);}
          if(studioChanged)await api(scoped('/settings/studio'),{method:'PUT',body:draft.studio});
          closeModal();if(!configChanged)toast('Сохранено.');await ctx.reloadConfig?.();settings(container,tab);
        }catch(error){errorBox($('#publish-error'),error);}finally{if(f.isConnected)busy(f,false);}};
    };
  }

  // ---- Акции и скидки ----
  async function promotions(container){
    const alive=guard();container.innerHTML='<p role="status">Загружаем акции…</p>';
    let r;try{r=await api(scoped('/promotions'));}catch(e){failBox(container,e);return;}if(!alive())return;
    const STATUS={draft:'Черновик',active:'Активна',paused:'Приостановлена',finished:'Завершена'};
    const rooms=Object.fromEntries(ctx.config.rooms.map(x=>[x.code,x.name]));
    const scope=p=>[p.roomCodes?p.roomCodes.map(c=>rooms[c]||c).join(', '):'все залы',p.durations?p.durations.map(durationLabel).join(', '):'любая длительность',p.trainerIds?`тренеров: ${p.trainerIds.length}`:'все тренеры'].join(' · ');
    const value=p=>p.kind==='percent'?`−${p.value/100}%`:`−${money(p.value,currency)}`;
    container.innerHTML=`<section class="page-heading"><div><p class="eyebrow">ЦЕНЫ</p><h1>Акции и скидки</h1><p class="muted">Автоматические акции применяются при бронировании сами, акции с промокодом — по коду. Скидка сохраняется в брони отдельной строкой.</p></div>${r.canManage?'<button class="primary" id="promo-new">＋ Новая акция</button>':''}</section>
      <div class="product-grid">${r.promotions.map(p=>`<section class="paper-card promo-card status-${esc(p.status)}"><div class="entry-row"><span class="badge">${STATUS[p.status]}</span>${p.promoCode?`<code class="promo-code">${esc(p.promoCode)}</code>`:'<span class="small muted">автоматически</span>'}</div><h3>${esc(p.name)}</h3><p class="kpi-value">${value(p)}</p><p class="small muted">${esc(scope(p))}</p><p class="small muted">${esc(fullDate(p.startsAt,zone))}${p.endsAt?` — ${esc(fullDate(p.endsAt,zone))}`:' · без срока'}</p><p class="small">Применена ${p.used} раз${p.limitTotal?` из ${p.limitTotal}`:''} · скидок на ${money(p.discountedMinor,currency)}</p><p class="small muted">${[p.combineSubscription?'с абонементом':'',p.combineCashback?'с кэшбэком':'без кэшбэка',p.combineOther?'суммируется':''].filter(Boolean).join(' · ')}</p>${r.canManage?`<button class="secondary" data-promo="${esc(p.id)}">Изменить</button>`:''}</section>`).join('')||'<p class="muted">Акций пока нет.</p>'}</div>
      ${ctx.config.capabilities.manageAll?'<p class="small muted">Разовую скидку конкретной брони администратор дает в форме брони: «Скидка студии» с причиной.</p>':''}`;
    $('#promo-new')?.addEventListener('click',()=>promoModal(null));
    $$('[data-promo]').forEach(b=>b.onclick=()=>promoModal(r.promotions.find(p=>p.id===b.dataset.promo)));
    function local(iso){return iso?`${dateKey(iso,zone)}T${time(iso,zone)}`:'';}
    function promoModal(p){
      const now=local(new Date().toISOString());
      modal(p?'Изменить акцию':'Новая акция',`<form id="promo-form"><label>Название<input name="name" required minlength="2" maxlength="120" value="${esc(p?.name||'')}" placeholder="Например: Утро −15%"></label>
        <div class="two-fields"><label>Скидка<span class="inline-fields"><input type="number" name="value" min="0.01" step="0.01" required value="${p?(p.kind==='percent'?p.value/100:p.value/100):''}"><select name="kind" aria-label="Тип скидки">${option('percent','%',!p||p.kind==='percent')}${option('fixed','руб.',p?.kind==='fixed')}</select></span></label><label>Статус<select name="status">${Object.entries(STATUS).map(([k,l])=>option(k,l,k===(p?.status||'active'))).join('')}</select></label></div>
        <div class="two-fields"><label>Начало<input type="datetime-local" name="startsAt" required value="${esc(p?local(p.startsAt):now)}"></label><label>Окончание <span class="optional">необязательно</span><input type="datetime-local" name="endsAt" value="${esc(local(p?.endsAt))}"></label></div>
        <p class="small muted">Период сравнивается со временем начала аренды.</p>
        <fieldset><legend>Залы <span class="optional">ничего не выбрано — все</span></legend><div class="check-grid">${ctx.config.rooms.map(x=>`<label class="check-row"><input type="checkbox" name="room" value="${esc(x.code)}"${p?.roomCodes?.includes(x.code)?' checked':''}><span>${esc(x.name)}</span></label>`).join('')}</div></fieldset>
        <fieldset><legend>Длительности <span class="optional">ничего не выбрано — любые</span></legend><div class="check-grid">${ctx.config.durations.map(m=>`<label class="check-row"><input type="checkbox" name="duration" value="${m}"${p?.durations?.includes(m)?' checked':''}><span>${esc(durationLabel(m))}</span></label>`).join('')}</div></fieldset>
        ${ctx.trainers.length?`<details${p?.trainerIds?' open':''}><summary>Только для выбранных тренеров</summary><div class="check-grid">${ctx.trainers.filter(t=>t.id!==ctx.session.user.id).map(t=>`<label class="check-row"><input type="checkbox" name="trainer" value="${esc(t.id)}"${p?.trainerIds?.includes(t.id)?' checked':''}><span>${esc(t.name)}</span></label>`).join('')}</div></details>`:''}
        <div class="two-fields"><label>Промокод <span class="optional">пусто — применяется сама</span><input name="promoCode" maxlength="32" pattern="[A-Za-z0-9_\\-]{3,32}" autocapitalize="characters" value="${esc(p?.promoCode||'')}"></label><label>Лимит применений<span class="inline-fields"><input type="number" name="limitTotal" min="1" placeholder="всего" value="${p?.limitTotal||''}" aria-label="Всего применений"><input type="number" name="limitPerTrainer" min="1" placeholder="на тренера" value="${p?.limitPerTrainer||''}" aria-label="Применений на одного тренера"></span></label></div>
        <fieldset><legend>Совместимость</legend><label class="check-row"><input type="checkbox" name="combineSubscription"${p?.combineSubscription?' checked':''}><span>Действует на доплату по абонементу</span></label><label class="check-row"><input type="checkbox" name="combineCashback"${!p||p.combineCashback?' checked':''}><span>Кэшбэк начисляется</span></label><label class="check-row"><input type="checkbox" name="combineOther"${p?.combineOther?' checked':''}><span>Суммируется с другими суммируемыми акциями</span></label></fieldset>
        <div id="promo-error" class="error" hidden></div><div class="dialog-footer"><button class="primary" type="submit">Сохранить</button></div></form>`,{wide:true});
      $('#promo-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,el=f.elements;busy(f,true);clearError($('#promo-error'));
        const checked=name=>$$(`[name="${name}"]:checked`,f).map(x=>x.value);
        const iso=v=>v?zonedISO(v.slice(0,10),v.slice(11,16),zone):null;
        const kind=el.kind.value,rooms=checked('room'),durations=checked('duration').map(Number),trainers=checked('trainer');
        const body={name:el.name.value.trim(),kind,value:Math.round(Number(el.value.value)*100),startsAt:iso(el.startsAt.value),endsAt:iso(el.endsAt.value),
          roomCodes:rooms.length?rooms:null,durations:durations.length?durations:null,trainerIds:trainers.length?trainers:null,promoCode:el.promoCode.value.trim().toUpperCase()||null,
          combineSubscription:el.combineSubscription.checked,combineCashback:el.combineCashback.checked,combineOther:el.combineOther.checked,
          limitTotal:Number(el.limitTotal.value)||null,limitPerTrainer:Number(el.limitPerTrainer.value)||null,status:el.status.value};
        if(kind==='percent'&&body.value>10000){errorBox($('#promo-error'),new Error('Скидка не может быть больше 100%.'));busy(f,false);return;}
        try{await api(scoped(p?`/promotions/${p.id}`:'/promotions'),{method:p?'PATCH':'POST',body});closeModal();toast('Акция сохранена.');promotions(container);}
        catch(error){errorBox($('#promo-error'),error);}finally{if(f.isConnected)busy(f,false);}};
    }
  }

  // ---- Аналитика ----
  async function analytics(container){
    const alive=guard(),today=dateKey(new Date(),zone),monthStart=`${today.slice(0,8)}01`;
    const presets=[['week','7 дней',addDays(today,-6),today],['month','30 дней',addDays(today,-29),today],['current','Этот месяц',monthStart,today],['next','Ближайшие 7 дней',today,addDays(today,6)]];
    let range={from:presets[1][2],to:presets[1][3]};
    container.innerHTML=`<section class="page-heading"><div><p class="eyebrow">ВЛАДЕЛЕЦ</p><h1>Аналитика</h1><p class="muted">Деньги — по дате поступления, аренды и загрузка — по дате занятия.</p></div></section><div class="segmented" role="tablist">${presets.map(([k,l],i)=>`<button role="tab" data-preset="${k}" aria-selected="${i===1}">${l}</button>`).join('')}</div><div class="subscription-filters"><label>С<input type="date" id="an-from" value="${range.from}"></label><label>По<input type="date" id="an-to" value="${range.to}"></label></div><div id="analytics"><p role="status">Считаем…</p></div>`;
    const load=async()=>{$('#analytics').innerHTML='<p role="status">Считаем…</p>';try{const a=await api(scoped(`/analytics?from=${range.from}&to=${range.to}`));if(!alive())return;render(a);}catch(e){if(alive())failBox($('#analytics'),e);}};
    function render(a){
      const max=Math.max(1,...a.cashByDay.map(d=>Math.abs(d.amountMinor))),byDay=new Map(a.cashByDay.map(d=>[d.date,d.amountMinor]));
      const days=Array.from({length:a.days},(_,i)=>addDays(a.from,i));
      const label=d=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(`${d}T12:00:00Z`));
      $('#analytics').innerHTML=`<div class="kpi-grid"><section class="paper-card kpi"><p class="eyebrow">ПОСТУПИЛО</p><p class="kpi-value">${money(a.cashInMinor,currency)}</p><p class="small muted">наличные, карта, переводы минус возвраты</p></section><section class="paper-card kpi"><p class="eyebrow">АРЕНД</p><p class="kpi-value">${a.rentals.bookings}</p><p class="small muted">начислено ${money(a.rentals.chargedMinor,currency)}</p></section><section class="paper-card kpi"><p class="eyebrow">СРЕДНИЙ ЧЕК</p><p class="kpi-value">${money(a.rentals.averageCheckMinor,currency)}</p><p class="small muted">за одну аренду</p></section><section class="paper-card kpi ${a.rentals.cancellationRate>20?'kpi-alert':''}"><p class="eyebrow">ОТМЕНЫ</p><p class="kpi-value">${a.rentals.cancellationRate}%</p><p class="small muted">${a.rentals.cancelled} отмен · ${a.rentals.noShows} неявок</p></section><section class="paper-card kpi"><p class="eyebrow">АБОНЕМЕНТЫ</p><p class="kpi-value">${a.subscriptions.sold}</p><p class="small muted">продано на ${money(a.subscriptions.amountMinor,currency)}</p></section></div>
        <section class="paper-card"><h2>Поступления по дням</h2>${a.cashByDay.length?`<div class="bar-chart" role="img" aria-label="Поступления по дням">${days.map(d=>{const v=byDay.get(d)||0;return `<div class="bar" title="${esc(label(d))}: ${esc(money(v,currency))}"><span style="height:${Math.round(100*Math.abs(v)/max)}%" class="${v<0?'negative':''}"></span><small>${esc(label(d))}</small></div>`;}).join('')}</div>`:'<p class="muted">За период поступлений нет.</p>'}</section>
        <div class="summary-grid"><section class="paper-card"><h2>Залы</h2>${a.rooms.length?a.rooms.map(r=>`<div class="occupancy"><span>${esc(ctx.config.rooms.find(x=>x.code===r.roomCode)?.name||r.roomCode)}</span><div class="meter"><span style="width:${Math.min(100,r.occupancyPercent)}%"></span></div><strong>${r.occupancyPercent}%</strong></div><p class="small muted room-stats">${r.bookings} аренд · ${r.hours} ч · ${money(r.chargedMinor,currency)}${r.bySubscription?` · по абонементу ${r.bySubscription}`:''}</p>`).join(''):'<p class="muted">Аренд за период нет.</p>'}</section>
        <section class="paper-card"><h2>Тренеры</h2>${a.topTrainers.length?`<ol class="usage-list">${a.topTrainers.map(t=>`<li class="entry-row"><span><strong>${esc(t.name)}</strong><span class="small muted"> · ${t.bookings} аренд · ${t.hours} ч</span></span><span>${money(t.chargedMinor,currency)}</span></li>`).join('')}</ol>`:'<p class="muted">Нет данных.</p>'}</section></div>`;
    }
    $$('[data-preset]').forEach(b=>b.onclick=()=>{const p=presets.find(x=>x[0]===b.dataset.preset);range={from:p[2],to:p[3]};$('#an-from').value=range.from;$('#an-to').value=range.to;$$('[data-preset]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));load();});
    for(const id of ['an-from','an-to'])$('#'+id).onchange=()=>{const from=$('#an-from').value,to=$('#an-to').value;if(!from||!to||to<from)return;range={from,to};$$('[data-preset]').forEach(x=>x.setAttribute('aria-selected','false'));load();};
    load();
  }
  return {settings,promotions,analytics,canSettings:()=>!!(caps.settingsManage||caps.manageAll)};
}
