// Bộ máy nhắc việc dùng chung cho app (trình duyệt) và máy chủ (Vercel cron).
// Cần lunar.js. Mọi "hôm nay" đều tính theo giờ Việt Nam (UTC+7).
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory(require("./lunar.js"));
  else root.Engine = factory(root.Lunar);
})(typeof self !== "undefined" ? self : this, function (Lunar) {
  const WEEKDAYS = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  const WD_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  const TYPES = {
    gio:     { icon: "🕯️", name: "Giỗ",               cal: "lunar", repeat: "yearly",  remind: 3,  ph: "vd: Giỗ ông nội" },
    sinhnhat:{ icon: "🎂", name: "Sinh nhật",         cal: "solar", repeat: "yearly",  remind: 1,  ph: "vd: Sinh nhật mẹ" },
    kyniem:  { icon: "💞", name: "Kỷ niệm",           cal: "solar", repeat: "yearly",  remind: 3,  ph: "vd: Kỷ niệm ngày cưới" },
    giayto:  { icon: "📄", name: "Hạn giấy tờ",       cal: "solar", repeat: "once",    remind: 30, ph: "vd: Đăng kiểm xe ô tô" },
    hoadon:  { icon: "💡", name: "Hoá đơn, định kỳ",  cal: "solar", repeat: "monthly", remind: 2,  ph: "vd: Đóng tiền điện" },
    cung:    { icon: "🙏", name: "Cúng, lễ",          cal: "lunar", repeat: "monthly", remind: 0,  ph: "vd: Cúng mùng 2" },
    khac:    { icon: "📌", name: "Khác",              cal: "solar", repeat: "once",    remind: 1,  ph: "vd: Họp phụ huynh" },
  };
  const SOLAR_HOLIDAYS = {
    "1-1": "Tết Dương lịch", "14-2": "Lễ Tình nhân", "8-3": "Quốc tế Phụ nữ", "30-4": "Giải phóng miền Nam",
    "1-5": "Quốc tế Lao động", "1-6": "Quốc tế Thiếu nhi", "2-9": "Quốc khánh", "20-10": "Phụ nữ Việt Nam",
    "20-11": "Nhà giáo Việt Nam", "22-12": "Quân đội Nhân dân", "24-12": "Đêm Giáng sinh",
  };
  const LUNAR_HOLIDAYS = {
    "1-1": "Tết Nguyên Đán", "2-1": "Mùng 2 Tết", "3-1": "Mùng 3 Tết", "15-1": "Rằm tháng Giêng", "3-3": "Tết Hàn thực",
    "10-3": "Giỗ Tổ Hùng Vương", "15-4": "Lễ Phật đản", "5-5": "Tết Đoan ngọ", "15-7": "Lễ Vu Lan",
    "15-8": "Tết Trung thu", "23-12": "Ông Công ông Táo",
  };

  // ----- Ngày tháng -----
  const pad = (n) => String(n).padStart(2, "0");
  const mk = (y, m, d) => new Date(y, m - 1, d, 12); // giữa trưa để tránh lệch múi giờ
  const ymd = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  const parseYmd = (s) => { const [y, m, d] = s.split("-").map(Number); return mk(y, m, d); };
  const addDays = (dt, n) => mk(dt.getFullYear(), dt.getMonth() + 1, dt.getDate() + n);
  const diffDays = (a, b) => Math.round((b - a) / 864e5);
  const dim = (y, m) => new Date(y, m, 0).getDate();
  const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  // "hôm nay" theo giờ Việt Nam, kể cả khi máy chủ chạy giờ UTC
  const todayDate = () => { const n = new Date(Date.now() + 7 * 3600e3); return mk(n.getUTCFullYear(), n.getUTCMonth() + 1, n.getUTCDate()); };
  const dmy = (dt) => `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()}`;
  const lunarMonthName = (m) => (m === 1 ? "Giêng" : m === 12 ? "Chạp" : String(m));

  const lunarCache = new Map();
  function lunarOf(dt) {
    const k = ymd(dt);
    let v = lunarCache.get(k);
    if (!v) { v = Lunar.solarToLunar(dt.getDate(), dt.getMonth() + 1, dt.getFullYear()); lunarCache.set(k, v); }
    return v;
  }
  const clearCache = () => lunarCache.clear();
  const isLastLunarDay = (dt) => lunarOf(addDays(dt, 1)).day === 1;
  const lunarStr = (l) => `${l.day}/${l.month}${l.leap ? " nhuận" : ""}`;

  function holidayOf(dt) {
    const l = lunarOf(dt);
    const out = [];
    const s = SOLAR_HOLIDAYS[`${dt.getDate()}-${dt.getMonth() + 1}`];
    if (s) out.push(s);
    if (!l.leap) {
      const h = LUNAR_HOLIDAYS[`${l.day}-${l.month}`];
      if (h) out.push(h);
      if (l.month === 12 && isLastLunarDay(dt)) out.push("Giao thừa");
    }
    return out;
  }

  // ----- Nhắc việc -----
  // Sự kiện có diễn ra vào ngày dt không?
  function occursOn(ev, dt) {
    const y = dt.getFullYear(), m = dt.getMonth() + 1, d = dt.getDate();
    if (ev.cal === "solar") {
      if (ev.repeat === "once") return y === ev.y && m === ev.m && d === ev.d;
      if (ev.repeat === "yearly") {
        if (ev.y && y < ev.y) return false;
        return m === ev.m && (d === ev.d || (ev.m === 2 && ev.d === 29 && d === 28 && !isLeapYear(y)));
      }
      // hằng tháng: ngày không có trong tháng (vd 31) thì dời về ngày cuối tháng
      return d === ev.d || (ev.d > dim(y, m) && d === dim(y, m));
    }
    const l = lunarOf(dt);
    const dayMatch = l.day === ev.d || (ev.d === 30 && l.day === 29 && isLastLunarDay(dt)); // tháng thiếu: 30 -> 29
    if (!dayMatch) return false;
    if (ev.repeat === "monthly") return true;
    if (l.leap || l.month !== ev.m) return false; // giỗ không tính tháng nhuận
    if (ev.repeat === "once") return l.year === ev.y;
    return !ev.y || l.year >= ev.y;
  }

  function nextOccurrence(ev, from, horizon = 800) {
    for (let i = 0; i <= horizon; i++) {
      const dt = addDays(from, i);
      if (occursOn(ev, dt)) return dt;
    }
    return null;
  }

  function occurrencesBetween(ev, from, days) {
    const out = [];
    for (let i = 0; i < days; i++) { const dt = addDays(from, i); if (occursOn(ev, dt)) out.push(dt); }
    return out;
  }

  // "giỗ đầu", "61 tuổi"...
  function anniversaryLabel(ev, dt) {
    if (!ev.y || ev.repeat !== "yearly") return "";
    const n = (ev.cal === "lunar" ? lunarOf(dt).year : dt.getFullYear()) - ev.y;
    if (n <= 0) return "";
    if (ev.type === "gio") return n === 1 ? "giỗ đầu" : n === 2 ? "giỗ hết (đại tường)" : `giỗ năm thứ ${n}`;
    if (ev.type === "sinhnhat") return `${n} tuổi`;
    return `${n} năm`;
  }

  function ruleText(ev) {
    const lunar = ev.cal === "lunar";
    if (ev.repeat === "monthly") return lunar ? `Ngày ${ev.d} âm hằng tháng` : `Ngày ${ev.d} hằng tháng`;
    if (ev.repeat === "once") return lunar ? `${ev.d}/${ev.m}/${ev.y} âm lịch` : `${pad(ev.d)}/${pad(ev.m)}/${ev.y}`;
    return lunar ? `${ev.d} tháng ${lunarMonthName(ev.m)} âm hằng năm` : `${pad(ev.d)}/${pad(ev.m)} hằng năm`;
  }

  function countdown(n) {
    if (n === 0) return "Hôm nay";
    if (n === 1) return "Ngày mai";
    if (n === 2) return "Ngày kia";
    if (n < 0) return "Đã qua";
    return `Còn ${n} ngày`;
  }

  // Những dòng cần báo trong ngày: việc đến hạn hôm nay, việc vừa vào khoảng "nhắc trước", ngày lễ, mùng 1/rằm
  function dailyAlerts(events, settings = {}, today = todayDate()) {
    const out = [];
    for (const ev of events) {
      const dt = nextOccurrence(ev, today, 40);
      if (!dt) continue;
      const n = diffDays(today, dt);
      if (n !== 0 && n !== (ev.remind || 0)) continue;
      const ann = anniversaryLabel(ev, dt);
      out.push(`${TYPES[ev.type]?.icon || "📌"} ${ev.title}${ann ? ` (${ann})` : ""}: ${n === 0 ? "hôm nay" : `${countdown(n).toLowerCase()} (${dmy(dt)})`}`);
    }
    if (settings.holidays !== false) holidayOf(today).forEach((h) => out.push(`🎊 ${h}`));
    const l = lunarOf(today);
    if (settings.lunarMonthly !== false && (l.day === 1 || l.day === 15)) out.push(l.day === 1 ? "🌑 Hôm nay mùng 1" : "🌕 Hôm nay ngày rằm");
    return out;
  }

  // Làm sạch 1 nhắc việc trước khi lưu (dùng cả ở máy chủ)
  function sanitizeEvent(x) {
    if (!x || typeof x !== "object") return null;
    const ev = {
      id: String(x.id || "").slice(0, 64),
      type: TYPES[x.type] ? x.type : "khac",
      title: String(x.title || "").trim().slice(0, 200),
      cal: x.cal === "lunar" ? "lunar" : "solar",
      repeat: ["yearly", "monthly", "once"].includes(x.repeat) ? x.repeat : "once",
      d: Number(x.d), remind: Math.max(0, Math.min(60, Number(x.remind) || 0)),
      note: String(x.note || "").slice(0, 500),
    };
    if (x.m) ev.m = Number(x.m);
    if (x.y) ev.y = Number(x.y);
    if (!/^[\w-]{6,64}$/.test(ev.id) || !ev.title || !(ev.d >= 1 && ev.d <= 31)) return null;
    if (ev.m !== undefined && !(ev.m >= 1 && ev.m <= 12)) return null;
    if (ev.y !== undefined && !(ev.y >= 1900 && ev.y <= 2100)) return null;
    if (ev.repeat !== "monthly" && !ev.m) return null;
    if (ev.repeat === "once" && !ev.y) return null;
    return ev;
  }

  return {
    WEEKDAYS, WD_SHORT, TYPES, SOLAR_HOLIDAYS, LUNAR_HOLIDAYS,
    pad, mk, ymd, parseYmd, addDays, diffDays, dim, isLeapYear, todayDate, dmy, lunarMonthName,
    lunarOf, clearCache, isLastLunarDay, lunarStr, holidayOf,
    occursOn, nextOccurrence, occurrencesBetween, anniversaryLabel, ruleText, countdown, dailyAlerts, sanitizeEvent,
  };
});
