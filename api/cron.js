// GET /api/cron: Vercel Cron gọi mỗi sáng (xem vercel.json).
// Với mỗi gia đình: tính việc cần nhớ hôm nay theo giờ Việt Nam rồi gửi thông báo cho mọi thành viên.
// Thêm ?dry=1 để chỉ xem kết quả mà không gửi.
const { getAdmin, sendPush, explain } = require("./_lib");
const Engine = require("../engine.js");
const Lunar = require("../lunar.js");

module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: "Không có quyền" });
  const dry = req.query?.dry === "1";
  try {
    const db = getAdmin().firestore();
    const today = Engine.todayDate();
    const l = Engine.lunarOf(today);
    const title = `Lịch âm · ${Engine.WD_SHORT[today.getDay()]} ${Engine.dmy(today).slice(0, 5)} (${Engine.lunarStr(l)} âm ${Lunar.canChiYear(l.year)})`;
    const families = await db.collection("families").get();
    const report = [];
    for (const fam of families.docs) {
      const f = fam.data();
      const events = (await fam.ref.collection("events").get()).docs.map((d) => ({ ...d.data(), id: d.id }));
      const alerts = Engine.dailyAlerts(events, f.settings || {}, today);
      if (!alerts.length) { report.push({ family: fam.id, alerts: 0 }); continue; }
      const body = alerts.join("\n");
      const r = dry ? { dry: true } : await sendPush(f.members || [], { title, body, tag: `lich-am-${Engine.ymd(today)}` });
      report.push({ family: fam.id, alerts: alerts.length, ...r, ...(dry ? { title, body } : {}) });
    }
    res.status(200).json({ date: Engine.ymd(today), families: families.size, report });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.status ? e.message : explain(e) });
  }
};
