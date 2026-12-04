/**
 * BoardView — Renders the 8x8 black-and-white chessboard, wooden SVG pieces,
 * top/bottom player bars, promotion & game-over modals, and pointer drag/click interaction
 * (including touch-friendly vertical offset so the finger never obscures the dragged piece).
 */

import { FILES, RANKS } from '../chess-engine.js';
import { getPieceSVG } from '../pieces-svg.js';

const PROMO_NAMES_ES = {
  q: 'Dama',
  r: 'Torre',
  b: 'Alfil',
  n: 'Caballo',
};

export class BoardView {
  constructor({ onSelectSquare, onAttemptMove, onPromotionChosen, onReturnLive, onInspectGameOver, onDownloadPGN, onNewGame }) {
    this.callbacks = {
      onSelectSquare,
      onAttemptMove,
      onPromotionChosen,
      onReturnLive,
      onInspectGameOver,
      onDownloadPGN,
      onNewGame,
    };

    this.flipped = false;
    this.dragState = null;
    this.pendingPromotion = null;
    this._currentBoardState = null;

    this.el = {
      board: document.getElementById('chessboard'),
      dragGhost: document.getElementById('drag-ghost'),

      // Player bars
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
    };

    this._bindEvents();
  }

  _bindEvents() {
    this.el.board.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onPointerUp(e));
    window.addEventListener('pointercancel', () => this._cancelDrag());

    this.el.btnReturnLive.addEventListener('click', () => this.callbacks.onReturnLive());
    this.el.btnGameoverInspect.addEventListener('click', () => {
      this.hideGameOverModal();
      this.callbacks.onInspectGameOver();
    });
    this.el.btnGameoverPgn.addEventListener('click', () => this.callbacks.onDownloadPGN());
    this.el.btnGameoverNew.addEventListener('click', () => this.callbacks.onNewGame());
  }

  setFlipped(flipped) {
    this.flipped = Boolean(flipped);
  }

  renderBoard({
    snapshot,
    lastMove,
    isLive,
    isPlaying,
    selectedSquare,
    legalTargets,
    checkedKing,
    localPlayerColor = null,
    canInteract = true,
  }) {
    this._currentBoardState = {
      snapshot,
      isLive,
      isPlaying,
      selectedSquare,
      legalTargets,
      localPlayerColor,
      canInteract,
    };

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
          selectedSquare &&
          selectedSquare.row === row &&
          selectedSquare.col === col
        ) {
          sqEl.classList.add('is-selected');
        }

        if (checkedKing && checkedKing.row === row && checkedKing.col === col) {
          sqEl.classList.add('is-check');
        }

        if (isLive && legalTargets.length > 0) {
          const legalMatch = legalTargets.find((m) => m.to.row === row && m.to.col === col);
          if (legalMatch) {
            sqEl.classList.add('is-legal-target');
            const marker = document.createElement('span');
            marker.className =
              legalMatch.captured || legalMatch.isEnPassant ? 'legal-capture-ring' : 'legal-dot';
            sqEl.appendChild(marker);
          }
        }

        const piece = snapshot.board[row][col];
        if (piece) {
          const isAllowedSide = !localPlayerColor || piece.color === localPlayerColor;
          if (isLive && isPlaying && canInteract && isAllowedSide && piece.color === snapshot.turn) {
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

  renderPlayerBars({ materialSummary, activeTurn, isPlaying, playerNames = null }) {
    const topColor = this.flipped ? 'w' : 'b';
    const bottomColor = this.flipped ? 'b' : 'w';

    const updateBar = (swatchEl, nameEl, badgeEl, capEl, advEl, barClockEl, color) => {
      swatchEl.className = `player-avatar ${color === 'w' ? 'avatar-light' : 'avatar-dark'}`;
      swatchEl.textContent = color === 'w' ? '♔' : '♚';
      const defaultName = color === 'w' ? 'Blancas' : 'Negras';
      nameEl.textContent = playerNames?.[color] || defaultName;
      badgeEl.hidden = !(isPlaying && activeTurn === color);

      barClockEl.classList.toggle('bar-clock-light', color === 'w');
      barClockEl.classList.toggle('bar-clock-dark', color === 'b');

      const capturedList = color === 'w' ? materialSummary.capturedByWhite : materialSummary.capturedByBlack;
      const capturedColor = color === 'w' ? 'b' : 'w';
      capEl.innerHTML = capturedList.map((type) => getPieceSVG(capturedColor, type)).join('');

      const adv = color === 'w' ? materialSummary.whiteAdvantage : materialSummary.blackAdvantage;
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

  renderReviewBanner(text) {
    if (!text) {
      this.el.reviewBanner.hidden = true;
      return;
    }
    this.el.reviewBannerText.textContent = text;
    this.el.reviewBanner.hidden = false;
  }

  openPromotionModal(from, to, color) {
    this.pendingPromotion = { from, to, color };
    this.el.promoChoices.innerHTML = '';

    for (const pieceType of ['q', 'r', 'b', 'n']) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'promo-btn';
      btn.innerHTML = `${getPieceSVG(color, pieceType)}<span>${PROMO_NAMES_ES[pieceType]}</span>`;
      btn.addEventListener('click', () => {
        const pending = this.pendingPromotion;
        this.hidePromotionModal();
        if (pending) {
          this.callbacks.onPromotionChosen(pending.from, pending.to, pieceType);
        }
      });
      this.el.promoChoices.appendChild(btn);
    }

    this.el.promoModal.hidden = false;
  }

  hidePromotionModal() {
    this.pendingPromotion = null;
    this.el.promoModal.hidden = true;
  }

  showGameOverModal({ score, title, reason }) {
    this.el.gameoverScore.textContent = score;
    this.el.gameoverTitle.textContent = title;
    this.el.gameoverReason.textContent = reason || '';
    this.el.gameoverModal.hidden = false;
  }

  hideGameOverModal() {
    this.el.gameoverModal.hidden = true;
  }

  /* ---------- Pointer Drag-and-Drop + Click-to-Move ---------- */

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

  _getSquareElement(row, col) {
    return this.el.board.querySelector(`.square[data-row="${row}"][data-col="${col}"]`);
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

  _onPointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.pendingPromotion || !this._currentBoardState) return;

    const { snapshot, isLive, isPlaying, selectedSquare, legalTargets, localPlayerColor, canInteract } =
      this._currentBoardState;
    if (!isLive) {
      this.callbacks.onReturnLive();
      return;
    }
    if (!isPlaying || !canInteract) return;
    if (localPlayerColor && snapshot.turn !== localPlayerColor) return;

    const sq = this._getSquareFromPoint(e.clientX, e.clientY);
    if (!sq) return;

    // Click directly on a legal target of already-selected piece
    if (selectedSquare) {
      const isLegal = legalTargets.some((m) => m.to.row === sq.row && m.to.col === sq.col);
      if (isLegal) {
        this.callbacks.onAttemptMove(selectedSquare, sq);
        return;
      }
    }

    const piece = snapshot.board[sq.row][sq.col];
    if (piece && piece.color === snapshot.turn) {
      const wasSelected =
        selectedSquare && selectedSquare.row === sq.row && selectedSquare.col === sq.col;

      this.callbacks.onSelectSquare(sq);

      this.dragState = {
        from: sq,
        piece,
        pointerType: e.pointerType,
        startX: e.clientX,
        startY: e.clientY,
        isDragging: false,
        wasSelected,
      };
    } else {
      this.callbacks.onSelectSquare(null);
    }
  }

  _onPointerMove(e) {
    if (!this.dragState) return;
    const dx = e.clientX - this.dragState.startX;
    const dy = e.clientY - this.dragState.startY;
    const threshold = this.dragState.pointerType === 'touch' ? 8 : 5;

    if (!this.dragState.isDragging && Math.hypot(dx, dy) > threshold) {
      this.dragState.isDragging = true;
      const sqSize = this.el.board.getBoundingClientRect().width / 8;
      this.el.dragGhost.style.width = `${Math.round(sqSize * 1.15)}px`;
      this.el.dragGhost.style.height = `${Math.round(sqSize * 1.15)}px`;
      this.el.dragGhost.innerHTML = getPieceSVG(this.dragState.piece.color, this.dragState.piece.type);
      this.el.dragGhost.hidden = false;

      const srcEl = this._getSquareElement(this.dragState.from.row, this.dragState.from.col);
      if (srcEl) srcEl.classList.add('is-dragging-source');
    }

    if (this.dragState.isDragging) {
      // Offset upward on touch so the user's thumb doesn't hide the piece
      const touchOffsetY = this.dragState.pointerType === 'touch' ? -34 : 0;
      this.el.dragGhost.style.left = `${e.clientX}px`;
      this.el.dragGhost.style.top = `${e.clientY + touchOffsetY}px`;

      const over = this._getSquareFromPoint(e.clientX, e.clientY);
      this._setDragHoverSquare(over);
    }
  }

  _onPointerUp(e) {
    if (!this.dragState) return;
    const ds = this.dragState;
    this._cleanupDragVisuals(ds.from);
    this.dragState = null;

    if (ds.isDragging) {
      const dropSq = this._getSquareFromPoint(e.clientX, e.clientY);
      const legalTargets = this._currentBoardState?.legalTargets || [];
      if (dropSq && (dropSq.row !== ds.from.row || dropSq.col !== ds.from.col)) {
        const isLegal = legalTargets.some((m) => m.to.row === dropSq.row && m.to.col === dropSq.col);
        if (isLegal) {
          this.callbacks.onAttemptMove(ds.from, dropSq);
          return;
        }
      }
      // Keep piece selected if dropped outside legal target
      this.callbacks.onSelectSquare(ds.from);
    } else if (ds.wasSelected) {
      this.callbacks.onSelectSquare(null);
    }
  }

  _cancelDrag() {
    if (!this.dragState) return;
    this._cleanupDragVisuals(this.dragState.from);
    this.dragState = null;
  }

  _cleanupDragVisuals(from) {
    this.el.dragGhost.hidden = true;
    this._setDragHoverSquare(null);
    const srcEl = this._getSquareElement(from.row, from.col);
    if (srcEl) srcEl.classList.remove('is-dragging-source');
  }
}
