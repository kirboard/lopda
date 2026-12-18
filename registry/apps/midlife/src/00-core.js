/* 中年修炼手册 / MidLife: the core. A day has three free slots (morning, afternoon, evening); each slot is one
   hobby's small game, which pays 心得 (experience). Stars on a hobby come from its 心得; when every hobby of a
   tier has a star, you move up a tier. MIT License. Copyright (c) 2026 Haowei Wu.
   Everything is drawn on lo-game's 160 x 144 four-tone screen; on a phone the canvas grows around it and the
   extra rows are a dark ceiling above and the floor below (sdk/UI.md 13). */
var ML = {};
var INK = 0, DARK = 1, MID = 2, PAPER = 3;
var HUD = 14;                      /* the top strip of the world: the day, the slot, the tier */
var game = LoGame.create({
  width: 160, height: 144, lang: "zh", fill: true,
  bands: function (s, st) { (ML.bands || roomBands)(s, st); }
});
var T = game.t;
function t(zh, en, vars) { return T({ zh: zh, en: en }, vars); }
document.documentElement.lang = game.lang === "zh" ? "zh-CN" : "en";
ML.rnd = LoGame.rng((Date.now() >>> 0) ^ 0x2545f491);
function rand(a, b) { return a + ML.rnd.next() * (b - a); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
/* a generator seeded from a mixed number: xorshift's first draws follow nearby seeds, so the seed is hashed first */
ML.seed = function (n) {
  var h = (n | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16;
  return LoGame.rng((h >>> 0) || 1);
};

/* ---------------- the bands: a dark ceiling above the world, the floor under it ----------------
   Every pixel every call (LO-GAME.md 2.1). ML.floor is the tone of the scene's ground, so the floor carries on. */
function roomBands(s, st) {
  var ground = st.y + st.worldH;
  s.clear(INK);
  if (s.height > ground) {
    s.rect(0, ground, st.w, s.height - ground, ML.floor == null ? DARK : ML.floor);
    s.dither(0, ground + 2, st.w, s.height - ground - 2, INK, 1);
    s.rect(0, ground, st.w, 1, INK);
  }
}

/* ---------------- the hobbies ----------------
   tier 0 入门 ... 4 神级. scene: the small game's scene, null while it is not built yet (later slices).
   titles: the title each star gives, the first is the beginner's, the third the master's. */
ML.TIERS = [["入门", "Novice"], ["进阶", "Adept"], ["熟练", "Seasoned"], ["高手", "Expert"], ["神级", "Sage"]];
ML.HOBBIES = [
  /* 入门 */
  { id: "fish", tier: 0, zh: "钓鱼", en: "Fishing", scene: "fish",
    titles: [["空军", "Skunked"], ["野钓人", "Wild angler"], ["钓鱼佬", "Old angler"]] },
  { id: "tea", tier: 0, zh: "喝茶", en: "Tea", scene: "tea",
    titles: [["茶客", "Tea drinker"], ["老茶客", "Tea regular"], ["茶痴", "Tea devotee"]] },
  { id: "foot", tier: 0, zh: "泡脚", en: "Foot soak", scene: "foot",
    titles: [["泡脚新人", "Soak rookie"], ["养生达人", "Wellness fan"], ["足浴宗师", "Soak master"]] },
  { id: "beads", tier: 0, zh: "盘串", en: "Beads", scene: "beads",
    titles: [["手串新手", "Bead rookie"], ["文玩爱好者", "Curio fan"], ["包浆大师", "Patina master"]] },
  { id: "cup", tier: 0, zh: "保温杯", en: "Thermos", scene: "cup",
    titles: [["养生入门", "Health newbie"], ["杯不离手", "Never without it"], ["枸杞宗师", "Goji master"]] },
  { id: "quit", tier: 0, zh: "戒烟", en: "Quitting", scene: "quit",
    titles: [["戒烟第一次", "First quit"], ["戒烟专业户", "Serial quitter"], ["真戒了", "Really quit"]] },
  { id: "video", tier: 0, zh: "短视频", en: "Short videos", scene: "video",
    titles: [["刷了一会儿", "Just a few"], ["停不下来", "Can't stop"], ["凌晨两点", "2 a.m."]] },
  { id: "gacha", tier: 0, zh: "手游", en: "Mobile game", scene: "gacha",
    titles: [["每日签到", "Daily login"], ["十连抽", "Ten-pull"], ["保底了", "Pity pull"]] },
  { id: "novel", tier: 0, zh: "小说", en: "Web novels", scene: "novel",
    titles: [["看了一章", "One chapter"], ["追更中", "Keeping up"], ["全订阅", "Every chapter"]] },
  { id: "veg", tier: 0, zh: "买菜", en: "Groceries", scene: "veg",
    titles: [["会挑菜", "Picks well"], ["菜市场熟客", "Market regular"], ["抹零专家", "Rounds it down"]] },
  { id: "cook", tier: 0, zh: "做饭", en: "Cooking", scene: "cook",
    titles: [["会炒蛋", "Scrambles eggs"], ["家常菜", "Home cook"], ["掌勺", "Head chef"]] },
  { id: "dishes", tier: 0, zh: "洗碗", en: "Dishes", scene: "dishes",
    titles: [["洗了一次", "Washed once"], ["主动洗碗", "Volunteers"], ["洗碗机都不用", "No machine needed"]] },
  { id: "cloud", tier: 0, zh: "网盘囤片", en: "Cloud hoard", scene: "cloud",
    titles: [["转存了", "Saved a link"], ["网盘满了", "Drive full"], ["下次一定看", "Will watch it"]] },
  /* 进阶 */
  { id: "baijiu", tier: 1, zh: "白酒", en: "Baijiu", scene: "baijiu",
    titles: [["能喝两口", "A sip or two"], ["酒桌常客", "Table regular"], ["品酒师", "Taster"]] },
  { id: "watch", tier: 1, zh: "腕表", en: "Watches", scene: "watch",
    titles: [["戴表的人", "Wears a watch"], ["表友", "Watch buddy"], ["表痴", "Watch nut"]] },
  { id: "golf", tier: 1, zh: "高尔夫", en: "Golf", scene: "golf",
    titles: [["下场了", "On the course"], ["球友", "Golf buddy"], ["单差", "Single digit"]] },
  { id: "photo", tier: 1, zh: "摄影", en: "Photos", scene: "photo",
    titles: [["拍鸟的", "Birder"], ["长枪短炮", "Big lens"], ["摄影大爷", "Photo uncle"]] },
  { id: "drive", tier: 1, zh: "自驾游", en: "Road trip", scene: "drive",
    titles: [["上高速了", "On the highway"], ["老司机", "Old driver"], ["说走就走", "Just go"]] },
  { id: "moto", tier: 1, zh: "摩托", en: "Motorbike", scene: "moto",
    titles: [["买了头盔", "Got a helmet"], ["周末骑士", "Weekend rider"], ["家里还不知道", "Family doesn't know"]] },
  { id: "camp", tier: 1, zh: "露营", en: "Camping", scene: "camp",
    titles: [["停车场露营", "Car-park camper"], ["精致露营", "Glamper"], ["天幕大师", "Tarp master"]] },
  { id: "stock", tier: 1, zh: "投资", en: "Investing", scene: "stock",
    titles: [["开户了", "Opened an account"], ["价值投资", "Value investor"], ["长期持有", "Holding long"]] },
  { id: "coffee", tier: 1, zh: "咖啡", en: "Coffee", scene: "coffee",
    titles: [["买了咖啡机", "Bought a machine"], ["磨豆机比机器贵", "Grinder cost more"], ["咖啡豆鄙视链", "Bean snob"]] },
  { id: "cocktail", tier: 1, zh: "调酒", en: "Cocktails", scene: "cocktail",
    titles: [["会兑雪碧", "Adds lemonade"], ["家庭酒吧", "Home bar"], ["三层不混", "Three clean layers"]] },
  { id: "earbuds", tier: 1, zh: "9.9 包邮耳机", en: "Bargain earbuds", scene: "earbuds",
    titles: [["下单了", "Ordered"], ["抽屉里五副", "Five in a drawer"], ["音质还行", "Sounds fine"]] },
  { id: "charger", tier: 1, zh: "充电头", en: "Chargers", scene: "charger",
    titles: [["有个快充", "One fast charger"], ["一抽屉", "A drawerful"], ["氮化镓", "GaN brick"]] },
  { id: "cable", tier: 1, zh: "充电线", en: "Cables", scene: "cable",
    titles: [["一根线", "One cable"], ["一抽屉线", "A drawer of cables"], ["线都理好了", "Cables tidied"]] },
  { id: "flea", tier: 1, zh: "出二手", en: "Selling used", scene: "flea",
    titles: [["挂上去了", "Listed it"], ["在吗", "Still there?"], ["不包邮", "No free post"]] },
  /* 熟练 */
  { id: "lure", tier: 2, zh: "路亚", en: "Lure", scene: "lure",
    titles: [["装备党", "Gear first"], ["路亚佬", "Lure man"], ["爆护王", "Full bucket"]] },
  { id: "teapet", tier: 2, zh: "茶宠", en: "Tea pet", scene: "teapet",
    titles: [["养了一只", "Got one"], ["茶宠爸爸", "Tea pet dad"], ["一盘包浆", "All patina"]] },
  { id: "offroad", tier: 2, zh: "改装越野", en: "Off-road", scene: "offroad",
    titles: [["改了轮胎", "New tires"], ["越野玩家", "Off-roader"], ["能上山", "Goes uphill"]] },
  { id: "lecture", tier: 2, zh: "讲座", en: "Seminars", scene: "lecture",
    titles: [["听过一节", "Heard one"], ["认知升级", "Mind upgraded"], ["醍醐灌顶", "Enlightened"]] },
  { id: "review", tier: 2, zh: "复盘", en: "Hindsight", scene: "review",
    titles: [["会看 K 线", "Reads charts"], ["复盘达人", "Hindsight pro"], ["事后诸葛", "Always right later"]] },
  { id: "hifi", tier: 2, zh: "音响", en: "Hi-fi", scene: "hifi",
    titles: [["听得出", "Can hear it"], ["换了线", "New cables"], ["金耳朵", "Golden ears"]] },
  { id: "nas", tier: 2, zh: "NAS", en: "NAS", scene: "nas",
    titles: [["买了硬盘", "Bought disks"], ["8T 满了", "8 TB full"], ["从来没看", "Never watched"]] },
  { id: "router", tier: 2, zh: "软路由", en: "Soft router", scene: "router",
    titles: [["刷了固件", "Flashed it"], ["插件全装", "Every plugin"], ["网又断了", "Down again"]] },
  { id: "wire", tier: 2, zh: "电工", en: "Wiring", scene: "wire",
    titles: [["会换灯泡", "Changes bulbs"], ["自己换插座", "Does sockets"], ["持证电工", "Licensed"]] },
  { id: "wood", tier: 2, zh: "木工", en: "Woodwork", scene: "wood",
    titles: [["做了小板凳", "Made a stool"], ["榫卯", "Joinery"], ["一屋子锯末", "Sawdust everywhere"]] },
  { id: "fix", tier: 2, zh: "维修", en: "Repairs", scene: "fix",
    titles: [["拧了颗螺丝", "Turned a screw"], ["家电医生", "Appliance doctor"], ["多出两颗螺丝", "Two screws spare"]] },
  { id: "reno", tier: 2, zh: "装修", en: "Renovation", scene: "reno",
    titles: [["看了样板间", "Saw the show flat"], ["自己监工", "Site boss"], ["听老婆的", "Wife decides"]] },
  { id: "plane", tier: 2, zh: "航模", en: "Model planes", scene: "plane",
    titles: [["飞起来了", "It flew"], ["遥控高手", "Ace pilot"], ["炸机三次", "Three crashes"]] },
  { id: "vibe", tier: 2, zh: "手搓 App", en: "Vibe coding", scene: "vibe",
    titles: [["许了个愿", "Made a wish"], ["额度用完", "Out of credits"], ["东半球第二好", "Second best in the East"]] },
  /* 高手 */
  { id: "gym", tier: 3, zh: "健身", en: "Gym", scene: "gym",
    titles: [["办了卡", "Got a card"], ["练过的", "Been training"], ["腱子肉", "Built"]] },
  { id: "marathon", tier: 3, zh: "马拉松", en: "Marathon", scene: "marathon",
    titles: [["完赛了", "Finished"], ["跑团团长", "Club captain"], ["全马破四", "Sub four"]] },
  { id: "cycle", tier: 3, zh: "骑行", en: "Cycling", scene: "cycle",
    titles: [["买了车", "Bought a bike"], ["骑行党", "Club rider"], ["环湖一圈", "Round the lake"]] },
  { id: "mba", tier: 3, zh: "商学院", en: "MBA class", scene: "mba",
    titles: [["插班生", "New student"], ["同学会长", "Class rep"], ["闭环了", "Closed the loop"]] },
  { id: "declutter", tier: 3, zh: "断舍离", en: "Declutter", scene: "declutter",
    titles: [["扔了一件", "Threw one out"], ["轻装", "Travelling light"], ["空了", "Empty"]] },
  { id: "forum", tier: 3, zh: "军事", en: "Military forum", scene: "forum",
    titles: [["评论区", "Comment section"], ["云指挥", "Armchair general"], ["战略大师", "Grand strategist"]] },
  { id: "code", tier: 3, zh: "学编程", en: "Coding", scene: "code",
    titles: [["Hello world", "Hello world"], ["能跑就行", "If it runs"], ["别动它", "Don't touch it"]] },
  { id: "lang", tier: 3, zh: "学外语", en: "Languages", scene: "lang",
    titles: [["打卡第一天", "Day one"], ["打卡百天", "Day 100"], ["会说你好", "Can say hello"]] },
  { id: "instr", tier: 3, zh: "学乐器", en: "Instrument", scene: "instr",
    titles: [["买了萨克斯", "Bought a sax"], ["会小星星", "Twinkle twinkle"], ["吹给自己听", "Plays for himself"]] },
  { id: "brush", tier: 3, zh: "练书法", en: "Calligraphy", scene: "brush",
    titles: [["横平竖直", "Level and straight"], ["写个福", "Writes a 'fu'"], ["自成一体", "His own style"]] },
  { id: "draw", tier: 3, zh: "学绘画", en: "Drawing", scene: "draw",
    titles: [["画鸡蛋", "Draws eggs"], ["速写本", "Sketchbook"], ["画得像", "Looks like it"]] },
  { id: "dance", tier: 3, zh: "广场舞", en: "Square dance", scene: "dance",
    titles: [["站后排", "Back row"], ["领舞", "Leads"], ["音响最大", "Loudest speaker"]] },
  { id: "taichi", tier: 3, zh: "打太极", en: "Tai chi", scene: "taichi",
    titles: [["起势", "Opening move"], ["云手", "Cloud hands"], ["收势", "Closing move"]] },
  { id: "solar", tier: 3, zh: "阳台光伏", en: "Balcony solar", scene: "solar",
    titles: [["装了一块板", "One panel"], ["追着太阳转", "Chases the sun"], ["一百年回本", "Pays back in 100 years"]] },
  /* 神级: winning by not doing */
  { id: "silence", tier: 4, zh: "沉默", en: "Silence", scene: "silence",
    titles: [["没说话", "Said nothing"], ["不吭声", "Quiet one"], ["大音希声", "Great sound, no sound"]] },
  { id: "chess", tier: 4, zh: "下棋", en: "Chess", scene: "chess",
    titles: [["自己下", "Plays himself"], ["和棋", "A draw"], ["无胜无负", "No win, no loss"]] },
  { id: "stargaze", tier: 4, zh: "观星", en: "Stars", scene: "stargaze",
    titles: [["抬头了", "Looked up"], ["数星星", "Counting stars"], ["满天星", "Full sky"]] },
  { id: "garden", tier: 4, zh: "种菜", en: "Garden", scene: "garden",
    titles: [["种下了", "Planted"], ["发芽了", "Sprouted"], ["自给自足", "Self-sufficient"]] },
  { id: "tea2", tier: 4, zh: "喝茶", en: "Tea", scene: "tea2",
    titles: [["还是茶", "Still tea"], ["看山是山", "A hill is a hill"], ["一杯就好", "One cup will do"]] },
  { id: "shrug", tier: 4, zh: "不解释", en: "No reason", scene: "shrug",
    titles: [["……", "..."], ["……！", "...!"], ["……。", "...."]] },
  { id: "aquarium", tier: 4, zh: "养鱼", en: "Fish tank", scene: "aquarium",
    titles: [["一缸水", "A tank of water"], ["鱼还活着", "Fish alive"], ["水比鱼贵", "Water costs more"]] },
  { id: "bird", tier: 4, zh: "养鸟", en: "Songbird", scene: "bird",
    titles: [["早上遛鸟", "Morning walk"], ["叫得好", "Sings well"], ["鸟比人懂事", "Wiser than people"]] },
  { id: "gecko", tier: 4, zh: "爬宠", en: "Reptile", scene: "gecko",
    titles: [["它没动", "It didn't move"], ["它眨眼了", "It blinked"], ["一起不动", "Still together"]] },
  { id: "bugs", tier: 4, zh: "昆虫", en: "Insects", scene: "bugs",
    titles: [["抓到一只", "Caught one"], ["标本盒", "Specimen box"], ["放生了", "Let them go"]] },
  { id: "sun", tier: 4, zh: "晒太阳", en: "Sunbathing", scene: "sun",
    titles: [["晒了一会", "A little sun"], ["背也晒了", "Back too"], ["跟着太阳挪", "Follows the sun"]] },
  { id: "philo", tier: 4, zh: "哲学", en: "Philosophy", scene: "philo",
    titles: [["想了想", "Thought a bit"], ["为什么", "Why"], ["想通了", "Got it"]] },
  { id: "zen", tier: 4, zh: "冥想", en: "Meditation", scene: "zen",
    titles: [["坐住了", "Sat still"], ["一呼一吸", "In, out"], ["空", "Empty"]] },
  { id: "quantum", tier: 4, zh: "量子纠缠", en: "Quantum", scene: "quantum",
    titles: [["没看懂", "Lost"], ["既在又不在", "Here and not"], ["不观测", "Don't look"]] },
  { id: "oldphone", tier: 4, zh: "抚摸旧手机", en: "Old phone", scene: "oldphone",
    titles: [["还能开机", "Still turns on"], ["电池鼓了", "Swollen battery"], ["舍不得扔", "Can't throw it out"]] }
];
/* the hobbies whose small game exists in this version */
ML.BUILT = {};
ML.hobby = function (id) { for (var i = 0; i < ML.HOBBIES.length; i++) if (ML.HOBBIES[i].id === id) return ML.HOBBIES[i]; return null; };
/* the highest tier you can reach in this version: one past the last tier with a playable hobby (it shows what comes next) */
ML.topTier = function () {
  var top = 0, k = -1;
  ML.HOBBIES.forEach(function (h) { top = Math.max(top, h.tier); if (ML.BUILT[h.id]) k = Math.max(k, h.tier); });
  return Math.min(top, k + 1);
};
ML.inTier = function (k) { return ML.HOBBIES.filter(function (h) { return h.tier === k; }); };
ML.name = function (h) { return t(h.zh, h.en); };
ML.STARS = [3, 9, 18];            /* 心得 for one, two and three stars: three good days, then a week, then a fortnight */
ML.stars = function (id) {
  var x = (ML.S && ML.S.xp[id]) || 0, n = 0;
  for (var i = 0; i < ML.STARS.length; i++) if (x >= ML.STARS[i]) n = i + 1;
  return n;
};
ML.title = function (id) { var n = ML.stars(id), h = ML.hobby(id); return n ? t(h.titles[n - 1][0], h.titles[n - 1][1]) : ""; };
/* the tier's breakthrough: ML.NEED of its hobbies with a star. A tier holds more hobbies than that, so you pick the
   ones you like and leave the rest; missing() is how many stars are still to find */
ML.NEED = 6;
ML.starred = function (k) { return ML.inTier(k).filter(function (h) { return ML.stars(h.id) >= 1; }).length; };
ML.missing = function () { return Math.max(0, Math.min(ML.NEED, ML.inTier(ML.S.tier).length) - ML.starred(ML.S.tier)); };

/* ---------------- the day: three slots, the almanac, the weather ---------------- */
ML.SLOTS = [["上午", "AM"], ["下午", "PM"], ["晚上", "Eve"]];
ML.slotName = function (k) { var s = ML.SLOTS[Math.max(0, Math.min(ML.SLOTS.length - 1, k | 0))]; return t(s[0], s[1]); };
/* 黄历: each day one hobby you can play is 宜 (its 心得 doubles today) and one small thing is 忌, just for the line */
ML.AVOID = [["熬夜", "staying up"], ["抬杠", "arguing"], ["吃宵夜", "late snacks"], ["看手机到半夜", "phone till 2 am"],
  ["空腹喝茶", "tea before food"], ["久坐", "sitting all day"], ["生闷气", "sulking"], ["吹空调睡觉", "AC all night"]];
ML.lucky = function (day) {
  var open = ML.inTier(ML.S.tier).filter(function (h) { return ML.BUILT[h.id]; });
  if (!open.length) return null;
  return open[Math.floor(ML.seed(day * 131 + 7).next() * open.length)].id;
};
ML.avoid = function (day) { var a = ML.AVOID[Math.floor(ML.seed(day * 53 + 3).next() * ML.AVOID.length)]; return t(a[0], a[1]); };
ML.WEATHER = [["晴", "Sunny"], ["多云", "Cloudy"], ["小雨", "Light rain"]];
ML.weather = function (day) { var r = ML.seed(day * 97 + 11).next(); return r < 0.5 ? 0 : r < 0.8 ? 1 : 2; };

/* ---------------- life: the things that take a slot without asking ----------------
   From day 3 about one day in four, one slot of the day goes to something else. Nobody is to blame for it. */
ML.EVENTS = {
  overtime: { zh: "加班", en: "Overtime", lines: [["临时加班。爱好明天再说。", "Called in to work. The hobby can wait."], ["领导说：辛苦了。", "The boss said: thanks for staying."]] },
  ptm: { zh: "家长会", en: "School meeting", lines: [["家长会。坐在小椅子上，腿没地方放。", "Parents' evening, on a child's chair. Knees up."], ["老师说孩子挺好，就是上课爱说话。", "The teacher says the kid is fine, just chatty."]] },
  furni: { zh: "逛家居店", en: "Furniture shop", lines: [["陪老婆逛家居店，走了一万步。", "Round the furniture shop with your wife: ten thousand steps."], ["出口那儿的冰淇淋还是一块钱。", "The ice cream by the exit is still cheap."]] }
};
ML.isEvent = function (id) { return Object.prototype.hasOwnProperty.call(ML.EVENTS, id); };
ML.event = function (day) {
  if (day < 3 || ML.seed(day * 19 + 5).next() >= 0.26) return null;
  var keys = Object.keys(ML.EVENTS);
  return { slot: Math.floor(ML.seed(day * 23 + 1).next() * 3), id: keys[Math.floor(ML.seed(day * 29 + 2).next() * keys.length)] };
};
/* the name of what filled a slot: a hobby or an event */
ML.doneName = function (id) { var h = ML.hobby(id), e = ML.EVENTS[id]; return h ? ML.name(h) : e ? t(e.zh, e.en) : id; };
ML.useSlot = function (id, xp) {
  var S = ML.S;
  S.today.push({ h: id, x: xp });
  S.slot = Math.min(3, S.slot + 1);
  ML.chat(1 + Math.floor(ML.seed(S.day * 7 + S.slot).next() * 2));
  ["mates", "fish", "block"].forEach(function (k, i) { S.chats[k].n = Math.min(99999, S.chats[k].n + Math.floor(ML.seed(S.day * 11 + S.slot * 3 + i).next() * 3)); });
};

/* ---------------- the family group: a phone that keeps getting messages ----------------
   Message n is fixed by n alone, so the group needs only a counter in the save. */
ML.chat = function (k) { var g = ML.S.group; g.n = Math.min(99999, g.n + k); };
ML.unread = function () { return ML.S.gend === "mute" ? 0 : ML.S.group.n - ML.S.group.read; };   /* muted in the ending: still there, just quiet */
/* name, and the one mark on the avatar: each different, so nobody is mistaken for anyone at a glance */
ML.KIN = [["妈", "Mum", "妈", "M"], ["爸", "Dad", "爸", "D"], ["二姨", "Auntie Er", "姨", "Er"], ["大姑", "Auntie Da", "姑", "Da"], ["表弟", "Cousin", "弟", "C"], ["老婆", "Wife", "妻", "W"]];
var CHAT = {
  text: [[0, "降温了，秋裤穿上。", "Cold snap. Long johns on."], [0, "周末回来吃饭吗？", "Home for dinner at the weekend?"],
    [1, "收到。", "Noted."], [2, "家里的橘子熟了，谁要？", "The oranges are ripe. Who wants some?"],
    [4, "哥，周末打球？", "Ball game at the weekend?"], [3, "孩子期末考得不错！", "The kid did well in the exams!"],
    [5, "晚上想吃什么？", "What do you want for dinner?"], [5, "记得取快递。", "Pick up the parcel."], [1, "[强]", "[thumbs up]"]],
  article: [[2, "冬天泡脚的五个好处", "Five good things about a winter foot soak"], [3, "人到中年，这几件事要想开", "At midlife, let these things go"],
    [1, "钓鱼的人，心态都好", "Anglers keep their calm"], [2, "每天一杯茶，身体会怎样", "A cup of tea a day does this"]],
  pic: [[2, "早上好", "Good morning"], [3, "周末愉快", "Happy weekend"], [1, "早上好", "Good morning"]],
  voice: [[1, "", ""], [2, "", ""]],
  buy: [[2, "橙子十斤，要的接龙", "10 kg of oranges, sign up below"], [3, "土鸡蛋，要的接龙", "Farm eggs, sign up below"]],
  env: [[3, "恭喜发财", "Good fortune"], [1, "大吉大利", "Best wishes"], [5, "晚饭钱", "Dinner money"], [2, "恭喜发财", "Good fortune"]]
};
var CHAT_KINDS = [["text", 34], ["article", 18], ["pic", 16], ["voice", 10], ["buy", 8], ["env", 14]];
ML.msg = function (n) {
  var r = ML.seed(n * 7919 + 13), x = r.next() * 100, kind = "text";
  for (var i = 0, acc = 0; i < CHAT_KINDS.length; i++) { acc += CHAT_KINDS[i][1]; if (x < acc) { kind = CHAT_KINDS[i][0]; break; } }
  var pool = CHAT[kind], e = pool[Math.floor(r.next() * pool.length)];
  return { n: n, kind: kind, who: e[0], zh: e[1], en: e[2], sec: 20 + Math.floor(r.next() * 41) };
};
ML.REPLIES = [["收到", "Noted"], ["[强]", "[like]"], ["好的", "OK"]];

/* the shelf: a hobby at three stars puts one thing on it (its icon); 断舍离 later takes things off */
ML.shelve = function (id) {
  var S = ML.S;
  if (ML.stars(id) >= 3 && S.shelf.indexOf(id) < 0 && S.thrown.indexOf(id) < 0) { S.shelf.push(id); return true; }
  return false;
};
/* moving up: every hobby of the tier has a star; from 高手 to 神级 the shelf must also be down to three things */
ML.SHELF_GATE = 3;
ML.canRise = function () {
  var S = ML.S;
  return S.tier < ML.topTier() && ML.missing() === 0 && (S.tier !== 3 || S.shelf.length <= ML.SHELF_GATE);
};

/* ---------------- the save ----------------
   {v: 1, day, slot: 0-2 the next free slot, today: [{h: hobby id, x: 心得 earned}] done today, morning: the day whose
    morning page was shown, tier: 0-4, xp: {hobby id: 心得}, gloss: the beads' patina 0-100, plays,
    fish: {n: fish caught, kong: rounds with none, big: big ones that got away}, foot: {best: seconds}, beads: {best: rubs},
    best: {game: number} the other games' bests and counters, shelf: [hobby ids] on the shelf, thrown: [ids] thrown out,
    group: {n: messages so far, read, mine: [{at, k}] your replies, env: {n: yuan, -1 missed}} the family group,
    chats: {mates, fish, block: {n, read, mine}} the other groups, pick: the hobby picked last in the list,
    garden: {at, seen}, ended: 1 after the ending, gend: "mute" | "morning" how the group ended}
   A save that cannot be read, or one from a newer version, is never written over (SPEC.md 8). */
var SAVE_V = 1;
ML.S = null; ML.saveOk = false; ML.saveMsg = null;
function freshSave() {
  return { v: SAVE_V, day: 1, slot: 0, today: [], morning: 0, tier: 0, xp: {}, gloss: 0, plays: 0,
    fish: { n: 0, kong: 0, big: 0 }, foot: { best: 0 }, beads: { best: 0 },
    best: {}, shelf: [], thrown: [], group: { n: 0, read: 0, mine: [], env: {} }, garden: { at: 0, seen: 0 }, ended: 0, gend: "",
    chats: { mates: { n: 3, read: 0, mine: [] }, fish: { n: 2, read: 0, mine: [] }, block: { n: 2, read: 0, mine: [] } }, pick: "" };
}
function ids(a, ok) {   /* a list of known ids, each once */
  var out = [];
  if (Array.isArray(a)) a.forEach(function (x) { if (typeof x === "string" && ok(x) && out.indexOf(x) < 0) out.push(x); });
  return out;
}
function num(v) { return typeof v === "number" && isFinite(v) && v >= 0 ? v : null; }
ML.load = function () {
  return game.load("save").then(function (v) {
    if (v == null) { ML.S = freshSave(); ML.saveOk = true; return; }
    if (typeof v !== "object" || typeof v.v !== "number") { ML.S = freshSave(); ML.saveMsg = t("存档格式不对，这次不保存", "Bad save: not saving"); return; }
    if (v.v > SAVE_V) { ML.S = freshSave(); ML.saveMsg = t("新版本的存档，这次不保存", "Newer save: not saving"); return; }
    var S = freshSave();
    ["day", "morning", "plays"].forEach(function (k) { if (num(v[k]) != null) S[k] = Math.floor(v[k]); });
    if (S.day < 1) S.day = 1;
    if (num(v.slot) != null) S.slot = clamp(Math.floor(v.slot), 0, 3);   /* 3: the day is played out, its night comes next */
    if (num(v.tier) != null) S.tier = clamp(Math.floor(v.tier), 0, ML.topTier());   /* only tiers this version has hobbies for */
    if (num(v.gloss) != null) S.gloss = clamp(v.gloss, 0, 100);
    if (v.xp && typeof v.xp === "object") ML.HOBBIES.forEach(function (h) { if (num(v.xp[h.id]) != null) S.xp[h.id] = Math.floor(v.xp[h.id]); });
    if (Array.isArray(v.today)) S.today = v.today.filter(function (d) { return d && (ML.hobby(d.h) || ML.isEvent(d.h)) && num(d.x) != null; }).slice(0, 3)
      .map(function (d) { return { h: d.h, x: Math.floor(d.x) }; });
    if (S.today.length > S.slot) S.today = S.today.slice(0, S.slot);
    ["fish", "foot", "beads"].forEach(function (k) {
      if (v[k] && typeof v[k] === "object") for (var f in S[k]) if (num(v[k][f]) != null) S[k][f] = Math.floor(v[k][f]);
    });
    if (v.best && typeof v.best === "object") for (var bk in v.best) if (/^[a-z0-9]{1,12}$/.test(bk) && num(v.best[bk]) != null) S.best[bk] = v.best[bk];
    S.shelf = ids(v.shelf, function (x) { return !!ML.hobby(x); });
    S.thrown = ids(v.thrown, function (x) { return !!ML.hobby(x) && S.shelf.indexOf(x) < 0; });
    var gp = v.group;
    if (gp && typeof gp === "object") {
      if (num(gp.n) != null) S.group.n = Math.min(99999, Math.floor(gp.n));
      if (num(gp.read) != null) S.group.read = Math.min(S.group.n, Math.floor(gp.read));
      if (Array.isArray(gp.mine)) S.group.mine = gp.mine.filter(function (m) { return m && num(m.at) != null && num(m.k) != null && m.k < 4; })
        .slice(-30).map(function (m) { return { at: Math.floor(m.at), k: Math.floor(m.k) }; });
      if (gp.env && typeof gp.env === "object") Object.keys(gp.env).slice(-40).forEach(function (k) {
        if (/^[0-9]{1,6}$/.test(k) && typeof gp.env[k] === "number" && isFinite(gp.env[k])) S.group.env[k] = gp.env[k];
      });
    }
    var mine = function (a) { return Array.isArray(a) ? a.filter(function (m) { return m && num(m.at) != null && num(m.k) != null && m.k < 4; })
      .slice(-30).map(function (m) { return { at: Math.floor(m.at), k: Math.floor(m.k) }; }) : []; };
    if (v.chats && typeof v.chats === "object") Object.keys(S.chats).forEach(function (k) {
      var c = v.chats[k];
      if (!c || typeof c !== "object") return;
      if (num(c.n) != null) S.chats[k].n = Math.min(99999, Math.floor(c.n));
      if (num(c.read) != null) S.chats[k].read = Math.min(S.chats[k].n, Math.floor(c.read));
      S.chats[k].mine = mine(c.mine);
    });
    if (typeof v.pick === "string" && ML.hobby(v.pick)) S.pick = v.pick;
    if (v.garden && typeof v.garden === "object") ["at", "seen"].forEach(function (k) { if (num(v.garden[k]) != null) S.garden[k] = Math.floor(v.garden[k]); });
    S.ended = v.ended ? 1 : 0;
    if (v.gend === "mute" || v.gend === "morning") S.gend = v.gend;
    ML.S = S; ML.saveOk = true;
  }, function () { ML.S = freshSave(); ML.saveMsg = t("存档读不出，这次不保存", "Save unreadable: not saving"); });
};
ML.save = function () {
  if (!ML.saveOk || !ML.S) return;
  game.save("save", ML.S);
  try { if (typeof PAD !== "undefined" && PAD.setSchema) PAD.setSchema(SAVE_V); } catch (e) {}
};

/* ---------------- a slot played: 心得, stars, the next slot ----------------
   lines: what the small game says about the round. Goes to the result card over the room. */
ML.finish = function (id, xp, lines) {
  var S = ML.S, h = ML.hobby(id), before = ML.stars(id), lucky = ML.lucky(S.day) === id;
  if (lucky) xp *= 2;
  S.xp[id] = (S.xp[id] || 0) + xp;
  ML.useSlot(id, xp); S.plays += 1;
  var shelved = ML.shelve(id);
  ML.save();
  game.go("result", { h: h, xp: xp, lucky: lucky, lines: lines || [], before: before, after: ML.stars(id), shelved: shelved });
};
/* the day is over: the next one starts with its almanac page */
ML.nextDay = function () {
  var S = ML.S;
  S.day += 1; S.slot = 0; S.today = [];
  ML.chat(2);   /* the morning pictures come in overnight */
  ML.save();
};

/* ---------------- particles and pops: small, few, gone in half a second ---------------- */
ML.parts = []; ML.pops = [];
ML.burst = function (x, y, n, tone, speed, grav) {
  for (var i = 0; i < n; i++) {
    var a = rand(0, Math.PI * 2), v = rand(speed * 0.4, speed);
    ML.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, life: rand(0.3, 0.6), tone: tone, g: grav == null ? 160 : grav });
  }
};
/* a newer word at about the same spot replaces the older one, so two never print over each other */
ML.pop = function (text, x, y) {
  for (var i = ML.pops.length - 1; i >= 0; i--) if (Math.abs(ML.pops[i].y - y) < 14 && Math.abs(ML.pops[i].x - x) < 60) ML.pops.splice(i, 1);
  ML.pops.push({ text: text, x: x, y: y, t: 0 });
};
ML.fxUpdate = function (dt) {
  for (var i = ML.parts.length - 1; i >= 0; i--) {
    var p = ML.parts[i];
    p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0) ML.parts.splice(i, 1);
  }
  for (var j = ML.pops.length - 1; j >= 0; j--) { ML.pops[j].t += dt; if (ML.pops[j].t > 1.1) ML.pops.splice(j, 1); }
};
ML.fxDraw = function (g) {
  for (var i = 0; i < ML.parts.length; i++) { var p = ML.parts[i]; g.pixel(p.x, p.y, p.tone); }
  for (var j = 0; j < ML.pops.length; j++) {
    var q = ML.pops[j], yy = q.y - Math.min(1, q.t * 2) * 10;
    if (q.t < 0.9 || Math.floor(q.t * 20) % 2) {
      /* on a dark plate inside the screen, so it reads over whatever is under it */
      ML.word(g, q.text, q.x, yy);
    }
  }
};
/* a word a round says (Nice, Too soon...): centred on x, kept inside the screen, on a plate so it reads over the picture */
ML.word = function (g, text, x, y, light) {
  var w = g.measure(text), x0 = Math.round(Math.max(3, Math.min(157 - w, x - w / 2)));
  g.rect(x0 - 2, Math.round(y), w + 4, 13, light ? PAPER : INK);
  g.text(text, x0, y, { color: light ? INK : PAPER });
};
ML.fxClear = function () { ML.parts.length = 0; ML.pops.length = 0; };

/* ---------------- drawing helpers ---------------- */
/* the strip at the top of the world: left words, and right words or a time bar (frac 1 full, 0 empty) */
ML.hud = function (g, left, right, frac) {
  g.rect(0, 0, 160, HUD, INK);
  g.rect(0, HUD - 1, 160, 1, DARK);
  if (left) g.text(left, 3, 1, { color: PAPER });
  if (frac != null) {
    g.rect(116, 4, 40, 6, DARK);
    g.rect(116, 4, Math.round(40 * clamp(frac, 0, 1)), 6, PAPER);
    g.frame(115, 3, 42, 8, MID);
  } else if (right) g.text(right, 157, 1, { color: PAPER, align: "right" });
};
/* a tip: a window as wide as the screen allows, every line wrapped and centred, the last line quieter */
ML.tip = function (g, lines, y) {
  var W = 148, inner = W - 12, rows = [];
  lines.forEach(function (l, i) { g.wrap(l, inner).forEach(function (w) { rows.push({ text: w, last: i === lines.length - 1 }); }); });
  var lh = 13, h = rows.length * lh + 8, top = y == null ? Math.round(78 - h / 2) : y;
  g.window(80 - W / 2, top, W, h);
  rows.forEach(function (r, i) { g.text(r.text, 80, top + 5 + i * lh, { align: "center", color: r.last ? DARK : INK }); });
};
ML.disc = function (g, cx, cy, rx, ry, tone) {
  for (var y = -Math.ceil(ry); y <= Math.ceil(ry); y++) {
    var f = 1 - (y * y) / (ry * ry); if (f < 0) continue;
    var hw = Math.round(rx * Math.sqrt(f));
    g.rect(Math.round(cx - hw), Math.round(cy + y), hw * 2 + 1, 1, tone);
  }
};
ML.ellipse = function (g, cx, cy, rx, ry, tone, part) {
  var n = Math.max(16, Math.ceil((rx + ry) * 3));
  for (var i = 0; i < n; i++) {
    var a = i / n * Math.PI * 2, s = Math.sin(a);
    if (part === "back" && s > 0) continue;
    if (part === "front" && s <= 0) continue;
    g.pixel(Math.round(cx + Math.cos(a) * rx), Math.round(cy + s * ry), tone);
  }
};

/* ---------------- sounds: soft, they repeat a lot ---------------- */
ML.SFX = {
  cast: { wave: "noise", from: 1400, to: 400, ms: 240, attack: 40, vol: 0.28 },
  plop: { wave: "triangle", from: 500, to: 180, ms: 90, vol: 0.35 },
  nibble: { wave: "triangle", from: 900, to: 800, ms: 30, vol: 0.15 },
  bite: { wave: "noise", from: 700, to: 200, ms: 200, attack: 5, vol: 0.32 },
  reel: { wave: "square", duty: 1, from: 300, to: 340, ms: 40, vol: 0.12 },
  catch: { wave: "triangle", from: 520, to: 1040, ms: 180, vol: 0.4 },
  miss: { wave: "triangle", from: 400, to: 220, ms: 180, vol: 0.3 },
  pour: { wave: "noise", from: 900, to: 700, ms: 110, attack: 10, vol: 0.12 },
  hot: { wave: "square", duty: 1, from: 880, to: 1320, ms: 160, vol: 0.25, vibrato: { depth: 0.6, rate: 16 } },
  sigh: { wave: "triangle", from: 300, to: 220, ms: 400, attack: 80, vol: 0.2 },
  click: { wave: "triangle", from: 1700, to: 1500, ms: 25, vol: 0.18 },
  slip: { wave: "triangle", from: 900, to: 300, ms: 140, vol: 0.25 },
  spark: { wave: "noise", from: 3000, to: 1500, ms: 90, attack: 1, vol: 0.3 },
  star: { wave: "triangle", from: 660, to: 1320, ms: 260, vol: 0.45 },
  page: { wave: "noise", from: 2000, to: 800, ms: 120, attack: 20, vol: 0.18 }
};
var padSfx = game.sfx;
game.sfx = function (s) { padSfx(typeof s === "string" && ML.SFX[s] ? ML.SFX[s] : s); };
function sfx(id) { game.sfx(id); }

/* ---------------- ◂ and HOME (UI.md 8.1, LO-GAME.md 5) ---------------- */
var backFn = null;
function onBack() { if (backFn) backFn(); }
ML.leave = function (fn, guardText) {
  if (typeof PAD === "undefined" || !PAD || typeof PAD.guard !== "function") return;
  if (!fn !== !backFn) { if (fn) PAD.on("back", onBack); else PAD.off("back", onBack); }
  backFn = fn || null;
  PAD.guard(guardText || null);
};
/* a press that starts on the scenery is not a tap on the world (LO-GAME.md 2.1) */
ML.worldTap = function (held) {
  var p = game.pointer, st = game.stage;
  return (held ? p.down : p.pressed) &&
    p.stageX >= st.x && p.stageX < st.x + game.width && p.stageY >= st.y && p.stageY < st.y + game.height;
};
/* the small games' common frame: a tip to read first (A starts), a timer, then the result.
   ◂ during a round goes back home and the slot stays free. */
ML.ready = function () { return game.pressed("a") || game.pressed("start") || ML.worldTap(); };
ML.quitRound = function () { ML.fxClear(); game.ambience(null); game.go("home"); };

/* ---------------- one small game: the frame every round shares ----------------
   ML.round(id, def) makes the scene `id`. def:
     time        seconds in the round (the bar in the strip); 0 for a round that ends itself
     tip(R)      lines for the window before the round (A starts it)
     start(R)    sets the round up (R is a fresh object with time and phase)
     update(R, dt)  the round; set R.over = true to end it early
     draw(g, R)  the picture under the strip
     hud(R)      the strip's words
     end(R)      -> {xp: 1-3, lines: [...]} (or null to go home without using the slot)
     floor, ambience(R)  the floor band's tone, an ambience to start with the round */
ML.round = function (id, def) {
  var R = null;
  function close() {
    ML.fxClear(); game.ambience(null);
    var res = def.end(R);
    if (!res) { game.go("home"); return; }
    ML.finish(id, res.xp, res.lines);
  }
  ML.BUILT[id] = 1;
  game.scene(id, { name: id,
    enter: function () {
      R = ML._R = { phase: "tip", time: def.time || 0, t: 0, over: false };   /* ML._R: the tests read the round */
      if (def.start) def.start(R);
      ML.fxClear(); ML.bands = null; ML.floor = def.floor == null ? DARK : def.floor;
      ML.leave(ML.quitRound); game.ambience(null);
    },
    update: function (dt) {
      ML.fxUpdate(dt);
      if (R.phase === "tip") {
        if (ML.ready()) { sfx("tap"); R.phase = "play"; if (def.ambience) { var a = def.ambience(R); if (a) game.ambience(a[0], a[1]); } }
        return;
      }
      R.t += dt;
      if (def.time) { R.time -= dt; if (R.time <= 0) { R.time = 0; close(); return; } }
      def.update(R, dt);
      if (R.over) close();
    },
    draw: function (g) {
      def.draw(g, R);
      ML.fxDraw(g);
      ML.hud(g, def.hud ? def.hud(R) : ML.name(ML.hobby(id)), "", def.time ? R.time / def.time : null);
      if (R.phase === "tip") ML.tip(g, def.tip(R));
    }
  });
};
/* the keys a round reads: A, B, the arrows, START, or a tap on the world */
ML.anyKey = function () {
  return ["a", "b", "up", "down", "left", "right", "start", "select"].some(function (b) { return game.pressed(b); }) || ML.worldTap();
};
ML.hit = function () { return game.pressed("a") || ML.worldTap(); };
ML.holding = function () { return game.btn("a") || ML.worldTap(true); };
