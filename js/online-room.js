/**
 * OnlineRoom — Zero-backend Peer-to-Peer multiplayer over WebRTC (PeerJS)
 * Allows two players to play a live FIDE chess match on GitHub Pages simply by sharing a URL (?sala=ID).
 * Dynamically loads PeerJS only when online play is initiated so local offline play stays 100% self-contained.
 */

const PEERJS_CDNS = [
  'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
  'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
];

const ROOM_PREFIX = 'fidechess-';

function generateShortCode(length = 6) {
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

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error(`Failed to load ${src}`));
    };
    document.head.appendChild(script);
  });
}

async function ensurePeerJS() {
  if (typeof window !== 'undefined' && window.Peer) {
    return window.Peer;
  }
  for (const url of PEERJS_CDNS) {
    try {
      await loadScript(url);
      if (window.Peer) return window.Peer;
    } catch {
      // Try next CDN fallback
    }
  }
  throw new Error('No se pudo cargar el servicio de conexión P2P. Revisa tu conexión a internet.');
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

    this.peer = null;
    this.conn = null;
    this.role = null; // 'host' | 'guest' | null
    this.roomCode = null;
    this.localColor = null; // 'w' | 'b' | null
    this.state = 'idle'; // 'idle' | 'creating' | 'waiting' | 'joining' | 'connected' | 'disconnected'
  }

  isActive() {
    return this.role !== null && this.state !== 'idle';
  }

  isConnected() {
    return this.state === 'connected' && Boolean(this.conn?.open);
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

  /**
   * Creates a new P2P room as Host and returns the shareable URL.
   * @param {'w'|'b'|'random'} colorChoice
   */
  async createRoom(colorChoice = 'w') {
    this.disconnect(false);
    this.role = 'host';
    this.localColor =
      colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    this.roomCode = generateShortCode(6);
    const peerId = ROOM_PREFIX + this.roomCode;

    this._setState('creating', 'Creando sala online...');

    const PeerCtor = await ensurePeerJS();

    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = new PeerCtor(peerId, { debug: 0 });
      this.peer = peer;

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.disconnect(false);
          reject(new Error('Tiempo de espera agotado al conectar con el servidor de señalización.'));
        }
      }, 15000);

      peer.on('open', () => {
        clearTimeout(timeout);
        if (!settled) {
          settled = true;
          const shareUrl = buildRoomShareURL(this.roomCode);
          window.history.replaceState({}, '', shareUrl);
          this._setState('waiting', 'Esperando a que tu oponente abra el enlace...');
          resolve({ roomCode: this.roomCode, shareUrl, localColor: this.localColor });
        }
      });

      peer.on('connection', (conn) => {
        // Only allow one opponent at a time; replace closed connections
        if (this.conn && this.conn.open) {
          conn.close();
          return;
        }
        this._attachConnection(conn);
      });

      peer.on('error', (err) => {
        clearTimeout(timeout);
        const msg = this._humanizeError(err);
        if (!settled) {
          settled = true;
          this.disconnect(false);
          reject(new Error(msg));
        } else {
          this.callbacks.onError(msg);
        }
      });

      peer.on('disconnected', () => {
        if (this.peer && !this.peer.destroyed && this.state === 'waiting') {
          this.peer.reconnect();
        }
      });
    });
  }

  /**
   * Joins an existing P2P room created by a friend via its roomCode.
   */
  async joinRoom(roomCode) {
    this.disconnect(false);
    this.role = 'guest';
    this.roomCode = roomCode.trim().toLowerCase();
    this.localColor = null;
    const hostPeerId = ROOM_PREFIX + this.roomCode;

    this._setState('joining', `Conectando a la sala ${this.roomCode}...`);

    const PeerCtor = await ensurePeerJS();

    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = new PeerCtor(undefined, { debug: 0 });
      this.peer = peer;

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.disconnect(false);
          reject(new Error('No se encontró la sala o el anfitrión ya la cerró.'));
        }
      }, 15000);

      peer.on('open', () => {
        const conn = peer.connect(hostPeerId, { reliable: true });
        this._attachConnection(conn, () => {
          clearTimeout(timeout);
          if (!settled) {
            settled = true;
            resolve({ roomCode: this.roomCode });
          }
        });
      });

      peer.on('error', (err) => {
        clearTimeout(timeout);
        const msg = this._humanizeError(err);
        if (!settled) {
          settled = true;
          this.disconnect(false);
          reject(new Error(msg));
        } else {
          this.callbacks.onError(msg);
        }
      });
    });
  }

  _attachConnection(conn, onOpenOnce = null) {
    this.conn = conn;

    conn.on('open', () => {
      this._setState('connected', 'Oponente conectado');
      if (onOpenOnce) onOpenOnce();
      this.callbacks.onPeerConnected({ role: this.role, localColor: this.localColor });
    });

    conn.on('data', (payload) => {
      if (payload && typeof payload === 'object') {
        this.callbacks.onMessage(payload);
      }
    });

    conn.on('close', () => {
      if (this.state !== 'idle') {
        this._setState('disconnected', 'El oponente se ha desconectado');
        this.callbacks.onPeerDisconnected();
      }
    });

    conn.on('error', (err) => {
      this.callbacks.onError(this._humanizeError(err));
    });
  }

  send(payload) {
    if (!this.conn || !this.conn.open) return false;
    try {
      this.conn.send(payload);
      return true;
    } catch {
      return false;
    }
  }

  setLocalColor(color) {
    this.localColor = color;
    this._setState(this.state);
  }

  disconnect(notify = true) {
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.role = null;
    this.roomCode = null;
    this.localColor = null;
    this.state = 'idle';
    clearRoomFromURL();

    if (notify) {
      this._setState('idle', '');
    }
  }

  _humanizeError(err) {
    const type = err?.type || '';
    if (type === 'peer-unavailable') {
      return 'La sala no está disponible o el anfitrión la cerró.';
    }
    if (type === 'unavailable-id') {
      return 'Ese código de sala ya está en uso. Intenta crear otra.';
    }
    if (type === 'network' || type === 'server-error' || type === 'socket-error') {
      return 'Error de red al conectar con el servidor P2P.';
    }
    return err?.message || 'Error de conexión online.';
  }
}
