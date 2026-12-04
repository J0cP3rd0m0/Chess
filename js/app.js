/**
 * Main Application Orchestrator — Ajedrez FIDE Internacional
 * Coordinates the FIDE rules engine, digital chess clock, synthesized audio,
 * modular UI views (BoardView, ClockPanel, NotationPanel), and responsive mobile tabs.
 */

import { ChessEngine } from './chess-engine.js';
import { injectPieceSVGDefs } from './pieces-svg.js';
import { ChessClock } from './clock.js';
import { ChessSound } from './sound.js';
import { BoardView } from './ui/board-view.js';
import { ClockPanel } from './ui/clock-panel.js';
import { NotationPanel } from './ui/notation-panel.js';

class ChessApp {
  constructor() {
    this.engine = new ChessEngine();
    this.sound = new ChessSound();

    this.flipped = false;
    this.notationLang = 'es';
    this.viewPly = 0;
    this.selectedSquare = null;
    this.legalTargets = [];
    this.gameStarted = false;
    this.gameoverDismissed = false;
    this.mobileTab = 'board';

    injectPieceSVGDefs();
    this._cacheShellDOM();
    this._initModules();
    this._bindGlobalEvents();

    this.clockPanel.applyFromInputs(false);
    this._setMobileTab('board');
    this._renderAll();
  }

  _cacheShellDOM() {
    this.el = {
      statusPill: document.getElementById('status-pill'),
      statusText: document.getElementById('status-text'),
      mobileStatusPill: document.getElementById('mobile-status-pill'),
      mobileStatusText: document.getElementById('mobile-status-text'),

      // Desktop left rail
      btnNewGame: document.getElementById('btn-new-game'),
      btnFlip: document.getElementById('btn-flip'),
      btnNotationLang: document.getElementById('btn-notation-lang'),
      notationLangLabel: document.getElementById('notation-lang-label'),
      btnSound: document.getElementById('btn-sound'),
      soundIcon: document.getElementById('sound-icon'),
      soundLabel: document.getElementById('sound-label'),

      // Mobile header & bottom dock
      btnMobileLang: document.getElementById('btn-mobile-lang'),
      btnMobileFlip: document.getElementById('btn-mobile-flip'),
      btnMobileSound: document.getElementById('btn-mobile-sound'),
      btnTabBoard: document.getElementById('btn-tab-board'),
      btnTabClock: document.getElementById('btn-tab-clock'),
      btnTabNotation: document.getElementById('btn-tab-notation'),
      btnMobileNew: document.getElementById('btn-mobile-new'),

      toast: document.getElementById('toast'),
    };
  }

  _initModules() {
    this.clock = new ChessClock({
      onTick: (state) => this.clockPanel?.renderState(state),
      onFlagFall: (flaggedColor) => this._handleFlagFall(flaggedColor),
    });

    this.boardView = new BoardView({
      onSelectSquare: (sq) => this._selectSquare(sq),
      onAttemptMove: (from, to) => this._attemptMove(from, to),
      onPromotionChosen: (from, to, promo) => this._commitMove(from, to, promo),
      onReturnLive: () => this._goToPly(this.engine.history.length),
      onInspectGameOver: () => {
        this.gameoverDismissed = true;
      },
      onDownloadPGN: () => this._downloadPGN(),
      onNewGame: () => this.newGame(),
    });

    this.clockPanel = new ClockPanel({
      clock: this.clock,
      onManualStart: () => this._startClockManually(),
      onToast: (msg) => this._showToast(msg),
    });

    this.notationPanel = new NotationPanel({
      onNavigatePly: (ply) => this._goToPly(ply),
      onClaimThreefold: () => {
        if (this.engine.claimThreefoldDraw()) this._onGameEnded();
      },
      onClaimFifty: () => {
        if (this.engine.claimFiftyMoveDraw()) this._onGameEnded();
      },
      onOfferDraw: () => {
        if (this.engine.status !== 'playing') return;
        this.engine.offerDraw(this.engine.turn);
        this._renderFideAlerts();
      },
      onAcceptDraw: () => {
        if (this.engine.acceptDraw()) this._onGameEnded();
      },
      onDeclineDraw: () => {
        this.engine.declineDraw();
        this._renderFideAlerts();
        this._showToast('Oferta de tablas rechazada');
      },
      onResign: () => {
        if (this.engine.status !== 'playing') return;
        const sideLabel = this.engine.turn === 'w' ? 'Blancas' : 'Negras';
        if (window.confirm(`¿Confirmas que ${sideLabel} abandonan la partida?`)) {
          this.engine.resign(this.engine.turn);
          this._onGameEnded();
        }
      },
      onCopyPGN: () => this._copyPGN(),
      onDownloadPGN: () => this._downloadPGN(),
      onCopyFEN: () => this._copyFEN(),
    });
  }

  _bindGlobalEvents() {
    this.el.btnNewGame.addEventListener('click', () => this.newGame());
    this.el.btnMobileNew.addEventListener('click', () => this.newGame());

    this.el.btnFlip.addEventListener('click', () => this._toggleFlip());
    this.el.btnMobileFlip.addEventListener('click', () => this._toggleFlip());

    this.el.btnNotationLang.addEventListener('click', () => this._toggleNotationLang());
    this.el.btnMobileLang.addEventListener('click', () => this._toggleNotationLang());

    this.el.btnSound.addEventListener('click', () => this._toggleSound());
    this.el.btnMobileSound.addEventListener('click', () => this._toggleSound());

    // Mobile bottom dock tab switching
    this.el.btnTabBoard.addEventListener('click', () => this._setMobileTab('board'));
    this.el.btnTabClock.addEventListener('click', () => {
      this._setMobileTab('clock');
      this.clockPanel.setDrawerOpen(true);
    });
    this.el.btnTabNotation.addEventListener('click', () => this._setMobileTab('notation'));

    // Keyboard shortcuts for move history navigation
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
  }

  /* ---------- Actions & State Transitions ---------- */

  _setMobileTab(tab) {
    this.mobileTab = tab;
    document.body.dataset.mobileTab = tab;

    const tabs = [
      [this.el.btnTabBoard, 'board'],
      [this.el.btnTabClock, 'clock'],
      [this.el.btnTabNotation, 'notation'],
    ];
    for (const [btn, key] of tabs) {
      btn.classList.toggle('is-active', key === tab);
      btn.setAttribute('aria-current', key === tab ? 'page' : 'false');
    }
  }

  _toggleFlip() {
    this.flipped = !this.flipped;
    this.boardView.setFlipped(this.flipped);
    this.clockPanel.setFlipped(this.flipped);
    this._renderBoardAndBars();
  }

  _toggleNotationLang() {
    this.notationLang = this.notationLang === 'es' ? 'intl' : 'es';
    const label = this.notationLang === 'es' ? 'ES' : 'FIDE';
    this.el.notationLangLabel.textContent = label;
    this.el.btnMobileLang.textContent = label;
    this._renderNotation();
    this._renderReviewBanner();
    this._showToast(
      this.notationLang === 'es'
        ? 'Notación algebraica en español (R, D, T, A, C)'
        : 'Notación algebraica internacional FIDE (K, Q, R, B, N)'
    );
  }

  _toggleSound() {
    const next = !this.sound.enabled;
    this.sound.setEnabled(next);
    const icon = next ? '🔊' : '🔇';
    this.el.btnSound.setAttribute('aria-pressed', String(next));
    this.el.btnMobileSound.setAttribute('aria-pressed', String(next));
    this.el.soundIcon.textContent = icon;
    this.el.btnMobileSound.textContent = icon;
    this.el.soundLabel.textContent = next ? 'Sonido: Sí' : 'Sonido: No';
  }

  _startClockManually() {
    if (this.engine.status !== 'playing' || this.clock.config.mode === 'unlimited') return;
    this.gameStarted = true;
    this.clock.startTurn(this.engine.turn);
    this.clockPanel.setDrawerOpen(false);
    this.clockPanel.setLockState({ gameStarted: true, isPlaying: true });
    this._setMobileTab('board');
    this._showToast('Reloj iniciado para ' + (this.engine.turn === 'w' ? 'Blancas' : 'Negras'));
  }

  newGame() {
    this.engine.reset();
    this.viewPly = 0;
    this.selectedSquare = null;
    this.legalTargets = [];
    this.gameStarted = false;
    this.gameoverDismissed = false;

    this.boardView.hidePromotionModal();
    this.boardView.hideGameOverModal();
    this.clockPanel.setDrawerOpen(true);
    this.clockPanel.setLockState({ gameStarted: false, isPlaying: true });
    this.clockPanel.applyFromInputs(false);

    this._setMobileTab('board');
    this._renderAll();
    this._showToast('Nueva partida lista · Programa el reloj o mueve Blancas');
  }

  _isViewingLive() {
    return this.viewPly === this.engine.history.length;
  }

  _goToPly(ply) {
    this.viewPly = Math.max(0, Math.min(ply, this.engine.history.length));
    this.selectedSquare = null;
    this.legalTargets = [];
    this._renderBoardAndBars();
    this._renderNotation();
    this._renderReviewBanner();
  }

  _selectSquare(sq) {
    if (!sq) {
      this.selectedSquare = null;
      this.legalTargets = [];
    } else {
      this.selectedSquare = sq;
      this.legalTargets = this.engine.getLegalMovesFrom(sq.row, sq.col);
    }
    this._renderBoardOnly();
  }

  _attemptMove(from, to) {
    if (this.engine.isPromotionMove(from.row, from.col, to.row, to.col)) {
      this.boardView.openPromotionModal(from, to, this.engine.turn);
      return;
    }
    this._commitMove(from, to, null);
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
      this.clockPanel.setDrawerOpen(false);
      this.clock.switchTurn(movedColor, this.clock.running);
    } else if (this.engine.status === 'playing') {
      this.clock.switchTurn(movedColor, true);
    }

    this._playMoveSound(record);

    if (this.engine.status !== 'playing') {
      this._onGameEnded();
    } else {
      this._renderAll();
    }
  }

  _playMoveSound(record) {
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
    this._renderAll();

    if (!this.gameoverDismissed) {
      this._setMobileTab('board');
      const result = this.engine.getResultString();
      const score = result === '1/2-1/2' ? '½ - ½' : result.replace('-', ' - ');

      let title = 'Tablas';
      if (this.engine.status === 'checkmate') {
        title = `Jaque Mate · Ganan ${this.engine.winner === 'w' ? 'Blancas' : 'Negras'}`;
      } else if (this.engine.status === 'timeout') {
        title = `Tiempo agotado · Ganan ${this.engine.winner === 'w' ? 'Blancas' : 'Negras'}`;
      } else if (this.engine.status === 'resigned') {
        title = `Victoria por abandono · ${this.engine.winner === 'w' ? 'Blancas' : 'Negras'}`;
      }

      this.boardView.showGameOverModal({
        score,
        title,
        reason: this.engine.terminationReason,
      });
    }
  }

  /* ---------- Rendering Coordination ---------- */

  _renderAll() {
    this._renderStatus();
    this._renderBoardAndBars();
    this._renderNotation();
    this._renderFideAlerts();
    this._renderReviewBanner();
    this.clockPanel.setLockState({
      gameStarted: this.gameStarted,
      isPlaying: this.engine.status === 'playing',
    });
  }

  _renderStatus() {
    const isPlaying = this.engine.status === 'playing';
    const isCheck = isPlaying && this.engine.isInCheck(this.engine.turn);
    const turnLabel = this.engine.turn === 'w' ? 'Blancas' : 'Negras';

    const updatePill = (pillEl, textEl, compact) => {
      pillEl.classList.remove('is-check', 'is-over');
      const dot = pillEl.querySelector('.status-dot');
      dot.className = 'status-dot';

      if (!isPlaying) {
        pillEl.classList.add('is-over');
        dot.classList.add('dot-over');
        const res = this.engine.getResultString() === '1/2-1/2' ? '½-½' : this.engine.getResultString();
        textEl.textContent = compact ? `${res} · Fin` : `${res} · ${this.engine.terminationReason}`;
        return;
      }

      dot.classList.add(this.engine.turn === 'w' ? 'dot-white' : 'dot-black');
      if (isCheck) {
        pillEl.classList.add('is-check');
        textEl.textContent = compact ? `¡Jaque! ${turnLabel}` : `¡Jaque! · Turno: ${turnLabel}`;
      } else {
        textEl.textContent = compact ? turnLabel : `Turno: ${turnLabel}`;
      }
    };

    updatePill(this.el.statusPill, this.el.statusText, false);
    updatePill(this.el.mobileStatusPill, this.el.mobileStatusText, true);
  }

  _renderBoardOnly() {
    const snap = this.engine.getSnapshotAt(this.viewPly);
    const lastMove = this.viewPly > 0 ? this.engine.history[this.viewPly - 1] : null;
    const checkedKing = snap.inCheck ? this.engine.findKing(snap.turn, snap.board) : null;

    this.boardView.renderBoard({
      snapshot: snap,
      lastMove,
      isLive: this._isViewingLive(),
      isPlaying: this.engine.status === 'playing',
      selectedSquare: this.selectedSquare,
      legalTargets: this.legalTargets,
      checkedKing,
    });
  }

  _renderBoardAndBars() {
    this._renderBoardOnly();
    const snap = this.engine.getSnapshotAt(this.viewPly);
    this.boardView.renderPlayerBars({
      materialSummary: this.engine.getMaterialSummary(this.viewPly),
      activeTurn: snap.turn,
      isPlaying: this.engine.status === 'playing',
    });
  }

  _renderNotation() {
    this.notationPanel.renderScoresheet({
      history: this.engine.history,
      viewPly: this.viewPly,
      notationLang: this.notationLang,
      halfMoveClock: this.engine.halfMoveClock,
      isPlaying: this.engine.status === 'playing',
      hasDrawOffer: Boolean(this.engine.drawOfferBy),
    });
  }

  _renderFideAlerts() {
    this.notationPanel.renderFideAlerts({
      isPlaying: this.engine.status === 'playing',
      canClaimThreefold: this.engine.canClaimThreefold,
      canClaimFiftyMove: this.engine.canClaimFiftyMove,
      drawOfferBy: this.engine.drawOfferBy,
    });
  }

  _renderReviewBanner() {
    if (this._isViewingLive()) {
      this.boardView.renderReviewBanner(null);
      return;
    }
    if (this.viewPly === 0) {
      this.boardView.renderReviewBanner('Viendo posición inicial');
      return;
    }
    const m = this.engine.history[this.viewPly - 1];
    const san = this.notationLang === 'es' ? m.sanEs : m.sanIntl;
    const dots = m.color === 'w' ? '.' : '...';
    this.boardView.renderReviewBanner(`Revisando jugada ${m.moveNumber}${dots} ${san}`);
  }

  /* ---------- Export & Toast Helpers ---------- */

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
    a.href = url;
    a.download = `partida-fide-${new Date().toISOString().slice(0, 10)}.pgn`;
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
