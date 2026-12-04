/**
 * ClockPanel — Manages the pre-game programmable FIDE clock UI (presets, Fischer/Delay/Unlimited,
 * symmetric & asymmetric handicap controls) and synchronizes clock displays across both
 * the right sidebar and the top/bottom player bars.
 */

import { CLOCK_PRESETS, formatClockTime } from '../clock.js';

export class ClockPanel {
  constructor({ clock, onManualStart, onTogglePause, onToast }) {
    this.clock = clock;
    this.onManualStart = onManualStart;
    this.onTogglePause = onTogglePause || (() => this.clock.togglePause());
    this.onToast = onToast;

    this.selectedPresetId = 'rapid-15-10';
    this.locked = false;
    this.flipped = false;
    this.lastState = null;

    this.el = {
      clockModeBadge: document.getElementById('clock-mode-badge'),
      btnClockStart: document.getElementById('btn-clock-start'),
      btnClockPause: document.getElementById('btn-clock-pause'),
      btnToggleClockConfig: document.getElementById('btn-toggle-clock-config'),

      // Sidebar clock cards
      clockCardW: document.getElementById('clock-card-w'),
      clockCardB: document.getElementById('clock-card-b'),
      clockTimeW: document.getElementById('clock-time-w'),
      clockTimeB: document.getElementById('clock-time-b'),
      clockIncW: document.getElementById('clock-inc-w'),
      clockIncB: document.getElementById('clock-inc-b'),
      clockDelayW: document.getElementById('clock-delay-w'),
      clockDelayB: document.getElementById('clock-delay-b'),

      // Player-bar synced clocks
      barClockTop: document.getElementById('bar-clock-top'),
      barClockBottom: document.getElementById('bar-clock-bottom'),
      barClockTimeTop: document.getElementById('bar-clock-time-top'),
      barClockTimeBottom: document.getElementById('bar-clock-time-bottom'),

      // Programmer drawer
      clockConfigDrawer: document.getElementById('clock-config-drawer'),
      clockLockedNote: document.getElementById('clock-locked-note'),
      clockConfigControls: document.getElementById('clock-config-controls'),
      clockPresets: document.getElementById('clock-presets'),
      inputClockMode: document.getElementById('input-clock-mode'),
      inputAsymmetric: document.getElementById('input-asymmetric'),
      symmetricInputs: document.getElementById('symmetric-inputs'),
      asymmetricInputs: document.getElementById('asymmetric-inputs'),
      labelIncSym: document.getElementById('label-inc-sym'),
      inputMinutes: document.getElementById('input-minutes'),
      inputIncrement: document.getElementById('input-increment'),
      inputWMinutes: document.getElementById('input-w-minutes'),
      inputWIncrement: document.getElementById('input-w-increment'),
      inputBMinutes: document.getElementById('input-b-minutes'),
      inputBIncrement: document.getElementById('input-b-increment'),
      btnApplyClock: document.getElementById('btn-apply-clock'),
    };

    this._initPresetsUI();
    this._bindEvents();
  }

  _initPresetsUI() {
    this.el.clockPresets.innerHTML = '';
    for (const preset of CLOCK_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn' + (preset.id === this.selectedPresetId ? ' selected' : '');
      btn.dataset.presetId = preset.id;
      btn.innerHTML = `<strong>${preset.label}</strong><small>${preset.category}</small>`;
      btn.addEventListener('click', () => {
        if (this.locked) return;
        this.selectedPresetId = preset.id;
        this.el.inputAsymmetric.checked = false;
        this.el.inputClockMode.value = preset.mode;
        this.el.inputMinutes.value = preset.minutes;
        this.el.inputIncrement.value = preset.increment;
        this.el.inputWMinutes.value = preset.minutes;
        this.el.inputWIncrement.value = preset.increment;
        this.el.inputBMinutes.value = preset.minutes;
        this.el.inputBIncrement.value = preset.increment;
        this._updatePresetHighlight();
        this._syncClockModeInputs();
        this.applyFromInputs(true);
      });
      this.el.clockPresets.appendChild(btn);
    }
  }

  _bindEvents() {
    this.el.btnClockStart.addEventListener('click', () => this.onManualStart());
    this.el.btnClockPause.addEventListener('click', () => this.onTogglePause());

    this.el.btnToggleClockConfig.addEventListener('click', () => {
      const willOpen = this.el.clockConfigDrawer.hidden;
      this.setDrawerOpen(willOpen);
      if (willOpen) {
        this.el.clockConfigDrawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });

    this.el.inputClockMode.addEventListener('change', () => {
      this.selectedPresetId = null;
      this._updatePresetHighlight();
      this._syncClockModeInputs();
    });

    this.el.inputAsymmetric.addEventListener('change', () => {
      this.selectedPresetId = null;
      this._updatePresetHighlight();
      this._syncAsymmetricVisibility();
    });

    const numericInputs = [
      this.el.inputMinutes,
      this.el.inputIncrement,
      this.el.inputWMinutes,
      this.el.inputWIncrement,
      this.el.inputBMinutes,
      this.el.inputBIncrement,
    ];
    for (const inp of numericInputs) {
      inp.addEventListener('input', () => {
        this.selectedPresetId = null;
        this._updatePresetHighlight();
      });
    }

    this.el.btnApplyClock.addEventListener('click', () => {
      if (this.locked) return;
      this.applyFromInputs(true);
    });
  }

  _updatePresetHighlight() {
    for (const btn of this.el.clockPresets.querySelectorAll('.preset-btn')) {
      btn.classList.toggle('selected', btn.dataset.presetId === this.selectedPresetId);
    }
  }

  _syncAsymmetricVisibility() {
    const isAsym = this.el.inputAsymmetric.checked;
    const isUnlimited = this.el.inputClockMode.value === 'unlimited';
    this.el.symmetricInputs.hidden = isAsym || isUnlimited;
    this.el.asymmetricInputs.hidden = !isAsym || isUnlimited;
    if (isAsym) {
      this.el.inputWMinutes.value = this.el.inputMinutes.value;
      this.el.inputWIncrement.value = this.el.inputIncrement.value;
      this.el.inputBMinutes.value = this.el.inputMinutes.value;
      this.el.inputBIncrement.value = this.el.inputIncrement.value;
    }
  }

  _syncClockModeInputs() {
    const mode = this.el.inputClockMode.value;
    this.el.labelIncSym.textContent = mode === 'delay' ? 'Retardo (seg)' : 'Incremento (seg)';
    this.el.inputAsymmetric.disabled = mode === 'unlimited';
    this._syncAsymmetricVisibility();
  }

  setDrawerOpen(open) {
    this.el.clockConfigDrawer.hidden = !open;
    this.el.btnToggleClockConfig.setAttribute('aria-expanded', String(open));
  }

  setFlipped(flipped) {
    this.flipped = Boolean(flipped);
    if (this.lastState) {
      this.renderState(this.lastState);
    }
  }

  setLockState({ gameStarted, isPlaying }) {
    this.locked = Boolean(gameStarted);
    this.el.clockLockedNote.hidden = !this.locked;

    const controls = this.el.clockConfigControls.querySelectorAll('input, select, button');
    for (const el of controls) {
      el.disabled = this.locked;
    }
    if (!this.locked) {
      this._syncClockModeInputs();
    }

    const isUnlimited = this.clock.config.mode === 'unlimited';
    this.el.btnClockStart.hidden = this.locked || isUnlimited || !isPlaying;
    this.el.btnClockPause.disabled = !this.locked || isUnlimited || !isPlaying;
  }

  applyFromInputs(notify = true) {
    const mode = this.el.inputClockMode.value;
    const isAsym = this.el.inputAsymmetric.checked;

    const whiteMinutes = isAsym ? Number(this.el.inputWMinutes.value) : Number(this.el.inputMinutes.value);
    const whiteIncrement = isAsym ? Number(this.el.inputWIncrement.value) : Number(this.el.inputIncrement.value);
    const blackMinutes = isAsym ? Number(this.el.inputBMinutes.value) : whiteMinutes;
    const blackIncrement = isAsym ? Number(this.el.inputBIncrement.value) : whiteIncrement;

    this.applyConfig({
      mode,
      whiteMinutes,
      whiteIncrement,
      blackMinutes,
      blackIncrement,
    }, notify);
  }

  /**
   * Programmatically applies a clock configuration (used both locally and when joining an online room).
   */
  applyConfig(cfgInput, notify = false) {
    this.clock.configure(cfgInput);
    const cfg = this.clock.config;

    // Sync form controls to match applied config
    const isAsym =
      cfg.whiteMinutes !== cfg.blackMinutes || cfg.whiteIncrement !== cfg.blackIncrement;
    this.el.inputClockMode.value = cfg.mode;
    this.el.inputAsymmetric.checked = isAsym;
    this.el.inputMinutes.value = cfg.whiteMinutes;
    this.el.inputIncrement.value = cfg.whiteIncrement;
    this.el.inputWMinutes.value = cfg.whiteMinutes;
    this.el.inputWIncrement.value = cfg.whiteIncrement;
    this.el.inputBMinutes.value = cfg.blackMinutes;
    this.el.inputBIncrement.value = cfg.blackIncrement;
    this._syncClockModeInputs();

    if (cfg.mode === 'unlimited') {
      this.el.clockModeBadge.textContent = 'Sin reloj';
      this.el.clockIncW.textContent = '';
      this.el.clockIncB.textContent = '';
      this.el.btnClockStart.hidden = true;
    } else {
      const modeName = cfg.mode === 'delay' ? 'Delay' : 'Fischer';
      const prefix = cfg.mode === 'delay' ? 'd' : '+';
      if (!isAsym) {
        this.el.clockModeBadge.textContent = `${cfg.whiteMinutes} ${prefix} ${cfg.whiteIncrement} · ${modeName}`;
      } else {
        this.el.clockModeBadge.textContent = `Asimétrico · ${modeName}`;
      }
      this.el.clockIncW.textContent = cfg.whiteIncrement > 0 ? `${prefix}${cfg.whiteIncrement}s` : '';
      this.el.clockIncB.textContent = cfg.blackIncrement > 0 ? `${prefix}${cfg.blackIncrement}s` : '';
      this.el.btnClockStart.hidden = this.locked;
    }

    if (notify) {
      this.onToast(`Reloj programado: ${this.el.clockModeBadge.textContent}`);
    }
  }

  renderState(state) {
    this.lastState = state;
    const isUnlimited = state.mode === 'unlimited';
    const wFormatted = formatClockTime(state.whiteMs, isUnlimited);
    const bFormatted = formatClockTime(state.blackMs, isUnlimited);

    this.el.clockTimeW.textContent = wFormatted;
    this.el.clockTimeB.textContent = bFormatted;

    const applyClockClasses = (el, color, ms) => {
      const isActive = state.activeColor === color && state.running && !state.paused;
      el.classList.toggle('is-active', isActive);
      el.classList.toggle('is-flagged', state.flagged === color);
      el.classList.toggle('is-low', !isUnlimited && ms > 0 && ms <= 60000 && ms > 20000);
      el.classList.toggle('is-critical', !isUnlimited && ms > 0 && ms <= 20000);
      return isActive;
    };

    const updateDelayText = (delayEl, color, isActive) => {
      if (state.mode === 'delay' && isActive && state.delayRemainingMs > 0) {
        delayEl.textContent = `Retardo: ${(state.delayRemainingMs / 1000).toFixed(1)}s`;
      } else if (state.paused && state.activeColor === color) {
        delayEl.textContent = 'En pausa';
      } else if (state.flagged === color) {
        delayEl.textContent = '⚑ Bandera caída';
      } else {
        delayEl.textContent = '';
      }
    };

    const wActive = applyClockClasses(this.el.clockCardW, 'w', state.whiteMs);
    const bActive = applyClockClasses(this.el.clockCardB, 'b', state.blackMs);
    updateDelayText(this.el.clockDelayW, 'w', wActive);
    updateDelayText(this.el.clockDelayB, 'b', bActive);

    // Sync top & bottom player-bar clocks respecting board orientation
    const topColor = this.flipped ? 'w' : 'b';
    const bottomColor = this.flipped ? 'b' : 'w';

    this.el.barClockTimeTop.textContent = topColor === 'w' ? wFormatted : bFormatted;
    this.el.barClockTimeBottom.textContent = bottomColor === 'w' ? wFormatted : bFormatted;

    applyClockClasses(this.el.barClockTop, topColor, topColor === 'w' ? state.whiteMs : state.blackMs);
    applyClockClasses(
      this.el.barClockBottom,
      bottomColor,
      bottomColor === 'w' ? state.whiteMs : state.blackMs
    );

    this.el.btnClockPause.textContent = state.paused ? '▶ Reanudar' : '⏸ Pausar';
  }
}
