# 地板夜市 / Night Market: the bigger market and its people

Draft for the next versions of `registry/apps/night-market` (0.1.x is the one-street carnival). 地板 is the nickname
of the Discovery board of the hi-pda (now 4d4y) forum; the owner chose the name on 2026-12-13. English: Night Market.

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

`src/18-crowd.js` holds `NM.FORUM`, the forum replies collected by hand, in order: number 1 is the owner's own,
屋大维, who only walks the street and keeps no stall. Each time the app opens it picks tonight's cast of
`NM.CAST` (24): every forum person first, in a new order, then passers-by from seeds 1 to `NM.PEOPLE` (200) less one
per forum person, so the street keeps about 200 people and forum people take the seeded places over time. The cast
stays the same until the app closes. On the 0.x side street they walk at street size behind the player; a forum person
in front of you (no stall there) shows their name, and A or a tap opens the talk view: the whole figure from the front
and one of their lines in turn in the box with their name on its tab. Seeded passers-by only walk. Now and then (no
more than one at a time, 40 to 80 s apart) a cat or a dog crosses; A says 喵喵 / 汪汪 over its head. A reply pasted
with curly quotes (a phone or a forum turns " into “ ”) loads too: `checkEntry` tries again with them straightened,
only when the text fails as it is.
