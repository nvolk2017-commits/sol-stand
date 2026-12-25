// The stand's «server»: a worker with the SÕL code and its own Postgres. Nothing leaves the page.
const send = (m, t) => self.postMessage(m, t || []);
let stand;
// A lost connection on a phone is retried, not shown as a failure.
const again = async (f, n = 3) => { for (let i = 0; ; i++) try { return await f(i); } catch (e) { if (i >= n) throw e; await new Promise(r => setTimeout(r, 700 * (i + 1))); } };
self.onmessage = async ({ data: m }) => {
  if (m.type === 'start') {
    const Real = Date, off = m.offset; self.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } };
    try {
      send({ type: 'step', text: 'Загружаем программу студии…' });
      const [core, people] = await Promise.all([again(i => import(`./core.js${i ? `?${i}` : ''}`)), again(i => import(`./people.js${i ? `?${i}` : ''}`))]);
      // Two tabs must not write to one database: the second one works with a copy in memory.
      const own = m.memory ? false : await new Promise(done => { if (!navigator.locks) return done(true); const c = new AbortController(), t = setTimeout(() => c.abort(), 6000); navigator.locks.request(`sol-stand-${m.build}`, { signal: c.signal }, () => { clearTimeout(t); done(true); return new Promise(() => {}); }).catch(() => done(false)); });
      const dir = `idb://sol-stand-${m.build}`; let fresh = m.fresh || !own;
      const seed = () => again(async () => { send({ type: 'step', text: 'Готовим базу с примерами…' }); const r = await fetch('./seed.tar.gz'); if (!r.ok) throw new Error('База стенда не загрузилась'); return new File([await r.arrayBuffer()], 'seed.tar.gz', { type: 'application/x-gzip' }); });
      try { stand = await core.createStand(fresh ? { ...(own ? { dataDir: dir } : {}), loadDataDir: await seed(), relaxedDurability: true } : { dataDir: dir, relaxedDurability: true }, { startWorker: true, page: m.page }); }
      catch (e) { console.warn(e); stand = await core.createStand({ loadDataDir: await seed() }, { startWorker: true, page: m.page }); fresh = true; }
      send({ type: 'step', text: 'Входим…' });
      const p = people.PEOPLE[m.role] || people.PEOPLE.trainer;
      const r = await stand.call('me', 'POST', '/api/v1/auth/login', { email: p.email, password: people.PASSWORD, studioId: core.config.SOL_STUDIO_ID });
      if (r.status !== 200) throw new Error('Не удалось войти');
      send({ type: 'ready', fresh, own });
    } catch (e) { console.error(e); send({ type: 'failed', text: String(e?.message || e) }); }
  } else if (m.type === 'pay') {
    const p = await stand.payments[m.go ? 'pay' : 'find'](m.pay).catch(() => null); send({ type: 'reply', id: m.id, payment: p && { amount: p.amount?.value, title: p.description || '', back: p.return || '' } });
  } else if (m.type === 'call') {
    let r; try { r = await stand.call('me', m.method, m.url, m.body ? new Uint8Array(m.body) : null, m.headers); } catch (e) { console.error(e); r = { status: 500, headers: { 'content-type': 'application/json' }, body: null }; }
    const body = r.body ? r.body.slice().buffer : null; send({ type: 'reply', id: m.id, status: r.status, headers: r.headers, body }, body ? [body] : []);
  }
};
