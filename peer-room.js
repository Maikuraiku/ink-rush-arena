(() => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const protocol = "ink-rush-1";
  const sessionId = code => protocol + "-" + code;
  const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), n => alphabet[n % alphabet.length]).join("");

  function explain(failure) {
    const byType = {
      "peer-unavailable": "ルームが見つかりません。コードと、相手がルームにいることを確認してください。",
      "unavailable-id": "コードが重複しました。もう一度ルームを作成してください。",
      "browser-incompatible": "このブラウザーはオンライン対戦に対応していません。",
      "webrtc": "相手の端末に接続できませんでした。別のネットワークでお試しください。"
    };
    return byType[failure?.type] || "接続サービスに接続できませんでした。ネットワークを確認してください。";
  }

  function openPeer(id) {
    return new Promise((resolve, reject) => {
      if (typeof window.Peer !== "function" || !window.RTCPeerConnection) {
        reject(new Error("WebRTC 対応のブラウザーで開いてください。"));
        return;
      }
      const options = { secure: true, debug: 0 };
      const peer = id ? new window.Peer(id, options) : new window.Peer(options);
      const failed = failure => {
        clearTimeout(timer);
        peer.destroy();
        reject(Object.assign(new Error(explain(failure)), { type: failure?.type }));
      };
      const timer = setTimeout(() => failed({ type: "timeout" }), 12000);
      peer.once("error", failed);
      peer.once("open", () => {
        clearTimeout(timer);
        peer.off("error", failed);
        resolve(peer);
      });
    });
  }

  function session(peer, code, role) {
    let phase = "waiting", reason = "", link = null, lastPacket;
    let lastSeen = 0, negotiation, reconnect, terminalQueued = false;
    let acceptJoin, rejectJoin;
    const admission = role === "guest" ? new Promise((resolve, reject) => {
      acceptJoin = resolve;
      rejectJoin = reject;
    }) : null;
    const states = new Set(), listeners = new Set(), errors = new Set();
    const current = () => ({ role, code, phase, reason });
    function change(next, detail = "") {
      if (phase === next || phase === "closed") return;
      phase = next;
      reason = detail;
      for (const cb of states) cb(current());
    }
    function end(detail) {
      if (phase === "closed") return;
      clearTimeout(negotiation);
      clearTimeout(reconnect);
      clearInterval(heartbeat);
      window.removeEventListener("pagehide", leavePage);
      change("closed", detail);
      peer.destroy();
      if (detail !== "left") {
        const failure = new Error(detail);
        rejectJoin?.(failure);
        for (const cb of errors) cb(failure);
      }
    }
    function leavePage() {
      if (link?.open) link.send({ t: "leave" });
      end("left");
    }
    function lost(connection, detail = "相手がルームから退出しました。") {
      if (link !== connection || phase === "closed") return;
      clearTimeout(negotiation);
      link = null;
      connection.close();
      if (role === "host" && phase !== "playing") change("waiting");
      else end(detail);
    }
    function accept(connection) {
      if (role !== "host" || link || connection.metadata?.protocol !== protocol) {
        connection.on("error", () => {});
        connection.on("open", () => {
          connection.send({ t: "busy" });
          setTimeout(() => connection.close(), 250);
        });
        return;
      }
      wire(connection);
    }
    function wire(connection) {
      link = connection;
      lastSeen = Date.now();
      negotiation = setTimeout(() => lost(connection,
        "相手と直接接続できませんでした。別のネットワークでお試しください。"), 20000);
      connection.on("open", () => {
        if (role === "guest") connection.send({ t: "hello" });
      });
      connection.on("error", () => lost(connection, "プレイヤー間の接続が途切れました。"));
      connection.on("close", () => lost(connection));
      connection.on("data", data => {
        if (link !== connection || phase === "closed" || !data || typeof data !== "object") return;
        lastSeen = Date.now();
        if (data.t === "busy" && role === "guest") return end("このルームは満員か、対戦中です。");
        if (data.t === "leave") return lost(connection);
        if (data.t === "hello" && role === "host" && phase === "waiting") {
          clearTimeout(negotiation);
          connection.send({ t: "welcome" });
          change("ready");
        } else if (data.t === "welcome" && role === "guest" && phase === "waiting") {
          clearTimeout(negotiation);
          change("ready");
          acceptJoin();
        } else if (data.t === "start" && role === "guest" && phase === "ready") {
          change("playing");
        } else if (data.t === "game" && phase === "playing" && data.p && typeof data.p === "object") {
          lastPacket = data.p;
          for (const cb of listeners) cb(lastPacket);
        }
      });
    }
    const heartbeat = setInterval(() => {
      if (!link?.open || phase === "waiting") return;
      if (Date.now() - lastSeen > 45_000) lost(link, "プレイヤー間の通信が途切れました。");
      else link.send({ t: "ping" });
    }, 4000);
    window.addEventListener("pagehide", leavePage);
    peer.on("connection", accept);
    peer.on("error", failure => {
      if (phase === "closed") return;
      if (link?.open && ["network", "socket-error", "disconnected", "socket-closed"].includes(failure.type)) return;
      end(explain(failure));
    });
    peer.on("disconnected", () => {
      clearTimeout(reconnect);
      if (phase !== "closed") reconnect = setTimeout(() => {
        if (peer.disconnected && !peer.destroyed) peer.reconnect();
      }, 1500);
    });
    peer.on("close", () => end("接続サービスとの通信が終了しました。"));
    if (role === "guest") {
      try {
        wire(peer.connect(sessionId(code), {
          label: protocol, metadata: { protocol }, serialization: "json", reliable: true
        }));
      } catch { end("接続を開始できませんでした。"); }
    }
    const api = {
      role, code,
      async start() {
        if (role !== "host" || phase !== "ready" || !link?.open) throw new Error("相手の参加を待ってください。");
        link.send({ t: "start" });
        change("playing");
      },
      send(packet) {
        if (phase !== "playing" || !link?.open) return;
        const terminal = packet?.end === true || packet?.k === "result-ack";
        const backedUp = link.dataChannel?.bufferedAmount > 96_000 || link.bufferSize > 4;
        if (backedUp && (!terminal || terminalQueued)) return;
        link.send({ t: "game", p: packet });
        if (terminal) terminalQueued = true;
      },
      async close() { leavePage(); },
      onState(cb) { states.add(cb); cb(current()); return () => states.delete(cb); },
      onPacket(cb) { listeners.add(cb); if (lastPacket) cb(lastPacket); return () => listeners.delete(cb); },
      onError(cb) { errors.add(cb); return () => errors.delete(cb); }
    };
    return role === "guest" ? admission.then(() => api) : api;
  }
  window.InkPeerRoom = {
    async create() {
      for (let i = 0; i < 3; i++) {
        const code = randomCode();
        try { return session(await openPeer(sessionId(code)), code, "host"); }
        catch (failure) { if (failure.type !== "unavailable-id" || i === 2) throw failure; }
      }
    },
    async join(value) {
      const code = String(value).trim().toUpperCase();
      if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) throw new Error("6文字のルームコードを入力してください。");
      return session(await openPeer(), code, "guest");
    }
  };
})();
