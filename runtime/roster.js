/* Lo-PDA runtime: the forum residents' roster (registry/roster.json), shared by every app (SPEC.md 6.11,
   decisions.md section 111). People sign up once, on a character page such as special/floor-market/, and the reply
   is copied into the roster by hand, in the order they joined. Each entry is the reply as written
   ({v, id, look, lines, npc?, k}) plus where they signed up (home, an app id) and, for the maintainers, the
   forum floor it came from. npc: true is the person's yes to turning up in other Lo-PDA apps too; it is part of
   the key k, so it cannot be added by hand without the key showing it.
   forApp(doc, appId) is what one app may see: everyone who said yes, and the people who signed up in that app
   itself; nothing but the reply's own fields, in join order. The app checks each entry again with its own rules
   (the look's format, its font); the runtime only checks shapes, lengths and the key.
   Pure functions, no DOM; shared by the store, sdk/dev.html and the tests. MIT License, see LICENSE. */
(function () {
"use strict";
var MAX_PEOPLE = 1000, ID_MAX = 64, LINE_MAX = 48, LINES_MAX = 3, LOOK_MAX = 32;

/* FNV-1a, 32 bits, the same as the people engine's entryKey; the multiply by 16777619 written as shifts, so it needs
   no Math.imul */
function fnv(str) {
  var h = 0x811c9dc5;
  for (var i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = (h + (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0;
  }
  return h;
}
function key(e) {
  return ("0000" + (fnv(e.id + "|" + e.look + "|" + e.lines.join("|") + (e.npc === true ? "|npc" : "")) & 0xffff).toString(16)).slice(-4);
}
function str(s, max) { return typeof s === "string" && s.length > 0 && s.length <= max; }
/* one roster entry -> the reply's own fields, or null when its shape, its lengths or its key are wrong */
function entry(x) {
  if (!x || typeof x !== "object" || Array.isArray(x) || x.v !== 1) return null;
  if (!str(x.id, ID_MAX) || !str(x.look, LOOK_MAX) || !Array.isArray(x.lines) || x.lines.length > LINES_MAX) return null;
  for (var i = 0; i < x.lines.length; i++) if (!str(x.lines[i], LINE_MAX)) return null;
  if (x.npc !== undefined && typeof x.npc !== "boolean") return null;
  if (typeof x.k !== "string" || x.k !== key(x)) return null;
  var out = { v: 1, id: x.id, look: x.look, lines: x.lines.slice() };
  if (x.npc === true) out.npc = true;
  out.k = x.k;
  return out;
}
/* the people of a roster document {v:1, people:[...]} that appId may see; [] for anything that is not a roster */
function forApp(doc, appId) {
  var out = [], seen = Object.create(null);
  if (!doc || typeof doc !== "object" || doc.v !== 1 || !Array.isArray(doc.people)) return out;
  for (var i = 0; i < doc.people.length && out.length < MAX_PEOPLE; i++) {
    var x = doc.people[i], e = entry(x);
    if (!e || seen[e.id] === 1) continue;   /* one entry per ID: the first, even when this app may not see it */
    seen[e.id] = 1;
    if (!(e.npc === true || (typeof appId === "string" && x.home === appId))) continue;
    out.push(e);
  }
  return out;
}

var api = { forApp: forApp, entry: entry, key: key, MAX_PEOPLE: MAX_PEOPLE };
if (typeof window !== "undefined") window.LopdaRoster = api;
if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
