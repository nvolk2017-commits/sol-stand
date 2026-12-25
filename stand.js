// Runs before the app: the clock of the stand, the bridge to the worker and the strip on top.
(() => {
  const BUILD = 'ab68c08049', START = Date.parse('2026-12-21T09:00:00.000Z'), BASE = new URL('.', document.currentScript.src).href, R = Date;
  const PEOPLE = {"trainer":"Тренер · Алиса","trainer2":"Тренер · Марк","trainer3":"Тренер · Соня","trainer4":"Тренер · Лев","trainer5":"Тренер · Ева","trainer6":"Тренер · Дина","client":"Клиент · Вера","admin":"Администратор","owner":"Владелец"}, key = n => `sol-stand:${n}`, load = n => { try { return localStorage.getItem(key(n)); } catch { return null; } }, save = (n, v) => { try { if (v === null) localStorage.removeItem(key(n)); else localStorage.setItem(key(n), v); } catch {} };
  const fresh = load('build') !== BUILD; if (fresh) { save('offset', String(START - R.now())); save('build', null); }
  const offset = Number(load('offset') || START - R.now()), asked = new URLSearchParams(location.search).get('role'); if (PEOPLE[asked]) save('role', asked);
  const role = PEOPLE[load('role')] ? load('role') : 'trainer';
  window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + offset); } static now() { return R.now() + offset; } };
  try { localStorage.setItem('sol-banner-install', '1'); localStorage.setItem('sol-banner-push', '1'); } catch {}
  const worker = new Worker(`${BASE}server/worker.js`, { type: 'module' }), waiting = new Map(); let n = 0, ready, failed;
  const started = new Promise((a, b) => { ready = a; failed = b; }); started.catch(() => {});
  worker.onmessage = ({ data: m }) => {
    if (m.type === 'reply') { waiting.get(m.id)?.(m); waiting.delete(m.id); }
    else if (m.type === 'step') say(m.text);
    else if (m.type === 'ready') { save('build', m.own ? BUILD : load('build')); ready(); say(''); if (!m.own) note('Стенд уже открыт в другой вкладке. Здесь изменения не сохранятся.'); }
    else if (m.type === 'failed') { failed(new Error(m.text)); say(`Стенд не запустился: ${m.text}. Обновите страницу или откройте её в Safari или Chrome.`); }
  };
  worker.onerror = e => { failed(new Error('worker')); say('Этот браузер не смог запустить стенд. Откройте ссылку в Safari или Chrome.'); console.error(e.message); };
  worker.postMessage({ type: 'start', offset, role, fresh, build: BUILD });
  const call = async (method, url, headers = {}, body = null) => { await started; const id = ++n; return new Promise(done => { waiting.set(id, done); worker.postMessage({ type: 'call', id, method, url, headers, body }, body ? [body] : []); }); };
  const net = window.fetch.bind(window), isApi = u => u.origin === location.origin && u.pathname.startsWith('/api/');
  window.fetch = async (input, init = {}) => {
    const q = new Request(input, init), u = new URL(q.url); if (!isApi(u)) return net(input, init);
    if (q.signal.aborted) throw new DOMException('Aborted', 'AbortError');
    const body = ['GET', 'HEAD'].includes(q.method) ? null : await q.arrayBuffer(), r = await call(q.method, u.pathname + u.search, Object.fromEntries(q.headers), body?.byteLength ? body : null);
    return new Response([204, 304].includes(r.status) ? null : r.body, { status: r.status, headers: r.headers });
  };
  // Pictures and files that the app asks from the server by address.
  const blobOf = async path => { const r = await call('GET', path); if (r.status !== 200) throw new Error('404'); return { url: URL.createObjectURL(new Blob([r.body], { type: r.headers['content-type'] })), name: /filename\*?=(?:UTF-8'')?"?([^";]+)/.exec(r.headers['content-disposition'] || '')?.[1] }; };
  const pics = new Map(), fix = img => { const s = img.getAttribute('src') || ''; if (!s.startsWith('/api/')) return; img.removeAttribute('src'); if (!pics.has(s)) pics.set(s, blobOf(s)); pics.get(s).then(b => { img.src = b.url; }).catch(() => {}); };
  new MutationObserver(list => { for (const m of list) { if (m.type === 'attributes') fix(m.target); for (const x of m.addedNodes) if (x.nodeType === 1) { if (x.tagName === 'IMG') fix(x); x.querySelectorAll?.('img[src^="/api/"]').forEach(fix); } } }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
  // The public card of a trainer: the server's own page, shown over the app.
  async function publicPage(url) {
    const r = await call('GET', url, { accept: 'text/html' }); if (r.status !== 200) return note('Анкета не опубликована.');
    const doc = new DOMParser().parseFromString(new TextDecoder().decode(r.body), 'text/html'); doc.querySelectorAll('script,link[rel=manifest]').forEach(x => x.remove());
    for (const x of doc.querySelectorAll('[href^="/"],[src^="/"]')) { const k = x.hasAttribute('src') ? 'src' : 'href', v = x.getAttribute(k); if (v.startsWith('/api/')) { try { x.setAttribute(k, (await blobOf(v)).url); } catch { x.remove(); } } else if (/^\/(live|icons|assets)\//.test(v)) x.setAttribute(k, BASE + v.slice(1)); else x.removeAttribute(k); }
    const d = document.createElement('dialog'); d.id = 'st-public'; d.innerHTML = '<div><b>Так анкету видит клиент</b><button type="button">Закрыть</button></div><iframe title="Анкета тренера"></iframe>';
    d.querySelector('iframe').srcdoc = '<!doctype html>' + doc.documentElement.outerHTML; d.querySelector('button').onclick = () => d.close(); d.onclose = () => d.remove(); document.body.append(d); d.showModal();
  }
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
      <div id="st-panel" hidden><p>Данные выдуманные и хранятся только в этом браузере. Время можно сдвинуть вперёд: пройдут аренды, начислятся Лучи, истекут резервы, откроется предзапись.</p><div class="st-btns"><button type="button" data-add="${3 * 3600000}">+3 часа</button><button type="button" data-add="${day}">+1 день</button>${[22, 24, 25].map(d => `<button type="button" data-day="2026-12-${d}">${d} декабря</button>`).join('')}<button type="button" id="st-reset">Начать заново</button></div></div><p id="st-status">${status}</p><p id="st-note" role="status" hidden></p>`;
    document.body.prepend(bar); if (!status) el('st-status').hidden = true; setInterval(() => { el('st-clock').textContent = clock(); }, 20000);
    el('st-role').onchange = e => { save('role', e.target.value); go(); };
    el('st-time').onclick = e => { const p = el('st-panel'); p.hidden = !p.hidden; e.currentTarget.setAttribute('aria-expanded', String(!p.hidden)); };
    bar.querySelectorAll('[data-day]').forEach(b => { b.disabled = b.dataset.day <= iso(new Date()); b.onclick = () => { save('offset', String(R.parse(`${b.dataset.day}T09:00:00Z`) - R.now())); go(); }; });
    bar.querySelectorAll('[data-add]').forEach(b => { b.onclick = () => { save('offset', String(offset + Number(b.dataset.add))); go(); }; });
    el('st-reset').onclick = e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Точно стереть всё?'; return; } save('build', null); go(); };
  });
})();
