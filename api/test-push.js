// POST /api/test-push { delay?: số giây (tối đa 15) }
// Gửi thông báo đẩy thử tới các thiết bị của chính người gọi. Có độ trễ để kịp thoát app ra kiểm tra.
const { requireUser, postHandler, httpError, sendPush } = require("./_lib");

module.exports = postHandler(async (req, body) => {
  const uid = await requireUser(req);
  const delay = Math.max(0, Math.min(15, Number(body.delay) || 0));
  if (delay) await new Promise((r) => setTimeout(r, delay * 1000));
  const r = await sendPush([uid], {
    title: "🧪 Thông báo đẩy thử · Lịch âm",
    body: "Thông báo đẩy đang hoạt động. Mỗi sáng có việc cần nhớ, máy sẽ nhận được như thế này.",
    tag: "lich-am-test",
  });
  if (!r.devices) throw httpError(400, "Máy này chưa bật thông báo đẩy");
  return r;
});
