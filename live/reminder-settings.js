import {api,scoped} from './api.js';
import {$,$$,esc,toast,errorBox,clearError,busy,option} from './ui.js';

// ТЗ 03.11.2026 «Настройки студии → Уведомления»: applies to every trainer of the studio.
const UNITS=[['1','минут'],['60','часов'],['1440','дней']];
const split=m=>m%1440===0?{value:m/1440,unit:1440}:m%60===0?{value:m/60,unit:60}:{value:m,unit:1};

export async function mountReminders(panel){
  panel.innerHTML='<p role="status">Загружаем…</p>';
  let data;try{data=await api(scoped('/reminder-settings'));}catch(e){panel.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
  let rows=data.offsets.map(split);
  const paint=()=>{
    panel.innerHTML=`<section class="paper-card"><h2>Напоминания о бронировании</h2><p class="small muted">Настройте, за какое время до начала бронирования тренер получит автоматическое напоминание</p>
      <form id="reminder-form" class="compact-form"><label class="check-row"><input type="checkbox" name="enabled" ${data.enabled?'checked':''}><span>Напоминания включены</span></label>
      <div id="reminder-rows">${rows.map((r,i)=>`<div class="reminder-row" data-i="${i}"><span class="muted">За</span><input type="number" min="1" step="1" inputmode="numeric" data-f="value" value="${r.value}" aria-label="Значение" required><select data-f="unit" aria-label="Единица">${UNITS.map(([v,l])=>option(v,l,Number(v)===r.unit)).join('')}</select><button type="button" class="round-btn" data-del="${i}" aria-label="Удалить напоминание">×</button></div>`).join('')}</div>
      <button type="button" class="text-button" id="reminder-add">+ Добавить напоминание</button><div class="error" id="reminder-error" hidden></div><button class="primary" type="submit">Сохранить изменения</button></form></section>`;
    const f=$('#reminder-form');
    const collect=()=>{rows=$$('.reminder-row',f).map(x=>({value:Number(x.querySelector('[data-f=value]').value),unit:Number(x.querySelector('[data-f=unit]').value)}));data.enabled=f.elements.enabled.checked;};
    $$('[data-del]',f).forEach(b=>b.onclick=()=>{collect();rows.splice(Number(b.dataset.del),1);paint();});
    $('#reminder-add').onclick=()=>{collect();rows.push({value:1,unit:60});paint();};
    f.onsubmit=async e=>{e.preventDefault();collect();clearError($('#reminder-error'));const offsets=rows.map(r=>r.value*r.unit);
      if(new Set(offsets).size!==offsets.length){errorBox($('#reminder-error'),new Error('Одно и то же время указано дважды.'));return;}
      busy(f,true);try{data=await api(scoped('/reminder-settings'),{method:'PUT',body:{enabled:data.enabled,offsets}});rows=data.offsets.map(split);toast('Настройки сохранены.');paint();}catch(error){errorBox($('#reminder-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  };
  paint();
}
