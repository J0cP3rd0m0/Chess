/**
 * Main Application Orchestrator — Ajedrez FIDE Internacional
 * Coordinates the FIDE rules engine, digital chess clock, synthesized audio,
 * modular UI views (BoardView, ClockPanel, NotationPanel), responsive mobile tabs,
 * and P2P online play via shareable room links (?sala=CODE).
 */

import { ChessEngine } from './chess-engine.js?v=2.3';
import { injectPieceSVGDefs } from './pieces-svg.js?v=2.3';
import { ChessClock } from './clock.js?v=2.3';
import { ChessSound } from './sound.js?v=2.3';
import { BoardView } from './ui/board-view.js?v=2.3';
import { ClockPanel } from './ui/clock-panel.js?v=2.3';
import { NotationPanel } from './ui/notation-panel.js?v=2.3';
import { OnlineRoom, getRoomCodeFromURL } from './online-room.js?v=2.3';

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
    this.shareUrl = '';
    this.pgnSession = null; // { rawText, headers, games, gameIndex } when reviewing a loaded .pgn
    this._autoPlayTimer = null;

    injectPieceSVGDefs();
    this._cacheShellDOM();
    this._initModules();
    this._bindGlobalEvents();

    this.clockPanel.applyFromInputs(false);
    this._setMobileTab('board');
    this._renderAll();

    // Auto-join if opened from a shared friend link (?sala=CODE)
    const incomingRoom = getRoomCodeFromURL();
    if (incomingRoom) {
      this._joinOnlineRoom(incomingRoom);
    }
  }

  _cacheShellDOM() {
    this.el = {
      statusPill: document.getElementById('status-pill'),
      statusText: document.getElementById('status-text'),
      mobileStatusPill: document.getElementById('mobile-status-pill'),
      mobileStatusText: document.getElementById('mobile-status-text'),

      // Desktop left rail
      btnNewGame: document.getElementById('btn-new-game'),
      btnSharePlay: document.getElementById('btn-share-play'),
      btnImportPgnRail: document.getElementById('btn-import-pgn-rail'),
      btnFlip: document.getElementById('btn-flip'),
      btnNotationLang: document.getElementById('btn-notation-lang'),
      notationLangLabel: document.getElementById('notation-lang-label'),
      btnSound: document.getElementById('btn-sound'),
      soundIcon: document.getElementById('sound-icon'),
      soundLabel: document.getElementById('sound-label'),

      // Mobile header & bottom dock
      btnMobileShare: document.getElementById('btn-mobile-share'),
      btnMobileLang: document.getElementById('btn-mobile-lang'),
      btnMobileFlip: document.getElementById('btn-mobile-flip'),
      btnMobileSound: document.getElementById('btn-mobile-sound'),
      btnTabBoard: document.getElementById('btn-tab-board'),
      btnTabClock: document.getElementById('btn-tab-clock'),
      btnTabNotation: document.getElementById('btn-tab-notation'),
      btnMobileNew: document.getElementById('btn-mobile-new'),

      // Online Room Banner & Modal
      onlineBanner: document.getElementById('online-banner'),
      onlineBannerDot: document.getElementById('online-banner-dot'),
      onlineBannerText: document.getElementById('online-banner-text'),
      btnOnlineCopyQuick: document.getElementById('btn-online-copy-quick'),
      btnOnlineLeave: document.getElementById('btn-online-leave'),

      shareModal: document.getElementById('share-modal'),
      btnShareClose: document.getElementById('btn-share-close'),
      shareSetupView: document.getElementById('share-setup-view'),
      shareRoomView: document.getElementById('share-room-view'),
      shareColorSelect: document.getElementById('share-color-select'),
      btnCreateRoom: document.getElementById('btn-create-room'),
      shareLinkInput: document.getElementById('share-link-input'),
      btnCopyShareLink: document.getElementById('btn-copy-share-link'),
      btnNativeShare: document.getElementById('btn-native-share'),
      shareRoomStatus: document.getElementById('share-room-status'),
      shareJoinInput: document.getElementById('share-join-input'),
      btnJoinRoom: document.getElementById('btn-join-room'),
      btnGoBoardModal: document.getElementById('btn-go-board-modal'),
      btnLeaveRoomModal: document.getElementById('btn-leave-room-modal'),

      // Import PGN Modal
      pgnModal: document.getElementById('pgn-modal'),
      btnPgnClose: document.getElementById('btn-pgn-close'),
      pgnDropzone: document.getElementById('pgn-dropzone'),
      pgnFileInput: document.getElementById('pgn-file-input'),
      pgnFileLabel: document.getElementById('pgn-file-label'),
      pgnTextInput: document.getElementById('pgn-text-input'),
      pgnError: document.getElementById('pgn-error'),
      btnLoadPgnSubmit: document.getElementById('btn-load-pgn-submit'),

      toast: document.getElementById('toast'),
    };
  }

  _initModules() {
    this.clock = new ChessClock({
      onTick: (state) => this.clockPanel?.renderState(state),
      onFlagFall: (flaggedColor) => this._handleFlagFall(flaggedColor, true),
    });

    this.online = new OnlineRoom({
      onStatusChange: (info) => this._renderOnlineState(info),
      onPeerConnected: (info) => this._onPeerConnected(info),
      onPeerDisconnected: () => {
        this._showToast('Tu oponente se desconectó de la sala');
        this._renderAll();
      },
      onMessage: (payload) => this._handleOnlineMessage(payload),
      onError: (msg) => this._showToast(msg),
    });

    this.boardView = new BoardView({
      onSelectSquare: (sq) => this._selectSquare(sq),
      onAttemptMove: (from, to) => this._attemptMove(from, to),
      onPromotionChosen: (from, to, promo) => this._commitMove(from, to, promo, true),
      onReturnLive: () => this._goToPly(this.engine.history.length),
      onInspectGameOver: () => {
        this.gameoverDismissed = true;
      },
      onDownloadPGN: () => this._downloadPGN(),
      onNewGame: () => this.newGame(),
    });

    this.clockPanel = new ClockPanel({
      clock: this.clock,
      onManualStart: () => this._startClockManually(true),
      onTogglePause: () => this._toggleClockPause(true),
      onToast: (msg) => this._showToast(msg),
    });

    this.notationPanel = new NotationPanel({
      onNavigatePly: (ply) => {
        this._stopAutoPlay();
        this._goToPly(ply);
      },
      onToggleAutoPlay: () => this._toggleAutoPlay(),
      onOpenImportPGN: () => this._openPGNModal(),
      onSelectPGNGame: (idx) => this._switchPGNGame(idx),
      onClaimThreefold: () => this._claimThreefold(true),
      onClaimFifty: () => this._claimFifty(true),
      onOfferDraw: () => this._offerDraw(true),
      onAcceptDraw: () => this._acceptDraw(true),
      onDeclineDraw: () => this._declineDraw(true),
      onResign: () => this._resign(true),
      onCopyPGN: () => this._copyPGN(),
      onDownloadPGN: () => this._downloadPGN(),
      onCopyFEN: () => this._copyFEN(),
    });
  }

  _bindGlobalEvents() {
    this.el.btnNewGame.addEventListener('click', () => this.newGame());
    this.el.btnMobileNew.addEventListener('click', () => this.newGame());

    this.el.btnSharePlay.addEventListener('click', () => this._openShareModal());
    this.el.btnMobileShare.addEventListener('click', () => this._openShareModal());
    this.el.btnImportPgnRail.addEventListener('click', () => this._openPGNModal());

    // Import PGN modal controls
    this.el.btnPgnClose.addEventListener('click', () => this._closePGNModal());
    this.el.pgnModal.addEventListener('click', (e) => {
      if (e.target === this.el.pgnModal) this._closePGNModal();
    });
    this.el.pgnFileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) this._readPGNFile(file);
    });
    this.el.pgnDropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.el.pgnDropzone.classList.add('is-dragover');
    });
    this.el.pgnDropzone.addEventListener('dragleave', () => {
      this.el.pgnDropzone.classList.remove('is-dragover');
    });
    this.el.pgnDropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      this.el.pgnDropzone.classList.remove('is-dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) this._readPGNFile(file);
    });
    this.el.btnLoadPgnSubmit.addEventListener('click', () => {
      this._loadPGNFromText(this.el.pgnTextInput.value, 0);
    });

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

    // Online share modal controls
    this.el.btnShareClose.addEventListener('click', () => this._closeShareModal());
    this.el.shareModal.addEventListener('click', (e) => {
      if (e.target === this.el.shareModal) this._closeShareModal();
    });

    this.el.btnCreateRoom.addEventListener('click', () => this._createOnlineRoom());
    this.el.btnJoinRoom.addEventListener('click', () => {
      const raw = this.el.shareJoinInput.value.trim();
      if (!raw) return;
      const code = this._extractRoomCode(raw);
      if (!code) {
        this._showToast('Ingresa un enlace o código de sala válido');
        return;
      }
      this._joinOnlineRoom(code);
    });

    this.el.btnCopyShareLink.addEventListener('click', () => this._copyShareLink());
    this.el.btnOnlineCopyQuick.addEventListener('click', () => this._copyShareLink());

    if (typeof navigator !== 'undefined' && navigator.share) {
      this.el.btnNativeShare.hidden = false;
      this.el.btnNativeShare.addEventListener('click', () => this._nativeShareLink());
    } else {
      this.el.btnNativeShare.hidden = true;
    }

    this.el.btnGoBoardModal.addEventListener('click', () => {
      this._closeShareModal();
      this._setMobileTab('board');
    });

    const leaveOnline = () => {
      this.online.disconnect(true);
      this.shareUrl = '';
      this._closeShareModal();
      this._renderAll();
      this._showToast('Volviste al modo local (2 jugadores en este dispositivo)');
    };
    this.el.btnOnlineLeave.addEventListener('click', leaveOnline);
    this.el.btnLeaveRoomModal.addEventListener('click', leaveOnline);

    // Keyboard shortcuts for move history navigation & modal close
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!this.el.shareModal.hidden) {
          this._closeShareModal();
          return;
        }
        if (!this.el.pgnModal.hidden) {
          this._closePGNModal();
          return;
        }
      }
      if (e.target.matches('input, select, textarea')) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this._stopAutoPlay();
        this._goToPly(this.viewPly - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this._stopAutoPlay();
        this._goToPly(this.viewPly + 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        this._stopAutoPlay();
        this._goToPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        this._stopAutoPlay();
        this._goToPly(this.engine.history.length);
      } else if (e.key === ' ' && this.engine.history.length > 0) {
        e.preventDefault();
        this._toggleAutoPlay();
      }
    });
  }

  /* ---------- Online Multiplayer via Shared Link ---------- */

  _openShareModal() {
    this.el.shareModal.hidden = false;
    this._syncShareModalViews();
  }

  _closeShareModal() {
    this.el.shareModal.hidden = true;
  }

  _syncShareModalViews() {
    const active = this.online.isActive();
    this.el.shareSetupView.hidden = active;
    this.el.shareRoomView.hidden = !active;
    if (active && this.shareUrl) {
      this.el.shareLinkInput.value = this.shareUrl;
    }
  }

  _extractRoomCode(input) {
    try {
      const url = new URL(input);
      const param = url.searchParams.get('sala');
      if (param) return param.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    } catch {
      // Not a full URL; treat as direct room code
    }
    return input.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  }

  async _createOnlineRoom() {
    const colorChoice = this.el.shareColorSelect.value;
    this.el.btnCreateRoom.disabled = true;
    this.el.btnCreateRoom.textContent = 'Creando sala...';

    try {
      // Reset to a fresh match with currently programmed clock settings before hosting
      this._resetLocalGameState(false);

      const { shareUrl, localColor } = await this.online.createRoom(colorChoice, {
        ...this.clock.config,
      });
      this.shareUrl = shareUrl;
      this.el.shareLinkInput.value = shareUrl;
      this.el.shareLinkInput.scrollLeft = 0;

      // Orient board to host's chosen color
      this._setBoardFlip(localColor === 'b');
      this._syncShareModalViews();
      this._renderAll();
      this._showToast('Sala creada · Comparte el enlace con tu oponente');
    } catch (err) {
      this._showToast(err.message || 'No se pudo crear la sala online');
    } finally {
      this.el.btnCreateRoom.disabled = false;
      this.el.btnCreateRoom.textContent = 'Crear sala y generar enlace';
    }
  }

  async _joinOnlineRoom(roomCode) {
    this._openShareModal();
    this.el.btnJoinRoom.disabled = true;
    this.el.shareRoomStatus.textContent = `Conectando a la sala "${roomCode}"...`;

    try {
      await this.online.joinRoom(roomCode);
      this.shareUrl = window.location.href;
      this._syncShareModalViews();
      this._showToast('Conectado a la partida online');
    } catch (err) {
      this._showToast(err.message || 'No se pudo unir a la sala');
      this._syncShareModalViews();
    } finally {
      this.el.btnJoinRoom.disabled = false;
    }
  }

  _onPeerConnected({ role, firstJoin }) {
    if (role === 'host') {
      const hostColor = this.online.localColor || 'w';
      const guestColor = hostColor === 'w' ? 'b' : 'w';
      const historyMoves = this.engine.history.map((m) => ({
        ply: m.ply,
        from: m.from,
        to: m.to,
        promotion: m.promotion,
      }));

      // Send authoritative full state so Guest gets instant sync even for moves still flushing in cache
      this.online.send({
        type: 'sync_state',
        hostId: this.online.clientId,
        hostColor,
        guestColor,
        clockConfig: { ...this.clock.config },
        historyMoves,
        clockSnapshot: this.clock.getSnapshot(),
      });

      this._closeShareModal();
      this._setMobileTab('board');
      if (firstJoin) {
        const sideLabel = hostColor === 'w' ? 'Blancas' : 'Negras';
        this._showToast(`¡Oponente conectado! Juegas con ${sideLabel}`);
      }
      this._renderAll();
    }
  }

  _handleOnlineMessage(msg) {
    switch (msg.type) {
      case 'room_created':
      case 'sync_state': {
        const myColor = this.online.localColor || msg.guestColor;
        const incomingMoves = Array.isArray(msg.historyMoves) ? msg.historyMoves : [];

        // Only reset if we don't already have more moves locally (idempotent across room_created + sync_state)
        if (this.engine.history.length === 0 || incomingMoves.length > this.engine.history.length) {
          this._resetLocalGameState(false);
          if (msg.clockConfig) {
            this.clockPanel.applyConfig(msg.clockConfig, false);
          }
          for (const mv of incomingMoves) {
            this.engine.makeMove(mv.from, mv.to, mv.promotion || null);
          }
          if (incomingMoves.length > 0) {
            this.gameStarted = true;
            this.viewPly = this.engine.history.length;
          }
        }

        if (msg.clockSnapshot) {
          this.clock.syncRemaining({
            whiteMs: msg.clockSnapshot.whiteMs,
            blackMs: msg.clockSnapshot.blackMs,
          });
          if (msg.clockSnapshot.running && !msg.clockSnapshot.paused && msg.clockSnapshot.activeColor) {
            this.clock.startTurn(msg.clockSnapshot.activeColor);
          }
        }

        this.clockPanel.setDrawerOpen(false);
        this._setBoardFlip(myColor === 'b');
        this._closeShareModal();
        this._setMobileTab('board');
        this._renderAll();

        if (msg.type === 'room_created') {
          const sideLabel = myColor === 'w' ? 'Blancas' : 'Negras';
          this._showToast(`Conectado a la partida · Juegas con ${sideLabel}`);
        }
        break;
      }

      case 'move': {
        // Idempotent guard: skip if this ply was already applied via sync_state/replay
        if (typeof msg.ply === 'number' && msg.ply <= this.engine.history.length) {
          break;
        }
        this._commitMove(msg.from, msg.to, msg.promotion || null, false);
        if (typeof msg.whiteMs === 'number' && typeof msg.blackMs === 'number') {
          this.clock.syncRemaining({ whiteMs: msg.whiteMs, blackMs: msg.blackMs });
        }
        break;
      }

      case 'start_clock':
        this._startClockManually(false);
        break;

      case 'toggle_pause':
        this.clock.syncRemaining({ whiteMs: msg.whiteMs, blackMs: msg.blackMs });
        if (msg.paused) this.clock.pause();
        else this.clock.resume();
        break;

      case 'offer_draw':
        if (this.engine.status === 'playing') {
          this.engine.offerDraw(msg.color);
          this._renderFideAlerts();
          this._showToast('Tu oponente ofrece tablas (Art. 9.1 FIDE)');
        }
        break;

      case 'accept_draw':
        this._acceptDraw(false);
        break;

      case 'decline_draw':
        this._declineDraw(false);
        break;

      case 'claim_threefold':
        this._claimThreefold(false);
        break;

      case 'claim_fifty':
        this._claimFifty(false);
        break;

      case 'resign':
        if (this.engine.status === 'playing') {
          this.engine.resign(msg.color);
          this._onGameEnded();
        }
        break;

      case 'flag_fall':
        this._handleFlagFall(msg.color, false);
        break;

      case 'rematch_start': {
        const myColor = this.online.role === 'host' ? msg.hostColor : msg.guestColor;
        this.online.setLocalColor(myColor);
        this._resetLocalGameState(false);
        this.clockPanel.applyConfig(msg.clockConfig, false);
        this.clockPanel.setDrawerOpen(false);
        this._setBoardFlip(myColor === 'b');
        this._renderAll();
        const sideLabel = myColor === 'w' ? 'Blancas' : 'Negras';
        this._showToast(`Nueva partida online · Ahora juegas con ${sideLabel}`);
        break;
      }

      default:
        break;
    }
  }

  _renderOnlineState(info) {
    const active = info.state !== 'idle';
    this.el.onlineBanner.hidden = !active;
    this.el.btnOnlineCopyQuick.hidden = info.state !== 'waiting';

    this.el.onlineBannerDot.className = 'online-dot';
    if (info.state === 'connected') {
      this.el.onlineBannerDot.classList.add('is-online');
      const colorText = info.localColor === 'w' ? 'Blancas' : info.localColor === 'b' ? 'Negras' : '';
      this.el.onlineBannerText.textContent = colorText
        ? `Online · Juegas con ${colorText}`
        : 'Online · Conectado';
      this.el.shareRoomStatus.textContent = 'Conectado con tu oponente.';
    } else if (info.state === 'waiting') {
      this.el.onlineBannerDot.classList.add('is-waiting');
      this.el.onlineBannerText.textContent = `Sala ${info.roomCode} · Esperando oponente...`;
      this.el.shareRoomStatus.textContent = 'Esperando a que tu amigo abra el enlace...';
    } else if (info.state === 'joining' || info.state === 'creating') {
      this.el.onlineBannerDot.classList.add('is-waiting');
      this.el.onlineBannerText.textContent = info.detail || 'Conectando...';
      this.el.shareRoomStatus.textContent = info.detail || 'Conectando...';
    } else if (info.state === 'disconnected') {
      this.el.onlineBannerDot.classList.add('is-offline');
      this.el.onlineBannerText.textContent = 'Oponente desconectado';
      this.el.shareRoomStatus.textContent = 'El oponente se desconectó.';
    }

    this._syncShareModalViews();
  }

  async _copyShareLink() {
    const link = this.shareUrl || this.el.shareLinkInput.value;
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      this._showToast('Enlace de partida copiado · Envíalo a tu amigo');
    } catch {
      this.el.shareLinkInput.select();
      this._showToast('Selecciona y copia el enlace manualmente');
    }
  }

  async _nativeShareLink() {
    const link = this.shareUrl || this.el.shareLinkInput.value;
    if (!link || !navigator.share) return;
    try {
      await navigator.share({
        title: 'Partida de Ajedrez FIDE',
        text: 'Únete a mi partida de ajedrez FIDE en vivo:',
        url: link,
      });
    } catch {
      // User dismissed share sheet
    }
  }

  /* ---------- PGN Import & Auto-Replay Review ---------- */

  _openPGNModal() {
    this.el.pgnError.hidden = true;
    this.el.pgnError.textContent = '';
    this.el.pgnModal.hidden = false;
  }

  _closePGNModal() {
    this.el.pgnModal.hidden = true;
  }

  async _readPGNFile(file) {
    try {
      const text = await file.text();
      this.el.pgnFileLabel.textContent = `Archivo cargado: ${file.name}`;
      this.el.pgnTextInput.value = text;
      this._loadPGNFromText(text, 0);
    } catch {
      this._showPGNError('No se pudo leer el archivo seleccionado.');
    }
  }

  _showPGNError(msg) {
    this.el.pgnError.textContent = msg;
    this.el.pgnError.hidden = false;
  }

  _loadPGNFromText(rawText, gameIndex = 0) {
    this._stopAutoPlay();
    this.el.pgnError.hidden = true;

    const trimmed = (rawText || '').trim();
    if (!trimmed) {
      this._showPGNError('Selecciona un archivo .pgn o pega el texto de la partida.');
      return;
    }

    // Leave any active online room when entering PGN review
    if (this.online.isActive()) {
      this.online.disconnect(true);
      this.shareUrl = '';
    }

    try {
      const info = this.engine.loadPGN(trimmed, gameIndex);
      this.clock.stop();
      this.selectedSquare = null;
      this.legalTargets = [];
      this.gameStarted = true;
      this.gameoverDismissed = true;
      // Start review at ply 0 (initial position) so user can step forward or hit Play immediately
      this.viewPly = 0;

      this.pgnSession = {
        rawText: trimmed,
        headers: info.headers,
        games: info.games,
        gameIndex: info.gameIndex,
      };

      this.boardView.hidePromotionModal();
      this.boardView.hideGameOverModal();
      this.clockPanel.setDrawerOpen(false);
      this._closePGNModal();
      this._setMobileTab('board');
      this._renderAll();

      const extra = info.totalGames > 1 ? ` (${info.totalGames} partidas en el archivo)` : '';
      this._showToast(`PGN cargado: ${info.movesCount} jugadas${extra} · Usa ▶ o ← → para revisar`);
    } catch (err) {
      this._showPGNError(err.message || 'El formato del PGN no es válido.');
    }
  }

  _switchPGNGame(gameIndex) {
    if (!this.pgnSession) return;
    this._loadPGNFromText(this.pgnSession.rawText, gameIndex);
  }

  _toggleAutoPlay() {
    if (this._autoPlayTimer) {
      this._stopAutoPlay();
      return;
    }
    if (this.engine.history.length === 0) return;

    // If already at the final move, restart auto-replay from the beginning
    if (this.viewPly >= this.engine.history.length) {
      this._goToPly(0);
    }

    this._autoPlayTimer = setInterval(() => {
      if (this.viewPly >= this.engine.history.length) {
        this._stopAutoPlay();
        return;
      }
      this._goToPly(this.viewPly + 1);
      const rec = this.engine.history[this.viewPly - 1];
      if (rec) {
        if (rec.isCheckmate) this.sound.playGameEnd();
        else if (rec.isCheck) this.sound.playCheck();
        else if (rec.isCastle) this.sound.playCastle();
        else if (rec.captured) this.sound.playCapture();
        else this.sound.playMove();
      }
      if (this.viewPly >= this.engine.history.length) {
        this._stopAutoPlay();
      }
    }, 900);

    this.notationPanel.renderAutoPlayState(true, this.engine.history.length);
  }

  _stopAutoPlay() {
    if (this._autoPlayTimer) {
      clearInterval(this._autoPlayTimer);
      this._autoPlayTimer = null;
    }
    this.notationPanel?.renderAutoPlayState(false, this.engine.history.length);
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

  _setBoardFlip(flipped) {
    this.flipped = Boolean(flipped);
    this.boardView.setFlipped(this.flipped);
    this.clockPanel.setFlipped(this.flipped);
  }

  _toggleFlip() {
    this._setBoardFlip(!this.flipped);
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

  _startClockManually(broadcast = true) {
    if (this.engine.status !== 'playing' || this.clock.config.mode === 'unlimited') return;
    if (this.online.isActive() && !this.online.isConnected()) {
      this._showToast('Espera a que se conecte tu oponente para iniciar el reloj');
      return;
    }

    this.gameStarted = true;
    this.clock.startTurn(this.engine.turn);
    this.clockPanel.setDrawerOpen(false);
    this.clockPanel.setLockState({ gameStarted: true, isPlaying: true });
    this._setMobileTab('board');

    if (broadcast && this.online.isConnected()) {
      this.online.send({ type: 'start_clock' });
    }
    this._showToast('Reloj iniciado para ' + (this.engine.turn === 'w' ? 'Blancas' : 'Negras'));
  }

  _toggleClockPause(broadcast = true) {
    if (this.engine.status !== 'playing') return;
    this.clock.togglePause();
    if (broadcast && this.online.isConnected()) {
      this.online.send({
        type: 'toggle_pause',
        paused: this.clock.paused,
        whiteMs: this.clock.remaining.w,
        blackMs: this.clock.remaining.b,
      });
    }
  }

  _resetLocalGameState(openClockDrawer = true) {
    this._stopAutoPlay();
    this.pgnSession = null;
    this.engine.reset();
    this.viewPly = 0;
    this.selectedSquare = null;
    this.legalTargets = [];
    this.gameStarted = false;
    this.gameoverDismissed = false;

    this.boardView.hidePromotionModal();
    this.boardView.hideGameOverModal();
    this.clockPanel.setDrawerOpen(openClockDrawer);
    this.clockPanel.setLockState({ gameStarted: false, isPlaying: true });
    this.clockPanel.applyFromInputs(false);
  }

  newGame() {
    // If playing online and connected, start an online rematch swapping colors!
    if (this.online.isConnected()) {
      const nextHostColor =
        this.online.role === 'host'
          ? this.online.localColor === 'w'
            ? 'b'
            : 'w'
          : this.online.localColor;
      const nextGuestColor = nextHostColor === 'w' ? 'b' : 'w';
      const myNewColor = this.online.role === 'host' ? nextHostColor : nextGuestColor;

      this.online.setLocalColor(myNewColor);
      this._resetLocalGameState(false);
      this._setBoardFlip(myNewColor === 'b');
      this.online.send({
        type: 'rematch_start',
        hostColor: nextHostColor,
        guestColor: nextGuestColor,
        clockConfig: { ...this.clock.config },
      });
      this._setMobileTab('board');
      this._renderAll();
      this._showToast(
        `Revancha online · Ahora juegas con ${myNewColor === 'w' ? 'Blancas' : 'Negras'}`
      );
      return;
    }

    // If waiting in an unjoined online room, disconnect cleanly back to local
    if (this.online.isActive()) {
      this.online.disconnect(true);
      this.shareUrl = '';
    }

    this._resetLocalGameState(true);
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
    this._commitMove(from, to, null, true);
  }

  _commitMove(from, to, promotion, isLocalAction = true) {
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

    if (isLocalAction && this.online.isActive()) {
      this.online.send({
        type: 'move',
        ply: this.engine.history.length,
        from,
        to,
        promotion,
        whiteMs: this.clock.remaining.w,
        blackMs: this.clock.remaining.b,
      });
    }

    this._playMoveSound(record);

    if (this.engine.status !== 'playing') {
      this._onGameEnded();
    } else {
      this._renderAll();
    }
  }

  _claimThreefold(broadcast = true) {
    if (this.engine.claimThreefoldDraw()) {
      if (broadcast && this.online.isConnected()) {
        this.online.send({ type: 'claim_threefold' });
      }
      this._onGameEnded();
    }
  }

  _claimFifty(broadcast = true) {
    if (this.engine.claimFiftyMoveDraw()) {
      if (broadcast && this.online.isConnected()) {
        this.online.send({ type: 'claim_fifty' });
      }
      this._onGameEnded();
    }
  }

  _offerDraw(broadcast = true) {
    if (this.engine.status !== 'playing') return;
    const offerColor = this.online.isConnected() ? this.online.localColor : this.engine.turn;
    this.engine.offerDraw(offerColor);
    if (broadcast && this.online.isConnected()) {
      this.online.send({ type: 'offer_draw', color: offerColor });
      this._showToast('Oferta de tablas enviada a tu oponente');
    }
    this._renderFideAlerts();
  }

  _acceptDraw(broadcast = true) {
    if (this.engine.acceptDraw()) {
      if (broadcast && this.online.isConnected()) {
        this.online.send({ type: 'accept_draw' });
      }
      this._onGameEnded();
    }
  }

  _declineDraw(broadcast = true) {
    this.engine.declineDraw();
    if (broadcast && this.online.isConnected()) {
      this.online.send({ type: 'decline_draw' });
    }
    this._renderFideAlerts();
    this._showToast('Oferta de tablas rechazada');
  }

  _resign(broadcast = true) {
    if (this.engine.status !== 'playing') return;
    const resignColor = this.online.isConnected() ? this.online.localColor : this.engine.turn;
    const sideLabel = resignColor === 'w' ? 'Blancas' : 'Negras';
    if (window.confirm(`¿Confirmas que ${sideLabel} abandonan la partida?`)) {
      this.engine.resign(resignColor);
      if (broadcast && this.online.isConnected()) {
        this.online.send({ type: 'resign', color: resignColor });
      }
      this._onGameEnded();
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

  _handleFlagFall(flaggedColor, broadcast = true) {
    if (this.engine.status !== 'playing') return;
    this.engine.flagFall(flaggedColor);
    if (broadcast && this.online.isConnected()) {
      this.online.send({ type: 'flag_fall', color: flaggedColor });
    }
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
      gameStarted: this.gameStarted || this.online.role === 'guest',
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

    const localPlayerColor = this.online.isActive() ? this.online.localColor : null;
    const canInteract =
      !this.online.isActive() ||
      this.online.isConnected() ||
      (this.online.state === 'waiting' && this.online.localColor === 'w');

    this.boardView.renderBoard({
      snapshot: snap,
      lastMove,
      isLive: this._isViewingLive(),
      isPlaying: this.engine.status === 'playing',
      selectedSquare: this.selectedSquare,
      legalTargets: this.legalTargets,
      checkedKing,
      localPlayerColor,
      canInteract,
    });
  }

  _renderBoardAndBars() {
    this._renderBoardOnly();
    const snap = this.engine.getSnapshotAt(this.viewPly);
    const headers = this.pgnSession?.headers || null;
    const playerNames = headers
      ? {
          w: headers.White && headers.White !== '?' ? headers.White : 'Blancas',
          b: headers.Black && headers.Black !== '?' ? headers.Black : 'Negras',
        }
      : null;

    this.boardView.renderPlayerBars({
      materialSummary: this.engine.getMaterialSummary(this.viewPly),
      activeTurn: snap.turn,
      isPlaying: this.engine.status === 'playing',
      playerNames,
    });
  }

  _renderNotation() {
    this.notationPanel.renderPGNInfo(this.pgnSession);
    this.notationPanel.renderScoresheet({
      history: this.engine.history,
      viewPly: this.viewPly,
      notationLang: this.notationLang,
      halfMoveClock: this.engine.halfMoveClock,
      isPlaying: this.engine.status === 'playing',
      hasDrawOffer: Boolean(this.engine.drawOfferBy),
    });
    this.notationPanel.renderAutoPlayState(Boolean(this._autoPlayTimer), this.engine.history.length);
  }

  _renderFideAlerts() {
    // In online mode, only show Accept/Decline banner to the opponent who received the offer
    const hideOwnOffer =
      this.online.isConnected() &&
      this.engine.drawOfferBy &&
      this.engine.drawOfferBy === this.online.localColor;

    this.notationPanel.renderFideAlerts({
      isPlaying: this.engine.status === 'playing',
      canClaimThreefold: this.engine.canClaimThreefold,
      canClaimFiftyMove: this.engine.canClaimFiftyMove,
      drawOfferBy: hideOwnOffer ? null : this.engine.drawOfferBy,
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
    }, 2800);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__chessApp = new ChessApp();
});
