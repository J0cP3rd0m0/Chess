/**
 * NotationPanel — Manages the two-column algebraic scoresheet, mobile horizontal move ribbon,
 * replay navigation, FIDE draw claim alerts, match actions, and PGN/FEN export.
 */

export class NotationPanel {
  constructor({
    onNavigatePly,
    onClaimThreefold,
    onClaimFifty,
    onOfferDraw,
    onAcceptDraw,
    onDeclineDraw,
    onResign,
    onCopyPGN,
    onDownloadPGN,
    onCopyFEN,
  }) {
    this.callbacks = {
      onNavigatePly,
      onClaimThreefold,
      onClaimFifty,
      onOfferDraw,
      onAcceptDraw,
      onDeclineDraw,
      onResign,
      onCopyPGN,
      onDownloadPGN,
      onCopyFEN,
    };

    this.el = {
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

      // Mobile live horizontal move ribbon
      mobileMoveStrip: document.getElementById('mobile-move-strip'),
      btnMobilePrev: document.getElementById('btn-mobile-prev'),
      btnMobileNext: document.getElementById('btn-mobile-next'),
      mobileAlertDot: document.getElementById('mobile-alert-dot'),

      // Replay navigation
      btnNavStart: document.getElementById('btn-nav-start'),
      btnNavPrev: document.getElementById('btn-nav-prev'),
      btnNavNext: document.getElementById('btn-nav-next'),
      btnNavEnd: document.getElementById('btn-nav-end'),

      // Match & export controls
      btnOfferDraw: document.getElementById('btn-offer-draw'),
      btnResign: document.getElementById('btn-resign'),
      btnCopyPgn: document.getElementById('btn-copy-pgn'),
      btnDownloadPgn: document.getElementById('btn-download-pgn'),
      btnCopyFen: document.getElementById('btn-copy-fen'),
    };

    this._lastViewPly = 0;
    this._lastTotalMoves = 0;
    this._bindEvents();
  }

  _bindEvents() {
    this.el.btnClaimThreefold.addEventListener('click', () => this.callbacks.onClaimThreefold());
    this.el.btnClaimFifty.addEventListener('click', () => this.callbacks.onClaimFifty());
    this.el.btnOfferDraw.addEventListener('click', () => this.callbacks.onOfferDraw());
    this.el.btnAcceptDraw.addEventListener('click', () => this.callbacks.onAcceptDraw());
    this.el.btnDeclineDraw.addEventListener('click', () => this.callbacks.onDeclineDraw());
    this.el.btnResign.addEventListener('click', () => this.callbacks.onResign());

    this.el.btnNavStart.addEventListener('click', () => this.callbacks.onNavigatePly(0));
    this.el.btnNavPrev.addEventListener('click', () => this.callbacks.onNavigatePly(this._lastViewPly - 1));
    this.el.btnNavNext.addEventListener('click', () => this.callbacks.onNavigatePly(this._lastViewPly + 1));
    this.el.btnNavEnd.addEventListener('click', () => this.callbacks.onNavigatePly(this._lastTotalMoves));

    this.el.btnMobilePrev.addEventListener('click', () => this.callbacks.onNavigatePly(this._lastViewPly - 1));
    this.el.btnMobileNext.addEventListener('click', () => this.callbacks.onNavigatePly(this._lastViewPly + 1));

    this.el.btnCopyPgn.addEventListener('click', () => this.callbacks.onCopyPGN());
    this.el.btnDownloadPgn.addEventListener('click', () => this.callbacks.onDownloadPGN());
    this.el.btnCopyFen.addEventListener('click', () => this.callbacks.onCopyFEN());
  }

  renderScoresheet({ history, viewPly, notationLang, halfMoveClock, isPlaying, hasDrawOffer }) {
    const totalMoves = history.length;
    this._lastViewPly = viewPly;
    this._lastTotalMoves = totalMoves;

    this.el.moveCountBadge.textContent = `${totalMoves} ${totalMoves === 1 ? 'jugada' : 'jugadas'}`;

    const fullHalfMoves = Math.floor(halfMoveClock / 2);
    this.el.fiftyMoveCounter.textContent = `50 mov: ${fullHalfMoves}/50`;
    this.el.fiftyMoveCounter.classList.toggle('warn', halfMoveClock >= 80);

    // 1. Desktop / Drawer Two-Column Scoresheet
    if (totalMoves === 0) {
      this.el.movesTbody.innerHTML =
        '<tr class="empty-row"><td colspan="3">Mueve una pieza blanca para comenzar la partida y registrar la planilla.</td></tr>';
    } else {
      const rows = [];
      for (let i = 0; i < totalMoves; i += 2) {
        const wMove = history[i];
        const bMove = history[i + 1] || null;
        const wSan = notationLang === 'es' ? wMove.sanEs : wMove.sanIntl;
        const bSan = bMove ? (notationLang === 'es' ? bMove.sanEs : bMove.sanIntl) : '';

        const wActive = viewPly === wMove.ply ? ' active-ply' : '';
        const bActive = bMove && viewPly === bMove.ply ? ' active-ply' : '';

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
        btn.addEventListener('click', () => this.callbacks.onNavigatePly(Number(btn.dataset.ply)));
      }

      const activeBtn = this.el.movesTbody.querySelector('.move-cell-btn.active-ply');
      if (activeBtn) {
        activeBtn.scrollIntoView({ block: 'nearest' });
      } else {
        this.el.scoresheetWrap.scrollTop = this.el.scoresheetWrap.scrollHeight;
      }
    }

    // 2. Mobile Horizontal Scrollable Move Ribbon (Chess.com mobile signature)
    this._renderMobileStrip(history, viewPly, notationLang);

    // 3. Navigation & Match Action States
    const atStart = viewPly === 0;
    const atEnd = viewPly >= totalMoves;
    this.el.btnNavStart.disabled = atStart;
    this.el.btnNavPrev.disabled = atStart;
    this.el.btnNavNext.disabled = atEnd;
    this.el.btnNavEnd.disabled = atEnd;
    this.el.btnMobilePrev.disabled = atStart;
    this.el.btnMobileNext.disabled = atEnd;

    this.el.btnOfferDraw.disabled = !isPlaying || Boolean(hasDrawOffer);
    this.el.btnResign.disabled = !isPlaying;
  }

  _renderMobileStrip(history, viewPly, notationLang) {
    if (history.length === 0) {
      this.el.mobileMoveStrip.innerHTML = '<span class="mobile-strip-placeholder">Planilla lista · Mueve Blancas</span>';
      return;
    }

    const chips = [];
    for (const m of history) {
      const san = notationLang === 'es' ? m.sanEs : m.sanIntl;
      const prefix = m.color === 'w' ? `<span class="chip-num">${m.moveNumber}.</span>` : '';
      const active = viewPly === m.ply ? ' active-ply' : '';
      chips.push(`${prefix}<button type="button" class="move-chip${active}" data-ply="${m.ply}">${san}</button>`);
    }

    this.el.mobileMoveStrip.innerHTML = chips.join('');
    for (const btn of this.el.mobileMoveStrip.querySelectorAll('.move-chip')) {
      btn.addEventListener('click', () => this.callbacks.onNavigatePly(Number(btn.dataset.ply)));
    }

    const activeChip = this.el.mobileMoveStrip.querySelector('.move-chip.active-ply');
    if (activeChip) {
      activeChip.scrollIntoView({ inline: 'end', block: 'nearest' });
    } else {
      this.el.mobileMoveStrip.scrollLeft = this.el.mobileMoveStrip.scrollWidth;
    }
  }

  renderFideAlerts({ isPlaying, canClaimThreefold, canClaimFiftyMove, drawOfferBy }) {
    const showThreefold = isPlaying && canClaimThreefold;
    const showFifty = isPlaying && canClaimFiftyMove;
    const showOffer = isPlaying && Boolean(drawOfferBy);
    const hasAny = showThreefold || showFifty || showOffer;

    this.el.btnClaimThreefold.hidden = !showThreefold;
    this.el.btnClaimFifty.hidden = !showFifty;
    this.el.drawOfferBanner.hidden = !showOffer;

    if (showOffer) {
      const offerer = drawOfferBy === 'w' ? 'Blancas' : 'Negras';
      this.el.drawOfferText.textContent = `${offerer} ofrecen tablas (Art. 9.1)`;
    }

    this.el.fideAlerts.hidden = !hasAny;
    this.el.mobileAlertDot.hidden = !hasAny;
  }
}
