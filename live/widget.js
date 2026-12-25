// Public website widget: published rooms, prices and free time. Read-only;
// choosing a time opens the application in a new tab for sign-in and booking.
const root = document.querySelector('#widget');
const token = (location.hash.match(/(?:^#|&)r=([A-Za-z0-9_-]{43})/) || [])[1] || '';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const state = { catalog: null, room: '', date: '', duration: 0, clients: 1, generation: 0 };

async function get(path) {
  const response = await fetch(`/api/v1/public/widget${path}`, { headers: { Accept: 'application/json' }, cache: 'no-store', credentials: 'omit' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Расписание временно недоступно.');
  return data;
}
const money = minor => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: state.catalog.currencyCode, maximumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100);
const durationLabel = minutes => { const h = Math.floor(minutes / 60), m = minutes % 60; return h ? `${h} ч${m ? ` ${m} мин` : ''}` : `${m} мин`; };
function localDate(offsetDays) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: state.catalog.studio.timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(Date.now() + offsetDays * 86400000));
  return ['year', 'month', 'day'].map(type => parts.find(p => p.type === type).value).join('-');
}
const dayLabel = date => {
  const d = new Date(`${date}T12:00:00Z`);
  return { weekday: new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone: 'UTC' }).format(d),
    day: new Intl.DateTimeFormat('ru-RU', { day: 'numeric', timeZone: 'UTC' }).format(d),
    month: new Intl.DateTimeFormat('ru-RU', { month: 'short', timeZone: 'UTC' }).format(d) };
};
const services = () => state.catalog.services.filter(s => s.roomCode === state.room).map(dated).sort((a, b) => a.durationMinutes - b.durationMinutes);
const service = () => services().find(s => s.durationMinutes === state.duration);
// Rooms whose price grows with each client (MAT 1, MAT 2) let the trainer choose how many clients come.
// ТЗ 25.12.2026: a price set for a later date is shown for the days it applies to.
const dated = s => (s?.next && state.date >= s.next.date ? { ...s, amountMinor: s.next.amountMinor, additionalClientAmountMinor: s.next.additionalClientAmountMinor } : s);
const clientChoice = s => Boolean(s && s.additionalClientAmountMinor > 0 && s.maxPartySize > s.minPartySize);
const extraFor = (s, clients) => s?.additionalClientAmountMinor ? (Math.max(0, clients - (s.basePartySize || 1)) - Math.max(0, s.minPartySize - (s.basePartySize || 1))) * s.additionalClientAmountMinor : 0;
const priceFor = (s, amountMinor, clients = state.clients) => (amountMinor == null ? null : amountMinor + (clientChoice(s) ? extraFor(s, clients) : 0));
const clientsLabel = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'клиент' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'клиента' : 'клиентов'}`;

function bookingUrl(slot) {
  const params = new URLSearchParams({ room: state.room, date: state.date, duration: String(state.duration), start: slot.startsAt, clients: String(state.clients) });
  if (token) params.set('r', token);
  return `${location.origin}/app.html#/book?${params}`;
}

function render() {
  // Re-rendering replaces the controls; keep keyboard focus on the chosen one.
  const focused = document.activeElement?.matches?.('input[type="radio"]') ? `input[name="${document.activeElement.name}"]:checked` : '';
  const { catalog } = state, rooms = catalog.rooms, current = service();
  const days = Array.from({ length: 14 }, (_, i) => localDate(i));
  root.innerHTML = `<header class="widget-head"><img class="widget-logo" src="/sol-stand/icons/sol-logo.svg" alt="SÕL" width="87" height="44"><div><p class="eyebrow">АРЕНДА ЗАЛОВ ДЛЯ ТРЕНЕРОВ</p></div></header>
  <fieldset class="rooms"><legend>Зал</legend><div class="room-list">${rooms.map(room => {
    const from = state.catalog.services.filter(s => s.roomCode === room.code && s.amountMinor != null).map(dated).sort((a, b) => a.durationMinutes - b.durationMinutes)[0];
    return `<label class="room${room.code === state.room ? ' selected' : ''}"><input type="radio" name="room" value="${esc(room.code)}"${room.code === state.room ? ' checked' : ''}>${room.imageUrl ? `<img src="${esc(room.imageUrl)}" alt="" loading="lazy">` : ''}<span class="room-name">${esc(room.name)}</span>${from ? `<span class="room-price">от ${money(from.amountMinor)} · ${durationLabel(from.durationMinutes)}</span>` : ''}</label>`;
  }).join('')}</div></fieldset>
  <fieldset><legend>День</legend><div class="days" role="radiogroup">${days.map(date => { const l = dayLabel(date);
    return `<label class="day${date === state.date ? ' selected' : ''}"><input type="radio" name="date" value="${date}"${date === state.date ? ' checked' : ''}><span class="weekday">${esc(l.weekday)}</span><span class="day-number">${esc(l.day)}</span><span class="month">${esc(l.month)}</span></label>`; }).join('')}</div></fieldset>
  <fieldset><legend>Длительность</legend><div class="chips">${services().map(s => `<label class="chip${s.durationMinutes === state.duration ? ' selected' : ''}"><input type="radio" name="duration" value="${s.durationMinutes}"${s.durationMinutes === state.duration ? ' checked' : ''}>${durationLabel(s.durationMinutes)}${s.amountMinor != null ? ` · ${money(priceFor(s, s.amountMinor))}` : ''}</label>`).join('')}</div></fieldset>
  ${clientChoice(current) ? `<fieldset><legend>Клиентов на занятии</legend><div class="chips">${Array.from({ length: current.maxPartySize - current.minPartySize + 1 }, (_, k) => current.minPartySize + k).map(n => `<label class="chip${n === state.clients ? ' selected' : ''}"><input type="radio" name="clients" value="${n}"${n === state.clients ? ' checked' : ''}>${clientsLabel(n)}</label>`).join('')}</div></fieldset>` : ''}
  <section class="slots-section" aria-labelledby="slots-title"><h2 id="slots-title">Начало аренды</h2><div id="slots" class="slots"><p class="widget-status" role="status">Ищем свободное время…</p></div></section>
  <footer class="widget-foot"><p>${current ? `Цена за ${current.minPartySize === 1 ? '1 клиента' : `${current.minPartySize} клиентов`}${current.additionalClientAmountMinor ? `, каждый следующий +${money(current.additionalClientAmountMinor)}` : ''}${current.maxPartySize > 1 ? `, до ${current.maxPartySize} клиентов` : ''}. ` : ''}${catalog.onlinePayments ? 'Оплата онлайн в приложении или в студии.' : 'Оплата в студии.'} ${catalog.bufferMinutes?`Между арендами ${catalog.bufferMinutes} мин на подготовку зала.`:'Последние 5 минут каждой брони — на освобождение и проверку зала.'}</p><a class="login-link" href="${location.origin}/app.html${token ? `#/book?r=${token}` : ''}" target="_blank" rel="noopener">Войти или зарегистрироваться ↗</a></footer>`;
  for (const input of root.querySelectorAll('input[name="room"]')) input.onchange = () => { state.room = input.value; pickDuration(); pickClients(); render(); };
  for (const input of root.querySelectorAll('input[name="date"]')) input.onchange = () => { state.date = input.value; render(); };
  for (const input of root.querySelectorAll('input[name="duration"]')) input.onchange = () => { state.duration = Number(input.value); pickClients(); render(); };
  for (const input of root.querySelectorAll('input[name="clients"]')) input.onchange = () => { state.clients = Number(input.value); render(); };
  // Scroll only the day strip: scrollIntoView would also move the host page.
  const strip = root.querySelector('.days'), chosen = strip?.querySelector('.selected');
  if (strip && chosen) strip.scrollLeft = Math.max(0, chosen.offsetLeft - strip.offsetLeft - 8);
  if (focused) root.querySelector(focused)?.focus({ preventScroll: true });
  loadSlots();
}

function pickClients() {
  const s = service();
  if (!clientChoice(s)) { state.clients = s?.minPartySize || 1; return; }
  state.clients = Math.min(s.maxPartySize, Math.max(s.minPartySize, state.clients));
}
function pickDuration() {
  const list = services();
  if (!list.some(s => s.durationMinutes === state.duration)) state.duration = (list.find(s => s.durationMinutes === 55) || list[0])?.durationMinutes || 0;
}

async function loadSlots() {
  const generation = ++state.generation, target = root.querySelector('#slots');
  if (!state.duration) { target.innerHTML = '<p class="widget-status">Для этого зала нет доступных форматов.</p>'; return; }
  try {
    const result = await get(`/availability?${new URLSearchParams({ date: state.date, roomCode: state.room, durationMinutes: String(state.duration) })}`);
    if (generation !== state.generation) return;
    target.innerHTML = result.slots.length ? result.slots.map(slot => `<a class="slot" href="${esc(bookingUrl(slot))}" target="_blank" rel="noopener" aria-label="Забронировать на ${esc(slot.label)}"><span>${esc(slot.label)}</span>${slot.amountMinor != null ? `<small>${money(priceFor(service(), slot.amountMinor))}</small>` : ''}</a>`).join('')
      : '<div class="empty"><strong>Свободного времени нет</strong><p>Выберите другой день, зал или длительность.</p></div>';
  } catch (error) {
    if (generation === state.generation) target.innerHTML = `<p class="widget-error" role="alert">${esc(error.message)}</p><button type="button" class="retry">Повторить</button>`;
    target.querySelector('.retry')?.addEventListener('click', loadSlots);
  }
}

async function start() {
  try {
    state.catalog = await get('/catalog');
    if (!state.catalog.rooms.length) throw new Error('Залы пока не опубликованы.');
    state.room = state.catalog.rooms[0].code; state.date = localDate(0); pickDuration(); pickClients();
    root.removeAttribute('aria-busy');
    render();
  } catch (error) {
    root.removeAttribute('aria-busy');
    root.querySelector('.widget-status').outerHTML = `<p class="widget-error" role="alert">${esc(error.message)}</p>`;
  }
}
start();
