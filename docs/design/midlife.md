# 中年修炼手册 / MidLife

A store game (`registry/apps/midlife`, category simulator) about middle-aged hobbies, built as a draft on one branch in
seven slices (2026-12-15 to 2026-12-16). The owner asked for it after a joke picture about "middle-aged hobbies";
only the idea is used, never the picture. It stayed a draft until the owner said to release it (0.13.1, 2026-12-18).

## What the owner decided (2026-12-16, "都按照你推荐的来")

- A day has three free slots. Each slot is one hobby, and each hobby is a small game of a minute or less.
- Five tiers, 入门 / Novice to 神级 / Sage. From 高手 to 神级 the shelf must also be cleared down to three things (断舍离).
  (Since 0.8.0 a tier holds 12 to 15 hobbies and any six with a star open the next one; see below.)
- The joke points at the hobby, never at a person: no chat-app names, no brand names (plain 白酒), no real places.
- The family group on the phone (messages, three canned replies, red envelopes) runs between slots and is warm:
  nobody in it is the joke.
- At 神级 the hobbies are about doing less (silence, chess, stars, a garden that grows by the phone's real day, tea
  again, sending visitors off without a reason). Once every Sage hobby has a star, the night ends with a short
  river scene, a choice for the family group (send a picture back, or mute it) and the credits; then the days go on.

## More hobbies, the six-star rule and the hobby book (0.8.0, 2026-12-17)

After playing it to the end the owner asked for three things: names in the family group you can tell apart, the rest
of the joke list plus four of his own (soft router, bargain earbuds, chargers, stroking an old phone), and a better way
to see what each tier holds than SELECT.

- **Family group**: each avatar keeps one distinct mark (妈 爸 姨 姑 弟 妻) and the full name stands over every bubble.
- **38 more hobbies**, 65 in all (tiers of 12, 12, 13, 13 and 15). The new ones are light games on a shared kit
  (`src/45-kit.js`: bar, fill, pick, beat, catch, mash, still, fly), scenes in `src/46-48-more.js`, icons in
  `src/49-icons.js`. Brands stay out: the earbuds are 9.9 包邮耳机, not a named maker. Hobbies the list repeats
  under other names (花草, 品茶) are the garden and the tea already there.
- **Six stars open the next tier** (`ML.NEED = 6`), since a tier is too big to finish. The Sage ending needs six Sage
  stars. The rise page names the new tier's count and first four hobbies.
- **Browsing**: home shows the tier six to a page; LEFT and RIGHT walk the whole tier and wrap, UP and DOWN move a row.
  SELECT (or a tap on the tier name) opens 修炼册, a grid of one tier with stars; LEFT and RIGHT past the edge turn to
  the tier before or after, tiers ahead shown dark and closed. A on an earlier tier's hobby takes it home to play.

## People

The faces and walkers come from the night market's people engine: `src/60-people.js` is a byte-identical copy of
`registry/apps/night-market/src/60-people.js` (a test checks this). Forum people who said they may appear in other
Lo-PDA apps (`npc: true` in the night market's list) visit in the shrug game with their forum ID over the head and
their own line, and are thanked by ID in the credits. `src/18-folk.js` keeps that copy of their entries (no stall
fields); the test checks every one against the night market's entry. Anyone not on that list is a seeded passer-by.

## Music

Two original tunes in MML (`src/15-music.js`): the title plays once in F major pentatonic, the ending plays slower
with a held last note. No transcriptions.

## Cheats

For testing only, never hinted in the game (as in the night market): `fresh-day`, `day N`, `stars`, `gloss N`,
`tier N`, `group N`, `teapet N`, `garden N`. `stars` covers all 65 hobbies.

## A home of tiles, one swipe list, the chats, own games (0.9.0, 2026-12-17)

The owner wanted swiping instead of pages, a chat app where people keep posting, icons you can read, games of their
own for the hobbies that only borrowed a kit game (dishes played like goji berries), and a menu that comes back to
the last pick.

- **Home** is the living room with four tiles under it: 爱好 / Hobbies, 聊天 / Chats, 藏品 / Shelf (书柜 once books
  are in), 黄历 / Almanac. LEFT and RIGHT pick, A opens; a tap on the phone opens the chats.
- **Hobbies** is one list of all of them (70 since 0.13.0), a header for each tier, tiers ahead dark with a lock. UP and DOWN step, LEFT and
  RIGHT jump a tier, SELECT goes to your tier, a finger drags and flings it with a rubber band at the ends; a tap
  picks, a tap on the picked row plays. The pick is saved (`save.pick`) and the list opens on it every time.
- **Chats**: the family group, old classmates, the fishing friends and the building's owners. Each keeps its
  messages; while the app is open people post every few seconds (its own dice, so rounds stay the same), unread
  counts on the rows and the home tile.
- **Icons**: 71 icons redrawn at 20 x 20 (65 hobbies, the lock, five tiles), run-length packed in `src/49-icons.js`.
- **Own games** (`src/50-own.js`): dishes (sort into the rack, the pot soaks till tomorrow), cocktails (mix from the
  recipe, it ends on baijiu), motorbike (lean into the bends), NAS (fill the disks, buy another), bugs (a net),
  soft router (hold to flash, answer the family before they pull the plug), earbuds (untie the knots), chargers
  (match the plug to the phone), old phone (stroke it till an old message lights up).
- **0.10.0**: after the owner played 0.9.0. The cocktail recipe is a numbered list; the motorbike's road never goes
  above the horizon; the arrows point the way to press. Camping packs the gear into the boot (left and right, up
  turns, A drops; the landing spot is outlined) and coffee dials in a new bag (grind and dose, the taste says which
  way). The plug belt became a new hobby, 充电线 / Cables (66 now); chargers are their own game: each device wants a
  port, watts and a protocol, a wrong port won't go in, no handshake gives 5 W, and the small chargers get hot.
- **0.11.0**: wiring (B pulls a breaker, the tester must stay dark, then neutral left, live right, earth on top),
  woodwork (mark each stool leg against the plan, saw in alternating strokes; uneven legs wobble), the instrument is
  a saxophone playing Twinkle (hold through notes, breath only comes back while not blowing), square dance (copy
  the leader; facing you her left is your right), meditation (count ten breaths in your head past thoughts full of
  numbers). Shared kits left: pick 9, still 4, beat, mash, bar and fill 2 each, fly 1.
- **0.11.1**: text no longer collides. The almanac page is wider and its do / skip lines wrap by measured width;
  the home strip tries a long and a short wording for each side. A sweep script ran every screen and every hobby
  in Node and reported text off screen, overlapping or past its window; fixes: wrapped result rows, pops on a
  plate that stay on screen, two coffee log lines, zen thoughts that wait for room, a tab for the chat hint,
  shorter English labels and options, and wider line spacing on the clip card and the code screen.

- **0.12.0**: twelve more hobbies leave the shared kits for games of their own (`src/56-own2.js`). Short video (the
  thumb scrolls by itself; stop on a dull clip to put the phone down, every other stop costs ten minutes before 2 am),
  groceries (bargain each item down, below the stallholder's limit she won't sell; stay friendly for a free spring
  onion), cooking (toss the wok and catch the pieces), hi-fi (turn it up for joy until the neighbour knocks),
  repairs (the right bit for each screw, a wrong one strips it), renovation (paint the wall round the window, dip the
  roller), languages (memory pairs of words), calligraphy (stroke order for simple characters, ink runs out), drawing
  (copy a six by six picture), songbird (swing the cage, too hard and it falls off the perch), reptiles (hold the
  tweezers still at the gecko's head) and sunbathing (follow the patch of sun). Shared kits left: pick 4, bar, fly,
  mash, beat, fill and still 1 each.
- **0.12.1**: in the hobby list the picked row's frame no longer cuts through the name (the name and stars sit two
  pixels lower), and the list always comes to rest on a row's top edge, so no half-cut row sits under the top strip.
- **0.12.2**: left and right in the hobby list put the tier's header at the top, so the page shows that tier (right
  used to scroll only far enough to show its first two hobbies at the bottom).
- **0.13.0**: four hobbies from the forum, each with its own game (`src/57-own3.js`). 网盘囤片 / Cloud hoard (Novice):
  films fall into a 6 x 8 drive like blocks; when the next one does not fit, you pay for more space and the drive
  starts again; "Seen 0" stays on the screen. 出二手 / Selling used (Adept): three old things, each with a listed and a
  lowest price; buyers say "Still there?", offer a price, or ask for free post (30 off what you get); A sells, B says no,
  a buyer left waiting goes elsewhere. 手搓 App / Vibe coding (Seasoned): every ask costs 10 of 100 credits; "more"
  builds and, as the chat grows long, adds bugs; "fix" takes two away; "new chat" clears the context but loses a
  little; "post" ends it as the second best client in the East. 阳台光伏 / Balcony solar (Expert): turn the panel after
  the sun as it crosses, a cloud cuts the power, and the payback comes out at about a hundred years. The gym's ending
  gets one more line when fewer than six reps were clean: the rack at home now holds laundry. The forum's name for the
  second-hand market is a brand, so the hobby is called 出二手.
- **0.13.1**: the forum people come from the shared roster the runtime hands every app (`PAD.roster`,
  registry/roster.json), as in the Night Market, not from a copy of our own; the store files the game under a new
  category, 模拟器 / Simulators (`simulator`, runtime 1.21.4). Released.
- **0.13.2**: the gallery film shot again with the fun moments (a fish, the cloud drive filling up, an app coded
  until the credits run out, the chargers with a wrong first try, the balcony panels and their card); the cover is the
  full cloud drive. Fixes seen while filming: the chargers' verdict stays put between the device and the chargers
  instead of floating over the device's line; the out-of-credits line sits in the key row, not over the message; the cloud
  drive's "full" line sits under the grid; the quitting offer box is tall enough for two lines and above the cigarette,
  the one from above inside the screen; the cigarette in the mouth is outlined; the English "Posting it!" tag was empty.
## Size

About 452 KB bundled (0.13.0), just over the 450 KB warning line (the hard limit is 512 KB). Most of it is the hobby scenes; the people engine is about 60 KB.

## Later

- A store category for simulators (模拟器), proposed by the owner, when this ships; the delivery game would join it.
- More forum visitors as more forum people say yes.
