// POST /api/family  { action: create | join | leave | regenCode | removeMember }
// Mọi thay đổi thành viên đi qua đây (máy chủ kiểm tra), app chỉ tự ghi nhắc việc và cài đặt.
const { getAdmin, httpError, requireUser, postHandler, newInviteCode, cleanName } = require("./_lib");
const { sanitizeEvent } = require("../engine.js");

async function uniqueCode(db) {
  for (let i = 0; i < 5; i++) {
    const code = newInviteCode();
    const hit = await db.collection("families").where("inviteCode", "==", code).limit(1).get();
    if (hit.empty) return code;
  }
  throw httpError(500, "Không tạo được mã mời, thử lại");
}

async function currentFamilyId(db, uid) {
  const u = await db.doc(`users/${uid}`).get();
  return (u.exists && u.data().familyId) || null;
}

module.exports = postHandler(async (req, body) => {
  const uid = await requireUser(req);
  const admin = getAdmin();
  const db = admin.firestore();
  const FV = admin.firestore.FieldValue;

  switch (body.action) {
    case "create": {
      if (await currentFamilyId(db, uid)) throw httpError(409, "Bạn đang ở trong một gia đình, hãy rời gia đình đó trước");
      const ref = db.collection("families").doc();
      const inviteCode = await uniqueCode(db);
      const batch = db.batch();
      batch.set(ref, {
        name: cleanName(body.name, "Gia đình mình").slice(0, 60),
        ownerUid: uid,
        inviteCode,
        members: [uid],
        settings: { lunarMonthly: true, holidays: true },
        createdAt: FV.serverTimestamp(),
      });
      batch.set(ref.collection("members").doc(uid), { name: cleanName(body.displayName, "Thành viên"), joinedAt: FV.serverTimestamp() });
      batch.set(db.doc(`users/${uid}`), { familyId: ref.id });
      // chuyển các nhắc việc đang có trên máy lên gia đình
      const events = (Array.isArray(body.events) ? body.events : []).map(sanitizeEvent).filter(Boolean).slice(0, 400);
      for (const ev of events) {
        const { id, ...data } = ev;
        batch.set(ref.collection("events").doc(id), { ...data, updatedAt: FV.serverTimestamp(), updatedBy: uid });
      }
      await batch.commit();
      return { familyId: ref.id, inviteCode, imported: events.length };
    }

    case "join": {
      const code = String(body.code || "").trim().toUpperCase();
      if (!/^[A-Z0-9]{8}$/.test(code)) throw httpError(400, "Mã mời gồm 8 ký tự");
      const hit = await db.collection("families").where("inviteCode", "==", code).limit(1).get();
      if (hit.empty) throw httpError(404, "Mã mời không đúng hoặc đã được đổi");
      const ref = hit.docs[0].ref;
      const cur = await currentFamilyId(db, uid);
      if (cur === ref.id) return { familyId: ref.id, already: true };
      if (cur) throw httpError(409, "Bạn đang ở trong một gia đình khác, hãy rời gia đình đó trước");
      if ((hit.docs[0].data().members || []).length >= 30) throw httpError(400, "Gia đình đã đủ 30 thành viên");
      const batch = db.batch();
      batch.update(ref, { members: FV.arrayUnion(uid) });
      batch.set(ref.collection("members").doc(uid), { name: cleanName(body.displayName, "Thành viên"), joinedAt: FV.serverTimestamp() });
      batch.set(db.doc(`users/${uid}`), { familyId: ref.id });
      await batch.commit();
      return { familyId: ref.id };
    }

    case "leave": {
      const fid = await currentFamilyId(db, uid);
      if (!fid) return { ok: true };
      const ref = db.doc(`families/${fid}`);
      const snap = await ref.get();
      const members = ((snap.exists && snap.data().members) || []).filter((m) => m !== uid);
      await db.doc(`users/${uid}`).delete();
      if (!members.length) {
        await db.recursiveDelete(ref); // người cuối cùng rời: xoá cả gia đình
        return { ok: true, deleted: true };
      }
      const update = { members: FV.arrayRemove(uid) };
      if (snap.data().ownerUid === uid) update.ownerUid = members[0]; // chuyển quyền chủ nhóm
      await ref.update(update);
      await ref.collection("members").doc(uid).delete();
      return { ok: true };
    }

    case "regenCode": {
      const fid = await currentFamilyId(db, uid);
      if (!fid) throw httpError(400, "Bạn chưa ở trong gia đình nào");
      const ref = db.doc(`families/${fid}`);
      if ((await ref.get()).data().ownerUid !== uid) throw httpError(403, "Chỉ chủ nhóm được đổi mã mời");
      const inviteCode = await uniqueCode(db);
      await ref.update({ inviteCode });
      return { inviteCode };
    }

    case "removeMember": {
      const target = String(body.uid || "");
      const fid = await currentFamilyId(db, uid);
      if (!fid) throw httpError(400, "Bạn chưa ở trong gia đình nào");
      const ref = db.doc(`families/${fid}`);
      const fam = (await ref.get()).data();
      if (fam.ownerUid !== uid) throw httpError(403, "Chỉ chủ nhóm được mời thành viên ra");
      if (target === uid || !(fam.members || []).includes(target)) throw httpError(400, "Thành viên không hợp lệ");
      const batch = db.batch();
      batch.update(ref, { members: FV.arrayRemove(target) });
      batch.delete(ref.collection("members").doc(target));
      batch.delete(db.doc(`users/${target}`));
      await batch.commit();
      return { ok: true };
    }

    default:
      throw httpError(400, "Hành động không hợp lệ");
  }
});
