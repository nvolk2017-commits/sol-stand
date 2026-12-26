// Runs before the app: the clock of the stand, the bridge to the worker and the strip on top.
(() => {
  const BUILD = '86aac5172e', START = Date.parse('2026-12-26T09:00:00.000Z'), BASE = new URL('.', document.currentScript.src).href, R = Date;
  const PEOPLE = {"trainer":"Тренер · Алиса","trainer2":"Тренер · Марк","trainer3":"Тренер · Соня","trainer4":"Тренер · Лев","trainer5":"Тренер · Ева","trainer6":"Тренер · Дина","client":"Клиент · Вера","admin":"Администратор","owner":"Владелец"}, key = n => `sol-stand:${n}`, load = n => { try { return localStorage.getItem(key(n)); } catch { return null; } }, save = (n, v) => { try { if (v === null) localStorage.removeItem(key(n)); else localStorage.setItem(key(n), v); } catch {} };
  const fresh = load('build') !== BUILD; if (fresh) { save('offset', String(START - R.now())); save('build', null); }
  const offset = Number(load('offset') || START - R.now()), asked = new URLSearchParams(location.search).get('role'); if (PEOPLE[asked]) save('role', asked);
  const role = PEOPLE[load('role')] ? load('role') : 'trainer';
  const seen = fresh ? START : Number(load('seen')) || START;
  window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + offset); } static now() { return R.now() + offset; } };
  try { localStorage.setItem('sol-banner-install', '1'); localStorage.setItem('sol-banner-push', '1'); } catch {}
  const worker = new Worker(`${BASE}server/worker.js`, { type: 'module' }), waiting = new Map(); let n = 0, ready, failed;
  const started = new Promise((a, b) => { ready = a; failed = b; }); started.catch(() => {});
  worker.onmessage = ({ data: m }) => {
    if (m.type === 'reply') { waiting.get(m.id)?.(m); waiting.delete(m.id); }
    else if (m.type === 'step') say(m.text);
    else if (m.type === 'ready') { save('build', m.own ? BUILD : load('build')); if (m.own) save('seen', String(R.now() + offset)); ready(); say(''); if (!m.own) note('Стенд уже открыт в другой вкладке. Здесь изменения не сохранятся.'); }
    else if (m.type === 'failed') { failed(new Error(m.text)); say(`Стенд не запустился: ${m.text}. Обновите страницу или откройте её в Safari или Chrome.`); }
  };
  worker.onerror = e => { failed(new Error('worker')); say('Этот браузер не смог запустить стенд. Откройте ссылку в Safari или Chrome.'); console.error(e.message); };
  worker.postMessage({ type: 'start', offset, seen, role, fresh, build: BUILD, page: location.origin + location.pathname + location.search });
  const call = async (method, url, headers = {}, body = null) => { await started; const id = ++n; return new Promise(done => { waiting.set(id, done); worker.postMessage({ type: 'call', id, method, url, headers, body }, body ? [body] : []); }); };
  const net = window.fetch.bind(window), isApi = u => u.origin === location.origin && u.pathname.startsWith('/api/');
  window.fetch = async (input, init = {}) => {
    const q = new Request(input, init), u = new URL(q.url); if (!isApi(u)) return net(input, init);
    if (q.signal.aborted) throw new DOMException('Aborted', 'AbortError');
    const body = ['GET', 'HEAD'].includes(q.method) ? null : await q.arrayBuffer(), r = await call(q.method, u.pathname + u.search, Object.fromEntries(q.headers), body?.byteLength ? body : null);
    if (q.method === 'POST' && /payment-links?$/.test(u.pathname) && r.status < 300) setTimeout(offerClient, 500);
    return new Response([204, 304].includes(r.status) ? null : r.body, { status: r.status, headers: r.headers });
  };
  // Pictures and files that the app asks from the server by address.
  const blobOf = async path => { const r = await call('GET', path); if (r.status !== 200) throw new Error('404'); return { url: URL.createObjectURL(new Blob([r.body], { type: r.headers['content-type'] })), name: /filename\*?=(?:UTF-8'')?"?([^";]+)/.exec(r.headers['content-disposition'] || '')?.[1] }; };
  const pics = new Map(), fix = img => { const s = img.getAttribute('src') || ''; if (!s.startsWith('/api/')) return; img.removeAttribute('src'); if (!pics.has(s)) pics.set(s, blobOf(s)); pics.get(s).then(b => { img.src = b.url; }).catch(() => {}); };
  new MutationObserver(list => { for (const m of list) { if (m.type === 'attributes') fix(m.target); for (const x of m.addedNodes) if (x.nodeType === 1) { if (x.tagName === 'IMG') fix(x); x.querySelectorAll?.('img[src^="/api/"]').forEach(fix); } } }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
  // The public card of a trainer: the server's own page, shown over the app.
  async function publicPage(url) {
    const r = await call('GET', url, { accept: 'text/html' }); if (r.status !== 200) return note('Анкета недоступна.');
    const doc = new DOMParser().parseFromString(new TextDecoder().decode(r.body), 'text/html'); doc.querySelectorAll('script,link[rel=manifest]').forEach(x => x.remove());
    for (const x of doc.querySelectorAll('[href^="/"],[src^="/"]')) { const k = x.hasAttribute('src') ? 'src' : 'href', v = x.getAttribute(k); if (v.startsWith('/api/')) { try { x.setAttribute(k, (await blobOf(v)).url); } catch { x.remove(); } } else if (/^\/(live|icons|assets)\//.test(v)) x.setAttribute(k, BASE + v.slice(1)); else x.removeAttribute(k); }
    const d = document.createElement('dialog'); d.id = 'st-public'; d.innerHTML = '<div><b>Так анкету видит клиент</b><button type="button">Закрыть</button></div><iframe title="Анкета тренера"></iframe>';
    d.querySelector('iframe').srcdoc = '<!doctype html>' + doc.documentElement.outerHTML; d.querySelector('button').onclick = () => d.close(); d.onclose = () => d.remove(); document.body.append(d); d.showModal();
  }
  // The QR code of a trainer leads to this stand: the address opens the same public card on any phone.
  window.solStandCard = url => `${BASE}?card=${new URL(url).pathname.split('/').pop()}`;
  { const card = new URLSearchParams(location.search).get('card'); if (/^[\w-]{36}$/.test(card || '')) started.then(() => publicPage(`/trainers/${card}`)).catch(() => {}); }
  // A payment link opens as the client would see it: the server's own page, then the stand's «ЮKassa». No money is involved.
  const payment = async (id, goOn) => { await started; const k = ++n; return new Promise(done => { waiting.set(k, done); worker.postMessage({ type: 'pay', id: k, pay: id, go: goOn }); }).then(r => r.payment); };
  function offerClient() { for (const i of document.querySelectorAll('input[readonly]')) if (!i.hidden && i.value.includes('/pay/') && !i.nextElementSibling?.classList.contains('st-client')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'secondary st-client'; b.textContent = 'Стенд: открыть ссылку как клиент'; b.onclick = () => payPage(new URL(i.value).pathname); i.after(b); } }
  function overlay(title, onClose) { document.getElementById('st-public')?.remove(); const d = document.createElement('dialog'); d.id = 'st-public'; d.innerHTML = `<div><b>${title}</b><button type="button">Закрыть</button></div><iframe title="${title}"></iframe>`; d.querySelector('button').onclick = () => d.close(); d.onclose = () => { d.remove(); onClose?.(); }; document.body.append(d); d.showModal(); return d; }
  async function payPage(url) {
    const r = await call('GET', url, { accept: 'text/html' }), d = overlay('Так ссылку видит клиент'), f = d.querySelector('iframe'), doc = new DOMParser().parseFromString(new TextDecoder().decode(r.body), 'text/html');
    doc.querySelectorAll('script,link[rel=manifest],meta[http-equiv]').forEach(x => x.remove()); for (const x of doc.querySelectorAll('link[href^="/"],img[src^="/"]')) { const k = x.hasAttribute('src') ? 'src' : 'href'; x.setAttribute(k, BASE + x.getAttribute(k).slice(1)); }
    f.onload = () => f.contentDocument.addEventListener('click', async e => { const a = e.target.closest('a[href]'); if (!a) return; e.preventDefault(); const to = a.getAttribute('href'); if (!to.startsWith('/pay/')) return;
      if (!to.endsWith('/go')) return payPage(to); const go1 = await call('GET', to, { accept: 'text/html' }), where = go1.headers.location || ''; const id = /stand-pay\/([\w-]+)/.exec(where)?.[1]; if (id) shop(id, () => payPage(to.replace(/go$/, '').replace(/\/$/, '') + '?done=1')); else payPage(to.replace(/\/go$/, '')); });
    f.srcdoc = '<!doctype html>' + doc.documentElement.outerHTML;
  }
  async function shop(id, after) {
    const p = await payment(id, false); if (!p) return note('Платёж не найден.');
    const d = overlay('Страница оплаты · стенд'), f = d.querySelector('iframe'), sum = new Intl.NumberFormat('ru-RU').format(Number(p.amount));
    f.onload = () => { f.contentDocument.querySelector('button').onclick = async e => { e.currentTarget.disabled = true; await payment(id, true); d.close(); after(); }; };
    f.srcdoc = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{font:17px/1.5 -apple-system,Arial,sans-serif;max-width:420px;margin:12vh auto;padding:0 20px;color:#363636}b{display:block;font-size:34px;margin:12px 0}button{width:100%;min-height:52px;border:0;border-radius:14px;background:#5d6b52;color:#fff;font:600 17px/1 inherit;font-family:inherit}p{color:#6b645b}</style><p>Здесь в приложении открывается ЮKassa. На стенде деньги не списываются.</p><b>${sum} ₽</b><button type="button">Оплатить</button>`;
  }
  addEventListener('hashchange', () => { const id = /^#\/stand-pay\/([\w-]+)/.exec(location.hash)?.[1]; if (id) payment(id, false).then(p => shop(id, () => { location.hash = p?.back?.split('#')[1] ? `#${p.back.split('#')[1]}` : '#/'; })); });
  document.addEventListener('click', async e => {
    const a = e.target.closest?.('a[href]'); if (!a) return; const raw = a.getAttribute('href');
    if (/^(#|tel:|mailto:|https?:)/.test(raw) && !raw.startsWith(location.origin)) return;
    if (raw.startsWith('/app.html#') || raw.startsWith('/#')) { e.preventDefault(); location.hash = raw.slice(raw.indexOf('#')); return; }
    if (raw.startsWith('/api/')) { e.preventDefault(); try { const b = await blobOf(raw), l = document.createElement('a'); l.href = b.url; if (b.name || a.hasAttribute('download')) l.download = decodeURIComponent(b.name || a.download || 'file'); else l.target = '_blank'; l.click(); } catch { note('Файл не открылся.'); } return; }
    if (/^\/trainers(\/|$)/.test(raw)) { e.preventDefault(); e.stopPropagation(); return publicPage(raw); }
    if (raw.startsWith('/') && !raw.startsWith('/legal.html')) { e.preventDefault(); e.stopPropagation(); note('На стенде публичные страницы сайта не открываются.'); }
  }, true);
  if (navigator.serviceWorker) try { navigator.serviceWorker.register = () => Promise.reject(new Error('stand')); } catch {}

  let status = 'Запускаем стенд…'; const el = id => document.getElementById(id);
  function say(text) { status = text; const s = el('st-status'); if (s) { s.textContent = text; s.hidden = !text; } }
  function note(text) { const s = el('st-note'); if (!s) return; s.textContent = text; s.hidden = false; clearTimeout(note.t); note.t = setTimeout(() => { s.hidden = true; }, 5000); }
  const go = () => { location.hash = ''; location.reload(); }, day = 86400000, msk = { timeZone: 'Europe/Moscow' };
  const iso = d => new Intl.DateTimeFormat('en-CA', msk).format(d), clock = () => new Intl.DateTimeFormat('ru-RU', { ...msk, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date());
  document.addEventListener('DOMContentLoaded', () => {
    const bar = document.createElement('div'); bar.id = 'stand-bar';
    bar.innerHTML = `<div class="st-row"><label>Кто вошёл<select id="st-role">${Object.entries(PEOPLE).map(([k, l]) => `<option value="${k}"${k === role ? ' selected' : ''}>${l}</option>`).join('')}</select></label><button type="button" id="st-time" aria-expanded="false"><span>Время стенда</span><b id="st-clock">${clock()}</b></button></div>
      <div id="st-panel" hidden><p>Данные выдуманные и хранятся только в этом браузере. Время можно сдвинуть вперёд: пройдут аренды, начислятся Лучи, истекут резервы, откроется предзапись.</p><div class="st-btns"><button type="button" data-add="${3 * 3600000}">+3 часа</button><button type="button" data-add="${day}">+1 день</button>${[['2026-12-26T20:59:30Z', 'За 30 секунд до предзаписи'], ['2026-12-27', '27 декабря'], ['2026-12-29T20:59:30Z', 'За 30 секунд до общей записи'], ['2026-12-30', '30 декабря'], ['2027-01-01', '1 января'], ['2027-01-10', '10 января'], ['2027-01-22', '22 января'], ['2027-01-25', '25 января'], ['2027-02-01', '1 февраля']].map(([d, l]) => `<button type="button" data-day="${d}">${l}</button>`).join('')}<button type="button" id="st-reset">Начать заново</button></div></div><p id="st-status">${status}</p><p id="st-note" role="status" hidden></p>`;
    document.body.prepend(bar); if (!status) el('st-status').hidden = true; setInterval(() => { el('st-clock').textContent = clock(); }, 20000);
    el('st-role').onchange = e => { save('role', e.target.value); go(); };
    el('st-time').onclick = e => { const p = el('st-panel'); p.hidden = !p.hidden; e.currentTarget.setAttribute('aria-expanded', String(!p.hidden)); };
    bar.querySelectorAll('[data-day]').forEach(b => { const at = R.parse(b.dataset.day.length > 10 ? b.dataset.day : `${b.dataset.day}T09:00:00Z`); b.disabled = at <= Date.now(); b.onclick = () => { save('offset', String(at - R.now())); go(); }; });
    bar.querySelectorAll('[data-add]').forEach(b => { b.onclick = () => { save('offset', String(offset + Number(b.dataset.add))); go(); }; });
    el('st-reset').onclick = e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Точно стереть всё?'; return; } save('build', null); go(); };
  });
})();
