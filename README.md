# أليف 🐶
ميني آب تليجرام: كلب بتتعلّق بيه عن طريق حوارات بردّين ثابتين، وهو بيفتكر اللي اتعلّمه.

## الهيكل
- `miniapp/` الواجهة (index.html + data/ للحوارات) ← تترفع على Cloudflare Pages
- `worker/` الـ API والإشعارات والبوت ← Cloudflare Workers + D1
- `prompts/dialogue-prompt.md` برومبت المساعدين وليوناردو

## تشغيل بسيط (بدون Worker) — 5 دقايق
1. ارفع محتوى مجلد `miniapp` على Cloudflare Pages (Direct Upload، تقدر ترفع zip).
2. في @BotFather: `/newbot` ثم `/newapp` أو Menu Button وحط رابط Pages.
3. شغّال! الحفظ بيتم على جهاز اللاعب (localStorage).

## تشغيل كامل (إشعارات + حفظ سحابي)
1. Workers & Pages > D1 > Create database باسم `alif`، وشغّل محتوى `worker/schema.sql` في Console.
2. أنشئ Worker (من GitHub أو الصق `worker/src/index.js`)، واربط D1 باسم `DB`.
3. Settings: Variable `MINIAPP_URL` = رابط Pages. Secrets: `BOT_TOKEN` (من BotFather) و `WEBHOOK_SECRET` (أي كلمة سر طويلة).
4. افتح في المتصفح: `https://<worker>.workers.dev/setup?key=<WEBHOOK_SECRET>` مرة واحدة.
5. في `miniapp/index.html` اكتب رابط الـ Worker في `API_BASE` وارفع تاني.
6. الـ Cron (كل ساعة) هيبعت إشعارات لطيفة لمن غاب 18+ ساعة، بين 10 الصبح و10 بالليل بتوقيته.

## إضافة حوارات جديدة
1. خد من مساعد JSON بالبرومبت. 2. احفظه في `miniapp/data/اسم.json`. 3. أضف اسم الملف في `miniapp/data/manifest.json`. 4. ارفع.
جرّب محلياً/على الرابط بإضافة `?dev=1` (بيلغي حد 3 حوارات يومياً).
