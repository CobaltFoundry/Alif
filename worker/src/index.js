// Secrets المطلوبة: BOT_TOKEN , WEBHOOK_SECRET   |  Variable: MINIAPP_URL  |  D1 binding: DB
const enc = new TextEncoder();
const hmac = async (key, msg) => { const k = await crypto.subtle.importKey('raw', key, {name:'HMAC', hash:'SHA-256'}, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg))); };
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');

async function verify(initData, token) {
  const p = new URLSearchParams(initData), h = p.get('hash'); if (!h) return null; p.delete('hash');
  const dcs = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = await hmac(enc.encode('WebAppData'), token);
  const calc = hex(await hmac(secret, dcs)); if (calc !== h) return null;
  if (Date.now() / 1000 - Number(p.get('auth_date')) > 86400) return null;
  try { return JSON.parse(p.get('user')); } catch { return null; }
}
const tg = (env, method, body) => fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body)});
const cors = (env, r) => { r.headers.set('access-control-allow-origin', new URL(env.MINIAPP_URL).origin); r.headers.set('access-control-allow-headers', 'content-type,x-init-data'); r.headers.set('access-control-allow-methods', 'GET,PUT,OPTIONS'); return r; };
const json = (o, s = 200) => new Response(JSON.stringify(o), {status:s, headers:{'content-type':'application/json'}});
const openBtn = (env, text) => ({inline_keyboard:[[{text, web_app:{url:env.MINIAPP_URL}}]]});

async function api(req, env) {
  const user = await verify(req.headers.get('x-init-data') || '', env.BOT_TOKEN); if (!user) return json({error:'auth'}, 401);
  if (req.method === 'GET') { const r = await env.DB.prepare('SELECT state FROM players WHERE user_id=?').bind(user.id).first(); return json({state: r && r.state ? JSON.parse(r.state) : null}); }
  if (req.method === 'PUT') {
    const b = await req.json(); const now = Date.now();
    await env.DB.prepare(`INSERT INTO players(user_id,chat_id,first_name,state,last_visit,tz) VALUES(?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET state=excluded.state,last_visit=excluded.last_visit,tz=excluded.tz,first_name=excluded.first_name`)
      .bind(user.id, user.id, b.name || user.first_name, JSON.stringify(b.state), now, b.tz || 0).run();
    return json({ok:true});
  }
  return json({error:'method'}, 405);
}

async function webhook(req, env) {
  if (req.headers.get('x-telegram-bot-api-secret-token') !== env.WEBHOOK_SECRET) return new Response('no', {status:403});
  const u = await req.json(), m = u.message; if (!m || !m.text) return new Response('ok');
  const chat = m.chat.id, t = m.text.trim();
  if (t.startsWith('/start')) { await env.DB.prepare('INSERT INTO players(user_id,chat_id,first_name) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET chat_id=excluded.chat_id,notify=1').bind(m.from.id, chat, m.from.first_name).run();
    await tg(env, 'sendMessage', {chat_id:chat, text:'أهلاً يا ' + m.from.first_name + ' 🐶\nفي صاحب جديد مستنيك... اضغط وتعرّف عليه.', reply_markup:openBtn(env, 'افتح أليف 🐾')}); }
  else if (t.startsWith('/stop')) { await env.DB.prepare('UPDATE players SET notify=0 WHERE user_id=?').bind(m.from.id).run(); await tg(env, 'sendMessage', {chat_id:chat, text:'تمام، مش هبعتلك إشعارات. ابعت /start لو غيّرت رأيك.'}); }
  return new Response('ok');
}

const MSGS = [
  {t:'{dog} قاعد قدام الباب من الصبح... بيقول إنه مش مستني حد. (بس هو مستنيك) 🐶'},
  {t:'{dog} عنده كلام عاوز يقوله... ومش هيقوله غيرك 💬'},
  {t:'{dog} شمّ ريحة فقاقيع وبقاله ساعة بيدوّر عليك 🥤', m:'likes_sevenup'},
  {t:'{dog} عدّ لحد 100 وبدأ من الأول. تعالى بقى 🔢', m:'fears_being_alone'},
  {t:'{dog} لقى شراب جديد! (مش هيقول مين صاحبه) 🧦', m:'hoards_socks'},
  {t:'القمر سلّم عليك... و{dog} بيقولك تصبح على خير 🌙', m:'believes_moon_friend'},
  {t:'{dog} فاكر إنك نسيته... ماتخيّبش ظنه 🥺', away:48},
];

async function notify(env) {
  const now = Date.now(), rows = await env.DB.prepare('SELECT * FROM players WHERE notify=1 AND chat_id IS NOT NULL AND last_visit>0 AND last_visit<? AND last_notified<? LIMIT 40').bind(now - 18*36e5, now - 22*36e5).all();
  for (const p of rows.results) {
    const hour = new Date(now + (p.tz || 0) * 6e4).getUTCHours(); if (hour < 10 || hour >= 22) continue;
    let st = {}; try { st = JSON.parse(p.state) || {}; } catch {}
    const away = (now - p.last_visit) / 36e5, mem = st.mem || {};
    const pool = MSGS.filter(x => (!x.m || mem[x.m]) && (!x.away || away >= x.away));
    const special = pool.filter(x => x.m || x.away), pick = (special.length && Math.random() < .6 ? special : pool)[Math.floor(Math.random() * (special.length && Math.random() < .6 ? special : pool).length)] || MSGS[0];
    const r = await tg(env, 'sendMessage', {chat_id:p.chat_id, text:pick.t.replace('{dog}', st.name || 'ريكس'), reply_markup:openBtn(env, 'روح له 🐾')});
    await env.DB.prepare('UPDATE players SET last_notified=?, notify=? WHERE user_id=?').bind(now, r.status === 403 ? 0 : 1, p.user_id).run();
  }
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return cors(env, new Response(null, {status:204}));
    if (url.pathname === '/webhook' && req.method === 'POST') return webhook(req, env);
    if (url.pathname === '/api/state') return cors(env, await api(req, env));
    if (url.pathname === '/setup' && url.searchParams.get('key') === env.WEBHOOK_SECRET) {   // افتح الرابط ده مرة واحدة من المتصفح
      const a = await (await tg(env, 'setWebhook', {url:url.origin + '/webhook', secret_token:env.WEBHOOK_SECRET})).json();
      const b = await (await tg(env, 'setChatMenuButton', {menu_button:{type:'web_app', text:'أليف', web_app:{url:env.MINIAPP_URL}}})).json();
      return json({webhook:a, menu:b});
    }
    return env.ASSETS ? env.ASSETS.fetch(req) : new Response('alif-api ok');
  },
  scheduled(e, env, ctx) { ctx.waitUntil(notify(env)); }
};
