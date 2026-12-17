# 地板夜市 / Night Market: the bigger market and its people

Draft for the next versions of `registry/apps/night-market` (0.1.x is the one-street carnival). 地板 is the nickname
of the Discovery board of the hi-pda (now 4d4y) forum; the owner chose the name on 2026-12-13. English: Night Market.
The app carries the name from 0.3.1 (2026-12-14): 地板夜市 in Chinese, NIGHT MARKET on the English title screen.
The store's English name is NightMkt, because a manifest name is 1 to 8 characters (SPEC.md 2). The id stays
`night-market`, so saves and installs carry over.

## What the owner decided (2026-12-13)

- A market people come back to for days: things change every night, with some chance in it.
- Coins: 20 a night, no way to buy more. A cheat adds coins; the game never mentions it, people pass it on in the forum.
- Every night 3-5 food stalls from a rotating list (stall keepers ask "spicy? an egg?"), game stalls every night, now and
  then a phone-film stall, phone cases, seeds and peanuts, sugar-roasted chestnuts. A goose walks round the ring toss
  some nights and scores high. Coin pusher, a fortune teller (nonsense, never an unlucky line), RC cars and boats,
  a stall of small pets, a train round the market, shows in the background (shadow puppets, acrobats), a stray cat
  or dog whose lines are just 喵喵 / 汪汪.
- A two-axis map seen from 45 degrees above, people 20 x 40 on the street and 48 x 96 when talking, four tones.
- Fireworks on real Saturdays and Sundays (the phone's date), and on 除夕, 初一 and 元旦. Chinese festivals as the
  size allows. The opening narration of a night says what is special tonight.
- Forum people: a page where they make their look (a code) and up to three lines of up to 12 characters, no swearing,
  and post it as a forum reply (JSON); the owner collects them into the game. Up to about 200 people. The game picks
  different people each night. Stalls take a forum ID's name first come, first served, one each, and the keeper wears
  that person's look. MIT, removal on request (old releases and git history keep them).
  A reply that asks for a stall someone already keeps gets the nearest free game stall on the map (owner, 2026-12-15;
  first used for floors 60-63 in 0.16.7: goldfish -> skates, fortunes -> coin pusher, balloons -> pets; in 0.16.8 the
  first two moved to dishes that suit their lines, oden and cotton candy, owner's call).
- The first version fills the street with 200 people made from seeds, marked as passers-by, replaced over time.
- Budget: everything within the 512 KB app limit, stop at 490 KB. If space runs short, cut in this order:
  festivals, shows, NPC lines, 10 characters a line, 150 people.

## Order of work

1. The people engine and the character page (this step).
2. Seeded passers-by and the cat and dog in the game.
3. The rest of the market: the map, stalls, food, fireworks, festivals, narration.

## The people engine (`src/60-people.js`)

One file shared by the game and `special/floor-market/`, so a look draws the same in both. A look is 22 small
numbers (fields in `NMPeople.FIELDS`, 64 bits). The code is `N1-` and 14 letters of base 32 without I, L, O, U:
13 letters hold the 64 bits and the 14th, with the spare bit, a 6-bit check, so one wrong letter is almost always
caught. Fields are only ever appended; a new format gets a new prefix.

The picture is 64 x 96 (27 x 40 on the street): the person stands in the left 48 and the right 16 are room for what they hold,
so an umbrella or a kite is drawn whole (owner, 2026-12-14); `render()` returns `ax`, the column under the person, to place them by
their feet. Drawing is from code, not sprite sheets: each part is a filled shape in 48 x 96 design units, drawn back to front;
a line goes where a part meets the part behind it (only between equal tones at street size) and round the outside.
Faces, glasses and patterns are pixel stamps placed after the lines. Directions: front, back, right (the game mirrors
right for left); frames 0 standing, 1 and 2 steps.

An entry is `{"v":1, "id", "look", "lines", "k"}`; `k` is a short hash so a hand edit shows. `checkEntry` takes a
function that says whether the game's font (lopix12) has a character, so the page and the game agree on what can show.

`"npc": true`, optional and off by default, is the person's yes to walking in other Lo-PDA apps too, as a passer-by or a
shopkeeper (owner, 2026-12-14); without it a person stays in the Night Market. It is in the key only when given, so
replies made before it existed keep their keys, and adding or dropping it by hand shows. Other apps take only entries
that carry it.

The page also saves a picture for the forum post (owner, 2026-12-14): the full figure, the person at street size from the
front, side and back, the first line in the game's box with the ID on its tab, and the look code; 212 x 180 in the four
tones, each pixel 4 x 4, made in the tap so the phone's share sheet can open, and shown on the page to long-press.

## Step 2: who walks the street (owner, 2026-12-14)

`NM.FORUM` is the forum replies collected by hand, in order (since 0.16.9 they live in the shared roster,
`registry/roster.json`, and reach the app as `PAD.roster`; see "The shared roster" below): number 1 is the owner's own,
屋大维, who only walks the street and keeps no stall. Each time the app opens it picks tonight's cast of
`NM.CAST` (24): every forum person first, in a new order, then passers-by from seeds 1 to `NM.PEOPLE` (200) less one
per forum person, so the street keeps about 200 people and forum people take the seeded places over time. The cast
stays the same until the app closes. On the 0.x side street they walk at street size behind the player; a forum person
in front of you (no stall there) shows their name, and A or a tap opens the talk view: the whole figure from the front
and one of their lines in turn in the box with their name on its tab. Seeded passers-by only walk. Now and then (no
more than one at a time, 40 to 80 s apart) a cat or a dog crosses; A says 喵喵 / 汪汪 over its head. A reply pasted
with curly quotes (a phone or a forum turns " into “ ”) loads too: `checkEntry` tries again with them straightened,
only when the text fails as it is.

## Step 3, slice 1: the map (owner, 2026-12-14)

The side street becomes a map seen from 45 degrees above (`src/20-street.js`), 480 x 372, the camera following the
kid with the kid low on the screen, since the stalls stand above the aisles they face. Two lanes cross the map, each
a row of stalls facing the aisle below it, and a middle aisle runs from the top lane down to the gate at the bottom,
where a new night starts. Top lane: ring toss, balloons, the prize counter with the capsule machine at the top of the
middle aisle, goldfish, marbles. Bottom lane: a food stall, the coin booth, two more food stalls. The food stalls are
shut this slice (shutters down, A says it is closed tonight); food comes in a later slice.

- Walking: the D-pad in eight directions at 52 px/s, each axis on its own so the kid slides along an edge; holding a
  touch walks toward it. Feet stay inside `NM.WALK`, the three aisles. The kid faces up, down or sideways, each with a
  step frame.
- A stall is in front of you when your feet are in its aisle within 26 px of its counter and in front of its middle;
  its name shows over the kid and A, a tap on the kid or a tap on the stall goes in. A forum person or an animal close
  by, with no stall in front, is met the same way as in step 2.
- Depth: stalls, people, animals, the kid and the gate are drawn back to front by where their feet are. Each lane has a
  string of bulbs in front of its awnings.
- People walk the lanes sideways and the middle aisle up and down with the step 2 frames for each way; at the middle
  aisle they may turn into it, and from it into a lane. They come in from the sides or up from the gate and leave the
  map. Cats and dogs walk the lanes only. The 0.x foreground silhouettes are gone: on a map there is no in front of
  the street.
- You are a grown-up like everyone else (owner, 2026-12-14): one seeded person (`NM.ME_SEED`) at street size, with a
  small marker over your head so you find yourself in the crowd. The kid stays only on the title screen.
- Everyone can be talked to (owner, 2026-12-14): a seeded passer-by has two lines from `NM.CHAT`, picked by its seed
  and said in turn, under the name 路人 / Passer-by; forum people keep their own lines and ids. Someone is close enough
  within 22 px across and 16 px up or down.
- My look / 我的形象 (owner, 2026-12-14), from the street's START menu: paste a look code or a reply's JSON from the
  character page (only its `look` is read, so a reply with edited lines still works), spin through seeded people with
  left / right, or go back to the default. A new look shows in full first; A keeps it, B leaves it. The save keeps it as
  `me` (a look code, or null for the default); a code that does not read is dropped on load. The paste box is an HTML
  sheet over the game in the four tones, and it keeps its keys to itself so X, Z and Enter type.
- The stall keeper's word (owner, 2026-12-14): when a round ends, a line from the keeper sits over the round's menu.
  Nothing won gets a kind line, an ordinary round a warm one, and a round worth `NM.GREAT[stall]` tickets or more a
  sour one ("打得真好啊……"), all for laughs. The thresholds are guesses from what a round can pay and want tuning by
  play. The keeper's face sits beside the line (slice 2).
- Still to come in step 3: the fireworks and festivals, more stalls.

## Step 3, slice 2: keepers, food, twenty coins (owner, 2026-12-14)

- A night is 20 coins (was 12). The night's opening word lists its number, its two events and tonight's three dishes;
  the dish line breaks between names, never inside one.
- Keepers (`src/19-keepers.js`): every stall but the coin booth has one, a seeded person from the people engine
  (`NM.KEEPER_SEED`, one seed per stall, so the same person every night; a food stall's keeper comes with the dish).
  On the street they stand at the back right, head and shoulders over the counter; at a round's end their face is a
  36 x 36 portrait beside their line, the round's menu under it. A round worth `NM.GREAT` turns that keeper's face sour
  for the rest of the night (`NM.sour`, cleared by a new night, never saved). The sour face is `render(look, {mood:
  "sour"})` in the people engine: tired eyes, brows that droop at the ends and a frown (mouth 8, a value no code can
  hold), over anyone's look without touching it. Later a forum person who names a stall stands there in their own look.
- Food: the three food stalls on the lower lane sell three of the eight dishes in `NM.FOODS` each night, picked by the
  night's number (the same three whenever that night is open). A dish costs 1 coin and pays no tickets: food is for fun
  and the collection, with no perks (decided 2026-12-14; the owner may ask for some later). The keeper asks one question
  (要辣吗？ 加蛋吗？ ...), the answer gets its own reply, the dish shows three times its size, and the save counts it in
  `ate` {dish id: times}; "吃过 k/8 种" says how many you have tasted.

## Step 3, slice 3: fireworks and the fortune teller (owner, 2026-12-14)

- Fireworks on real Saturdays and Sundays, on 元旦 (Jan 1), 除夕 and 初一. The night is fixed when it starts
  (`save.fw`, the reason) and the opening banner says so ("今晚有烟花！"). 初一 dates come from a small table of
  MMDD for 2026-2040 (`SPRING` in `src/27-fireworks.js`), checked against `runtime/lunar.js`; 除夕 is the day before.
- The show starts on the street once half the night's coins are spent, once a night (`save.fwShown`). It lasts
  15 s: rockets rise, burst into rings or showers, the street's lights go low (an ink dither) and come up for a
  moment on a big burst. The crowd stops and turns its backs to us to look up. On a tall phone the night-sky band
  above the world shows the same sparks, twice as big (`NM.bands`).
- The fortune teller (算命 / Luck) sits in the lower lane, between the first food stall and the coin booth.
  1 coin draws one stick from the cup; there are 16 lines, all good, and every third one is 上上签. The stick is
  fixed per night (`(night*37+11) % 16`); a second visit the same night shows tonight's stick again for free.
- Cheat for testing (never hinted in the app): `cheat night-market fireworks --yes` sets tonight to a
  fireworks night with 10 coins left, so the show starts as soon as the street opens.

## Step 3, slice 4: the goose and the coin pusher (owner, 2026-12-14)

- The goose: about one night in three (`save.goose`, rolled when the night starts) a goose walks round the ring
  toss's mat, and the opening banner says so. It wanders between the rows, stops to peck, and stands taller than
  the toys. A ring dropped clean round its neck (a radius of 1.5 against the ring's 4.2, and it moves) pays 30
  tickets (60 on a double-pay night); it honks, flaps and runs off the mat wearing the ring, back next round. A ring
  that lands next to it only startles it into a run. The keeper's word after that round is "我的鹅啊……".
  On the street a small goose paces in front of the stall's prizes on those nights.
- The coin pusher (推币机 / Pusher) closes the upper lane; the map is 88 px wider (568) for it. Across from it on the
  lower lane stands an empty stall, shutter down, "招租 / For rent", waiting for a keeper.
- 1 coin buys 10 tokens. A chute slides along the back wall; A drops a token in front of the shelf, which slides
  back and forth and pushes the pile. Off the front lip a token pays 1 ticket, the silver one 8; past the open
  corners at the sides it is lost. The pile is a flat bed of tokens pushed apart, simulated in `NM.pusher.step`
  (pure, tested: no token is made or lost). The pile lasts the night (in memory, not in the save); a new night
  lays a new one, warmed up as if earlier players had played, so the first round pays like the rest. When the
  silver token falls a new one turns up further back. Simulated play: about 7 tickets a coin, 3 to 16 a round
  (a guess at the feel, to tune by playing); 14 tickets counts as a big round for the keeper's face.
- Cheat for testing: `cheat night-market goose --yes`.

## Step 3, slice 5: more food, and the carts (owner, 2026-12-14)

- Three to five food stalls a night: the map is 176 px wider (744), and the lower lane gets a fourth and fifth food
  stall past the "for rent" one. A night has 3 dishes about 40% of the time, 4 about 35% and 5 about 25%
  (`NM.dishCount`, from the night's number); a stall with no dish tonight keeps its shutter down. The opening word lists
  every dish, still in two lines at most.
- Now and then, carts (`S.carts`, rolled when the night starts): two slots at the far end of the upper lane, empty on
  about a quarter of the nights, one cart on about 45%, two on about 30%. Four carts: 瓜子花生 / seeds and peanuts and
  糖炒栗子 / sugar-roasted chestnuts sell like a dish and count towards "tasted" (now 10 dishes); 贴膜 / screen film and
  手机壳 / cases (checks or a duck) put something on your handheld for a coin, for fun, and nothing is counted. A cart is
  drawn as a stall on two wheels; an empty slot shows a cart parked under its tarp. The opening word adds a line
  "推车：…" on cart nights.
- Cheat for testing: `cheat night-market carts <seeds|chestnut|film|cases> --yes` puts that cart out tonight.

## Step 3, slice 6: RC cars and boats, and the pets (owner, 2026-12-14)

- The map is 176 px wider again (920). The upper lane ends with 遥控车 / RC cars and a second "for rent" stall; the
  lower lane with 遥控船 / RC boats and 小宠物 / Pets.
- RC cars and boats (`src/35-rc.js`, one scene each over the same course): one coin buys 30 seconds on a little course
  seen from above, a closed curve sampled into 96 points. LEFT / RIGHT steer, A or UP runs, B or DOWN brakes and backs
  up. The car grips and slows on the grass (2 tickets a lap); the boat drifts on the water and slows in the reeds
  (3 tickets a lap). A lap counts only after every quarter of the course in order, so a shortcut or backing over the
  line pays nothing. A steady automatic driver makes about 5 laps with the car and 3 with the boat; people will make
  fewer (a guess to tune by playing). 10 and 9 tickets count as a big round for the keeper's face.
- Pets (`src/36-pets.js`): four pens behind glass, a hamster on its wheel, three chicks, two turtles and a rabbit.
  Looking is free: LEFT / RIGHT pick a pen, A pats it and it answers (吱吱, 啾啾, the turtle pulls its head in, the
  rabbit sniffs), B goes back to the street. Nothing is sold or counted.

Later (owner, 2026-12-14): the RC cars and the RC boats feel a little alike; each can take more of its own later
(things on the course, the boat's water). Nothing changes for now.

## Step 3, slice 7: the train and the stage (owner, 2026-12-14)

- The map is 96 px wider again (1016). The upper lane ends with 戏台 / the stage, the lower lane with 小火车 / the
  train's station. The market's fence moves 12 px down (352) and a track runs inside it along the whole bottom of the
  market, across the way out to the gate.
- The train (`src/37-train.js`): an engine and two open cars, 68 px long. It waits at its station 12 s (as long as you
  stand at the station's window), runs to the far end, waits 2 s and comes back; a trip takes about 50 s. It stops for
  anyone standing on the track ahead, and you can't walk through it. Riding is free and pays nothing: you sit in the
  last car and the view follows the train; B gets off where you are, and the station ends the ride. The motion is
  pure (`NM.trainStep`, tested).
- The stage (`src/38-stage.js`): about one night in three (`save.show`, rolled when the night starts) there is a show,
  either 皮影戏 / shadow puppets (a fisherman catches a fish, a crane takes it, it falls back into the water, he stamps
  his feet; 24 s, told over and over, a caption for each part) or 杂技 / acrobats (balls, a spinning plate,
  cartwheels). Other nights the curtain is drawn. From the street the show plays small on the stage and about half
  the people walking past stop and watch a while. A at the stage sits you in front of it, free; the people clap each
  time round; B goes back. The opening word adds a line on show nights; on the busiest nights its eight lines sit a
  pixel closer so it stays on the screen.
- A night begun by an older version (a save with no `carts` or `show`) gets its carts and show when the save loads,
  as if the night had just begun. Before this, a night started before carts existed kept both cart slots empty.
- Cheat for testing: `cheat night-market show <puppet|acro> --yes`.

## Step 3, slice 8: festivals (owner's plan, 2026-12-13; built 2026-12-14)

- A night started on a festival day, by the phone's own date, keeps that festival all night (`save.fest`,
  `src/29-festivals.js`): 过年 (除夕 and 初一, the same days as the fireworks), 元宵, 端午, 七夕 and 中秋. Six days a year;
  the lunar dates for 2026-2040 come from the runtime's table (runtime/lunar.js). After 2040 there are none until the
  table is extended.
- The opening word's title says it: 第 12 晚 · 中秋节 (English uses the pinyin names, Yuanxiao, Duanwu, Qixi, Zhongqiu,
  so the line fits at night 199). No extra line, so the busiest night still has eight.
- The first food stall sells the festival dish: 饺子, 汤圆, 粽子, 巧果, 月饼, one coin, a question and an answer like
  every dish, its own keeper. Festival dishes are kept in the save but not counted in "吃过 k/n 种", which stays the
  eight everyday dishes; the keeper's last line says 过节才有的月饼。
- On 过年, 元宵 and 中秋 every bulb on the strings becomes a small paper lantern, on the street and in the sky above
  it. On 元宵 and 中秋 a full moon hangs in that sky. The street view has no sky of its own (the far roofs fill its top),
  so the moon shows where a phone's screen is taller than the game.
- Size: about 5 KB (dishes, pictures, 30 new glyphs). Shows and the cut order are unchanged; 110 KB stays reserved for
  the 200 forum people.
- Cheat for testing: `cheat night-market fest <spring|yuanxiao|duanwu|qixi|zhongqiu> --yes`.

## Step 3, slice 9: stalls named for forum people (owner's plan, 2026-12-13; built 2026-12-14)

- The character page gains an optional choice under the reply: which stall to ask for (games, food, carts, festival
  dishes; 28 in all, 33 since 0.16.6, the same list as the game's `NM.claimable`, checked by a test). The reply then carries
  `"stall": "<id>"` after the key; it is outside the key, so a reply made before keeps its key and the owner can edit the
  stall by hand.
- The stall a reply asked for is kept in `NM.EXTRA` (`src/18-crowd.js`, by ID) since 0.16.9, merged into `NM.FORUM`. `NM.claims()` (`src/18-crowd.js`) gives each stall to the first reply in
  `NM.FORUM`'s order that asks for it, one stall per ID; a stall the game doesn't have is ignored. 屋大维 (number 1)
  asks for none.
- The keeper of a claimed stall takes that person's look, sour face included. The prompt over the stall reads
  阿明的套圈 / 阿明's Rings (just the ID when both don't fit), and a food or cart keeper's word opens with the ID
  (阿明：要辣吗？; the question alone when a long ID would push it past three lines). The sign over the stall keeps the
  stall's own name.
- Owners say their own lines at the stall (owner, 2026-12-16): walking up to a stall whose keeper wrote lines, the
  keeper calls one of them out in a bubble over their head for about 2.6 s, and not again from that stall for 15 s.
  Opening the stall the first time each night, the keeper's box shows one of their lines first; the stall's own
  question follows. A keeper with no lines stays quiet as before (`NM.stallTalker`, `NM.greet`).
- Food and carts go by the dish or the item: the person stands behind whichever stall sells it, on the nights it is
  sold. Someone who keeps a stall that is out tonight stays behind it and doesn't walk the street: a game stall is
  out every night, a dish, cart or festival food only on its nights (`NM.atStallTonight`). On the other nights the
  owner walks with the passers-by (owner, 2026-12-15). The cast is picked again on a new night, since tonight's food
  decides who is at a stall.
- The owner collects the replies by hand, in the order they were posted, into `registry/roster.json` (and a stall into
  `NM.EXTRA`), and runs the bundler, which adds the new characters to the font block.

## Step 4, slice 10: fewer shut stalls, and New Year music (owner, 2026-12-15)

- The owner found too many shutters down. All five food stalls now open every night (`NM.dishCount` is 5; the five
  dishes still rotate from night to night). Every night has one or two carts (half the nights each), never none. An
  empty cart slot is no longer a parked cart under a tarp: it is two benches and a small table under a string of
  bulbs, sign 长椅 / Benches, with one line when you walk up ("Two benches and a table. Sit a while."). This replaces
  the shutters and tarps of slice 5.
- Two more dishes asked for on the forum (floor 45, 2026-12-16): 肉夹馍 / roujiamo (肥瘦 or 纯瘦) and 茶叶蛋 / tea eggs
  (one or two). The five food stalls now pick from ten everyday dishes, so a dish is out about half the nights; both
  can be claimed like any dish (the character page lists them; 33 stalls in all).
- What stays shut is the two 招租 / For rent spots; slices 11 and 12 fill them (a skate rental, a claw machine).
- From 除夕 to 元宵 by the phone's date (`NM.newYearWeeks`, the lunar dates of `NM.SPRING` and the 元宵 table), the
  title and the street play an original New Year tune instead (`NM.song`): C major pentatonic at 132 bpm over
  off-beat chords, with gong-and-drum noise, quoting no existing New Year song. The night's opening jingle stays.

## Step 4, slice 11: skates and skateboards (owner, 2026-12-15)

- The lower lane's 招租 spot is now 轮滑滑板 / Skates, a rental (`src/21-wheels.js`). One coin buys skates or a board
  for the rest of the night (`save.wheels`, `save.wheelsOn`; a new night clears it). At the counter afterwards you
  take them off, put them back on, or swap for the other kind, free.
- On wheels you speed up and coast instead of stepping: skates top out at 100 px/s and stop sooner, the board at
  112 and glides longer; walking is 52. You stand a little taller, with the skates or the board drawn under your feet.
- Rolling faster than 66 px/s into someone of the cast in front of you knocks you both down: you lie there 1.4 s,
  they lie 2.2 s, both with a word over your heads (哎呀…… / 哎哟！), then they get up and walk on. Slower, you roll
  past. Cats and dogs dodge. After getting up you can't knock anyone over for 0.8 s.
- A forum person may claim the rental like any game stall (`skate`).
- Cheat for testing: `cheat night-market wheels <skates|board> --yes`.

## Step 4, slice 12: the claw machine (owner, 2026-12-15)

- The upper lane's last 招租 spot is now 抓娃娃 / Claw (`src/39-claw.js`), so no stall on the street is shut any more.
  One coin buys two goes. Left and right move the claw along its rail, A drops it (a finger drags it, letting go
  drops); after 15 s it drops by itself. The claw goes down until it meets a toy or the floor, closes, rises and
  carries what it holds to the chute on the left.
- Like a real one the claw is weak. A toy gripped dx px off the claw's middle stays in all the way with a chance of
  0.15 + 0.6 * (1 - |dx| / 8) (75% dead centre, under 30% at 7 px); otherwise it slips somewhere on the way up or
  on the way over and lands where it falls, on the floor or on the toys below. One that falls over the chute counts.
  A new heap each coin: eight toys on the floor and three on top.
- Six soft toys (小黄鸭, 兔子, 熊猫, 小鸡, 小猪, 鲸鱼; original 12 x 12 sprites). What you win is counted in
  `save.plush` and goes on the prize shelf at home, on a second page: down from the capsule row (the info strip says
  ▼ 娃娃), three by two, with how many times you won each. A on one you have opens it as a toy: A squeezes it and it
  squeaks, left and right turn it round.
- The keeper's word after a round: none won is "none", one is "ok", two is "great" (`NM.GREAT.claw`). A forum person
  may claim the claw machine (`claw`).
- 0.14.1 (owner, 2026-12-15: too easy; a real machine pays out by chance, but not so hard that it stops being fun): the
  claw swings on its cable when it starts and stops, and gets a small random kick when it drops, so it comes down a
  little off where you aimed; wait for it to settle. Each go closes hard one time in four (`NM.CLAW.HARD`), otherwise
  weakly (`WEAK`, the toy nearly always slips, mostly on the way up). After `PITY` (6) goes in a row with nothing won,
  three coins, the next go closes hard and a toy gripped within 3 px of the middle always holds; the count is
  `save.clawMiss` and lasts across nights. A well aimed go wins about one time in four.

## Step 4, slice 13: the train round the market, the backyard, 糖画 (owner, 2026-12-15, 0.15.0)

- The streets and the stage stay where they were. The middle aisle now goes on up past the upper lane, on a path
  where the prize counter was, into a backyard behind the upper lane (`NM.YARD`, y below 0; `src/22-yard.js`). The
  counter moved one slot right (x 276). 捞金鱼 is out in the open now: tubs on the ground right of the gate
  (`open: true`, base 396), and the gate came down to y 404 to make room.
- The train (`src/37-train.js`) runs one loop round the whole market: from its station at the gate's left post along
  the bottom inside the fence, up the left side, along the top behind the backyard, down the right side and back.
  Its keeper stands at the left post (`station: true`). A lap is about a minute; it waits 12 s at the station, longer
  while you stand with the keeper; it stops for anyone on the track ahead. Riding is free, you sit in the last car
  and the view follows; B gets off along the bottom (onto the lower aisle) or along the top (into the backyard).
  Seen from the side along the top and bottom, from above up and down the sides.
- The backyard, by night (seeded): a kid with a yo-yo every night; a kite (about 60%); a ground spinner (half the
  nights, always on firework and festival nights); a juggler with three clubs and people watching (about 70%); a
  lion dance with a drum from 除夕 to 元宵 (`NM.newYearWeeks`); a table, mooncakes and the moon at 中秋. A on one
  gets a word from them. A lion dance or moon viewing goes on the opening banner. The kids are seeded passers-by
  drawn at seven tenths.
- The lower lane's last stall, where the station was, is 糖画 / Sugar art (`src/41-candy.js`). One coin, one spin:
  hold A to wind the pointer, let go; it spins over eight pictures and the painter pours the one it stops on in
  sugar, line by line, and puts a stick in. Slices and tickets: 龙 10° 15, 凤凰 50° 6, 鱼 50° 4, 蝴蝶, 公鸡,
  兔子 50° 3 each, 花篮, 宝剑 50° 2 each; about three tickets a coin on average. `NM.GREAT.candy` is 15, so only
  the dragon sours the painter ("龙都被你转走了……"). A forum person may claim it (`candy`).
- Fixes the owner asked for after the preview (2026-12-15): the station's sign stands on a low post, below the lower
  lane's counters (it hid the coin booth); the goldfish pole stands clear of the gate's lantern post; while you ride,
  the hint (B 下车 and the rest) goes to the bottom of the screen when your car is in the top half, so it never covers
  you. Passers-by ride too: a few seconds before the train leaves, one to three people get on, first those standing
  near the station, then others from tonight's cast; they sit two in the middle car and one in the last (your seat
  when you ride) and get off at the station and walk on.
- No bare black ground (owner, 2026-12-15): everywhere nobody walks, from the backyard's edge down (round the stalls,
  past the fence, round the goldfish tubs), is light sand with pebbles and tufts of grass; the aisles stay tiled and
  the yard stays trodden earth.
- Kids never fall over (owner, 2026-12-15): rolling fast into a kid in the backyard knocks nobody down. The yo-yo kid
  takes your skates or board ("拿来吧你！"), and the rental counts you as not having rented tonight, so another coin
  rents again; the kite kid and the ground-spinner kid cry, say they want their mum and walk off home, gone until the
  next night (save.home), and so do the kid with the sparkler and the kid watching the juggler, each a thing of
  their own now. A kid is hit by a gentler roll than a grown-up (over 40, not 66) and in a wider box, after the
  first preview: rolling into one showed nothing. Grown-ups still fall as before.
- People stroll in the backyard (owner, 2026-12-15): about a third of those walking up the middle aisle, and some who
  turn off the top lane, go on up the path; in the yard they walk to free spots (across, then up or down), stop and
  look round, and after a while walk back down the path. A few start the night there already.
- The group photo (owner, 2026-12-15; src/23-photo.js): a camera on its tripod stands in the backyard every night.
  A at it and the author (the opening post's forum ID, `"staff": "photo"` in NM.FORUM, who otherwise walks the
  street like everyone and says his own three lines) runs over and says the photographer's line, then asks; the
  photo ends the night. Everyone from the forum gathers in rows under a banner 《地板夜市合影留念 yyyy.mm.dd》 on two
  bamboo poles: rows = round(sqrt(n / 4)), so a few people stand in one or two rows and 200 in about seven, odd rows
  offset half a place, the front rows full first (you front and centre, the author's spot beside you). Like a class
  photo the shortest stand in front and the tallest at the back, the taller ones of each row in its middle, and each
  row stands just high enough that every face clears the hair of whoever is in front (owner, 2026-12-15, after
  faces at the back were hidden). You walk among them first: the nearest person's ID shows over their head, A gets their
  line. Back at the tripod he sets the self-timer, three, two, one, and runs to his spot before the shutter. The photo
  is saved as a PNG through PAD.exportFile (`"files"`), twice the pixels, the picture alone. Then the photographer
  asks 名单也存一张吗？ and A saves a second PNG of the same width, the name card: the banner's title, then the names
  row by row, front row first, left to right, a line breaking only between two names, and a last line
  摄影：{ID}（定时自拍）. Two pictures because with 200 people the names ran far longer than the photo (owner,
  2026-12-15); the photo stays easy to share and the names come only to whoever wants them.
  Then the coins go to nought and the night is over.

## The shared roster (0.16.9, runtime 1.21.3, decisions.md section 111)

- The forum people moved out of the app into `registry/roster.json`, shared by every Lo-PDA app (SPEC.md 6.11). Each line
  is one reply as written, plus `home` (`night-market` for everyone so far: they signed up here) and `floor` (the thread's
  floor). The runtime hands the app everyone with `home` = `night-market` and anyone from elsewhere who ticked the yes to
  other apps, as `PAD.roster`; the app builds `NM.FORUM` from it with `NM.forumOf`.
- What is the Night Market's alone stays in `src/18-crowd.js` as `NM.EXTRA` by ID: `stall` and `staff`.
- Adding a batch: append the replies to `registry/roster.json` in floor order (the exact forum ID, `k` recomputed with
  `NMPeople.makeEntry` when the ID was typed otherwise, as with floor 22 Michaelzss, 26 bo0o, 30 Ark and 60 Coolvv), add any
  stall to `NM.EXTRA`, bump the app's version, run `node tools/bundle-app.mjs registry/apps/night-market` (the bundler adds
  the new people's characters to the font block) and `node tools/build-index.mjs`. No runtime release is needed.
- The replies no longer count against the app's 512 KB; only their characters in the font block do, and most of
  those the market already uses. Much of the room kept for 200 people is free for the market again.

