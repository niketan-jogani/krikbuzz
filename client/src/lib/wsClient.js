/**
 * Resilient native WebSocket client:
 * - Tracks lastSeq per matchId
 * - On reconnect, sends ?matchId=<id>&since=<lastSeq> so server replays missed balls in order
 * - Uses exponential backoff with jitter to prevent thundering-herd reconnect storms
 */
export class MatchWebSocketClient {
  constructor({ matchId, initialSeq = null, onStatus, onEvent }) {
    this.matchId = matchId;
    this.lastSeq = Number.isInteger(initialSeq) ? initialSeq : null;
    this.onStatus = onStatus;
    this.onEvent = onEvent;
    this.ws = null;
    this.closedByUser = false;
    this.attempts = 0;
    this.reconnectTimer = null;
    this.pingTimer = null;
  }

  setLastSeq(seq) {
    if (Number.isInteger(seq) && (this.lastSeq === null || seq > this.lastSeq)) {
      this.lastSeq = seq;
    }
  }

  buildUrl() {
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const params = new URLSearchParams({ matchId: this.matchId });
    if (this.lastSeq !== null && this.lastSeq >= 0) {
      params.set("since", String(this.lastSeq));
    }
    return `${proto}://${window.location.host}/ws?${params.toString()}`;
  }

  connect() {
    if (this.closedByUser) return;
    if (!navigator.onLine) {
      this.onStatus?.("offline");
      return;
    }

    this.onStatus?.(this.attempts > 0 ? "reconnecting" : "connecting");

    const ws = new WebSocket(this.buildUrl());
    this.ws = ws;

    ws.onopen = () => {
      this.attempts = 0;
      this.onStatus?.("live");
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ping" }));
        }
      }, 25_000);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "snapshot" && Number.isInteger(msg.match?.lastSeq)) {
          this.setLastSeq(msg.match.lastSeq);
        }
        if (msg.type === "ball" && Number.isInteger(msg.seq)) {
          this.setLastSeq(msg.seq);
        }
        this.onEvent?.(msg);
      } catch {
        // ignore malformed frame
      }
    };

    ws.onerror = () => {
      // onclose handles retry
    };

    ws.onclose = () => {
      clearInterval(this.pingTimer);
      if (this.closedByUser) return;
      if (!navigator.onLine) {
        this.onStatus?.("offline");
        return;
      }
      this.attempts += 1;
      this.onStatus?.("reconnecting");
      const base = Math.min(10_000, 500 * 2 ** (this.attempts - 1));
      const jitter = Math.floor(Math.random() * 450);
      this.reconnectTimer = setTimeout(() => this.connect(), base + jitter);
    };
  }

  reconnectNow() {
    if (this.closedByUser) return;
    clearTimeout(this.reconnectTimer);
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
    }
    this.connect();
  }

  destroy() {
    this.closedByUser = true;
    clearTimeout(this.reconnectTimer);
    clearInterval(this.pingTimer);
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
    }
  }
}
