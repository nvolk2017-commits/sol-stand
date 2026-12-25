import {api,scoped} from './api.js';
import {$,$$,esc,fullDate,time,modal,closeModal,toast,errorBox,clearError,busy,dateKey,plural} from './ui.js';
import {trainerPicker,trainerLabel} from './trainer-picker.js';

// ТЗ 08.12.2026: «Расходники» — the studio's shopping list, and «Скидки» — gift
// discounts for a trainer's next rental. One list for all administrators; the
// pages re-read it every 20 seconds, so every shift sees the same state.
const svg=(d,cls='ah-ico')=>`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const LIST_ICONS={
  box:'<path d="M4 8.5 12 4.5l8 4v7L12 19.5l-8-4Z"/><path d="M4 8.5 12 12.5l8-4M12 12.5v7"/>',
  gift:'<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M3.5 9h17M12 9v11"/><path d="M12 9c-1.8 0-4.5-.6-4.5-2.6S10.2 4.2 12 9Zm0 0c1.8 0 4.5-.6 4.5-2.6S13.8 4.2 12 9Z"/>',
  check:'<path d="m6.5 12.5 3.5 3.5 7.5-8"/>',
  history:'<path d="M4.6 13a7.5 7.5 0 1 0 2.1-6.3"/><path d="M4.5 4v4.5H9"/><path d="M12 8v4.2l2.6 1.6"/>',
  chev:'<path d="m9.5 6 6 6-6 6"/>',
};
const dayMonth=iso=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(`${iso}T12:00:00Z`));

export function createLists(ctx){
  const zone=ctx.config.studio.timezone;
  let generation=0;
  const live=(alive,fn)=>{const t=setInterval(()=>{if(!alive()&&!document.hidden){clearInterval(t);return;}if(document.hidden||document.querySelector('dialog[open]')||document.activeElement?.closest?.('.ls-add'))return;fn();},20000);};
  const when=iso=>`${fullDate(iso,zone)}, ${time(iso,zone)}`;
  const dateOf=iso=>dateKey(new Date(iso),zone);
  const shortWhen=iso=>{const d=dateOf(iso),today=dateKey(new Date(),zone);return d===today?`сегодня, ${time(iso,zone)}`:dayMonth(d);};

  // ---------- Расходники ----------
  async function suppliesPage(container){
    const history=ctx.routeQuery?.get('history')==='1';
    if(history)return suppliesHistory(container);
    const gen=++generation,alive=()=>gen===generation&&container.isConnected;
    container.innerHTML=`<div class="ls"><section class="page-heading ls-head"><div><h1>Расходники</h1><p class="muted" id="ls-sub">Загружаем…</p></div></section>
      <form class="ls-add" id="sp-add" autocomplete="off"><label class="sr-only" for="sp-name">Наименование</label><input id="sp-name" name="name" required maxlength="120" placeholder="Что нужно купить">
        <label class="sr-only" for="sp-comment">Комментарий</label><input id="sp-comment" name="comment" maxlength="300" placeholder="Комментарий: количество, пожелания — необязательно">
        <div id="sp-dup" class="ls-dup" hidden></div><div id="sp-error" class="error" hidden></div><button class="primary" type="submit">Добавить</button></form>
      <div id="sp-list"><p role="status" class="muted">Загружаем…</p></div></div>`;
    let data=null;
    const draw=async()=>{
      try{data=await api(scoped('/supplies'));}catch(e){if(alive())$('#sp-list').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
      if(!alive())return;
      $('#ls-sub').textContent=data.openCount?`Нужно купить: ${data.openCount} ${plural(data.openCount,'позиция','позиции','позиций')}`:'Все закуплено';
      const row=s=>`<article class="ls-item${s.purchased?' is-done':''}" data-id="${esc(s.id)}">
        ${data.canPurchase?`<button type="button" class="ls-check" role="checkbox" aria-checked="${s.purchased}" data-buy="${esc(s.id)}" aria-label="${s.purchased?'Снять отметку о закупке':'Отметить закупленным'}: ${esc(s.name)}">${s.purchased?svg(LIST_ICONS.check):''}</button>`
          :`<span class="ls-check is-readonly" aria-hidden="true" title="Отмечает закупку владелец">${s.purchased?svg(LIST_ICONS.check):''}</span>`}
        <div class="ls-body"><strong class="ls-name">${esc(s.name)}</strong>${s.comment?`<p class="ls-comment">${esc(s.comment)}</p>`:''}
          <p class="ls-meta">${esc(shortWhen(s.createdAt))} · ${esc(s.createdBy)}${s.edited?' · изменено':''}${s.purchased?` · <span class="ls-bought">Закуплено${s.purchasedBy?` · ${esc(s.purchasedBy)}`:''}</span>`:''}</p></div>
        ${s.purchased?'':`<div class="ls-actions"><button type="button" class="text-button small" data-edit="${esc(s.id)}">Изменить</button><button type="button" class="text-button small danger-text" data-del="${esc(s.id)}">Удалить</button></div>`}</article>`;
      $('#sp-list').innerHTML=`${data.items.length?`<section class="ls-list">${data.items.map(row).join('')}</section>`:'<p class="ls-empty">Список пуст. Добавьте, что нужно купить для студии.</p>'}
        <a class="ls-history" href="#/supplies?history=1">${svg(LIST_ICONS.history)}<span>История закупок</span>${svg(LIST_ICONS.chev,'ah-ico ah-chev')}</a>`;
      $$('[data-buy]',$('#sp-list')).forEach(b=>b.onclick=async()=>{b.disabled=true;const on=b.getAttribute('aria-checked')!=='true';
        try{await api(scoped(`/supplies/${b.dataset.buy}/purchase`),{method:'POST',body:{purchased:on}});draw();}catch(e){toast(e.message);b.disabled=false;}});
      $$('[data-edit]',$('#sp-list')).forEach(b=>b.onclick=()=>editSupply(data.items.find(x=>x.id===b.dataset.edit),draw));
      $$('[data-del]',$('#sp-list')).forEach(b=>b.onclick=async()=>{if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Точно удалить?';setTimeout(()=>{if(b.isConnected){b.dataset.sure='';b.textContent='Удалить';}},4000);return;}
        b.disabled=true;try{await api(scoped(`/supplies/${b.dataset.del}`),{method:'DELETE'});toast('Позиция удалена.');draw();}catch(e){toast(e.message);b.disabled=false;}});
    };
    const form=$('#sp-add');let force=false;
    form.onsubmit=async e=>{e.preventDefault();if(form.getAttribute('aria-busy')==='true')return;clearError($('#sp-error'));
      const body={name:form.elements.name.value.trim(),comment:form.elements.comment.value.trim()||null,...(force?{force:true}:{})};
      if(!body.name){form.elements.name.focus();return;}
      busy(form,true);
      try{await api(scoped('/supplies'),{method:'POST',body});form.reset();force=false;$('#sp-dup').hidden=true;toast('Добавлено в список.');form.elements.name.focus();draw();}
      catch(error){if(error.code==='SUPPLY_DUPLICATE'){$('#sp-dup').hidden=false;$('#sp-dup').innerHTML=`<p>${esc(error.message)}</p><div class="ls-dup-actions"><button type="button" class="secondary small-button" id="sp-dup-no">Отмена</button><button type="button" class="primary small-button" id="sp-dup-yes">Все равно добавить</button></div>`;
          $('#sp-dup-no').onclick=()=>{$('#sp-dup').hidden=true;force=false;};$('#sp-dup-yes').onclick=()=>{force=true;form.requestSubmit();};}
        else errorBox($('#sp-error'),error);}
      finally{if(form.isConnected)busy(form,false);}};
    form.elements.name.oninput=()=>{force=false;$('#sp-dup').hidden=true;};
    await draw();live(alive,draw);
  }
  function editSupply(s,after){
    if(!s)return;
    modal('Изменить позицию',`<form id="sp-edit"><label>Наименование<input name="name" required maxlength="120" value="${esc(s.name)}"></label><label>Комментарий<textarea name="comment" maxlength="300" rows="3">${esc(s.comment)}</textarea></label><div id="sp-edit-error" class="error" hidden></div><div class="dialog-footer"><button class="secondary" type="button" data-close>Отмена</button><button class="primary" type="submit">Сохранить</button></div></form>`);
    const f=$('#sp-edit');$('[data-close]',f).onclick=closeModal;
    f.onsubmit=async e=>{e.preventDefault();busy(f,true);
      try{await api(scoped(`/supplies/${s.id}`),{method:'PATCH',body:{name:f.elements.name.value.trim(),comment:f.elements.comment.value.trim()||null}});closeModal();toast('Сохранено.');after();}
      catch(error){errorBox($('#sp-edit-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  async function suppliesHistory(container){
    const gen=++generation,alive=()=>gen===generation&&container.isConnected;
    container.innerHTML=`<div class="ls"><section class="page-heading ls-head"><div><h1>История закупок</h1><p class="muted">Закупленные позиции. Отметку можно снять, если она поставлена по ошибке.</p></div></section><div id="sh-list"><p role="status" class="muted">Загружаем…</p></div></div>`;
    let before=null,items=[];
    const load=async(more=false)=>{let r;try{r=await api(scoped(`/supplies/history${more&&before?`?before=${encodeURIComponent(before)}`:''}`));}catch(e){if(alive())$('#sh-list').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
      if(!alive())return;items=more?[...items,...r.items]:r.items;before=r.nextBefore;
      $('#sh-list').innerHTML=items.length?`<section class="ls-list">${items.map(s=>`<article class="ls-item is-done">${r.canPurchase?`<button type="button" class="ls-check" role="checkbox" aria-checked="true" data-unbuy="${esc(s.id)}" aria-label="Снять отметку о закупке: ${esc(s.name)}">${svg(LIST_ICONS.check)}</button>`:`<span class="ls-check is-readonly" aria-hidden="true">${svg(LIST_ICONS.check)}</span>`}
        <div class="ls-body"><strong class="ls-name">${esc(s.name)}</strong>${s.comment?`<p class="ls-comment">${esc(s.comment)}</p>`:''}<p class="ls-meta">Закуплено ${esc(when(s.purchasedAt))} · добавил(а) ${esc(s.createdBy)}, ${esc(dayMonth(dateOf(s.createdAt)))}</p></div></article>`).join('')}</section>${before?'<button type="button" class="secondary" id="sh-more">Показать еще</button>':''}`
        :'<p class="ls-empty">Закупок пока нет.</p>';
      $('#sh-more')?.addEventListener('click',()=>load(true));
      $$('[data-unbuy]',$('#sh-list')).forEach(b=>b.onclick=async()=>{b.disabled=true;try{await api(scoped(`/supplies/${b.dataset.unbuy}/purchase`),{method:'POST',body:{purchased:false}});toast('Позиция вернулась в список закупок.');load();}catch(e){toast(e.message);b.disabled=false;}});};
    load();
  }

  // ---------- Скидки ----------
  async function discountsPage(container){
    if(ctx.routeQuery?.get('history')==='1')return discountsHistory(container);
    const gen=++generation,alive=()=>gen===generation&&container.isConnected&&Boolean($('#ds-list'));
    container.innerHTML=`<div class="ls"><section class="page-heading ls-head ls-top"><div><h1>Скидки</h1></div><button type="button" class="text-button ls-plus" id="ds-add">+ Добавить скидку</button></section>
      <p class="ls-eyebrow">АКТИВНЫЕ СКИДКИ</p><div id="ds-list"><p role="status" class="muted">Загружаем…</p></div>
      <a class="ls-history" href="#/discounts?history=1">${svg(LIST_ICONS.history)}<span>История скидок</span>${svg(LIST_ICONS.chev,'ah-ico ah-chev')}</a></div>`;
    const draw=async()=>{let r;try{r=await api(scoped('/gift-discounts'));}catch(e){if(alive())$('#ds-list').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
      if(!alive())return;
      $('#ds-list').innerHTML=r.items.length?`<section class="ds-list">${r.items.map(d=>`<article class="ds-card${d.used?' is-used':''}">
        <div class="ds-main"><div><strong class="ds-who">${esc(trainerLabel({name:d.trainerName,phone4:d.trainerPhone4}))}</strong><p class="ds-reason">${esc(d.reason)}</p>
          <p class="ls-meta">Предоставлена ${esc(dayMonth(d.grantedOn))}${d.comment?` · ${esc(d.comment)}`:''}</p></div><span class="ds-pct">−${d.percent}%</span></div>
        <div class="ds-foot"><label class="ds-use"><input type="checkbox" data-use="${esc(d.id)}"${d.used?' checked':''}${d.used&&!d.canUnuse?' disabled':''}><span>${d.used?`Использована${d.usedBy?` · ${esc(d.usedBy)}`:''}`:'Отметить использование'}</span></label>
          ${d.used?'':`<span class="ds-actions"><button type="button" class="text-button small" data-edit="${esc(d.id)}">Изменить</button><button type="button" class="text-button small danger-text" data-annul="${esc(d.id)}">Аннулировать</button></span>`}</div></article>`).join('')}</section>`
        :'<p class="ls-empty">Активных скидок нет.</p>';
      $$('[data-use]',$('#ds-list')).forEach(b=>b.onchange=async()=>{b.disabled=true;try{await api(scoped(`/gift-discounts/${b.dataset.use}/use`),{method:'POST',body:{used:b.checked}});draw();}catch(e){toast(e.message);b.checked=!b.checked;b.disabled=false;}});
      $$('[data-edit]',$('#ds-list')).forEach(b=>b.onclick=()=>discountForm(r.items.find(x=>x.id===b.dataset.edit),draw));
      $$('[data-annul]',$('#ds-list')).forEach(b=>b.onclick=async()=>{if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Точно аннулировать?';setTimeout(()=>{if(b.isConnected){b.dataset.sure='';b.textContent='Аннулировать';}},4000);return;}
        b.disabled=true;try{await api(scoped(`/gift-discounts/${b.dataset.annul}/annul`),{method:'POST',body:{}});toast('Скидка аннулирована.');draw();}catch(e){toast(e.message);b.disabled=false;}});
    };
    $('#ds-add').onclick=()=>discountForm(null,draw);
    await draw();live(alive,draw);
  }
  function discountForm(d,after){
    const today=dateKey(new Date(),zone);
    modal(d?'Изменить скидку':'Добавить скидку',`<form id="ds-form"><div class="field-label">Тренер</div>${d?`<p><strong>${esc(trainerLabel({name:d.trainerName,phone4:d.trainerPhone4}))}</strong></p>`:'<div id="ds-trainer"></div>'}
      <div class="ds-grid"><label>Скидка, %<input name="percent" type="number" min="1" max="100" step="1" required value="${d?d.percent:20}" inputmode="numeric"></label><label>Дата предоставления<input name="grantedOn" type="date" required value="${esc(d?d.grantedOn:today)}" max="${today}"></label></div>
      <label>Причина<input name="reason" required maxlength="120" value="${esc(d?d.reason:'День рождения')}"></label>
      <label>Комментарий<textarea name="comment" maxlength="300" rows="2" placeholder="Необязательно">${esc(d?.comment||'')}</textarea></label>
      <p class="small muted">Скидка не применяется к цене автоматически — администратор делает это вручную и отмечает использование. Тренеру уведомление не отправляется.</p>
      <div id="ds-error" class="error" hidden></div><div class="dialog-footer"><button class="secondary" type="button" data-close>Отмена</button><button class="primary" type="submit">${d?'Сохранить':'Добавить'}</button></div></form>`);
    const f=$('#ds-form');$('[data-close]',f).onclick=closeModal;let trainerId='';
    if(!d)trainerPicker($('#ds-trainer'),{trainers:ctx.trainers||[],onChange:id=>{trainerId=id;}});
    f.onsubmit=async e=>{e.preventDefault();if(f.getAttribute('aria-busy')==='true')return;clearError($('#ds-error'));
      if(!d&&!trainerId){errorBox($('#ds-error'),new Error('Выберите тренера.'));return;}
      const body={percent:Number(f.elements.percent.value),reason:f.elements.reason.value.trim(),grantedOn:f.elements.grantedOn.value,comment:f.elements.comment.value.trim()||null};
      busy(f,true);
      try{await api(scoped(d?`/gift-discounts/${d.id}`:'/gift-discounts'),{method:d?'PATCH':'POST',body:d?body:{...body,trainerId}});closeModal();toast(d?'Скидка изменена.':'Скидка добавлена.');after?.();}
      catch(error){errorBox($('#ds-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  async function discountsHistory(container){
    const gen=++generation,alive=()=>gen===generation&&container.isConnected;
    container.innerHTML=`<div class="ls"><section class="page-heading ls-head"><div><h1>История скидок</h1><p class="muted">Все использованные скидки. История не удаляется.</p></div></section><div id="dh-list"><p role="status" class="muted">Загружаем…</p></div></div>`;
    let before=null,items=[];
    const load=async(more=false)=>{let r;try{r=await api(scoped(`/gift-discounts/history${more&&before?`?before=${encodeURIComponent(before)}`:''}`));}catch(e){if(alive())$('#dh-list').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
      if(!alive())return;items=more?[...items,...r.items]:r.items;before=r.nextBefore;
      $('#dh-list').innerHTML=items.length?`<section class="ds-list">${items.map(d=>`<article class="ds-card is-used"><div class="ds-main"><div><strong class="ds-who">${esc(trainerLabel({name:d.trainerName,phone4:d.trainerPhone4}))}</strong><p class="ds-reason">${esc(d.reason)}</p>
        <p class="ls-meta">Предоставлена ${esc(dayMonth(d.grantedOn))} · использована ${esc(when(d.usedAt))}${d.usedBy?` · отметил(а) ${esc(d.usedBy)}`:''}${d.comment?` · ${esc(d.comment)}`:''}</p>${d.usedBookingId?`<a class="text-button small" href="#/bookings/${esc(d.usedBookingId)}">Открыть бронь</a>`:''}</div><span class="ds-pct">−${d.percent}%</span></div></article>`).join('')}</section>${before?'<button type="button" class="secondary" id="dh-more">Показать еще</button>':''}`
        :'<p class="ls-empty">Использованных скидок пока нет.</p>';
      $('#dh-more')?.addEventListener('click',()=>load(true));};
    load();
  }

  // ---------- Карточка бронирования ----------
  // The trainer's open gift discount (or the one used with this booking today), with a «used» mark.
  function bookingGift(host,giftDiscount,bookingId,after){
    if(!host)return;
    if(!giftDiscount){host.hidden=true;host.innerHTML='';return;}
    const d=giftDiscount,label=/рожд/i.test(d.reason)?'Подарочная скидка ко дню рождения':d.reason;
    host.hidden=false;
    host.innerHTML=`<div class="gift-box${d.used?' is-used':''}"><div class="gift-head"><span class="gift-ico">${svg(LIST_ICONS.gift)}</span><div><strong>Скидка ${d.percent}%</strong><p>${esc(label)}${d.comment?` · ${esc(d.comment)}`:''}</p></div></div>
      <label class="ds-use"><input type="checkbox" id="gift-use"${d.used?' checked':''}${d.used&&!d.canUnuse?' disabled':''}><span>${d.used?'Скидка использована':'Отметить скидку использованной'}</span></label>
      <p class="small muted">Применяется к цене вручную.</p></div>`;
    $('#gift-use',host).onchange=async e=>{const b=e.target;b.disabled=true;
      try{await api(scoped(`/gift-discounts/${d.id}/use`),{method:'POST',body:{used:b.checked,...(b.checked?{bookingId}:{})}});toast(b.checked?'Скидка отмечена использованной.':'Отметка снята.');after?.();}
      catch(err){toast(err.message);b.checked=!b.checked;b.disabled=false;}};
  }

  return {suppliesPage,discountsPage,bookingGift};
}
