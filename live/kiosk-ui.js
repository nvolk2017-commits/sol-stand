import {api,scoped,uploadJpeg} from './api.js';
import {$,$$,esc,key,money,fullDate,time,modal,closeModal,toast,errorBox,clearError,busy,plural,option,dateKey} from './ui.js';
import {num,rays,lcIcon,productPic,ORDER_STATUS,goodsName,mountHistory} from './luchi-ui.js';

// ТЗ 22.12.2026: «Киоск» for the studio — orders to hand over, goods and stock, history; for the owner
// also the settings of «Лучи», privileges and the report. The «Лучи» tab of a trainer or client card is here too.
const STOCK={purchase:'Поступление',sale:'Продажа за рубли',sale_return:'Отмена продажи',reserve:'Резерв',release:'Снят резерв',issue:'Выдача заказа',direct_issue:'Выдача за Лучи',issue_return:'Возврат товара',writeoff:'Списание',inventory:'Инвентаризация'};
const ICONS=[['shake','Коктейль'],['season','Горячий напиток'],['bar','Батончик'],['socks','Носочки'],['care','Уход'],['gift','Подарок'],['box','Коробка']];
const fail=e=>`<div class="error" role="alert">${esc(e.message)}</div>`;
const who=b=>`${b.name}${b.phone4?` · ${b.phone4}`:''}`,ROLE={trainer:'тренер',client:'клиент'};

export function createKiosk(ctx){
  const zone=ctx.config.studio.timezone,currency=ctx.config.currencyCode,m=v=>money(v,currency);
  const when=iso=>`${new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:zone}).format(new Date(iso))}, ${time(iso,zone)}`;
  const post=(path,body={},method='POST')=>api(scoped(path),{method,body});
  // One form in a window: busy state, error line, closing on success.
  function form(title,fields,submit,{label='Сохранить',wide=false,after=null}={}){
    modal(title,`<form id="ks-form" class="compact-form">${fields}<div id="ks-error" class="error" hidden></div><div class="dialog-footer"><button class="primary" type="submit">${label}</button></div></form>`,{wide});
    const f=$('#ks-form');after?.(f);
    f.onsubmit=async e=>{e.preventDefault();if(f.getAttribute('aria-busy')==='true')return;busy(f,true);clearError($('#ks-error'));
      try{const text=await submit(f.elements,f);closeModal();if(text)toast(text);}catch(error){errorBox($('#ks-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }

  // ---- Главная ----
  async function homeCard(host){
    if(!host)return;let r,s;try{[r,s]=await Promise.all([api(scoped('/kiosk/orders?status=pending')),api(scoped('/loyalty/settings'))]);}catch{host.hidden=true;return;}
    if(!host.isConnected)return;host.hidden=!s.settings.enabled&&!r.orders.length;if(host.hidden)return;
    host.innerHTML=`<div class="section-head"><h2>Каталог подарков</h2><a class="go" href="#/kiosk">${r.orders.length?`${r.orders.length}${r.nextCursor?'+':''} к выдаче`:'Открыть'}</a></div>${r.orders.length?`<ul class="session-lines">${r.orders.slice(-4).reverse().map(orderRow).join('')}</ul>`:'<p class="muted small">Заказов к выдаче нет.</p>'}`;
    bindOrders(host,()=>homeCard(host));
  }
  const orderRow=o=>`<li><button type="button" class="session-line as-button" data-order="${esc(o.id)}"><span><strong>${esc(who(o.buyer))}</strong><span class="small muted">${esc(goodsName(o))}${o.quantity>1?` × ${o.quantity}`:''}${o.categoryName?` · ${esc(o.categoryName)}`:''} · ${esc(rays(o.totalRays))}</span><span class="small muted">${ROLE[o.buyer.role]} · ${o.status==='pending'?`забрать до ${esc(when(o.reserveUntil))}`:`${ORDER_STATUS[o.status].toLowerCase()} ${esc(when(o.closedAt||o.issuedAt))}`}</span></span><span class="chev" aria-hidden="true">›</span></button></li>`;
  const bindOrders=(host,done)=>$$('[data-order]',host).forEach(b=>b.onclick=()=>openOrder(b.dataset.order,done));
  async function openOrder(id,done){
    let o;try{o=(await api(scoped(`/kiosk/orders/${id}`))).order;}catch(e){toast(e.message);return;}
    const line=(a,b)=>`<div><dt>${a}</dt><dd>${b}</dd></div>`;
    modal(`Заказ № ${o.number}`,`<dl class="detail-list">${line('Покупатель',`<a href="#/${o.buyer.role==='trainer'?'trainers':'studio-clients'}/${esc(o.buyer.id)}">${esc(who(o.buyer))}</a>, ${ROLE[o.buyer.role]}`)}${line('Товар',esc(goodsName(o)))}${line('Количество',o.quantity)}${line('Списано',esc(rays(o.totalRays)))}${line('Куплено',esc(when(o.createdAt)))}${o.status==='pending'?line('Резерв до',esc(when(o.reserveUntil))):''}${line('Статус',ORDER_STATUS[o.status])}${o.issuedBy?line('Выдал',`${esc(o.issuedBy)}, ${esc(when(o.issuedAt))}`):''}${o.closeReason?line('Причина',esc(o.closeReason)):''}</dl><div id="ks-error" class="error" hidden></div>
      ${o.status==='pending'?'<div class="dialog-footer"><button type="button" class="secondary danger" id="ks-cancel">Отменить заказ</button><button type="button" class="primary" id="ks-issue">Выдать</button></div>':o.status==='issued'?'<div class="dialog-footer"><button type="button" class="secondary" id="ks-return">Оформить возврат</button></div>':''}`);
    $('#ks-issue')?.addEventListener('click',async e=>{const b=e.currentTarget;b.disabled=true;try{await post(`/kiosk/orders/${id}/issue`);closeModal();toast('Заказ выдан.');done?.();}catch(error){errorBox($('#ks-error'),error);b.disabled=false;}});
    $('#ks-cancel')?.addEventListener('click',()=>form('Отменить заказ?',`<p>${esc(goodsName(o))}. Покупателю вернется ${esc(rays(o.totalRays))}, товар снова станет доступен.</p><label>Причина <span class="optional">необязательно</span><input name="reason" minlength="3" maxlength="500"></label>`,async el=>{const v=el.reason.value.trim();await post(`/kiosk/orders/${id}/cancel`,v?{reason:v}:{});done?.();return 'Заказ отменен, Лучи вернулись.';},{label:'Отменить заказ'}));
    $('#ks-return')?.addEventListener('click',()=>form('Возврат товара',`<p>${esc(goodsName(o))}. Покупателю вернется ${esc(rays(o.totalRays))}.</p><label>Причина<input name="reason" required minlength="3" maxlength="500"></label><label class="check-row"><input type="checkbox" name="restock" checked><span>Товар целый, вернуть его в остаток</span></label>`,async el=>{await post(`/kiosk/orders/${id}/return`,{reason:el.reason.value.trim(),restock:el.restock.checked});done?.();return 'Возврат оформлен.';},{label:'Вернуть Лучи'}));
  }

  // ---- Страница «Киоск» ----
  let stock=null;
  async function page(main,{tab='orders',order=null}={}){
    const owner=!!ctx.config.capabilities.financeReport;
    const tabs=[['orders','Заказы'],['goods','Товары'],['history','История'],...(owner?[['settings','Настройки'],['report','Отчет']]:[])];if(!tabs.some(([k])=>k===tab))tab='orders';
    main.innerHTML=`<section class="page-heading"><div><h1>Каталог подарков</h1></div></section><div class="seg seg-scroll" role="tablist">${tabs.map(([k,l])=>`<a role="tab" href="#" data-ks="${k}" aria-selected="${k===tab}">${l}</a>`).join('')}</div><div id="ks-body"></div>`;
    const show=()=>({orders,goods,history,settings,report})[tab]($('#ks-body'));
    $$('[data-ks]',main).forEach(a=>a.onclick=e=>{e.preventDefault();tab=a.dataset.ks;$$('[data-ks]',main).forEach(x=>x.setAttribute('aria-selected',String(x===a)));show();});
    show();if(order)openOrder(order,show);
  }
  async function orders(box){
    box.innerHTML='<p role="status" class="muted">Загружаем…</p>';
    let r,s;try{[r,s]=await Promise.all([api(scoped('/kiosk/orders?status=pending')),api(scoped('/loyalty/settings'))]);}catch(e){box.innerHTML=fail(e);return;}if(!box.isConnected)return;
    box.innerHTML=`${s.settings.enabled?'':`<p class="notice">${s.settings.launchOn?`«Лучи» запустятся ${esc(when(s.settings.launchedAt))}.`:'Программа «Лучи» еще не запущена.'} До запуска покупателям каталог не виден.</p>`}<section class="card"><h2 class="card-label">К выдаче${r.orders.length?` · ${r.orders.length}`:''}</h2>${r.orders.length?`<ul class="session-lines">${r.orders.slice().reverse().map(orderRow).join('')}</ul>`:'<p class="muted small">Все заказы выданы.</p>'}</section>`;
    bindOrders(box,()=>orders(box));
  }
  async function goods(box){
    box.innerHTML='<p role="status" class="muted">Загружаем…</p>';
    try{stock=await api(scoped('/kiosk/stock'));}catch(e){box.innerHTML=fail(e);return;}if(!box.isConnected)return;
    const reload=r=>{if(r?.products)stock=r;draw();},icon=p=>stock.categories.find(c=>c.id===p.categoryId)?.icon;
    const variant=(p,v)=>`<li class="ks-var"><span class="ks-var-name"><strong>${esc(v.name||'Без вариантов')}</strong><span class="small muted">${v.priceRays==null?'нет цены в Лучах':esc(rays(v.priceRays))}${p.raysOnly?'':` · ${m(v.priceMinor)}`}${v.active?'':' · снят с продажи'}</span></span>
      <span class="ks-stock">${v.stock.tracked?`<b>${v.stock.unavailable?'Недоступно':`${v.stock.available} шт.`}</b><span class="small muted">всего ${v.stock.physical}${v.stock.reserved?`, в резерве ${v.stock.reserved}`:''}</span>`:'<b class="muted">Без учета</b><span class="small muted">внесите остаток</span>'}</span>
      <span class="ks-acts"><button type="button" class="secondary small-button" data-stock="${esc(v.id)}">Остаток</button><button type="button" class="secondary small-button" data-off="${esc(v.id)}">${v.stock.unavailable?'Вернуть':'Недоступно'}</button></span></li>`;
    function draw(){
      const groups=[...stock.categories.map(c=>[c.name,stock.products.filter(p=>p.categoryId===c.id)]),['Без категории',stock.products.filter(p=>!stock.categories.some(c=>c.id===p.categoryId))]].filter(([,l])=>l.length);
      box.innerHTML=`${stock.canEdit?'<div class="action-row ks-top"><button type="button" class="primary" id="ks-new">Добавить товар</button></div>':''}${groups.map(([name,list])=>`<h2 class="lc-sub">${esc(name)}</h2>${list.map(p=>`<section class="card ks-good"><div class="ks-good-head"><span class="lc-pic ks-thumb">${productPic(p,icon(p))}</span><div><h3>${esc(p.name)}</h3><p class="small muted">${[p.hidden?'скрыт в каталоге':'',p.raysOnly?'только за Лучи':''].filter(Boolean).join(' · ')}</p></div>${stock.canEdit?`<button type="button" class="text-button" data-edit="${esc(p.id)}">Изменить</button>`:''}</div><ul class="ks-vars">${p.variants.map(v=>variant(p,v)).join('')}</ul></section>`).join('')}`).join('')||'<p class="muted">Товаров пока нет.</p>'}`;
      const find=id=>{for(const p of stock.products)for(const v of p.variants)if(v.id===id)return [p,v];return [];};
      $('#ks-new')?.addEventListener('click',()=>productForm(null,reload));
      $$('[data-edit]',box).forEach(b=>b.onclick=()=>productForm(stock.products.find(p=>p.id===b.dataset.edit),reload));
      $$('[data-stock]',box).forEach(b=>b.onclick=()=>stockForm(...find(b.dataset.stock),reload));
      $$('[data-off]',box).forEach(b=>b.onclick=async()=>{const [,v]=find(b.dataset.off);b.disabled=true;try{reload(await post(`/kiosk/items/${v.id}/availability`,{unavailable:!v.stock.unavailable},'PUT'));}catch(e){toast(e.message);b.disabled=false;}});
    }
    draw();
  }
  function stockForm(p,v,done){
    const requestKey=key();
    form(`${p.name}${v.name?` · ${v.name}`:''}`,`<p class="small muted">${v.stock.tracked?`Сейчас ${v.stock.physical} шт., в резерве ${v.stock.reserved}.`:'Учет начнется с первой записи. До этого товар продается за рубли без счета, за Лучи — недоступен.'} Напитки считайте порциями.</p>
      <label>Что произошло<select name="kind">${option('purchase','Поступление — добавить')}${option('writeoff','Списание — убрать')}${option('inventory','Пересчет — указать, сколько есть')}</select></label><label>Количество<input name="quantity" type="number" inputmode="numeric" min="0" max="99999" step="1" required></label><label id="ks-why" hidden>Причина<input name="reason" minlength="3" maxlength="500"></label>`,
      async el=>{const reason=el.reason.value.trim();done(await post(`/kiosk/items/${v.id}/stock`,{requestKey,kind:el.kind.value,quantity:Number(el.quantity.value),...(reason?{reason}:{})}));return 'Остаток обновлен.';},
      {after:f=>{f.elements.kind.onchange=()=>{const need=f.elements.kind.value!=='purchase';$('#ks-why').hidden=!need;f.elements.reason.required=need;};}});
  }
  const rub=v=>Math.round(Number(v||0)*100);
  function productForm(p,done){
    const row=v=>`<div class="ks-vrow" data-vid="${esc(v?.id||'')}"><label>Вкус, размер или цвет<input data-f="name" maxlength="80" value="${esc(v?.name||'')}" placeholder="если один — оставьте пустым"></label><label>Лучи<input data-f="rays" type="number" inputmode="decimal" min="0.01" step="0.01" value="${v?.priceRays??''}"></label><label>Цена, руб.<input data-f="rub" type="number" inputmode="decimal" min="0" step="0.01" value="${v?v.priceMinor/100:''}"></label><label>Себест., руб.<input data-f="cost" type="number" inputmode="decimal" min="0" step="0.01" value="${v?.costMinor!=null?v.costMinor/100:''}"></label><button type="button" class="text-button" data-drop>Убрать</button></div>`;
    form(p?'Изменить товар':'Новый товар',`<label>Название<input name="name" required maxlength="120" value="${esc(p?.name||'')}"></label><label>Категория<select name="cat">${option('','Без категории',!p?.categoryId)}${stock.categories.map(c=>option(c.id,c.name,c.id===p?.categoryId)).join('')}</select></label><label>Описание <span class="optional">необязательно</span><textarea name="description" rows="2" maxlength="1000">${esc(p?.description||'')}</textarea></label><label>Фото <span class="optional">${p?.photo?'загрузите новое, чтобы заменить':'необязательно'}</span><input name="photo" type="file" accept="image/*"></label>
      <fieldset class="ks-fs"><legend>Варианты и цены</legend><div id="ks-vrows">${(p?.variants||[null]).map(row).join('')}</div><button type="button" class="secondary small-button" id="ks-addv">Добавить вариант</button></fieldset>
      <label class="check-row"><input type="checkbox" name="raysOnly"${p?.raysOnly?' checked':''}><span>Только за Лучи, за рубли не продаем</span></label><label class="check-row"><input type="checkbox" name="hidden"${p?.hidden?' checked':''}><span>Скрыть в каталоге</span></label>${p?'<button type="button" class="text-button danger" id="ks-arch">Убрать в архив</button>':''}`,
      async el=>{
        const variants=$$('.ks-vrow').map(r=>{const g=k=>r.querySelector(`[data-f=${k}]`).value.trim();return {...(r.dataset.vid?{id:r.dataset.vid}:{}),name:g('name'),priceRays:g('rays')?Number(g('rays')):null,priceMinor:rub(g('rub')),costMinor:rub(g('cost')),active:true};});
        let r=await post(p?`/kiosk/products/${p.id}`:'/kiosk/products',{name:el.name.value.trim(),description:el.description.value.trim(),categoryId:el.cat.value||null,raysOnly:el.raysOnly.checked,hidden:el.hidden.checked,variants},p?'PUT':'POST');
        const file=el.photo.files[0];if(file)r=await sendPhoto(r.productId,file);
        done(r);return 'Товар сохранен.';},
      {wide:true,after:f=>{
        const drop=()=>$$('[data-drop]',f).forEach(b=>b.onclick=()=>{if($$('.ks-vrow').length>1)b.closest('.ks-vrow').remove();else toast('У товара должен остаться хотя бы один вариант.');});drop();
        $('#ks-addv').onclick=()=>{$('#ks-vrows').insertAdjacentHTML('beforeend',row(null));drop();};
        $('#ks-arch')?.addEventListener('click',async e=>{const b=e.currentTarget;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Точно убрать? История останется';return;}try{done(await api(scoped(`/kiosk/products/${p.id}`),{method:'DELETE'}));closeModal();toast('Товар в архиве.');}catch(error){errorBox($('#ks-error'),error);}});
      }});
  }
  async function sendPhoto(id,file){
    const bmp=await createImageBitmap(file).catch(()=>{throw new Error('Не удалось открыть фото. Выберите JPEG или PNG.');}),k=Math.min(1,1000/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');
    c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(bmp,0,0,c.width,c.height);
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));
    return uploadJpeg(scoped(`/kiosk/products/${id}/photo`),blob);
  }
  async function history(box){
    let mode='orders',cursor=null,q='';
    box.innerHTML='<div class="chip-row lc-chips"><button type="button" class="chip" data-h="orders" aria-pressed="true">Заказы</button><button type="button" class="chip" data-h="stock" aria-pressed="false">Движение товара</button></div><label class="search-field" id="ks-find"><span class="sr-only">Поиск</span><input type="search" placeholder="Имя, телефон, товар или номер"></label><section class="card"><ul class="session-lines" id="ks-list"></ul><button type="button" class="text-button" id="ks-next" hidden>Показать еще</button></section>';
    const move=x=>`<li class="lc-line"><span><strong>${esc(x.name)}</strong><span class="small muted">${STOCK[x.kind]}${x.orderNumber?` № ${x.orderNumber}`:''} · ${esc(when(x.createdAt))} · ${esc(x.actorName)}</span>${x.reason?`<span class="small muted">${esc(x.reason)}</span>`:''}</span><span class="lc-delta">${x.physicalDelta?`${x.physicalDelta>0?'+':'−'}${Math.abs(x.physicalDelta)} шт.`:x.reservedDelta?`резерв ${x.reservedDelta>0?'+':'−'}${Math.abs(x.reservedDelta)}`:'0'}<span class="small muted">осталось ${x.physicalAfter}</span></span></li>`;
    const load=async more=>{const list=$('#ks-list'),p=new URLSearchParams(more&&cursor?{cursor}:{});if(mode==='orders'&&q)p.set('q',q);
      try{const r=await api(scoped(`/kiosk/${mode==='orders'?'orders':'stock-moves'}?${p}`));if(!list.isConnected)return;const html=(r.orders?r.orders.filter(o=>o.status!=='pending'||q).map(orderRow):r.moves.map(move)).join('');if(!more)list.innerHTML='';list.insertAdjacentHTML('beforeend',html||(more?'':'<li class="muted small">Пока пусто.</li>'));cursor=r.nextCursor;$('#ks-next').hidden=!cursor;bindOrders(list,()=>load(false));}catch(e){list.innerHTML=`<li>${fail(e)}</li>`;}};
    let timer;$('#ks-find input').oninput=e=>{clearTimeout(timer);timer=setTimeout(()=>{q=e.target.value.trim();load(false);},250);};
    $('#ks-next').onclick=()=>load(true);$$('[data-h]',box).forEach(b=>b.onclick=()=>{mode=b.dataset.h;cursor=null;$('#ks-find').hidden=mode!=='orders';$$('[data-h]',box).forEach(x=>x.setAttribute('aria-pressed',String(x===b)));load(false);});load(false);
  }

  // ---- Владелец ----
  async function settings(box){
    box.innerHTML='<p role="status" class="muted">Загружаем…</p>';
    let s,pr;try{[s,pr,stock]=await Promise.all([api(scoped('/loyalty/settings')).then(r=>r.settings),api(scoped('/loyalty/privileges')).then(r=>r.privileges),api(scoped('/kiosk/stock'))]);}catch(e){box.innerHTML=fail(e);return;}if(!box.isConnected)return;
    const today=dateKey(new Date(),zone);
    box.innerHTML=`<section class="card"><h2 class="card-label">Программа «Лучи»</h2><p>${s.enabled?`Работает с ${esc(when(s.launchedAt))}.`:s.launchOn?`Запустится ${esc(when(s.launchedAt))}.`:'Еще не запущена.'}</p>${s.enabled?`<p class="small muted">Прежний кэшбэк заморожен в этот момент: ${m(s.frozenCashbackMinor)} у ${s.frozenWallets} ${plural(s.frozenWallets,'тренера','тренеров','тренеров')}. Новый не начисляется, накопленным можно платить за аренду.</p>`:''}
      <form id="ks-prog" class="compact-form">${s.enabled?'':`<label>Дата запуска<input type="date" name="launchOn" min="${today}" value="${s.launchOn||''}"></label><p class="small muted">С этого дня вместо кэшбэка начисляются Лучи. После запуска дату изменить нельзя.</p>`}<div class="two-fields"><label>Тренеру, % от оплаты<input name="percent" type="number" inputmode="decimal" min="0" max="20" step="0.1" required value="${s.trainerPercent}"></label><label>Клиенту, Лучей за час<input name="hour" type="number" inputmode="decimal" min="0" max="1000" step="0.01" required value="${s.clientRaysPerHour}"></label></div><label>Держать заказ, часов<input name="reserve" type="number" inputmode="numeric" min="1" max="720" step="1" required value="${s.reserveHours}"></label><p class="small muted">Изменения действуют на будущие начисления и заказы.</p><div id="ks-perr" class="error" hidden></div><button class="primary" type="submit">Сохранить</button></form></section>
      <section class="card"><div class="card-head-row"><h2 class="card-label">Привилегии тренеров</h2><button type="button" class="text-button" id="ks-pnew">Добавить</button></div><ul class="session-lines">${pr.map(p=>`<li><button type="button" class="session-line as-button" data-pr="${esc(p.id)}"><span><strong>${esc(p.name)} −${num(p.percent)}%</strong><span class="small muted">${esc(rays(p.priceRays))} · ${p.validDays?`${p.validDays} дн.`:'без срока'}${p.active?'':' · не продается'}</span></span><span class="chev" aria-hidden="true">›</span></button></li>`).join('')||'<li class="muted small">Пока нет.</li>'}</ul></section>
      <section class="card"><div class="card-head-row"><h2 class="card-label">Категории</h2><button type="button" class="text-button" id="ks-cnew">Добавить</button></div><ul class="session-lines">${stock.categories.map(c=>`<li><button type="button" class="session-line as-button" data-cat="${esc(c.id)}"><span class="ks-cat">${lcIcon(c.icon,22)}<strong>${esc(c.name)}</strong></span><span class="chev" aria-hidden="true">›</span></button></li>`).join('')}</ul></section>`;
    $('#ks-prog').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,el=f.elements,launch=el.launchOn?.value||null;
      if(launch===today&&!s.enabled&&!confirm('Запустить «Лучи» сейчас? Кэшбэк перестанет начисляться, отменить запуск будет нельзя.'))return;
      busy(f,true);clearError($('#ks-perr'));try{await post('/loyalty/settings',{trainerPercent:Number(el.percent.value),clientRaysPerHour:Number(el.hour.value),reserveHours:Number(el.reserve.value),...(!s.enabled&&launch!==s.launchOn?{launchOn:launch}:{})},'PATCH');toast('Сохранено.');settings(box);}catch(error){errorBox($('#ks-perr'),error);if(f.isConnected)busy(f,false);}};
    const privForm=p=>form(p?'Изменить привилегию':'Новая привилегия',`<label>Название<input name="name" required minlength="2" maxlength="80" value="${esc(p?.name||'')}"></label><label>Описание<input name="description" maxlength="500" value="${esc(p?.description||'')}" placeholder="На одно бронирование любого зала"></label><div class="two-fields"><label>Скидка на аренду, %<input name="percent" type="number" inputmode="decimal" min="0.01" max="100" step="0.01" required value="${p?.percent??''}"></label><label>Цена, Лучей<input name="price" type="number" inputmode="decimal" min="0.01" step="0.01" required value="${p?.priceRays??''}"></label></div><label>Срок, дней <span class="optional">пусто — без срока</span><input name="days" type="number" inputmode="numeric" min="1" max="3650" step="1" value="${p?.validDays??''}"></label><fieldset class="ks-fs"><legend>Залы (ничего не выбрано — любой)</legend>${ctx.config.rooms.filter(r=>r.active).map(r=>`<label class="check-row"><input type="checkbox" name="room" value="${esc(r.code)}"${p?.roomCodes?.includes(r.code)?' checked':''}><span>${esc(r.name)}</span></label>`).join('')}</fieldset><label class="check-row"><input type="checkbox" name="active"${!p||p.active?' checked':''}><span>Продается в каталоге</span></label><p class="small muted">У купленных купонов условия не меняются.</p>${p?'<button type="button" class="text-button danger" id="ks-pdel">Убрать привилегию</button>':''}`,
      async (el,f)=>{const roomCodes=$$('[name=room]:checked',f).map(x=>x.value);await post(p?`/loyalty/privileges/${p.id}`:'/loyalty/privileges',{name:el.name.value.trim(),description:el.description.value.trim(),percent:Number(el.percent.value),priceRays:Number(el.price.value),validDays:el.days.value?Number(el.days.value):null,roomCodes:roomCodes.length?roomCodes:null,active:el.active.checked},p?'PUT':'POST');settings(box);return 'Сохранено.';},
      {after:()=>$('#ks-pdel')?.addEventListener('click',async()=>{try{await api(scoped(`/loyalty/privileges/${p.id}`),{method:'DELETE'});closeModal();settings(box);}catch(e){errorBox($('#ks-error'),e);}})});
    const catForm=c=>form(c?'Изменить категорию':'Новая категория',`<label>Название<input name="name" required minlength="2" maxlength="80" value="${esc(c?.name||'')}"></label><label>Значок<select name="icon">${ICONS.map(([k,l])=>option(k,l,k===(c?.icon||'box'))).join('')}</select></label>${c?'<button type="button" class="text-button danger" id="ks-cdel">Удалить категорию</button>':''}`,
      async el=>{await post(c?`/kiosk/categories/${c.id}`:'/kiosk/categories',{name:el.name.value.trim(),icon:el.icon.value},c?'PUT':'POST');settings(box);return 'Сохранено.';},
      {after:()=>$('#ks-cdel')?.addEventListener('click',async()=>{try{await api(scoped(`/kiosk/categories/${c.id}`),{method:'DELETE'});closeModal();settings(box);}catch(e){errorBox($('#ks-error'),e);}})});
    $('#ks-pnew').onclick=()=>privForm(null);$$('[data-pr]',box).forEach(b=>b.onclick=()=>privForm(pr.find(p=>p.id===b.dataset.pr)));
    $('#ks-cnew').onclick=()=>catForm(null);$$('[data-cat]',box).forEach(b=>b.onclick=()=>catForm(stock.categories.find(c=>c.id===b.dataset.cat)));
  }
  async function report(box){
    const today=dateKey(new Date(),zone);let from=`${today.slice(0,8)}01`,to=today;
    const line=(a,b,hint='')=>`<div class="fx-line"><span>${a}${hint?`<span class="small muted">${hint}</span>`:''}</span><strong>${b}</strong></div>`;
    const draw=async()=>{
      let r;try{r=await api(scoped(`/loyalty/analytics?${new URLSearchParams({from,to})}`));}catch(e){box.innerHTML=fail(e);return;}if(!box.isConnected)return;
      box.innerHTML=`<div class="fin-grid occ-dates"><label>С<input type="date" id="ks-from" value="${from}"></label><label>По<input type="date" id="ks-to" value="${to}"></label></div>
        <section class="card"><h2 class="card-label">Лучи</h2>${line('Начислено тренерам',num(r.rays.accruedTrainers))}${line('Начислено клиентам',num(r.rays.accruedClients))}${line('Корректировки',num(r.rays.adjusted))}${line('Потрачено',num(r.rays.spent))}${line('Возвращено за отмены',num(r.rays.returned))}${line('Не использовано',num(r.rays.unused),`сейчас, у ${r.rays.holders} ${plural(r.rays.holders,'человека','человек','человек')}`)}</section>
        <section class="card"><h2 class="card-label">Товары за Лучи</h2>${line('Куплено',`${r.goods.bought} шт.`,`${r.goods.orders} ${plural(r.goods.orders,'заказ','заказа','заказов')}, ${rays(r.goods.boughtRays)}`)}${line('Выдано',`${r.goods.issued} шт.`)}${line('Себестоимость выданного',m(r.goods.issuedCostMinor))}${r.goods.byProduct.map(p=>line(esc(p.name),`${p.quantity} шт.`,`${rays(p.rays)} · ${m(p.costMinor)}`)).join('')}</section>
        <section class="card"><h2 class="card-label">Продажи за рубли</h2>${line('Итого',m(r.sales.totalMinor),`${r.sales.quantity} шт.`)}${r.sales.byProduct.map(p=>line(esc(p.name),m(p.totalMinor),`${p.quantity} шт.`)).join('')}</section>
        <section class="card"><h2 class="card-label">Купоны на аренду</h2>${line('Куплено',r.coupons.bought,rays(r.coupons.rays))}${line('Использовано',r.coupons.used)}${line('Скидка по купонам',m(r.coupons.discountMinor))}</section>
        <section class="card"><h2 class="card-label">Остатки сейчас</h2>${r.stock.map(s=>line(esc(s.name),`${s.available} шт.`,s.reserved?`всего ${s.physical}, в резерве ${s.reserved}`:'')).join('')||'<p class="muted small">Учет остатков еще не начат.</p>'}</section>`;
      const change=()=>{const a=$('#ks-from').value,b=$('#ks-to').value;if(a&&b&&a<=b){from=a;to=b;draw();}};$('#ks-from').onchange=change;$('#ks-to').onchange=change;
    };
    box.innerHTML='<p role="status" class="muted">Считаем…</p>';draw();
  }

  // ---- Вкладка «Лучи» в карточке тренера и клиента ----
  async function memberTab(host,userId){
    host.innerHTML='<p role="status" class="muted">Загружаем…</p>';
    let r,o;try{[r,o]=await Promise.all([api(scoped(`/loyalty/members/${userId}`)),api(scoped(`/kiosk/orders?${new URLSearchParams({userId,status:'pending'})}`))]);}catch(e){host.innerHTML=fail(e);return;}if(!host.isConnected)return;
    if(!r.enabled){host.innerHTML='<section class="card"><p class="muted">Программа «Лучи» еще не запущена.</p></section>';return;}
    const again=()=>memberTab(host,userId);
    host.innerHTML=`<section class="card lc-balance"><div><h2>Лучи</h2><p class="lc-sum">${num(r.balance)}</p></div><div class="action-row"><button type="button" class="primary" id="ks-spend">Списать Лучи на товар</button>${r.canAdjust?'<button type="button" class="secondary" id="ks-adj">Корректировка</button>':''}</div></section>
      ${o.orders.length?`<section class="card"><h2 class="card-label">Ждут выдачи</h2><ul class="session-lines">${o.orders.map(orderRow).join('')}</ul></section>`:''}<h2 class="lc-sub">История</h2><div id="ks-hist"></div>`;
    bindOrders(host,again);mountHistory($('#ks-hist'),`/loyalty/members/${userId}/history`,{zone,staff:true});
    $('#ks-adj')?.addEventListener('click',()=>{const requestKey=key();form('Корректировка Лучей',`<div class="seg-choice"><label class="check-row"><input type="radio" name="dir" value="1" checked><span>Начислить</span></label><label class="check-row"><input type="radio" name="dir" value="-1"><span>Списать</span></label></div><label>Сколько Лучей<input name="amount" type="number" inputmode="decimal" min="0.01" max="1000000" step="0.01" required></label><label>Причина<input name="reason" required minlength="3" maxlength="500"></label><p class="small muted">Причину увидит ${ROLE[r.member.role]}.</p>`,async el=>{await post(`/loyalty/members/${userId}/adjustments`,{requestKey,delta:Number(el.amount.value)*Number(el.dir.value),reason:el.reason.value.trim()});again();return 'Баланс изменен.';});});
    $('#ks-spend').onclick=async()=>{
      let s;try{s=await api(scoped('/kiosk/stock'));}catch(e){toast(e.message);return;}
      const items=s.products.flatMap(p=>p.variants.filter(v=>v.active&&v.priceRays!=null&&v.stock.tracked&&!v.stock.unavailable&&v.stock.available>0).map(v=>({...v,title:`${p.name}${v.name?` · ${v.name}`:''}`}))),requestKey=key();
      if(!items.length){toast('Сейчас нет товаров, доступных за Лучи.');return;}
      form('Списать Лучи на товар',`<p class="small muted">Товар выдается сразу, без резерва. На балансе ${esc(rays(r.balance))}.</p><label>Товар<select name="item">${items.map(v=>option(v.id,`${v.title} — ${num(v.priceRays)} (${v.stock.available} шт.)`)).join('')}</select></label><label>Количество<input name="quantity" type="number" inputmode="numeric" min="1" max="99" step="1" value="1" required></label><p id="ks-total" aria-live="polite"></p>`,async el=>{const x=await post('/kiosk/issues',{requestKey,userId,itemId:el.item.value,quantity:Number(el.quantity.value)});again();return `Списано ${rays(x.order.totalRays)}.`;},
        {label:'Списать и выдать',after:f=>{const calc=()=>{const v=items.find(x=>x.id===f.elements.item.value),t=v.priceRays*Number(f.elements.quantity.value||0);$('#ks-total').textContent=t>r.balance?`Не хватает ${rays(t-Math.max(0,r.balance))}.`:`Спишется ${rays(t)}, останется ${rays(r.balance-t)}.`;f.querySelector('[type=submit]').disabled=t>r.balance;};f.elements.item.onchange=calc;f.elements.quantity.oninput=calc;calc();}});
    };
  }
  return {homeCard,page,memberTab,openOrder};
}
