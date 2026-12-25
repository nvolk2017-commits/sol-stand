import {esc,money,statusText,paymentText,methodText} from './ui.js';

// Дополнение №3 §7: the audit log in plain Russian — who, when, what changed
// and «было → стало». Only known fields are shown; ids, service fields and
// raw values never reach the screen.
const ROLE={owner:'Владелец',administrator:'Администратор',trainer:'Тренер',client:'Клиент'};
const SUB_STATUS={active:'Действует',pending:'Ожидает оплаты',cancelled:'Отменен',frozen:'Заморожен',expired:'Истек',used:'Израсходован',not_started:'Не начат'};
const ACCOUNT_STATUS={active:'Активен',blocked:'Заблокирован',invited:'Приглашен'};
const SOURCE={yclients:'YCLIENTS',app:'Приложение',staff:'Администратор',widget:'Сайт',transfer:'Перенос'};
const PERMISSIONS={'payment.confirm_cash':'Прием оплат и возвратов','payment.defer':'Оставлять «К оплате»','finance.aggregate.read':'Выручка и платежи за любой период',
  'audit.read':'Журнал действий','team.manage':'Тренеры: приглашения и блокировка','settings.manage':'Настройки студии'};
const PURPOSE={booking:'Аренда',subscription:'Абонемент',wallet:'Депозит'};

const yesNo=v=>v===true?'Да':v===false?'Нет':'';
const plain=v=>v==null||v===''?'':String(v);
const count=v=>Number.isFinite(Number(v))&&v!==null&&v!==''?String(Number(v)):'';
const minutes=v=>count(v)?`${Number(v)} мин.`:'';
const hours=v=>count(v)?`${String(Math.round(Number(v)/6)/10).replace('.',',')} ч`:'';
const rub=v=>v==null||v===''||!Number.isFinite(Number(v))?'':money(Number(v));
const pick=map=>v=>v==null||v===''?'':map[v]||'';

export function createAuditFormat(zone){
  const dateTime=v=>{const d=new Date(v);return v&&!Number.isNaN(d.getTime())?new Intl.DateTimeFormat('ru-RU',{timeZone:zone,day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(d):'';};
  const date=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')?new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${v}T12:00:00Z`)):dateTime(v);
  const FIELDS={
    status:['Статус',v=>statusText[v]||SUB_STATUS[v]||ACCOUNT_STATUS[v]||''],
    paymentStatus:['Оплата',pick(paymentText)],
    trainerName:['Тренер',plain],guestName:['Арендатор без аккаунта',plain],guestPhone:['Телефон',plain],
    roomName:['Зал',plain],room:['Зал',plain],
    startsAt:['Начало',dateTime],endsAt:['Окончание',dateTime],
    durationMinutes:['Длительность',minutes],pricedDurationMinutes:['Длительность по тарифу',minutes],
    clientCount:['Клиентов',count],
    amountMinor:['Сумма',rub],priceMinor:['Цена',rub],listPriceMinor:['Цена по прайсу',rub],
    discountMinor:['Скидка',rub],chargeMinor:['Сумма к оплате',rub],paidMinor:['Оплачено',rub],
    balanceDueMinor:['Осталось оплатить',rub],refundDueMinor:['К возврату',rub],
    lateChangeFeeMinor:['Удержание за поздний перенос',rub],depositMinor:['Остаток депозита',rub],
    feeMinor:['Удержание',rub],
    method:['Способ',pick(methodText)],purpose:['Назначение',pick(PURPOSE)],
    notes:['Комментарий',plain],note:['Комментарий',plain],
    cancellationReason:['Причина отмены',plain],staffNote:['Внутренний комментарий',plain],debtMinor:['Долг',rub],expiresOn:['Действует до',v=>v?new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${v}T12:00:00Z`)):''],penaltyWaived:['Без удержания',yesNo],
    penaltyWaiverReason:['Причина без удержания',plain],reason:['Причина',plain],
    source:['Источник',pick(SOURCE)],
    name:['Название',plain],phone:['Телефон',plain],
    remainingMinutes:['Осталось',hours],usedMinutes:['Использовано',hours],creditMinutes:['Часов в абонементе',hours],
    startsOn:['Действует с',date],expiresOn:['Действует до',date],
    freezeDaysUsed:['Дней заморозки использовано',count],
    hidden:['Скрыт из каталога',yesNo],catalogVisible:['Виден в каталоге',yesNo],
    added:['Добавлено клиентов',count],removed:['Убрано',v=>typeof v==='number'?count(v):''],total:['Всего клиентов',count],
    repeatWeeks:['Повтор, недель',count],
    expiresAt:['Действует до',dateTime],maxUses:['Число регистраций',count],
    length:['Длина заметки, символов',count],
    target:['Куда вернуть',v=>({card:'На карту',deposit:'На депозит'})[v]||''],
    subscription:['Абонемент',v=>v&&typeof v==='object'?plain(v.name):''],
    lateChange:['Поздний перенос',v=>v&&typeof v==='object'?(v.waived?'Без удержания':`Удержание ${rub(v.feeMinor)}`):''],
  };
  const show=(k,v)=>{if(PERMISSIONS[k])return yesNo(v)?(v?'Разрешено':'Запрещено'):'';const f=FIELDS[k];return f?f[1](v):'';};
  const label=k=>PERMISSIONS[k]||FIELDS[k]?.[0]||'';
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

  // What the entry is about: «MAT 1 · 22 октября 2026, 10:00 · Анна».
  function subject(e){
    const x=e.after&&typeof e.after==='object'?{...e.before,...e.after}:e.before||{};
    // ТЗ 16.11.2026: a trainer is always «Имя · 4 цифры».
    const p4=x.trainerPhone4||e.entityPhone4,trainer=x.trainerName?`${x.trainerName}${p4?` · ${p4}`:''}`:x.guestName;
    const entity=e.entityName&&e.entityName!==e.actorName?`${e.entityName}${e.entityPhone4?` · ${e.entityPhone4}`:''}`:'';
    return [entity,x.roomName||x.room,x.startsAt?dateTime(x.startsAt):'',trainer,x.name&&e.entityType==='subscription'?x.name:''].filter(Boolean).join(' · ');
  }
  function changes(before,after){
    const b=before&&typeof before==='object'?before:{},a=after&&typeof after==='object'?after:{};
    const rows=[];
    for(const k of [...new Set([...Object.keys(b),...Object.keys(a)])]){
      if(!label(k)||(k in b&&k in a&&same(b[k],a[k])))continue;
      const was=k in b?show(k,b[k]):'',now=k in a?show(k,a[k]):'';
      if(!was&&!now)continue;
      // A field given with the action (a reason, a flag) is a fact, not a change.
      rows.push(k in b&&k in a?{label:label(k),was,now}:{label:label(k),now:now||was});
    }
    return rows;
  }
  function actor(e){const role=e.actorRoles.includes('owner')?'owner':e.actorRoles.includes('administrator')?'administrator':e.actorRoles[0];
    return `${e.actorName}${e.actorPhone4?` · ${e.actorPhone4}`:''}${role&&ROLE[role]?` · ${ROLE[role]}`:''}`;}
  function entry(e){
    const rows=changes(e.before,e.after),about=subject(e);
    const line=r=>`<div><dt>${esc(r.label)}</dt><dd>${'was' in r?`${esc(r.was||'—')} → <strong>${esc(r.now||'—')}</strong>`:esc(r.now)}</dd></div>`;
    const head=rows.filter(r=>'was' in r).slice(0,2).map(r=>`${r.label}: ${r.was||'—'} → ${r.now||'—'}`).join(' · ');
    return `<li><div class="entry-row"><strong>${esc(e.label)}</strong><span class="small muted">${esc(dateTime(e.createdAt))}</span></div>
      <div class="small muted">${esc(actor(e))}${about?` · ${esc(about)}`:''}</div>${head?`<p class="audit-head small">${esc(head)}</p>`:''}
      ${rows.length?`<details><summary>Подробнее</summary><dl class="detail-list audit-diff">${rows.map(line).join('')}</dl></details>`:''}</li>`;
  }
  return {entry,changes,actor};
}
