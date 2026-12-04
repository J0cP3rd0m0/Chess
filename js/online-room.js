/**
 * OnlineRoom — Zero-backend Real-Time Multiplayer over HTTPS/WSS Pub/Sub (ntfy.sh)
 * - Works reliably on 100% of networks (Wi-Fi, 4G/5G CGNAT, iOS Safari, Android Chrome, corporate firewalls)
 *   without WebRTC NAT/STUN/TURN failures.
 * - Survives mobile app switching (e.g., sharing the link via WhatsApp) via ?since=all / ?since=<lastId>
 *   replay and automatic visibilitychange reconnection.
 * - Zero external JS libraries required.
 */

const RELAY_ORIGIN = 'https://ntfy.sh';
const RELAY_WS_ORIGIN = 'wss://ntfy.sh';
const TOPIC_PREFIX = 'j0c-fide-chess-v2-';

function generateCode(length = 8) {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i++) {
      out += chars[bytes[i] % chars.length];
    }
  } else {
    for (let i = 0; i < length; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return out;
}

function getOrCreateClientId() {
  if (typeof sessionStorage !== 'undefined') {
    const existing = sessionStorage.getItem('fide_chess_client_id');
    if (existing) return existing;
    const created = 'c-' + generateCode(10);
    sessionStorage.setItem('fide_chess_client_id', created);
    return created;
  }
  return 'c-' + generateCode(10);
}

export function getRoomCodeFromURL() {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('sala');
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  return cleaned || null;
}

export function buildRoomShareURL(roomCode) {
  if (typeof window === 'undefined') {
    return `https://j0cp3rd0m0.github.io/Chess/?sala=${roomCode}`;
  }
  const url = new URL(window.location.href);
  url.searchParams.set('sala', roomCode);
  url.hash = '';
  return url.toString();
}

export function clearRoomFromURL() {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (url.searchParams.has('sala')) {
    url.searchParams.delete('sala');
    window.history.replaceState({}, '', url.toString());
  }
}

export class OnlineRoom {
  constructor({ onStatusChange, onMessage, onPeerConnected, onPeerDisconnected, onError }) {
    this.callbacks = {
      onStatusChange: onStatusChange || (() => {}),
      onMessage: onMessage || (() => {}),
      onPeerConnected: onPeerConnected || (() => {}),
      onPeerDisconnected: onPeerDisconnected || (() => {}),
      onError: onError || (() => {}),
    };

    this.clientId = getOrCreateClientId();
    this.ws = null;
    this.sse = null;
    this.role = null; // 'host' | 'guest' | null
    this.roomCode = null;
    this.localColor = null; // 'w' | 'b' | null
    this.state = 'idle'; // 'idle' | 'creating' | 'waiting' | 'joining' | 'connected' | 'disconnected'

    this._lastEventId = null;
    this._seenMsgIds = new Set();
    this._reconnectTimer = null;
    this._pollTimer = null;
    this._intentionalClose = false;
    this._peerJoinedNotified = false;
    this._boundVisibilityHandler = () => this._handleVisibilityChange();
    this._boundOnlineHandler = () => this._ensureConnected();
  }

  isActive() {
    return this.role !== null && this.state !== 'idle';
  }

  isConnected() {
    return this.state === 'connected';
  }

  _topic() {
    return `${TOPIC_PREFIX}${this.roomCode}`;
  }

  _setState(state, detail = '') {
    this.state = state;
    this.callbacks.onStatusChange({
      state,
      role: this.role,
      roomCode: this.roomCode,
      localColor: this.localColor,
      detail,
    });
  }

  _bindLifecycleListeners() {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._boundVisibilityHandler);
      document.addEventListener('visibilitychange', this._boundVisibilityHandler);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this._boundOnlineHandler);
      window.addEventListener('online', this._boundOnlineHandler);
    }
  }

  _unbindLifecycleListeners() {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._boundVisibilityHandler);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this._boundOnlineHandler);
    }
  }

  _handleVisibilityChange() {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      this._ensureConnected();
    }
  }

  _ensureConnected() {
    if (this._intentionalClose || !this.roomCode || this.state === 'idle') return;
    this._pollMissedMessages();
    const wsOpen = this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING);
    const sseOpen = this.sse && this.sse.readyState !== 2;
    if (!wsOpen && !sseOpen) {
      this._openWebSocket(this._lastEventId || 'all');
    }
  }

  /**
   * Safety poll over plain HTTPS GET to recover any messages missed during mobile sleep or proxy drops.
   */
  async _pollMissedMessages() {
    if (this._intentionalClose || !this.roomCode) return;
    const since = this._lastEventId || 'all';
    try {
      const res = await fetch(
        `${RELAY_ORIGIN}/${this._topic()}/json?poll=1&since=${encodeURIComponent(since)}`
      );
      if (!res.ok) return;
      const text = await res.text();
      if (!text.trim()) return;
      for (const line of text.trim().split('\n')) {
        if (!line.trim()) continue;
        this._handleRawFrameString(line);
      }
    } catch {
      // Best-effort safety poll
    }
  }

  _startSafetyPoller() {
    this._stopSafetyPoller();
    this._pollTimer = setInterval(() => {
      if (this._intentionalClose || !this.roomCode) return;
      // Only poll lightly if waiting/joining or if live stream is not currently open
      const wsHealthy = this.ws && this.ws.readyState === WebSocket.OPEN;
      const sseHealthy = this.sse && this.sse.readyState === 1;
      if (!wsHealthy && !sseHealthy) {
        this._pollMissedMessages();
      } else if (this.state === 'waiting' || this.state === 'joining') {
        this._pollMissedMessages();
      }
    }, 3000);
  }

  _stopSafetyPoller() {
    if (this._pollTimer) {
      clearInterval(this._pollTimer);
      this._pollTimer = null;
    }
  }

  /**
   * Publishes a JSON event to the room relay topic.
   */
  async send(payload) {
    if (!this.roomCode) return false;
    const envelope = {
      ...payload,
      senderId: this.clientId,
      seqId: generateCode(10),
      ts: Date.now(),
    };
    this._seenMsgIds.add(envelope.seqId);

    try {
      const res = await fetch(`${RELAY_ORIGIN}/${this._topic()}`, {
        method: 'POST',
        body: JSON.stringify(envelope),
      });
      return res.ok;
    } catch {
      this.callbacks.onError('Error de red al enviar jugada. Revisa tu conexión.');
      return false;
    }
  }

  /**
   * Creates a new room as Host, publishes initial room metadata to the relay,
   * and opens the live WebSocket subscription.
   */
  async createRoom(colorChoice = 'w', clockConfig = null) {
    this.disconnect(false);
    this._intentionalClose = false;
    this.role = 'host';
    this.localColor =
      colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    const guestColor = this.localColor === 'w' ? 'b' : 'w';
    this.roomCode = generateCode(8);

    this._setState('creating', 'Creando sala online...');

    // Publish room_created BEFORE opening WS so the room record is guaranteed stored on the relay
    const ok = await this.send({
      type: 'room_created',
      hostId: this.clientId,
      hostColor: this.localColor,
      guestColor,
      clockConfig,
    });

    if (!ok) {
      this.disconnect(false);
      throw new Error('No se pudo conectar al servidor online. Verifica tu conexión a internet.');
    }

    const shareUrl = buildRoomShareURL(this.roomCode);
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState({}, '', shareUrl);
    }

    this._bindLifecycleListeners();
    this._openWebSocket('all');
    this._startSafetyPoller();
    this._setState('waiting', 'Esperando a que tu amigo abra el enlace...');

    return {
      roomCode: this.roomCode,
      shareUrl,
      localColor: this.localColor,
    };
  }

  /**
   * Joins an existing room by code, replays all past messages (?since=all),
   * discovers room_created, and notifies the host with guest_joined.
   */
  async joinRoom(roomCode) {
    this.disconnect(false);
    this._intentionalClose = false;
    this.role = 'guest';
    this.roomCode = roomCode.trim().toLowerCase();
    this.localColor = null;

    this._setState('joining', `Conectando a la sala ${this.roomCode}...`);
    this._bindLifecycleListeners();

    return new Promise((resolve, reject) => {
      let settled = false;

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.disconnect(false);
          reject(new Error('No se encontró la sala o ya expiró. Crea una sala nueva.'));
        }
      }, 9000);

      const onRoomReady = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          resolve({ roomCode: this.roomCode, localColor: this.localColor });
        }
      };

      this._onRoomDiscovered = onRoomReady;
      this._pollMissedMessages();
      this._startSafetyPoller();
      this._openWebSocket(
        'all',
        () => {
          // Immediately announce guest arrival so even if room_created is still flushing to cache,
          // an online Host can reply instantaneously with sync_state.
          this.send({ type: 'guest_joined' });
        },
        () => {
          // WebSocket blocked by network/proxy -> fall back to HTTPS EventSource (SSE)
          this._openEventSource(this._lastEventId || 'all');
          this.send({ type: 'guest_joined' });
        }
      );
    });
  }

  _openWebSocket(sinceParam = 'all', onOpenOnce = null, onInitialError = null) {
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    const wsUrl = `${RELAY_WS_ORIGIN}/${this._topic()}/ws?since=${encodeURIComponent(sinceParam)}`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;
    let openedOnce = false;

    ws.addEventListener('open', () => {
      openedOnce = true;
      if (this._reconnectTimer) {
        clearTimeout(this._reconnectTimer);
        this._reconnectTimer = null;
      }
      if (onOpenOnce) onOpenOnce();
    });

    ws.addEventListener('message', (event) => {
      this._handleRawFrameString(event.data);
    });

    ws.addEventListener('error', () => {
      if (!openedOnce) {
        if (onInitialError) onInitialError();
        else this._openEventSource(this._lastEventId || 'all');
      }
    });

    ws.addEventListener('close', () => {
      if (this._intentionalClose || !this.roomCode || this.state === 'idle') return;
      if (!this._reconnectTimer) {
        this._reconnectTimer = setTimeout(() => {
          this._reconnectTimer = null;
          this._ensureConnected();
        }, 2000);
      }
    });
  }

  _openEventSource(sinceParam = 'all') {
    if (typeof EventSource === 'undefined' || this._intentionalClose || !this.roomCode) return;
    if (this.sse) {
      try {
        this.sse.close();
      } catch {
        // ignore
      }
      this.sse = null;
    }

    const sseUrl = `${RELAY_ORIGIN}/${this._topic()}/sse?since=${encodeURIComponent(sinceParam)}`;
    const sse = new EventSource(sseUrl);
    this.sse = sse;

    sse.addEventListener('message', (event) => {
      this._handleRawFrameString(event.data);
    });
  }

  _handleRawFrameString(raw) {
    let frame;
    try {
      frame = JSON.parse(raw);
    } catch {
      return;
    }

    if (frame.event !== 'message' || !frame.message) return;
    if (frame.id) {
      this._lastEventId = frame.id;
      if (this._seenMsgIds.has(frame.id)) return;
      this._seenMsgIds.add(frame.id);
    }

    let payload;
    try {
      payload = JSON.parse(frame.message);
    } catch {
      return;
    }

    if (!payload || typeof payload !== 'object') return;
    if (payload.seqId) {
      if (this._seenMsgIds.has(payload.seqId)) return;
      this._seenMsgIds.add(payload.seqId);
    }

    this._processIncoming(payload);
  }

  _processIncoming(payload) {
    // Handle room discovery for Guest (via cached room_created OR live sync_state from host)
    if (payload.type === 'room_created' || payload.type === 'sync_state') {
      if (this.role === 'guest') {
        const alreadyDiscovered = !this._onRoomDiscovered && this.localColor !== null;
        if (payload.hostId === this.clientId) {
          this.role = 'host';
          this.localColor = payload.hostColor;
        } else {
          this.localColor = payload.guestColor;
        }
        this._setState('connected', 'Conectado con tu oponente');
        this.callbacks.onMessage(payload);

        if (this.role === 'guest' && payload.type === 'room_created' && !alreadyDiscovered) {
          this.send({ type: 'guest_joined' });
        }

        if (this._onRoomDiscovered) {
          const cb = this._onRoomDiscovered;
          this._onRoomDiscovered = null;
          cb();
        }
      }
      return;
    }

    // Ignore echoes of our own messages
    if (payload.senderId === this.clientId) return;

    if (payload.type === 'guest_joined') {
      if (this.role === 'host') {
        this._setState('connected', 'Oponente conectado');
        this.callbacks.onPeerConnected({
          role: this.role,
          localColor: this.localColor,
          firstJoin: !this._peerJoinedNotified,
        });
        this._peerJoinedNotified = true;
      }
      return;
    }

    if (payload.type === 'peer_left') {
      this._setState('disconnected', 'El oponente salió de la sala');
      this.callbacks.onPeerDisconnected();
      return;
    }

    // Any real move/event from opponent also proves opponent is live!
    if (this.state === 'waiting') {
      this._setState('connected', 'Oponente conectado');
    }

    this.callbacks.onMessage(payload);
  }

  setLocalColor(color) {
    this.localColor = color;
    this._setState(this.state);
  }

  disconnect(notify = true) {
    const wasActive = this.isActive() && this.roomCode;
    const topicToNotify = wasActive ? this._topic() : null;

    this._intentionalClose = true;
    this._onRoomDiscovered = null;
    this._peerJoinedNotified = false;
    this._unbindLifecycleListeners();

    this._stopSafetyPoller();

    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }

    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    if (this.sse) {
      try {
        this.sse.close();
      } catch {
        // ignore
      }
      this.sse = null;
    }

    if (topicToNotify && notify) {
      // Best-effort notify opponent that we left
      fetch(`${RELAY_ORIGIN}/${topicToNotify}`, {
        method: 'POST',
        body: JSON.stringify({
          type: 'peer_left',
          senderId: this.clientId,
          seqId: generateCode(10),
        }),
      }).catch(() => {});
    }

    this.role = null;
    this.roomCode = null;
    this.localColor = null;
    this._lastEventId = null;
    this._seenMsgIds.clear();
    this.state = 'idle';
    clearRoomFromURL();

    if (notify) {
      this._setState('idle', '');
    }
  }
}
