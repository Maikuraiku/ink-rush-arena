const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_LIFETIME = 30 * 60_000;
const IDLE_TIMEOUT = 45_000;
const MAX_MESSAGE = 120_000;

function json(value, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

function error(message, status) {
  return json({ error: message }, status);
}

function makeCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (n) => LETTERS[n % LETTERS.length]).join("");
}

async function readBody(request) {
  if (!request.body || Number(request.headers.get("content-length")) > MAX_MESSAGE) throw new Error();
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > MAX_MESSAGE) {
      await reader.cancel();
      throw new Error();
    }
    text += decoder.decode(value, { stream: true });
  }
  const data = JSON.parse(text + decoder.decode());
  if (!data || Array.isArray(data) || typeof data !== "object") throw new Error();
  return data;
}

// Claims and state changes are atomic so simultaneous joins cannot claim the same slot.
export async function handleRoom(request, db, now = Date.now()) {
  if (request.method !== "POST") return error("POST を使用してください。", 405);
  const origin = request.headers.get("origin");
  if (origin && request.headers.get("sec-fetch-site") !== "same-origin") {
    let visitor;
    try { visitor = new URL(origin); }
    catch { return error("接続元を確認できません。", 403); }
    if (!["http:", "https:"].includes(visitor.protocol) || visitor.host !== new URL(request.url).host) {
      return error("接続元を確認できません。", 403);
    }
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return error("リクエストの形式が正しくありません。", 415);
  }
  let data;
  try { data = await readBody(request); }
  catch { return error("送信データが大きすぎるか、形式が正しくありません。", 400); }

  const first = (sql, ...args) => db.prepare(sql).bind(...args).first();
  const cutoff = now - IDLE_TIMEOUT;
  const unavailable = () => error("ルームが終了したか、接続の有効期限が切れました。", 410);
  if (data.action === "create") {
    await db.prepare("DELETE FROM ink_rooms WHERE code IN (SELECT code FROM ink_rooms WHERE expires_at <= ? LIMIT 32)").bind(now).run();
    const token = crypto.randomUUID();
    for (let tries = 0; tries < 5; tries++) {
      const code = makeCode();
      const result = await first(
        "INSERT INTO ink_rooms (code, host_key, host_seen, expires_at) VALUES (?, ?, ?, ?) ON CONFLICT(code) DO NOTHING RETURNING code",
        code, token, now, now + ROOM_LIFETIME);
      if (result) return json({ code, token, role: "host", phase: "waiting" }, 201);
    }
    return error("ルームを作成できませんでした。もう一度お試しください。", 503);
  }
  const code = typeof data.code === "string" ? data.code.trim().toUpperCase() : "";
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return error("6文字のルームコードを入力してください。", 400);

  if (data.action === "join") {
    const token = crypto.randomUUID();
    const joined = await first(
      `UPDATE ink_rooms SET guest_key = ?, guest_seen = ?, guest_seq = 0, guest_packet = NULL, phase = 'ready'
       WHERE code = ? AND expires_at > ? AND host_seen >= ?
       AND (phase = 'waiting' OR (phase = 'ready' AND guest_seen < ?)) RETURNING code`,
      token, now, code, now, cutoff, cutoff);
    if (joined) return json({ code, token, role: "guest", phase: "ready" });
    const status = await first("SELECT phase FROM ink_rooms WHERE code = ? AND expires_at > ? AND host_seen >= ?", code, now, cutoff);
    if (!status || status.phase === "closed") return error("ルームが見つかりません。コードを確認してください。", 404);
    return error("このルームは満員か、対戦中です。", 409);
  }

  if (!["host", "guest"].includes(data.role) || typeof data.token !== "string" || data.token.length !== 36) return unavailable();
  const role = data.role;
  const peer = role === "host" ? "guest" : "host";
  const auth = [code, data.token, now];
  const where = `code = ? AND ${role}_key = ? AND expires_at > ?`;
  if (data.action === "leave") {
    if (role === "host") {
      await db.prepare(`UPDATE ink_rooms SET phase = 'closed' WHERE ${where}`).bind(...auth).run();
    } else {
      await db.prepare(`UPDATE ink_rooms SET phase = CASE WHEN phase = 'ready' THEN 'waiting' ELSE 'closed' END,
        guest_key = NULL, guest_seq = 0, guest_packet = NULL, guest_seen = 0 WHERE ${where}`).bind(...auth).run();
    }
    return json({ phase: "closed" });
  }
  if (data.action === "start") {
    if (role !== "host") return error("ルームを作ったプレイヤーが対戦を開始します。", 403);
    const started = await first(`UPDATE ink_rooms SET phase = 'playing', host_seen = ?
      WHERE ${where} AND phase IN ('ready','playing') AND guest_seen >= ? AND host_seen >= ? RETURNING phase`,
      now, ...auth, cutoff, cutoff);
    if (!started) return error("参加プレイヤーの接続を確認してください。", 409);
    return json({ phase: "playing" });
  }
  if (data.action !== "sync") return error("不明な操作です。", 400);
  const hasPacket = data.packet !== undefined;
  if (hasPacket && (!data.packet || typeof data.packet !== "object" || !Number.isSafeInteger(data.seq) || data.seq < 1)) {
    return error("通信データを読み取れませんでした。", 400);
  }
  const after = Number.isSafeInteger(data.after) ? data.after : 0;
  const changes = hasPacket
    ? `${role}_packet = CASE WHEN phase = 'playing' AND ${role}_seq < ? THEN ? ELSE ${role}_packet END,
       ${role}_seq = CASE WHEN phase = 'playing' AND ${role}_seq < ? THEN ? ELSE ${role}_seq END,`
    : "";
  const packetArgs = hasPacket ? [data.seq, JSON.stringify(data.packet), data.seq, data.seq] : [];
  const view = await first(
    `UPDATE ink_rooms SET ${changes} ${role}_seen = ? WHERE ${where} AND ${role}_seen >= ?
      RETURNING phase, ${peer}_seen AS peerSeen, ${peer}_seq AS seq,
      CASE WHEN ${peer}_seq > ? THEN ${peer}_packet ELSE NULL END AS packet`,
    ...packetArgs, now, ...auth, cutoff, after);
  if (!view) return unavailable();
  if (view.phase === "closed" || (view.phase !== "waiting" && view.peerSeen < cutoff)) return unavailable();
  return json({ phase: view.phase, seq: view.seq, packet: view.packet ? JSON.parse(view.packet) : null });
}
