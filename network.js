(() => {
  const endpoint = "/api/room";
  const headers = { "Content-Type": "application/json" };

  async function request(payload) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(endpoint, {
        method: "POST", cache: "no-store", headers,
        body: JSON.stringify(payload), signal: controller.signal
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.phase) {
        const failure = new Error(data.error || "対戦サーバーに接続できませんでした。");
        failure.status = response.status;
        throw failure;
      }
      return data;
    } catch (failure) {
      if (!failure.status) throw new Error("通信が途切れました。ネットワーク接続を確認してください。");
      throw failure;
    } finally {
      clearTimeout(timeout);
    }
  }

  function connect(session) {
    const { code, role, token } = session;
    const identity = { code, role, token };
    const states = new Set();
    const packets = new Set();
    const errors = new Set();
    let phase = session.phase;
    let reason = "";
    let outgoing;
    let incoming;
    let sent = 0;
    let acknowledged = 0;
    let received = 0;
    let lastContact = Date.now();
    let timer;

    function current() { return { code, role, phase, reason }; }
    function report(next, detail = "") {
      if (next === phase || phase === "closed") return;
      if (phase === "playing" && next !== "closed") return;
      phase = next;
      reason = detail;
      for (const notify of states) notify(current());
    }
    function stop(reason) {
      clearTimeout(timer);
      window.removeEventListener("pagehide", exitPage);
      report("closed", reason);
    }
    function exitPage() {
      if (phase === "closed") return;
      const body = new Blob([JSON.stringify({ action: "leave", ...identity })], { type: headers["Content-Type"] });
      navigator.sendBeacon?.(endpoint, body);
    }
    async function poll() {
      if (phase === "closed") return;
      const started = performance.now();
      const seq = sent;
      const payload = { action: "sync", ...identity, after: received };
      if (seq > acknowledged) Object.assign(payload, { seq, packet: outgoing });
      let delay = 750;
      try {
        const update = await request(payload);
        if (phase === "closed") return;
        lastContact = Date.now();
        acknowledged = Math.max(acknowledged, seq);
        report(update.phase);
        if (update.packet && update.seq > received) {
          received = update.seq;
          incoming = update.packet;
          for (const notify of packets) notify(incoming);
        }
        delay = phase === "playing" ? Math.max(18, 100 - (performance.now() - started)) : 650;
      } catch (failure) {
        if (phase === "closed") return;
        if ([400, 401, 403, 404, 410, 415].includes(failure.status) || Date.now() - lastContact > 35_000) {
          stop(failure.message);
          for (const notify of errors) notify(failure);
          return;
        }
        delay = 800;
      }
      if (phase !== "closed") timer = setTimeout(poll, delay);
    }
    window.addEventListener("pagehide", exitPage);
    timer = setTimeout(poll, 0);
    return {
      code, role,
      async start() {
        if (phase === "closed") throw new Error("ルームは終了しました。");
        const update = await request({ action: "start", ...identity });
        report(update.phase);
      },
      send(packet) {
        if (phase !== "playing") return;
        outgoing = packet;
        sent++;
      },
      async close() {
        if (phase === "closed") return;
        stop("left");
        await request({ action: "leave", ...identity }).catch(() => {});
      },
      onState(notify) {
        states.add(notify);
        notify(current());
        return () => states.delete(notify);
      },
      onPacket(notify) {
        packets.add(notify);
        if (incoming) notify(incoming);
        return () => packets.delete(notify);
      },
      onError(notify) {
        errors.add(notify);
        return () => errors.delete(notify);
      }
    };
  }

  const relay = {
    async create() { return connect(await request({ action: "create" })); },
    async join(code) { return connect(await request({ action: "join", code })); }
  };
  let detected;
  function transport() {
    if (!detected) {
      const page = window.location;
      if (page.protocol === "file:" || page.hostname.endsWith(".github.io")) return Promise.resolve(window.InkPeerRoom);
      detected = fetch(page.href, { method: "HEAD", cache: "no-store" })
        .then(response => response.headers.get("x-ink-room-relay") === "1" ? relay : window.InkPeerRoom)
        .catch(() => window.InkPeerRoom);
    }
    return detected;
  }
  window.InkRoom = Object.freeze({
    async create() { return (await transport()).create(); },
    async join(code) { return (await transport()).join(code); }
  });
})();
