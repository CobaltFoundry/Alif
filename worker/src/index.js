// Secrets: BOT_TOKEN , WEBHOOK_SECRET , ADS_SECRET (اختياري) , ADMIN_IDS (اختياري، أرقام تليجرام مفصولة بفاصلة)
// Variable: MINIAPP_URL | D1 binding: DB | Assets binding: ASSETS
const enc = new TextEncoder();
const hmac = async (key, msg) => { const k = await crypto.subtle.importKey('raw', key, {name:'HMAC', hash:'SHA-256'}, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg))); };
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const MAX_EXTRA = 2;                       // أقصى حوارات إضافية مقابل الإعلانات يومياً
const LEVEL_MIN = [0, 20, 55, 110, 190];

async function verify(initData, token) {
  const p = new URLSearchParams(initData), h = p.get('hash'); if (!h) return null; p.delete('hash');
  const dcs = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = await hmac(enc.encode('WebAppData'), token);
  if (hex(await hmac(secret, dcs)) !== h) return null;
  if (Date.now() / 1000 - Number(p.get('auth_date')) > 86400) return null;
  try { return JSON.parse(p.get('user')); } catch { return null; }
}
const tg = (env, method, body) => fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body)});
const cors = (env, r) => { try { r.headers.set('access-control-allow-origin', new URL(env.MINIAPP_URL).origin); } catch {} r.headers.set('access-control-allow-headers', 'content-type,x-init-data'); r.headers.set('access-control-allow-methods', 'GET,PUT,POST,OPTIONS'); return r; };
const json = (o, s = 200) => new Response(JSON.stringify(o), {status:s, headers:{'content-type':'application/json'}});
const openBtn = (env, text) => ({inline_keyboard:[[{text, web_app:{url:env.MINIAPP_URL}}]]});
const isAdmin = (env, id) => String(env.ADMIN_IDS || '').split(',').map(s => s.trim()).filter(Boolean).includes(String(id));

let adsReady = false;
async function ensureAds(env) {
  if (adsReady) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS ad_events(ymid TEXT, event TEXT, user_id INTEGER, zone TEXT, reward TEXT, price REAL, ts INTEGER, PRIMARY KEY(ymid,event))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS ad_claims(ymid TEXT PRIMARY KEY, user_id INTEGER, day TEXT, ts INTEGER, verified INTEGER)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS ad_claims_u ON ad_claims(user_id,day)'),
  ]);
  adsReady = true;
}

async function postback(url, env) {            // مونيتاج بيناديه بعد كل إعلان
  if (!env.ADS_SECRET || url.searchParams.get('secret') !== env.ADS_SECRET) return new Response('no', {status:403});
  await ensureAds(env);
  const q = url.searchParams, ymid = (q.get('ymid') || '').slice(0, 80) || 'n' + crypto.randomUUID();
  const uid = Number((ymid.split('_')[0] || q.get('tg') || '0').replace(/\D/g, '')) || 0;
  const event = q.get('event') === 'click' ? 'click' : 'impression';
  const reward = q.get('reward') === 'valued' ? 'valued' : 'non_valued';
  await env.DB.prepare('INSERT OR IGNORE INTO ad_events(ymid,event,user_id,zone,reward,price,ts) VALUES(?,?,?,?,?,?,?)')
    .bind(ymid, event, uid, String(q.get('zone') || '').slice(0, 20), reward, Number(q.get('price')) || 0, Date.now()).run();
  return new Response('ok');
}

const dayCount = async (env, uid, day) => (await env.DB.prepare('SELECT COUNT(*) c FROM ad_claims WHERE user_id=? AND day=?').bind(uid, day).first()).c;

async function adClaim(req, env, user) {
  await ensureAds(env);
  const b = await req.json().catch(() => ({})), ymid = String(b.ymid || ''), day = String(b.day || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !ymid.startsWith(user.id + '_') || ymid.length > 80) return json({ok:false, reason:'bad'}, 400);
  let c = await dayCount(env, user.id, day);
  if (c >= MAX_EXTRA) return json({ok:false, reason:'limit', extra:c});
  const ev = await env.DB.prepare("SELECT reward FROM ad_events WHERE ymid=? AND event='impression'").bind(ymid).first();
  const anyPost = await env.DB.prepare('SELECT 1 x FROM ad_events LIMIT 1').first();
  const verified = !!ev && ev.reward === 'valued';
  if (anyPost && !verified) return json({ok:false, reason:'pending', extra:c});   // لسه الـ postback ما وصلش، العميل بيعيد المحاولة
  const r = await env.DB.prepare('INSERT OR IGNORE INTO ad_claims(ymid,user_id,day,ts,verified) VALUES(?,?,?,?,?)').bind(ymid, user.id, day, Date.now(), verified ? 1 : 0).run();
  c = await dayCount(env, user.id, day);
  if (!r.meta || !r.meta.changes) return json({ok:false, reason:'used', extra:c});
  return json({ok:true, extra:c, verified});
}

async function stats(env) {
  await ensureAds(env);
  const now = Date.now(), rows = (await env.DB.prepare('SELECT state,last_visit,notify FROM players LIMIT 3000').all()).results;
  const lv = [0, 0, 0, 0, 0], mem = {}; let active24 = 0, active7 = 0, new24 = 0, notifyOn = 0, bondSum = 0, memSum = 0, seenSum = 0, withState = 0;
  for (const r of rows) {
    if (r.last_visit > now - 864e5) active24++; if (r.last_visit > now - 6048e5) active7++; if (r.notify) notifyOn++;
    let s = null; try { s = JSON.parse(r.state); } catch {} if (!s) continue; withState++;
    const b = Number(s.bond) || 0; bondSum += b; let L = 0; LEVEL_MIN.forEach((m, i) => { if (b >= m) L = i; }); lv[L]++;
    if ((s.first || 0) > now - 864e5) new24++;
    const ids = Object.keys(s.mem || {}); memSum += ids.length; seenSum += Object.keys(s.seen || {}).length; ids.forEach(id => mem[id] = (mem[id] || 0) + 1);
  }
  const week = (await env.DB.prepare(`SELECT strftime('%Y-%m-%d',ts/1000,'unixepoch') d, SUM(event='impression') imp, SUM(event='impression' AND reward='valued') val, SUM(event='click') clk, ROUND(SUM(price),4) rev FROM ad_events WHERE ts>? GROUP BY d ORDER BY d DESC`).bind(now - 7 * 864e5).all()).results;
  const claims = (await env.DB.prepare('SELECT day, COUNT(*) c FROM ad_claims WHERE ts>? GROUP BY day ORDER BY day DESC').bind(now - 8 * 864e5).all()).results;
  const viewers = (await env.DB.prepare('SELECT COUNT(DISTINCT user_id) c FROM ad_claims WHERE ts>?').bind(now - 7 * 864e5).first()).c;
  const total = (await env.DB.prepare('SELECT ROUND(COALESCE(SUM(price),0),4) r, COUNT(*) n FROM ad_events').first());
  const n = withState || 1;
  return {players:{total:rows.length, active24, active7, new24, notifyOn, avgBond:Math.round(bondSum / n), avgMem:+(memSum / n).toFixed(1), avgScenes:+(seenSum / n).toFixed(1), levels:lv},
    topMemories:Object.entries(mem).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id, n]) => ({id, n})),
    ads:{week, claims, viewers7:viewers, totalRevenue:total.r, totalEvents:total.n, mode:(await env.DB.prepare('SELECT 1 x FROM ad_events LIMIT 1').first()) ? 'verified' : 'trusted'}};
}

let refsReady = false;
async function ensureRefs(env) {
  if (refsReady) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS refs(invitee INTEGER PRIMARY KEY, inviter INTEGER, ts INTEGER, c_inv INTEGER DEFAULT 0, c_new INTEGER DEFAULT 0)').run();
  refsReady = true;
}
const REF_MAX = 10;
let botUser = '';
async function botName(env) {
  if (env.BOT_USERNAME) return env.BOT_USERNAME;
  if (!botUser) { try { const r = await (await tg(env, 'getMe', {})).json(); botUser = (r.result && r.result.username) || ''; } catch {} }
  return botUser;
}
async function refInfo(env, user) {
  await ensureRefs(env);
  const a = await env.DB.prepare('SELECT COUNT(*) n FROM refs WHERE inviter=?').bind(user.id).first();
  const b = await env.DB.prepare('SELECT COUNT(*) n FROM refs WHERE inviter=? AND c_inv=0').bind(user.id).first();
  const c = await env.DB.prepare('SELECT COUNT(*) n FROM refs WHERE invitee=? AND c_new=0').bind(user.id).first();
  const nm = await botName(env);
  return {link: nm ? `https://t.me/${nm}?start=ref_${user.id}` : '', total: a.n, pending: b.n, bonus: c.n, max: REF_MAX};
}
async function refClaim(env, user) {
  await ensureRefs(env);
  const done = (await env.DB.prepare('SELECT COUNT(*) n FROM refs WHERE inviter=? AND c_inv=1').bind(user.id).first()).n;
  let inviter = 0;
  const room = Math.max(0, REF_MAX - done);
  if (room > 0) {
    const rows = (await env.DB.prepare('SELECT invitee FROM refs WHERE inviter=? AND c_inv=0 ORDER BY ts LIMIT ?').bind(user.id, room).all()).results || [];
    for (const r of rows) { const u = await env.DB.prepare('UPDATE refs SET c_inv=1 WHERE invitee=? AND c_inv=0').bind(r.invitee).run(); if (u.meta && u.meta.changes) inviter++; }
  }
  const nw = await env.DB.prepare('UPDATE refs SET c_new=1 WHERE invitee=? AND c_new=0').bind(user.id).run();
  return {inviter, invitee: nw.meta && nw.meta.changes ? 1 : 0};
}

async function api(req, env, url) {
  const user = await verify(req.headers.get('x-init-data') || '', env.BOT_TOKEN); if (!user) return json({error:'auth'}, 401);
  const path = url.pathname;
  if (path === '/api/state') {
    if (req.method === 'GET') { const r = await env.DB.prepare('SELECT state FROM players WHERE user_id=?').bind(user.id).first(); return json({state: r && r.state ? JSON.parse(r.state) : null, admin:isAdmin(env, user.id)}); }
    if (req.method === 'PUT') {
      const b = await req.json(), now = Date.now();
      await env.DB.prepare(`INSERT INTO players(user_id,chat_id,first_name,state,last_visit,tz) VALUES(?,?,?,?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET state=excluded.state,last_visit=excluded.last_visit,tz=excluded.tz,first_name=excluded.first_name`)
        .bind(user.id, user.id, b.name || user.first_name, JSON.stringify(b.state), now, b.tz || 0).run();
      return json({ok:true});
    }
  }
  if (path === '/api/ref/info' && req.method === 'GET') return json(await refInfo(env, user));
  if (path === '/api/ref/claim' && req.method === 'POST') return json(await refClaim(env, user));
  if (path === '/api/ad/today' && req.method === 'GET') { await ensureAds(env); const d = url.searchParams.get('day') || ''; return json({extra: /^\d{4}-\d{2}-\d{2}$/.test(d) ? await dayCount(env, user.id, d) : 0}); }
  if (path === '/api/ad/claim' && req.method === 'POST') return adClaim(req, env, user);
  if (path === '/api/admin/stats' && req.method === 'GET') return isAdmin(env, user.id) ? json(await stats(env)) : json({error:'forbidden'}, 403);
  return json({error:'not found'}, 404);
}

async function webhook(req, env) {
  if (req.headers.get('x-telegram-bot-api-secret-token') !== env.WEBHOOK_SECRET) return new Response('no', {status:403});
  try {
    const u = await req.json(), m = u.message; if (!m || !m.text) return new Response('ok');
    const chat = m.chat.id, t = m.text.trim();
    if (t.startsWith('/start')) {
      try { const mm = /^\/start(?:@\w+)?\s+ref_(\d+)/.exec(t); if (mm && Number(mm[1]) !== m.from.id) { await ensureRefs(env); const ex = await env.DB.prepare('SELECT 1 x FROM players WHERE user_id=?').bind(m.from.id).first(); if (!ex) await env.DB.prepare('INSERT OR IGNORE INTO refs(invitee,inviter,ts) VALUES(?,?,?)').bind(m.from.id, Number(mm[1]), Date.now()).run(); } } catch (e) { console.log('ref error', e && e.message); }
      await env.DB.prepare('INSERT INTO players(user_id,chat_id,first_name) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET chat_id=excluded.chat_id,notify=1').bind(m.from.id, chat, m.from.first_name).run();
      await tg(env, 'sendMessage', {chat_id:chat, text:'أهلاً يا ' + m.from.first_name + ' 🐶\nفي صاحب جديد مستنيك... اضغط وتعرّف عليه.', reply_markup:openBtn(env, 'افتح أليف 🐾')}); }
    else if (t.startsWith('/stop')) { await env.DB.prepare('UPDATE players SET notify=0 WHERE user_id=?').bind(m.from.id).run(); await tg(env, 'sendMessage', {chat_id:chat, text:'تمام، مش هبعتلك إشعارات. ابعت /start لو غيّرت رأيك.'}); }
    else if (t.startsWith('/id')) await tg(env, 'sendMessage', {chat_id:chat, text:'رقمك على تليجرام: ' + m.from.id});
  } catch (e) { console.log('webhook error', e && e.message); }
  return new Response('ok');
}

const MSGS = [
  {t:'{dog} قاعد قدام الباب من الصبح... بيقول إنه مش مستني حد. (بس هو مستنيك) {e}'},
  {t:'{dog} عنده كلام عاوز يقوله... ومش هيقوله غيرك 💬'},
  {t:'{dog} شمّ ريحة فقاقيع وبقاله ساعة بيدوّر عليك 🥤', m:'likes_sevenup'},
  {t:'{dog} عدّ لحد 100 وبدأ من الأول. تعالى بقى 🔢', m:'fears_being_alone'},
  {t:'{dog} لقى شراب جديد! (مش هيقول مين صاحبه) 🧦', m:'hoards_socks'},
  {t:'القمر سلّم عليك... و{dog} بيقولك تصبح على خير 🌙', m:'believes_moon_friend'},
  {t:'{dog} فاكر إنك نسيته... ماتخيّبش ظنه 🥺', away:48},
  {t:'{dog} كان بيسأل عليك الصبح 💛', },
  {t:'{dog} حاسس بنشاط النهاردة وعاوز يحكيلك حاجة {e}'},
  {t:'ستريك {n} أيام 🔥 ماتسيبش {dog} يفقد الأمل فيك!', s:3},
  {t:'{n} يوم ورا بعض مع {dog}... مين يصدّق؟ تعالى كمّل 🔥', s:5},
  {t:'{dog} مستنيك تقوله عملت إيه في عاداتك النهاردة ✅', h:1},
  {t:'{dog} فخور بيك... وعاوز يسمع إنك خلّصت عاداتك ✅💛', h:1},
  {t:'تصبح على خير... {dog} هينام لما تقوله تصبح على خير 🌙', late:1},
  {t:'رمضان كريم 🌙 {dog} علّق الفوانيس وبيستناك تيجي تفطروا مع بعض 🏮', ram:1},
  {t:'{dog} حضّر لك سؤال رمضاني النهاردة 🥮 تعالى جاوب', ram:1},
  {t:'لسه ماخدتش هدية رمضان النهاردة 🌙 {dog} مخبّيها لك', ram:1},
  {t:'كل سنة وإنت طيب 🎉 {dog} جايب لك عيدية، تعالى خدها 💛', eid:1},
];
function hij(d){try{const f=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn',{day:'numeric',month:'numeric'}).formatToParts(d);const g=t=>parseInt(f.find(x=>x.type===t).value);return{d:g('day'),m:g('month')}}catch(e){return{d:0,m:0}}}
const EMO = {dog:'🐶', cat:'🐱', rabbit:'🐰', hamster:'🐹', turtle:'🐢', parrot:'🦜'};

const SERIES = [
  ['{dog} لقى ورقة صغيرة تحت السجادة... وعليها رسمة خريطة 🗺️ (الحلقة 1/5)',
   '{dog} مشي ورا الخريطة لحد آخر الأوضة، ولقى سهم مرسوم بالطباشير ➡️ (2/5)',
   '{dog} حفر تحت النبتة... ولقى صندوق صغير مقفول 📦 مش عارف مفتاحه فين (3/5)',
   'المفتاح كان طول الوقت في جيبك يا صاحبي! 🔑 {dog} مستنيك تيجي تفتح الصندوق (4/5)',
   'اتفتح الصندوق... وجواه حاجة هتفرّحك. تعالى شوف، {dog} مش قادر يستنى 🎁 (5/5)'],
  ['{dog} صحي الصبح وقال إنه شاف حلم غريب... بس نسي نصه 💭 (الحلقة 1/5)',
   '{dog} افتكر حته من الحلم: كان فيه سلم بيطلع للسحاب ☁️ (2/5)',
   '{dog} افتكر إنه كان طالع السلم ده ومعاه حد... بس مش فاكر مين 🪜 (3/5)',
   'خلاص افتكر! الحد ده كان "إنت" 💛 {dog} مبسوط لدرجة مش قادر يوصفها (4/5)',
   '{dog} عاوز يحكيلك الحلم كله بنفسه. تعالى اسمعه 🌙 (5/5)']
];
async function nextChapter(env, p) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS story(user_id TEXT PRIMARY KEY, series INTEGER, ch INTEGER)').run();
  let r = await env.DB.prepare('SELECT series,ch FROM story WHERE user_id=?').bind(String(p.user_id)).first();
  let se = r ? r.series : Math.floor(Math.random() * SERIES.length), ch = r ? r.ch : 0;
  if (ch >= SERIES[se % SERIES.length].length) { se = (se + 1) % SERIES.length; ch = 0; }
  const t = SERIES[se % SERIES.length][ch];
  await env.DB.prepare('INSERT OR REPLACE INTO story(user_id,series,ch) VALUES(?,?,?)').bind(String(p.user_id), se, ch + 1).run();
  return {t};
}

async function notify(env) {
  const now = Date.now(), rows = await env.DB.prepare('SELECT * FROM players WHERE notify=1 AND chat_id IS NOT NULL AND last_visit>? AND last_visit<? AND last_notified<? ORDER BY last_notified LIMIT 200').bind(now - 45 * 864e5, now - 18 * 36e5, now - 22 * 36e5).all();
  let sent = 0;
  for (const p of rows.results) {
    const hour = new Date(now + (p.tz || 0) * 6e4).getUTCHours(); if (hour < 10 || hour >= 22) continue;
    if (now - p.last_visit > 7 * 864e5 && now - p.last_notified < 6.5 * 864e5) continue;   // الغايب من أسبوع: رسالة واحدة في الأسبوع
    if (sent >= 40) break; sent++;
    let st = {}; try { st = JSON.parse(p.state) || {}; } catch {}
    const away = (now - p.last_visit) / 36e5, mem = st.mem || {};
    const H = hij(new Date(now)), isRam = H.m === 9, isEid = (H.m === 10 && H.d <= 3) || (H.m === 12 && H.d >= 9 && H.d <= 13);
    const pool = MSGS.filter(x => (!x.ram || isRam) && (!x.eid || isEid) && (!x.m || mem[x.m]) && (!x.away || away >= x.away) && (!x.s || (st.streak || 0) >= x.s) && (!x.h || (st.habs || []).length) && (!x.late || hour >= 19)), special = pool.filter(x => x.m || x.away || x.s || x.h || x.late);
    const src = special.length && Math.random() < .6 ? special : pool; let pick = src[Math.floor(Math.random() * src.length)] || MSGS[0];
    let storyPick = null; try { if (Math.random() < .5 && !(st.cap || []).some(c => !c.done && c.at <= now)) storyPick = await nextChapter(env, p); } catch (e) { console.log('story', e && e.message); }
    if (storyPick) pick = storyPick;
    const due = (st.cap || []).some(c => !c.done && c.at <= now); if (due) pick = {t:'وصلتك رسالة من نفسك 💌 {dog} كان حافظها لحد ما جه وقتها... تعالى افتحها'};
    const r = await tg(env, 'sendMessage', {chat_id:p.chat_id, text:pick.t.replace(/\{dog\}/g, st.name || 'صاحبك').replace(/\{e\}/g, EMO[st.pet] || '🐾').replace(/\{n\}/g, st.streak || 1), reply_markup:openBtn(env, 'روح له 🐾')});
    await env.DB.prepare('UPDATE players SET last_notified=?, notify=? WHERE user_id=?').bind(now, r.status === 403 ? 0 : 1, p.user_id).run();
  }
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    try {
      if (req.method === 'OPTIONS') return cors(env, new Response(null, {status:204}));
      if (url.pathname === '/webhook' && req.method === 'POST') return await webhook(req, env);
      if (url.pathname === '/ads/postback') return await postback(url, env);
      if (url.pathname.startsWith('/api/')) return cors(env, await api(req, env, url));
      if (url.pathname === '/setup' && url.searchParams.get('key') === env.WEBHOOK_SECRET) {
        const a = await (await tg(env, 'setWebhook', {url:url.origin + '/webhook', secret_token:env.WEBHOOK_SECRET})).json();
        const b = await (await tg(env, 'setChatMenuButton', {menu_button:{type:'web_app', text:'أليف', web_app:{url:env.MINIAPP_URL}}})).json();
        return json({webhook:a, menu:b});
      }
    } catch (e) { console.log('error', e && e.message); return json({error:'server'}, 500); }
    return env.ASSETS ? env.ASSETS.fetch(req) : new Response('alif-api ok');
  },
  scheduled(e, env, ctx) { ctx.waitUntil(notify(env)); }
};
