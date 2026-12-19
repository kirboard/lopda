/* 劲肛团 / Kegel Crew: the story, which never ends (the owner, 2026-12-19: "可以无限玩下去的设定…不要让用户觉得升级后，
   游戏就打完了"). You and Coach Lift spread the crew through an office tower one floor at a time: each floor is a
   department, three classes win it over, then the class moves up a floor. When a tower is full, the next tower starts.
   Floors and towers count up forever; the five tracks stay the same. Pure data and functions, read by the tests. */
var STORY = (function () {
  "use strict";
  var DEPTS = [
    { zh: "前台", en: "Reception", win: { zh: "访客登记的时候都在提。", en: "Visitors now sign in mid-squeeze." } },
    { zh: "行政部", en: "Admin", win: { zh: "行政给大家换了更软的椅子。", en: "Admin ordered softer chairs." } },
    { zh: "财务部", en: "Finance", win: { zh: "报销单都批得快了。", en: "Expense claims clear faster now." } },
    { zh: "人事部", en: "HR", win: { zh: "人事把提肛写进了员工福利。", en: "HR added it to the benefits." } },
    { zh: "法务部", en: "Legal", win: { zh: "法务查过了，不违反任何条款。", en: "Legal found no clause against it." } },
    { zh: "销售部", en: "Sales", win: { zh: "销售打电话的时候也在提。", en: "Sales squeeze through every call." } },
    { zh: "市场部", en: "Marketing", win: { zh: "市场部想给劲肛团办个发布会。", en: "Marketing wants a launch event." } },
    { zh: "客服部", en: "Support", win: { zh: "客服说话的语气都稳了。", en: "Support sounds calmer on the phone." } },
    { zh: "研发部", en: "R&D", win: { zh: "研发说编译的时候正好练一组。", en: "Devs do a set while it compiles." } },
    { zh: "测试组", en: "QA", win: { zh: "测试组提了个需求：再来一组。", en: "QA filed a ticket: one more set." } },
    { zh: "设计部", en: "Design", win: { zh: "设计部说动作很有节奏感。", en: "Design says the moves have rhythm." } },
    { zh: "运维组", en: "Ops", win: { zh: "运维值夜班也没落下。", en: "Ops keep it up on the night shift." } },
    { zh: "采购部", en: "Purchasing", win: { zh: "采购在谈坐垫团购。", en: "Purchasing is haggling for cushions." } },
    { zh: "仓库", en: "Warehouse", win: { zh: "仓库搬箱子之前先提一下。", en: "The warehouse lifts before it lifts." } },
    { zh: "会议室", en: "Meeting rooms", win: { zh: "会开得越长，练得越多。", en: "Longer meetings, more sets." } },
    { zh: "老板办公室", en: "The boss", win: { zh: "老板沉默了一会儿，也坐直了。", en: "The boss paused, then sat up straight." } }
  ];
  var SITU = [
    { zh: "月底对账", en: "month-end books" }, { zh: "季度汇报前一天", en: "the day before the quarterly review" },
    { zh: "刚团建回来", en: "just back from team building" }, { zh: "新系统上线", en: "a new system going live" },
    { zh: "年会排练", en: "party rehearsals" }, { zh: "封闭开发", en: "a lockdown sprint" },
    { zh: "搬工位", en: "moving desks" }, { zh: "周一例会", en: "Monday meetings" },
    { zh: "下午三点犯困", en: "the 3 pm slump" }, { zh: "大促备货", en: "stocking up for a big sale" },
    { zh: "写年终总结", en: "year-end reviews" }, { zh: "连开三个会", en: "three meetings in a row" }
  ];
  var PER = DEPTS.length;
  /* classes a floor takes, and how many of its five join by the end of each */
  var CLASSES = 3, JOINED = [0, 2, 4, 5];

  function pick(o, lang) { return o[lang] != null ? o[lang] : o.zh; }
  /* floor n (1, 2, 3 ...) of the whole climb */
  function floor(n, lang) {
    n = Math.max(1, Math.floor(n));
    var tower = Math.floor((n - 1) / PER) + 1, level = (n - 1) % PER + 1, d = DEPTS[level - 1];
    var situ = SITU[(n * 7 + tower) % SITU.length];
    var where = lang === "en" ? "T" + tower + " F" + level : tower + " 号楼 " + level + " 层";
    return {
      n: n, tower: tower, level: level, dept: pick(d, lang), where: where,
      label: where + (lang === "en" ? " · " : " · ") + pick(d, lang),
      intro: lang === "en" ? pick(d, lang) + ": " + pick(situ, lang) + ", sitting all day."
        : pick(d, lang) + "：" + pick(situ, lang) + "，一坐一整天。",
      win: pick(d.win, lang), top: level === PER
    };
  }
  /* what a class changed: cls is the classes done on the floor after this one (1-3) */
  function after(n, cls, lang) {
    var f = floor(n, lang);
    if (cls < CLASSES) {
      return cls === 1 ? (lang === "en" ? "Two in " + f.dept + " quietly joined in." : f.dept + "有两个人悄悄跟上了。")
        : (lang === "en" ? "Most of " + f.dept + " is at it now." : f.dept + "一大半都在练了。");
    }
    return (lang === "en" ? "All of " + f.dept + " joined! " : f.dept + "全员入团！") + f.win;
  }
  return { DEPTS: DEPTS, SITU: SITU, PER: PER, CLASSES: CLASSES, JOINED: JOINED, floor: floor, after: after };
})();
