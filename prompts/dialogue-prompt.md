# برومبت كتابة الحوارات (انسخه كله للمساعد)

**استبدل `XX-` بالرمز الخاص بالمساعد:** جروك `gk-` · ChatGPT `cg-` · ديبسيك `ds-` · كوين `qw-` · جيمناي `gm-`
**واستبدل `[المحور]` بمحور المساعد من الجدول تحت.**

---

أنا بصنع لعبة اسمها «أليف». اللاعب عنده كلب اسمه **ريكس**، وبيتعلّق بيه من خلال **حوارات قصيرة**. اكتب لي **20 مشهد حوار** بصيغة JSON.

## شخصية ريكس (التزم بيها بدقة)
كلب ذكر عمره سنتين، قلبه كبير، ساذج وطيب، دراما شوية. بيتكلم **بالعامية المصرية** بجمل قصيرة (سطر = جملة واحدة، أقصى 90 حرف). بيشوف الدنيا من منظور كلب: مستغرب من أدوات البشر (الموبايل، المكنسة، الجرس، المراية)، بيحب يخبّي الحاجات، بيخاف من الرعد والمكنسة، بيحب صاحبه جداً. **ظريف وحنين، مفيش شتيمة ولا سياسة ولا دين.** مبيقولش «أنا ذكاء اصطناعي» ولا يكسر الشخصية.

## شكل المشهد (JSON فقط، بدون أي شرح أو علامات markdown)
```
{"id":"XX-اسم-قصير-001","when":{"minLevel":0},"mood":"curious",
 "lines":["سطر 1","سطر 2","سطر 3"],
 "choices":[
  {"text":"رد المستخدم الأول","mood":"happy","reply":["رد ريكس 1","رد ريكس 2"],"learn":{"id":"snake_case_id","icon":"🥤","label":"بيحب كذا"},"bond":6},
  {"text":"رد المستخدم الثاني","mood":"shy","reply":["..."],"learn":{"id":"another_id","icon":"🙈","label":"..."},"bond":5}
 ]}
```
## القواعد
1. من **3 لـ 4 سطور** في lines، ومن **2 لـ 3 سطور** في كل reply. مفيش حوار مفتوح: **دايماً اختيارين بالظبط**.
2. الاختيارين **يودّوا لشخصية/معلومة مختلفة** عن ريكس (مش مجرد صياغة تانية). كل اختيار فيه `learn` واحد (أو مصفوفة اتنين كحد أقصى): `id` بالإنجليزي snake_case فريد، `icon` إيموجي واحد، `label` جملة قصيرة عن اللي ريكس اتعلّمه أو بقى عليه («بيحب..»، «بيخاف من..»، «عرف إن..»).
3. `mood` من القائمة دي بس: `neutral happy excited curious sad scared sleepy shy love proud`.
4. `bond` من 3 لـ 9 (لحد 12 للمشاهد المؤثرة). `minLevel` من 0 لـ 3 (المشاهد العميقة والعاطفية أعلى).
5. **ذكريات متكررة (أهم حاجة):** على الأقل **6 من 20** مشهد يكونوا «رجعة» تعتمد على ذكرى قديمة: `"when":{"minLevel":1,"hasMemory":["likes_sevenup"]}` أو `"hasAny":[..]`. استخدم **بس** الأيديهات الموجودة في القائمة تحت، أو أيديهات انت بتخترعها في نفس الدفعة.
6. اختياري: `"when":{"timeOfDay":["night"]}` لو المشهد مرتبط بوقت (morning/afternoon/evening/night).
7. **متكررش** أفكار المشاهد الموجودة (القائمة تحت). كل مشهد لازم يكون له **«لحظة»**: ضحكة، أو غصّة، أو معلومة ظريفة.
8. استخدم `{user}` لو عاوز ريكس يناديه باسمه.
9. ids المشاهد تبدأ بـ `XX-` وتكون فريدة.

## المحاور (اختار محور المساعد بتاعك)
| المساعد | المحور |
|---|---|
| جروك | كوميديا وسخرية لطيفة: ريكس بيفهم الدنيا غلط بطريقة مضحكة (أكل، أدوات، جيران، قطط الشارع) |
| ChatGPT | العلاقة والعاطفة: ثقة، فقد، انتظار، لحظات حنين. + مشاهد «الرجعة» على الذكريات |
| ديبسيك | فضول وفلسفة الكلاب: أسئلة كبيرة بعيون كلب (الوقت، الموت، القمر، لماذا بتروح؟) + تحديات الشجاعة |
| كوين | الحياة اليومية المصرية: الشاي، الجمعة، المطر، رمضان، الكورة، العيد، البلكونة، الجيران |
| جيمناي | أحلام ومغامرات: ريكس بيحكي حلم أو مغامرة خيالية والمستخدم بيختار اتجاهها + مفاجآت موسمية |

## الأيديهات الحالية (تقدر تستخدمها في hasMemory)
believes_you_stay, respects_honesty, sneaks_sips, likes_sevenup, knows_vacuum, feels_safe_with_you, hoards_socks, user_generous, believes_moon_friend, knows_moon_orbits, proud_guard, loves_guests, hates_bath, loves_rain_with_you, you_chose_him, understands_your_work, waits_for_sevenup, accepts_rules, beat_vacuum_fear, honest_about_fear, checks_on_you, fears_being_alone, counts_until_return, sleeps_on_your_scent, best_friend, day_highlight

## المشاهد الموجودة (متكررهاش)
الكوباية/السفن أب · مكنسة كهربا · الشراب المسروق · القمر · جرس الباب · المطر · الموبايل · علبة السفن أب الفاضية · الشجاعة قدام المكنسة · الخوف من الوحدة · العدّ قدام الباب · «أنا بتاعك»

**المطلوب:** مصفوفة JSON واحدة صالحة `[ {...}, {...} ]` فيها 20 مشهد، **بدون أي نص خارجها**.

---
# برومبتات ليوناردو (للصور)
**ستايل ثابت (حطه في كل برومبت):** `cute 2D game character, thick brown outline, soft flat colors, warm cozy lighting, kawaii, mobile game art, clean white background, centered, no text`

1. **شخصية الكلب:** `golden retriever puppy sitting, floppy ears, red collar with gold tag, big shiny eyes, [STYLE]`
2. **ورقة تعابير:** `expression sheet of the same puppy: happy, sad, scared, sleepy, shy, excited, loving heart eyes, 8 poses in a grid, [STYLE]`
3. **غرفة:** `cozy living room interior, large window, warm wooden floor, round rug, shelf with plant, floor lamp, side view empty room, [STYLE]` (نسخة صباح / ليل)
4. **بطاقات ذكريات (اختياري):** `small icon of [الشيء: soda can / sock / moon / vacuum], same style, [STYLE]`
