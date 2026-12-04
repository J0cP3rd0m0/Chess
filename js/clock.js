/**
 * FIDE Digital Chess Clock
 * - Drift-free high-precision timing using performance.now()
 * - Supports Fischer Increment (FIDE standard) and Simple Delay
 * - Supports Symmetric and Asymmetric (handicap) time controls
 * - Supports Unlimited (no clock) mode
 * - Switches display format to SS.d (tenths of a second) under 20 seconds, per FIDE DGT clocks
 */

export const CLOCK_PRESETS = [
  { id: 'bullet-1-0', category: 'Bullet', label: '1 + 0', minutes: 1, increment: 0, mode: 'fischer' },
  { id: 'bullet-2-1', category: 'Bullet', label: '2 + 1', minutes: 2, increment: 1, mode: 'fischer' },
  { id: 'blitz-3-0', category: 'Blitz', label: '3 + 0', minutes: 3, increment: 0, mode: 'fischer' },
  { id: 'blitz-3-2', category: 'Blitz FIDE', label: '3 + 2', minutes: 3, increment: 2, mode: 'fischer' },
  { id: 'blitz-5-0', category: 'Blitz', label: '5 + 0', minutes: 5, increment: 0, mode: 'fischer' },
  { id: 'blitz-5-3', category: 'Blitz', label: '5 + 3', minutes: 5, increment: 3, mode: 'fischer' },
  { id: 'rapid-10-0', category: 'Rápidas', label: '10 + 0', minutes: 10, increment: 0, mode: 'fischer' },
  { id: 'rapid-15-10', category: 'Rápidas FIDE', label: '15 + 10', minutes: 15, increment: 10, mode: 'fischer' },
  { id: 'classical-30-0', category: 'Clásica', label: '30 + 0', minutes: 30, increment: 0, mode: 'fischer' },
  { id: 'classical-90-30', category: 'Clásica FIDE', label: '90 + 30', minutes: 90, increment: 30, mode: 'fischer' },
  { id: 'unlimited', category: 'Libre', label: 'Sin reloj', minutes: 0, increment: 0, mode: 'unlimited' },
];

export function formatClockTime(ms, isUnlimited = false) {
  if (isUnlimited) return '∞';
  const clamped = Math.max(0, ms);
  const totalSeconds = clamped / 1000;

  if (totalSeconds < 20) {
    const secs = Math.floor(totalSeconds);
    const tenths = Math.floor((clamped % 1000) / 100);
    return `0:${String(secs).padStart(2, '0')}.${tenths}`;
  }

  const wholeSeconds = Math.ceil(totalSeconds);
  const hours = Math.floor(wholeSeconds / 3600);
  const minutes = Math.floor((wholeSeconds % 3600) / 60);
  const seconds = wholeSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export class ChessClock {
  constructor({ onTick, onFlagFall } = {}) {
    this.onTick = onTick || (() => {});
    this.onFlagFall = onFlagFall || (() => {});

    this.config = {
      mode: 'fischer', // 'fischer' | 'delay' | 'unlimited'
      whiteMinutes: 15,
      whiteIncrement: 10,
      blackMinutes: 15,
      blackIncrement: 10,
    };

    this.remaining = { w: 15 * 60 * 1000, b: 15 * 60 * 1000 };
    this.delayRemaining = 0;
    this.activeColor = null;
    this.running = false;
    this.paused = false;
    this.flagged = null;

    this._lastTimestamp = null;
    this._rafId = null;
    this._intervalId = null;
  }

  configure({ mode = 'fischer', whiteMinutes, whiteIncrement, blackMinutes, blackIncrement }) {
    this.stop();
    const wMin = Math.max(0, Number(whiteMinutes) || 0);
    const bMin = Math.max(0, Number(blackMinutes ?? whiteMinutes) || 0);
    const wInc = Math.max(0, Number(whiteIncrement) || 0);
    const bInc = Math.max(0, Number(blackIncrement ?? whiteIncrement) || 0);

    const effectiveMode = mode === 'unlimited' || (wMin === 0 && bMin === 0) ? 'unlimited' : mode;

    this.config = {
      mode: effectiveMode,
      whiteMinutes: wMin,
      whiteIncrement: wInc,
      blackMinutes: bMin,
      blackIncrement: bInc,
    };

    this.remaining = {
      w: wMin * 60 * 1000,
      b: bMin * 60 * 1000,
    };
    this.delayRemaining = 0;
    this.activeColor = null;
    this.running = false;
    this.paused = false;
    this.flagged = null;

    this._emitTick();
  }

  getTimeControlPGN() {
    if (this.config.mode === 'unlimited') return '-';
    const wSec = Math.round(this.config.whiteMinutes * 60);
    const bSec = Math.round(this.config.blackMinutes * 60);
    const suffix = this.config.mode === 'delay' ? `d${this.config.whiteIncrement}` : `+${this.config.whiteIncrement}`;
    if (wSec === bSec && this.config.whiteIncrement === this.config.blackIncrement) {
      return `${wSec}${suffix}`;
    }
    const bSuffix = this.config.mode === 'delay' ? `d${this.config.blackIncrement}` : `+${this.config.blackIncrement}`;
    return `W:${wSec}${suffix}/B:${bSec}${bSuffix}`;
  }

  startTurn(color) {
    if (this.config.mode === 'unlimited') {
      this.activeColor = color;
      this.running = false;
      this._emitTick();
      return;
    }

    this.activeColor = color;
    this.paused = false;
    this.running = true;
    this.flagged = null;

    if (this.config.mode === 'delay') {
      const incSec = color === 'w' ? this.config.whiteIncrement : this.config.blackIncrement;
      this.delayRemaining = incSec * 1000;
    } else {
      this.delayRemaining = 0;
    }

    this._lastTimestamp = performance.now();
    this._scheduleLoop();
    this._emitTick();
  }

  /**
   * Called immediately when `movedColor` completes a move.
   * Applies Fischer increment to `movedColor` and switches active clock to opponent.
   */
  switchTurn(movedColor, applyIncrement = true) {
    const nextColor = movedColor === 'w' ? 'b' : 'w';
    if (this.config.mode === 'unlimited') {
      this.activeColor = nextColor;
      this._emitTick();
      return;
    }

    // Flush elapsed time for movedColor first if clock was running on them
    if (this.running && !this.paused && this.activeColor === movedColor) {
      this._updateElapsed(performance.now());
      if (this.flagged) return; // Already flagged before move
    }

    // Apply Fischer increment to the player who just moved
    if (applyIncrement && this.config.mode === 'fischer') {
      const incSec = movedColor === 'w' ? this.config.whiteIncrement : this.config.blackIncrement;
      this.remaining[movedColor] += incSec * 1000;
    }

    this.startTurn(nextColor);
  }

  pause() {
    if (!this.running || this.paused) return;
    this._updateElapsed(performance.now());
    this.paused = true;
    this._clearLoop();
    this._emitTick();
  }

  resume() {
    if (!this.running || !this.paused || this.flagged) return;
    this.paused = false;
    this._lastTimestamp = performance.now();
    this._scheduleLoop();
    this._emitTick();
  }

  togglePause() {
    if (this.paused) this.resume();
    else this.pause();
  }

  stop() {
    this.running = false;
    this.paused = false;
    this._clearLoop();
    this._emitTick();
  }

  /**
   * Synchronizes remaining clock times from authoritative online move payloads.
   */
  syncRemaining({ whiteMs, blackMs }) {
    if (typeof whiteMs === 'number' && Number.isFinite(whiteMs)) {
      this.remaining.w = Math.max(0, whiteMs);
    }
    if (typeof blackMs === 'number' && Number.isFinite(blackMs)) {
      this.remaining.b = Math.max(0, blackMs);
    }
    this._emitTick();
  }

  getSnapshot() {
    return {
      config: { ...this.config },
      whiteMs: this.remaining.w,
      blackMs: this.remaining.b,
      activeColor: this.activeColor,
      running: this.running,
      paused: this.paused,
      flagged: this.flagged,
    };
  }

  _scheduleLoop() {
    this._clearLoop();
    // Use setInterval at 50ms so ticking continues reliably even if tab throttling occurs
    this._intervalId = setInterval(() => {
      if (!this.running || this.paused || !this.activeColor) return;
      this._updateElapsed(performance.now());
      this._emitTick();
    }, 50);
  }

  _clearLoop() {
    if (this._intervalId !== null) {
      clearInterval(this._intervalId);
      this._intervalId = null;
    }
  }

  _updateElapsed(now) {
    if (!this.activeColor || this._lastTimestamp === null) return;
    const delta = Math.max(0, now - this._lastTimestamp);
    this._lastTimestamp = now;

    let timeToDeduct = delta;
    if (this.config.mode === 'delay' && this.delayRemaining > 0) {
      if (timeToDeduct <= this.delayRemaining) {
        this.delayRemaining -= timeToDeduct;
        timeToDeduct = 0;
      } else {
        timeToDeduct -= this.delayRemaining;
        this.delayRemaining = 0;
      }
    }

    if (timeToDeduct > 0) {
      this.remaining[this.activeColor] = Math.max(0, this.remaining[this.activeColor] - timeToDeduct);
    }

    if (this.remaining[this.activeColor] <= 0 && !this.flagged) {
      const flaggedColor = this.activeColor;
      this.flagged = flaggedColor;
      this.running = false;
      this._clearLoop();
      this._emitTick();
      this.onFlagFall(flaggedColor);
    }
  }

  _emitTick() {
    this.onTick({
      whiteMs: this.remaining.w,
      blackMs: this.remaining.b,
      activeColor: this.activeColor,
      running: this.running,
      paused: this.paused,
      flagged: this.flagged,
      mode: this.config.mode,
      delayRemainingMs: this.delayRemaining,
    });
  }
}
