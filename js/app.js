/**
 * Main Frontend Controller — Ajedrez FIDE Internacional
 * Connects the FIDE rules engine, handcrafted wooden SVG pieces,
 * programmable FIDE chess clock (synced across player bars & sidebar),
 * move-by-move algebraic scoresheet, and drag-and-drop / click-to-move interaction.
 */

import { ChessEngine, FILES, RANKS } from './chess-engine.js';
import { getPieceSVG, injectPieceSVGDefs } from './pieces-svg.js';
import { ChessClock, CLOCK_PRESETS, formatClockTime } from './clock.js';
import { ChessSound } from './sound.js';

const PROMO_NAMES_ES = { q: 'Dama', r: 'Torre', b: 'Alfil', n: 'Caballo' };

class ChessApp {
  constructor() {
    this.engine = new ChessEngine();
    this.sound = new ChessSound();

    this.flipped = false; // false = White at bottom; true = Black at bottom
    this.notationLang = 'es'; // 'es' (R, D, T, A, C) or 'intl' (K, Q, R, B, N)
    this.viewPly = 0; // Currently displayed ply (0 = initial, engine.history.length = live)
    this.selectedSquare = null; // { row, col }
    this.legalTargets = []; // Legal moves from selectedSquare
    this.pendingPromotion = null; // { from, to, color }
    this.selectedPresetId = 'rapid-15-10';
    this.gameStarted = false; // True after first move or manual clock start
    this.gameoverDismissed = false;
    this.lastClockState = null;

    // Pointer drag state
    this.dragState = null;

    this._cacheDOM();
    injectPieceSVGDefs();

    this.clock = new ChessClock({
      onTick: (state) => {
        this.lastClockState = state;
        this._renderClockState(state);
      },
      onFlagFall: (flaggedColor) => this._handleFlagFall(flaggedColor),
    });

    this._initPresetsUI();
    this._bindEvents();
    this._applyClockFromInputs(false);
    this._renderAll();
  }

  _cacheDOM() {
    this.el = {
      board: document.getElementById('chessboard'),
      statusPill: document.getElementById('status-pill'),
      statusText: document.getElementById('status-text'),
      btnNotationLang: document.getElementById('btn-notation-lang'),
      notationLangLabel: document.getElementById('notation-lang-label'),
      btnFlip: document.getElementById('btn-flip'),
      btnSound: document.getElementById('btn-sound'),
      soundIcon: document.getElementById('sound-icon'),
      soundLabel: document.getElementById('sound-label'),
      btnNewGame: document.getElementById('btn-new-game'),

      // Player bars + integrated Chess.com-style bar clocks
      barTop: document.getElementById('player-bar-top'),
      barBottom: document.getElementById('player-bar-bottom'),
      swatchTop: document.getElementById('swatch-top'),
      swatchBottom: document.getElementById('swatch-bottom'),
      nameTop: document.getElementById('name-top'),
      nameBottom: document.getElementById('name-bottom'),
      turnBadgeTop: document.getElementById('turn-badge-top'),
      turnBadgeBottom: document.getElementById('turn-badge-bottom'),
      capturedTop: document.getElementById('captured-top'),
      capturedBottom: document.getElementById('captured-bottom'),
      advTop: document.getElementById('adv-top'),
      advBottom: document.getElementById('adv-bottom'),
      barClockTop: document.getElementById('bar-clock-top'),
      barClockBottom: document.getElementById('bar-clock-bottom'),
      barClockTimeTop: document.getElementById('bar-clock-time-top'),
      barClockTimeBottom: document.getElementById('bar-clock-time-bottom'),

      // Review banner
      reviewBanner: document.getElementById('review-banner'),
      reviewBannerText: document.getElementById('review-banner-text'),
      btnReturnLive: document.getElementById('btn-return-live'),

      // Modals
      promoModal: document.getElementById('promotion-modal'),
      promoChoices: document.getElementById('promo-choices'),
      gameoverModal: document.getElementById('gameover-modal'),
      gameoverScore: document.getElementById('gameover-score'),
      gameoverTitle: document.getElementById('gameover-title'),
      gameoverReason: document.getElementById('gameover-reason'),
      btnGameoverInspect: document.getElementById('btn-gameover-inspect'),
      btnGameoverPgn: document.getElementById('btn-gameover-pgn'),
      btnGameoverNew: document.getElementById('btn-gameover-new'),

      // Sidebar Clock Panel
      clockModeBadge: document.getElementById('clock-mode-badge'),
      btnClockStart: document.getElementById('btn-clock-start'),
      btnClockPause: document.getElementById('btn-clock-pause'),
      btnToggleClockConfig: document.getElementById('btn-toggle-clock-config'),
      clockCardW: document.getElementById('clock-card-w'),
      clockCardB: document.getElementById('clock-card-b'),
      clockTimeW: document.getElementById('clock-time-w'),
      clockTimeB: document.getElementById('clock-time-b'),
      clockIncW: document.getElementById('clock-inc-w'),
      clockIncB: document.getElementById('clock-inc-b'),
      clockDelayW: document.getElementById('clock-delay-w'),
      clockDelayB: document.getElementById('clock-delay-b'),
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

      // Notation & FIDE controls
      moveCountBadge: document.getElementById('move-count-badge'),
      fiftyMoveCounter: document.getElementById('fifty-move-counter'),
      fideAlerts: document.getElementById('fide-alerts'),
      btnClaimThreefold: document.getElementById('btn-claim-threefold'),
      btnClaimFifty: document.getElementById('btn-claim-fifty'),
      drawOfferBanner: document.getElementById('draw-offer-banner'),
      drawOfferText: document.getElementById('draw-offer-text'),
      btnAcceptDraw: document.getElementById('btn-accept-draw'),
      btnDeclineDraw: document.getElementById('btn-decline-draw'),
      scoresheetWrap: document.getElementById('scoresheet-wrap'),
      movesTbody: document.getElementById('moves-tbody'),
      btnNavStart: document.getElementById('btn-nav-start'),
      btnNavPrev: document.getElementById('btn-nav-prev'),
      btnNavNext: document.getElementById('btn-nav-next'),
      btnNavEnd: document.getElementById('btn-nav-end'),
      btnOfferDraw: document.getElementById('btn-offer-draw'),
      btnResign: document.getElementById('btn-resign'),
      btnCopyPgn: document.getElementById('btn-copy-pgn'),
      btnDownloadPgn: document.getElementById('btn-download-pgn'),
      btnCopyFen: document.getElementById('btn-copy-fen'),

      toast: document.getElementById('toast'),
      dragGhost: document.getElementById('drag-ghost'),
    };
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
        if (this.gameStarted) return;
        this.selectedPresetId = preset.id;
        this.el.inputAsymmetric.checked = false;
        this._syncAsymmetricVisibility();
        this.el.inputClockMode.value = preset.mode;
        this.el.inputMinutes.value = preset.minutes;
        this.el.inputIncrement.value = preset.increment;
        this.el.inputWMinutes.value = preset.minutes;
        this.el.inputWIncrement.value = preset.increment;
        this.el.inputBMinutes.value = preset.minutes;
        this.el.inputBIncrement.value = preset.increment;
        this._updatePresetHighlight();
        this._syncClockModeInputs();
        this._applyClockFromInputs(true);
      });
      this.el.clockPresets.appendChild(btn);
    }
  }

  _updatePresetHighlight() {
    for (const btn of this.el.clockPresets.querySelectorAll('.preset-btn')) {
      btn.classList.toggle('selected', btn.dataset.presetId === this.selectedPresetId);
    }
  }

  _bindEvents() {
    // Left rail / global controls
    this.el.btnFlip.addEventListener('click', () => {
      this.flipped = !this.flipped;
      this._renderBoard();
      this._renderPlayerBars();
      if (this.lastClockState) {
        this._renderClockState(this.lastClockState);
      }
    });

    this.el.btnSound.addEventListener('click', () => {
      const next = !this.sound.enabled;
      this.sound.setEnabled(next);
      this.el.btnSound.setAttribute('aria-pressed', String(next));
      this.el.soundIcon.textContent = next ? '🔊' : '🔇';
      this.el.soundLabel.textContent = next ? 'Sonido: Sí' : 'Sonido: No';
    });

    this.el.btnNotationLang.addEventListener('click', () => {
      this.notationLang = this.notationLang === 'es' ? 'intl' : 'es';
      this.el.notationLangLabel.textContent = this.notationLang === 'es' ? 'ES' : 'FIDE';
      this._renderNotation();
      this._renderReviewBanner();
      this._showToast(
        this.notationLang === 'es'
          ? 'Notación algebraica en español (R, D, T, A, C)'
          : 'Notación algebraica internacional FIDE (K, Q, R, B, N)'
      );
    });

    this.el.btnNewGame.addEventListener('click', () => this.newGame());
    this.el.btnGameoverNew.addEventListener('click', () => this.newGame());
    this.el.btnGameoverInspect.addEventListener('click', () => {
      this.gameoverDismissed = true;
      this.el.gameoverModal.hidden = true;
    });
    this.el.btnGameoverPgn.addEventListener('click', () => this._downloadPGN());

    // Review banner
    this.el.btnReturnLive.addEventListener('click', () => this._goToPly(this.engine.history.length));

    // Clock controls
    this.el.btnClockStart.addEventListener('click', () => {
      if (this.engine.status !== 'playing') return;
      if (this.clock.config.mode === 'unlimited') return;
      this.gameStarted = true;
      this.clock.startTurn(this.engine.turn);
      this._collapseClockConfig();
      this._syncClockLockState();
      this._showToast('Reloj iniciado para ' + (this.engine.turn === 'w' ? 'Blancas' : 'Negras'));
    });

    this.el.btnClockPause.addEventListener('click', () => {
      if (this.engine.status !== 'playing') return;
      this.clock.togglePause();
    });

    this.el.btnToggleClockConfig.addEventListener('click', () => {
      const isHidden = this.el.clockConfigDrawer.hidden;
      this.el.clockConfigDrawer.hidden = !isHidden;
      this.el.btnToggleClockConfig.setAttribute('aria-expanded', String(isHidden));
      if (isHidden) {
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

    for (const inp of [
      this.el.inputMinutes,
      this.el.inputIncrement,
      this.el.inputWMinutes,
      this.el.inputWIncrement,
      this.el.inputBMinutes,
      this.el.inputBIncrement,
    ]) {
      inp.addEventListener('input', () => {
        this.selectedPresetId = null;
        this._updatePresetHighlight();
      });
    }

    this.el.btnApplyClock.addEventListener('click', () => {
      if (this.gameStarted) return;
      this._applyClockFromInputs(true);
    });

    // FIDE claim & match actions
    this.el.btnClaimThreefold.addEventListener('click', () => {
      if (this.engine.claimThreefoldDraw()) {
        this._onGameEnded();
      }
    });

    this.el.btnClaimFifty.addEventListener('click', () => {
      if (this.engine.claimFiftyMoveDraw()) {
        this._onGameEnded();
      }
    });

    this.el.btnOfferDraw.addEventListener('click', () => {
      if (this.engine.status !== 'playing') return;
      this.engine.offerDraw(this.engine.turn);
      this._renderFideAlerts();
    });

    this.el.btnAcceptDraw.addEventListener('click', () => {
      if (this.engine.acceptDraw()) {
        this._onGameEnded();
      }
    });

    this.el.btnDeclineDraw.addEventListener('click', () => {
      this.engine.declineDraw();
      this._renderFideAlerts();
      this._showToast('Oferta de tablas rechazada');
    });

    this.el.btnResign.addEventListener('click', () => {
      if (this.engine.status !== 'playing') return;
      const sideLabel = this.engine.turn === 'w' ? 'Blancas' : 'Negras';
      if (window.confirm(`¿Confirmas que ${sideLabel} abandonan la partida?`)) {
        this.engine.resign(this.engine.turn);
        this._onGameEnded();
      }
    });

    // History navigation
    this.el.btnNavStart.addEventListener('click', () => this._goToPly(0));
    this.el.btnNavPrev.addEventListener('click', () => this._goToPly(this.viewPly - 1));
    this.el.btnNavNext.addEventListener('click', () => this._goToPly(this.viewPly + 1));
    this.el.btnNavEnd.addEventListener('click', () => this._goToPly(this.engine.history.length));

    document.addEventListener('keydown', (e) => {
      if (e.target.matches('input, select, textarea')) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this._goToPly(this.viewPly - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this._goToPly(this.viewPly + 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        this._goToPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        this._goToPly(this.engine.history.length);
      }
    });

    // Export actions
    this.el.btnCopyPgn.addEventListener('click', () => this._copyPGN());
    this.el.btnDownloadPgn.addEventListener('click', () => this._downloadPGN());
    this.el.btnCopyFen.addEventListener('click', () => this._copyFEN());

    // Board pointer events (drag-and-drop + click-to-move)
    this.el.board.addEventListener('pointerdown', (e) => this._onBoardPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onWindowPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onWindowPointerUp(e));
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

  _applyClockFromInputs(notify = true) {
    const mode = this.el.inputClockMode.value;
    const isAsym = this.el.inputAsymmetric.checked;

    const whiteMinutes = isAsym ? Number(this.el.inputWMinutes.value) : Number(this.el.inputMinutes.value);
    const whiteIncrement = isAsym ? Number(this.el.inputWIncrement.value) : Number(this.el.inputIncrement.value);
    const blackMinutes = isAsym ? Number(this.el.inputBMinutes.value) : whiteMinutes;
    const blackIncrement = isAsym ? Number(this.el.inputBIncrement.value) : whiteIncrement;

    this.clock.configure({
      mode,
      whiteMinutes,
      whiteIncrement,
      blackMinutes,
      blackIncrement,
    });

    const cfg = this.clock.config;
    if (cfg.mode === 'unlimited') {
      this.el.clockModeBadge.textContent = 'Sin reloj';
      this.el.clockIncW.textContent = '';
      this.el.clockIncB.textContent = '';
      this.el.btnClockStart.hidden = true;
    } else {
      const modeName = cfg.mode === 'delay' ? 'Delay' : 'Fischer';
      const prefix = cfg.mode === 'delay' ? 'd' : '+';
      if (cfg.whiteMinutes === cfg.blackMinutes && cfg.whiteIncrement === cfg.blackIncrement) {
        this.el.clockModeBadge.textContent = `${cfg.whiteMinutes} ${prefix} ${cfg.whiteIncrement} · ${modeName}`;
      } else {
        this.el.clockModeBadge.textContent = `Asimétrico · ${modeName}`;
      }
      this.el.clockIncW.textContent = cfg.whiteIncrement > 0 ? `${prefix}${cfg.whiteIncrement}s` : '';
      this.el.clockIncB.textContent = cfg.blackIncrement > 0 ? `${prefix}${cfg.blackIncrement}s` : '';
      this.el.btnClockStart.hidden = false;
    }

    if (notify) {
      this._showToast(`Reloj programado: ${this.el.clockModeBadge.textContent}`);
    }
  }

  _collapseClockConfig() {
    this.el.clockConfigDrawer.hidden = true;
    this.el.btnToggleClockConfig.setAttribute('aria-expanded', 'false');
  }

  _syncClockLockState() {
    this.el.clockLockedNote.hidden = !this.gameStarted;
    const inputs = this.el.clockConfigControls.querySelectorAll('input, select, button');
    for (const el of inputs) {
      el.disabled = this.gameStarted;
    }
    if (!this.gameStarted) {
      this._syncClockModeInputs();
    }
    this.el.btnClockStart.hidden = this.gameStarted || this.clock.config.mode === 'unlimited';
    this.el.btnClockPause.disabled =
      !this.gameStarted || this.clock.config.mode === 'unlimited' || this.engine.status !== 'playing';
  }

  newGame() {
    this.engine.reset();
    this.viewPly = 0;
    this.selectedSquare = null;
    this.legalTargets = [];
    this.pendingPromotion = null;
    this.gameStarted = false;
    this.gameoverDismissed = false;

    this.el.promoModal.hidden = true;
    this.el.gameoverModal.hidden = true;
    this.el.clockConfigDrawer.hidden = false;
    this.el.btnToggleClockConfig.setAttribute('aria-expanded', 'true');

    this._applyClockFromInputs(false);
    this._syncClockLockState();
    this._renderAll();
    this._showToast('Nueva partida lista · Programa el reloj o mueve Blancas');
  }

  _isViewingLive() {
    return this.viewPly === this.engine.history.length;
  }

  _goToPly(ply) {
    const clamped = Math.max(0, Math.min(ply, this.engine.history.length));
    this.viewPly = clamped;
    this.selectedSquare = null;
    this.legalTargets = [];
    this._renderBoard();
    this._renderPlayerBars();
    this._renderNotation();
    this._renderReviewBanner();
  }

  /* ---------- Pointer Interaction (Click + Drag & Drop) ---------- */

  _getSquareFromPoint(clientX, clientY) {
    const rect = this.el.board.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const visualCol = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const visualRow = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
    const row = this.flipped ? 7 - visualRow : visualRow;
    const col = this.flipped ? 7 - visualCol : visualCol;
    return { row, col };
  }

  _onBoardPointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.pendingPromotion) return;

    if (!this._isViewingLive()) {
      this._goToPly(this.engine.history.length);
      return;
    }

    if (this.engine.status !== 'playing') return;

    const sq = this._getSquareFromPoint(e.clientX, e.clientY);
    if (!sq) return;

    if (this.selectedSquare) {
      const targetMove = this.legalTargets.find(
        (m) => m.to.row === sq.row && m.to.col === sq.col
      );
      if (targetMove) {
        this._attemptMove(this.selectedSquare, sq);
        return;
      }
    }

    const piece = this.engine.board[sq.row][sq.col];
    if (piece && piece.color === this.engine.turn) {
      const wasSelected =
        this.selectedSquare &&
        this.selectedSquare.row === sq.row &&
        this.selectedSquare.col === sq.col;

      this.selectedSquare = sq;
      this.legalTargets = this.engine.getLegalMovesFrom(sq.row, sq.col);
      this._renderBoard();

      this.dragState = {
        from: sq,
        piece,
        startX: e.clientX,
        startY: e.clientY,
        isDragging: false,
        wasSelected,
        hoverSquare: null,
      };
    } else {
      this.selectedSquare = null;
      this.legalTargets = [];
      this._renderBoard();
    }
  }

  _onWindowPointerMove(e) {
    if (!this.dragState) return;
    const dx = e.clientX - this.dragState.startX;
    const dy = e.clientY - this.dragState.startY;

    if (!this.dragState.isDragging && Math.hypot(dx, dy) > 5) {
      this.dragState.isDragging = true;
      this.el.dragGhost.innerHTML = getPieceSVG(this.dragState.piece.color, this.dragState.piece.type);
      this.el.dragGhost.hidden = false;
      const srcEl = this._getSquareElement(this.dragState.from.row, this.dragState.from.col);
      if (srcEl) srcEl.classList.add('is-dragging-source');
    }

    if (this.dragState.isDragging) {
      this.el.dragGhost.style.left = `${e.clientX}px`;
      this.el.dragGhost.style.top = `${e.clientY}px`;

      const over = this._getSquareFromPoint(e.clientX, e.clientY);
      this._setDragHoverSquare(over);
    }
  }

  _onWindowPointerUp(e) {
    if (!this.dragState) return;
    const ds = this.dragState;
    this.dragState = null;

    this.el.dragGhost.hidden = true;
    this._setDragHoverSquare(null);
    const srcEl = this._getSquareElement(ds.from.row, ds.from.col);
    if (srcEl) srcEl.classList.remove('is-dragging-source');

    if (ds.isDragging) {
      const dropSq = this._getSquareFromPoint(e.clientX, e.clientY);
      if (dropSq && (dropSq.row !== ds.from.row || dropSq.col !== ds.from.col)) {
        const isLegal = this.legalTargets.some(
          (m) => m.to.row === dropSq.row && m.to.col === dropSq.col
        );
        if (isLegal) {
          this._attemptMove(ds.from, dropSq);
          return;
        }
      }
      this._renderBoard();
    } else if (ds.wasSelected) {
      this.selectedSquare = null;
      this.legalTargets = [];
      this._renderBoard();
    }
  }

  _setDragHoverSquare(sq) {
    for (const el of this.el.board.querySelectorAll('.is-drag-over')) {
      el.classList.remove('is-drag-over');
    }
    if (sq) {
      const el = this._getSquareElement(sq.row, sq.col);
      if (el) el.classList.add('is-drag-over');
    }
  }

  _getSquareElement(row, col) {
    return this.el.board.querySelector(`.square[data-row="${row}"][data-col="${col}"]`);
  }

  _attemptMove(from, to) {
    if (this.engine.isPromotionMove(from.row, from.col, to.row, to.col)) {
      this._openPromotionModal(from, to, this.engine.turn);
      return;
    }
    this._commitMove(from, to, null);
  }

  _openPromotionModal(from, to, color) {
    this.pendingPromotion = { from, to, color };
    this.el.promoChoices.innerHTML = '';

    for (const pieceType of ['q', 'r', 'b', 'n']) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'promo-btn';
      btn.innerHTML = `${getPieceSVG(color, pieceType)}<span>${PROMO_NAMES_ES[pieceType]}</span>`;
      btn.addEventListener('click', () => {
        const pending = this.pendingPromotion;
        this.pendingPromotion = null;
        this.el.promoModal.hidden = true;
        if (pending) {
          this._commitMove(pending.from, pending.to, pieceType);
        }
      });
      this.el.promoChoices.appendChild(btn);
    }

    this.el.promoModal.hidden = false;
  }

  _commitMove(from, to, promotion) {
    const movedColor = this.engine.turn;
    const wasFirstMove = !this.gameStarted;

    const record = this.engine.makeMove(from, to, promotion);
    if (!record) return;

    this.selectedSquare = null;
    this.legalTargets = [];
    this.viewPly = this.engine.history.length;

    if (wasFirstMove) {
      this.gameStarted = true;
      this._collapseClockConfig();
      this._syncClockLockState();
      this.clock.switchTurn(movedColor, this.clock.running);
    } else if (this.engine.status === 'playing') {
      this.clock.switchTurn(movedColor, true);
    }

    if (this.engine.status !== 'playing') {
      this.sound.playGameEnd();
    } else if (record.isCheck) {
      this.sound.playCheck();
    } else if (record.isCastle) {
      this.sound.playCastle();
    } else if (record.captured) {
      this.sound.playCapture();
    } else {
      this.sound.playMove();
    }

    if (this.engine.status !== 'playing') {
      this._onGameEnded();
    } else {
      this._renderAll();
    }
  }

  _handleFlagFall(flaggedColor) {
    if (this.engine.status !== 'playing') return;
    this.engine.flagFall(flaggedColor);
    this.sound.playGameEnd();
    this._onGameEnded();
  }

  _onGameEnded() {
    this.clock.stop();
    this.selectedSquare = null;
    this.legalTargets = [];
    this.viewPly = this.engine.history.length;
    this._syncClockLockState();
    this._renderAll();

    if (!this.gameoverDismissed) {
      this._showGameOverModal();
    }
  }

  _showGameOverModal() {
    const result = this.engine.getResultString();
    const displayScore = result === '1/2-1/2' ? '½ - ½' : result.replace('-', ' - ');
    this.el.gameoverScore.textContent = displayScore;

    let title = 'Partida finalizada';
    if (this.engine.status === 'checkmate') {
      title = `Jaque Mate · Ganan ${this.engine.winner === 'w' ? 'Blancas' : 'Negras'}`;
    } else if (this.engine.status === 'timeout') {
      title = `Tiempo agotado · Ganan ${this.engine.winner === 'w' ? 'Blancas' : 'Negras'}`;
    } else if (this.engine.status === 'resigned') {
      title = `Victoria por abandono · ${this.engine.winner === 'w' ? 'Blancas' : 'Negras'}`;
    } else {
      title = 'Tablas';
    }

    this.el.gameoverTitle.textContent = title;
    this.el.gameoverReason.textContent = this.engine.terminationReason || '';
    this.el.gameoverModal.hidden = false;
  }

  /* ---------- Rendering ---------- */

  _renderAll() {
    this._renderStatusPill();
    this._renderBoard();
    this._renderPlayerBars();
    this._renderNotation();
    this._renderFideAlerts();
    this._renderReviewBanner();
    this._syncClockLockState();
    if (this.lastClockState) {
      this._renderClockState(this.lastClockState);
    }
  }

  _renderStatusPill() {
    const pill = this.el.statusPill;
    pill.classList.remove('is-check', 'is-over');

    const dot = pill.querySelector('.status-dot');
    dot.className = 'status-dot';

    if (this.engine.status !== 'playing') {
      pill.classList.add('is-over');
      dot.classList.add('dot-over');
      const res = this.engine.getResultString() === '1/2-1/2' ? '½-½' : this.engine.getResultString();
      this.el.statusText.textContent = `${res} · ${this.engine.terminationReason}`;
      return;
    }

    const turnLabel = this.engine.turn === 'w' ? 'Blancas' : 'Negras';
    dot.classList.add(this.engine.turn === 'w' ? 'dot-white' : 'dot-black');

    if (this.engine.isInCheck(this.engine.turn)) {
      pill.classList.add('is-check');
      this.el.statusText.textContent = `¡Jaque! · Turno: ${turnLabel}`;
    } else {
      this.el.statusText.textContent = `Turno: ${turnLabel}`;
    }
  }

  _renderBoard() {
    const snap = this.engine.getSnapshotAt(this.viewPly);
    const lastMove = this.viewPly > 0 ? this.engine.history[this.viewPly - 1] : null;
    const isLive = this._isViewingLive();
    const checkedKing = snap.inCheck ? this.engine.findKing(snap.turn, snap.board) : null;

    const fragment = document.createDocumentFragment();

    for (let visualRow = 0; visualRow < 8; visualRow++) {
      for (let visualCol = 0; visualCol < 8; visualCol++) {
        const row = this.flipped ? 7 - visualRow : visualRow;
        const col = this.flipped ? 7 - visualCol : visualCol;

        const isLight = (row + col) % 2 === 0;
        const sqEl = document.createElement('div');
        sqEl.className = `square ${isLight ? 'sq-light' : 'sq-dark'}`;
        sqEl.dataset.row = String(row);
        sqEl.dataset.col = String(col);
        sqEl.setAttribute('role', 'gridcell');
        sqEl.setAttribute('aria-label', `${FILES[col]}${RANKS[row]}`);

        if (visualCol === 0) {
          const rankEl = document.createElement('span');
          rankEl.className = 'coord coord-rank';
          rankEl.textContent = RANKS[row];
          sqEl.appendChild(rankEl);
        }
        if (visualRow === 7) {
          const fileEl = document.createElement('span');
          fileEl.className = 'coord coord-file';
          fileEl.textContent = FILES[col];
          sqEl.appendChild(fileEl);
        }

        if (
          lastMove &&
          ((lastMove.from.row === row && lastMove.from.col === col) ||
            (lastMove.to.row === row && lastMove.to.col === col))
        ) {
          sqEl.classList.add('is-last-move');
        }

        if (
          isLive &&
          this.selectedSquare &&
          this.selectedSquare.row === row &&
          this.selectedSquare.col === col
        ) {
          sqEl.classList.add('is-selected');
        }

        if (checkedKing && checkedKing.row === row && checkedKing.col === col) {
          sqEl.classList.add('is-check');
        }

        if (isLive && this.legalTargets.length > 0) {
          const legalMatch = this.legalTargets.find((m) => m.to.row === row && m.to.col === col);
          if (legalMatch) {
            sqEl.classList.add('is-legal-target');
            const marker = document.createElement('span');
            marker.className =
              legalMatch.captured || legalMatch.isEnPassant ? 'legal-capture-ring' : 'legal-dot';
            sqEl.appendChild(marker);
          }
        }

        const piece = snap.board[row][col];
        if (piece) {
          if (isLive && this.engine.status === 'playing' && piece.color === this.engine.turn) {
            sqEl.classList.add('has-own-piece');
          }
          sqEl.insertAdjacentHTML('beforeend', getPieceSVG(piece.color, piece.type));
        }

        fragment.appendChild(sqEl);
      }
    }

    this.el.board.innerHTML = '';
    this.el.board.appendChild(fragment);
  }

  _renderPlayerBars() {
    const topColor = this.flipped ? 'w' : 'b';
    const bottomColor = this.flipped ? 'b' : 'w';
    const mat = this.engine.getMaterialSummary(this.viewPly);
    const snap = this.engine.getSnapshotAt(this.viewPly);
    const isPlaying = this.engine.status === 'playing';

    const updateBar = (swatchEl, nameEl, badgeEl, capEl, advEl, barClockEl, color) => {
      swatchEl.className = `player-avatar ${color === 'w' ? 'avatar-light' : 'avatar-dark'}`;
      swatchEl.textContent = color === 'w' ? '♔' : '♚';
      nameEl.textContent = color === 'w' ? 'Blancas' : 'Negras';
      const isTurn = isPlaying && snap.turn === color;
      badgeEl.hidden = !isTurn;

      barClockEl.classList.toggle('bar-clock-light', color === 'w');
      barClockEl.classList.toggle('bar-clock-dark', color === 'b');

      const capturedList = color === 'w' ? mat.capturedByWhite : mat.capturedByBlack;
      const capturedColor = color === 'w' ? 'b' : 'w';
      capEl.innerHTML = capturedList.map((type) => getPieceSVG(capturedColor, type)).join('');

      const adv = color === 'w' ? mat.whiteAdvantage : mat.blackAdvantage;
      advEl.textContent = adv > 0 ? `+${adv}` : '';
    };

    updateBar(
      this.el.swatchTop,
      this.el.nameTop,
      this.el.turnBadgeTop,
      this.el.capturedTop,
      this.el.advTop,
      this.el.barClockTop,
      topColor
    );

    updateBar(
      this.el.swatchBottom,
      this.el.nameBottom,
      this.el.turnBadgeBottom,
      this.el.capturedBottom,
      this.el.advBottom,
      this.el.barClockBottom,
      bottomColor
    );
  }

  _renderClockState(state) {
    const isUnlimited = state.mode === 'unlimited';
    const wFormatted = formatClockTime(state.whiteMs, isUnlimited);
    const bFormatted = formatClockTime(state.blackMs, isUnlimited);

    // Update sidebar clocks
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

    // Sync Chess.com-style player-bar clocks (respecting board flip)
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

  _renderNotation() {
    const history = this.engine.history;
    const totalMoves = history.length;
    this.el.moveCountBadge.textContent = `${totalMoves} ${totalMoves === 1 ? 'jugada' : 'jugadas'}`;

    const fullHalfMoves = Math.floor(this.engine.halfMoveClock / 2);
    this.el.fiftyMoveCounter.textContent = `50 mov: ${fullHalfMoves}/50`;
    this.el.fiftyMoveCounter.classList.toggle('warn', this.engine.halfMoveClock >= 80);

    if (totalMoves === 0) {
      this.el.movesTbody.innerHTML =
        '<tr class="empty-row"><td colspan="3">Mueve una pieza blanca para comenzar la partida y registrar la planilla.</td></tr>';
    } else {
      const rows = [];
      for (let i = 0; i < totalMoves; i += 2) {
        const wMove = history[i];
        const bMove = history[i + 1] || null;
        const wSan = this.notationLang === 'es' ? wMove.sanEs : wMove.sanIntl;
        const bSan = bMove ? (this.notationLang === 'es' ? bMove.sanEs : bMove.sanIntl) : '';

        const wActive = this.viewPly === wMove.ply ? ' active-ply' : '';
        const bActive = bMove && this.viewPly === bMove.ply ? ' active-ply' : '';

        rows.push(`
          <tr>
            <td class="col-num">${wMove.moveNumber}.</td>
            <td class="col-move">
              <button type="button" class="move-cell-btn${wActive}" data-ply="${wMove.ply}">${wSan}</button>
            </td>
            <td class="col-move">
              ${bMove ? `<button type="button" class="move-cell-btn${bActive}" data-ply="${bMove.ply}">${bSan}</button>` : ''}
            </td>
          </tr>
        `);
      }

      this.el.movesTbody.innerHTML = rows.join('');

      for (const btn of this.el.movesTbody.querySelectorAll('.move-cell-btn')) {
        btn.addEventListener('click', () => {
          this._goToPly(Number(btn.dataset.ply));
        });
      }

      const activeBtn = this.el.movesTbody.querySelector('.move-cell-btn.active-ply');
      if (activeBtn) {
        activeBtn.scrollIntoView({ block: 'nearest' });
      } else {
        this.el.scoresheetWrap.scrollTop = this.el.scoresheetWrap.scrollHeight;
      }
    }

    this.el.btnNavStart.disabled = this.viewPly === 0;
    this.el.btnNavPrev.disabled = this.viewPly === 0;
    this.el.btnNavNext.disabled = this.viewPly >= totalMoves;
    this.el.btnNavEnd.disabled = this.viewPly >= totalMoves;

    const playing = this.engine.status === 'playing';
    this.el.btnOfferDraw.disabled = !playing || Boolean(this.engine.drawOfferBy);
    this.el.btnResign.disabled = !playing;
  }

  _renderFideAlerts() {
    const showThreefold = this.engine.status === 'playing' && this.engine.canClaimThreefold;
    const showFifty = this.engine.status === 'playing' && this.engine.canClaimFiftyMove;
    const showOffer = this.engine.status === 'playing' && Boolean(this.engine.drawOfferBy);

    this.el.btnClaimThreefold.hidden = !showThreefold;
    this.el.btnClaimFifty.hidden = !showFifty;
    this.el.drawOfferBanner.hidden = !showOffer;

    if (showOffer) {
      const offerer = this.engine.drawOfferBy === 'w' ? 'Blancas' : 'Negras';
      this.el.drawOfferText.textContent = `${offerer} ofrecen tablas (Art. 9.1)`;
    }

    this.el.fideAlerts.hidden = !(showThreefold || showFifty || showOffer);
  }

  _renderReviewBanner() {
    if (this._isViewingLive()) {
      this.el.reviewBanner.hidden = true;
      return;
    }

    if (this.viewPly === 0) {
      this.el.reviewBannerText.textContent = 'Viendo posición inicial';
    } else {
      const m = this.engine.history[this.viewPly - 1];
      const san = this.notationLang === 'es' ? m.sanEs : m.sanIntl;
      const dots = m.color === 'w' ? '.' : '...';
      this.el.reviewBannerText.textContent = `Revisando jugada ${m.moveNumber}${dots} ${san}`;
    }
    this.el.reviewBanner.hidden = false;
  }

  /* ---------- Export Helpers ---------- */

  async _copyPGN() {
    const pgn = this.engine.exportPGN({
      timeControl: this.clock.getTimeControlPGN(),
      lang: 'intl',
    });
    try {
      await navigator.clipboard.writeText(pgn);
      this._showToast('PGN FIDE copiado al portapapeles');
    } catch {
      this._showToast('No se pudo acceder al portapapeles');
    }
  }

  _downloadPGN() {
    const pgn = this.engine.exportPGN({
      timeControl: this.clock.getTimeControlPGN(),
      lang: 'intl',
    });
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `partida-fide-${dateStamp}.pgn`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    this._showToast('Archivo .pgn descargado');
  }

  async _copyFEN() {
    const fen = this.engine.getSnapshotAt(this.viewPly).fen;
    try {
      await navigator.clipboard.writeText(fen);
      this._showToast('FEN copiado al portapapeles');
    } catch {
      this._showToast('No se pudo copiar el FEN');
    }
  }

  _showToast(message) {
    this.el.toast.textContent = message;
    this.el.toast.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.el.toast.hidden = true;
    }, 2600);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__chessApp = new ChessApp();
});
