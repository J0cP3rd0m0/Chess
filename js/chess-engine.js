/**
 * FIDE-Compliant International Chess Rules Engine
 * Implements the full FIDE Laws of Chess:
 * - All standard piece moves, absolute pins, checks, double checks
 * - Castling (O-O, O-O-O) with all FIDE conditions
 * - En passant capture (including horizontal pin validation)
 * - Pawn promotion (Queen, Rook, Bishop, Knight)
 * - Checkmate & Stalemate
 * - Dead Position / Insufficient Material (FIDE Art. 5.2.2)
 * - Threefold Repetition (claimable, Art. 9.2) & Fivefold Repetition (automatic, Art. 9.6.1)
 * - 50-Move Rule (claimable, Art. 9.3) & 75-Move Rule (automatic, Art. 9.6.2)
 * - Flag fall / Timeout with insufficient mating material check (FIDE Art. 6.9)
 * - Standard Algebraic Notation (International FIDE & Spanish notation)
 * - FEN & PGN generation
 */

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export const PIECE_VALUES = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const SAN_LETTERS_INTL = { k: 'K', q: 'Q', r: 'R', b: 'B', n: 'N', p: '' };
const SAN_LETTERS_ES = { k: 'R', q: 'D', r: 'T', b: 'A', n: 'C', p: '' };

const KNIGHT_OFFSETS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];

const KING_OFFSETS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];

export function coordsToSquare(row, col) {
  return FILES[col] + RANKS[row];
}

export function squareToCoords(square) {
  if (!square || square.length !== 2) return null;
  const col = FILES.indexOf(square[0]);
  const row = RANKS.indexOf(square[1]);
  if (col === -1 || row === -1) return null;
  return { row, col };
}

export function inBounds(row, col) {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

export function oppositeColor(color) {
  return color === 'w' ? 'b' : 'w';
}

export function cloneBoard(board) {
  return board.map((row) => row.map((cell) => (cell ? { color: cell.color, type: cell.type } : null)));
}

export class ChessEngine {
  constructor(fen = INITIAL_FEN) {
    this.loadFEN(fen);
  }

  reset() {
    this.loadFEN(INITIAL_FEN);
  }

  loadFEN(fen) {
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) {
      throw new Error(`Invalid FEN: ${fen}`);
    }

    const [placement, activeColor, castlingStr, epStr, halfMoveStr = '0', fullMoveStr = '1'] = parts;
    const ranks = placement.split('/');
    if (ranks.length !== 8) {
      throw new Error(`Invalid FEN board placement: ${placement}`);
    }

    const board = Array.from({ length: 8 }, () => Array(8).fill(null));
    for (let r = 0; r < 8; r++) {
      let c = 0;
      for (const ch of ranks[r]) {
        if (ch >= '1' && ch <= '8') {
          c += Number(ch);
        } else {
          const isWhite = ch === ch.toUpperCase();
          const type = ch.toLowerCase();
          if (!['k', 'q', 'r', 'b', 'n', 'p'].includes(type)) {
            throw new Error(`Invalid piece in FEN: ${ch}`);
          }
          board[r][c] = { color: isWhite ? 'w' : 'b', type };
          c++;
        }
      }
      if (c !== 8) {
        throw new Error(`Invalid FEN rank length at rank ${8 - r}`);
      }
    }

    this.board = board;
    this.turn = activeColor === 'b' ? 'b' : 'w';
    this.castling = {
      wK: castlingStr.includes('K'),
      wQ: castlingStr.includes('Q'),
      bK: castlingStr.includes('k'),
      bQ: castlingStr.includes('q'),
    };
    this.enPassant = epStr !== '-' ? squareToCoords(epStr) : null;
    this.halfMoveClock = parseInt(halfMoveStr, 10) || 0;
    this.fullMoveNumber = parseInt(fullMoveStr, 10) || 1;

    this.initialFEN = fen;
    this.history = [];
    this.snapshots = [];
    this.positionCounts = new Map();

    this.status = 'playing';
    this.winner = null;
    this.terminationReason = null;
    this.canClaimThreefold = false;
    this.canClaimFiftyMove = false;
    this.drawOfferBy = null;

    const initialKey = this._computeRepetitionKey();
    this.positionCounts.set(initialKey, 1);
    this.snapshots.push(this._createSnapshot());

    this._evaluateStatusAfterPosition();
  }

  getFEN() {
    const rows = [];
    for (let r = 0; r < 8; r++) {
      let rowStr = '';
      let empty = 0;
      for (let c = 0; c < 8; c++) {
        const piece = this.board[r][c];
        if (!piece) {
          empty++;
        } else {
          if (empty > 0) {
            rowStr += empty;
            empty = 0;
          }
          rowStr += piece.color === 'w' ? piece.type.toUpperCase() : piece.type;
        }
      }
      if (empty > 0) rowStr += empty;
      rows.push(rowStr);
    }

    let castle = '';
    if (this.castling.wK) castle += 'K';
    if (this.castling.wQ) castle += 'Q';
    if (this.castling.bK) castle += 'k';
    if (this.castling.bQ) castle += 'q';
    if (!castle) castle = '-';

    const ep = this.enPassant ? coordsToSquare(this.enPassant.row, this.enPassant.col) : '-';
    return `${rows.join('/')} ${this.turn} ${castle} ${ep} ${this.halfMoveClock} ${this.fullMoveNumber}`;
  }

  _createSnapshot() {
    return {
      board: cloneBoard(this.board),
      turn: this.turn,
      castling: { ...this.castling },
      enPassant: this.enPassant ? { ...this.enPassant } : null,
      halfMoveClock: this.halfMoveClock,
      fullMoveNumber: this.fullMoveNumber,
      fen: this.getFEN(),
      inCheck: this.isInCheck(this.turn),
    };
  }

  getSnapshotAt(plyIndex) {
    // plyIndex 0 = initial position, plyIndex = history.length = current position
    const clamped = Math.max(0, Math.min(plyIndex, this.snapshots.length - 1));
    return this.snapshots[clamped];
  }

  findKing(color, board = this.board) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.color === color && p.type === 'k') {
          return { row: r, col: c };
        }
      }
    }
    return null;
  }

  /**
   * Returns true if square (row, col) is attacked by any piece of attackerColor.
   */
  isSquareAttacked(row, col, attackerColor, board = this.board) {
    // 1. Pawn attacks
    const pawnSourceRow = attackerColor === 'w' ? row + 1 : row - 1;
    if (inBounds(pawnSourceRow, col - 1)) {
      const p = board[pawnSourceRow][col - 1];
      if (p && p.color === attackerColor && p.type === 'p') return true;
    }
    if (inBounds(pawnSourceRow, col + 1)) {
      const p = board[pawnSourceRow][col + 1];
      if (p && p.color === attackerColor && p.type === 'p') return true;
    }

    // 2. Knight attacks
    for (const [dr, dc] of KNIGHT_OFFSETS) {
      const nr = row + dr;
      const nc = col + dc;
      if (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p && p.color === attackerColor && p.type === 'n') return true;
      }
    }

    // 3. King attacks
    for (const [dr, dc] of KING_OFFSETS) {
      const nr = row + dr;
      const nc = col + dc;
      if (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p && p.color === attackerColor && p.type === 'k') return true;
      }
    }

    // 4. Diagonal sliders (Bishop / Queen)
    for (const [dr, dc] of BISHOP_DIRS) {
      let nr = row + dr;
      let nc = col + dc;
      while (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p) {
          if (p.color === attackerColor && (p.type === 'b' || p.type === 'q')) return true;
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    // 5. Orthogonal sliders (Rook / Queen)
    for (const [dr, dc] of ROOK_DIRS) {
      let nr = row + dr;
      let nc = col + dc;
      while (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p) {
          if (p.color === attackerColor && (p.type === 'r' || p.type === 'q')) return true;
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    return false;
  }

  isInCheck(color = this.turn, board = this.board) {
    const king = this.findKing(color, board);
    if (!king) return false;
    return this.isSquareAttacked(king.row, king.col, oppositeColor(color), board);
  }

  /**
   * Generates all pseudo-legal moves for the piece at (row, col).
   */
  _generatePseudoMovesForSquare(row, col) {
    const piece = this.board[row][col];
    if (!piece) return [];

    const moves = [];
    const { color, type } = piece;
    const enemy = oppositeColor(color);

    if (type === 'p') {
      const dir = color === 'w' ? -1 : 1;
      const startRow = color === 'w' ? 6 : 1;
      const promoRow = color === 'w' ? 0 : 7;

      const oneStepRow = row + dir;
      if (inBounds(oneStepRow, col) && !this.board[oneStepRow][col]) {
        if (oneStepRow === promoRow) {
          for (const promo of ['q', 'r', 'b', 'n']) {
            moves.push({
              from: { row, col },
              to: { row: oneStepRow, col },
              piece,
              captured: null,
              promotion: promo,
              isEnPassant: false,
              isCastle: null,
            });
          }
        } else {
          moves.push({
            from: { row, col },
            to: { row: oneStepRow, col },
            piece,
            captured: null,
            promotion: null,
            isEnPassant: false,
            isCastle: null,
          });

          // Double pawn push from initial rank
          const twoStepRow = row + dir * 2;
          if (row === startRow && !this.board[twoStepRow][col]) {
            moves.push({
              from: { row, col },
              to: { row: twoStepRow, col },
              piece,
              captured: null,
              promotion: null,
              isEnPassant: false,
              isCastle: null,
              isDoublePawnPush: true,
            });
          }
        }
      }

      // Captures (normal and en passant)
      for (const dc of [-1, 1]) {
        const nc = col + dc;
        const nr = row + dir;
        if (!inBounds(nr, nc)) continue;

        const target = this.board[nr][nc];
        if (target && target.color === enemy) {
          if (nr === promoRow) {
            for (const promo of ['q', 'r', 'b', 'n']) {
              moves.push({
                from: { row, col },
                to: { row: nr, col: nc },
                piece,
                captured: target,
                promotion: promo,
                isEnPassant: false,
                isCastle: null,
              });
            }
          } else {
            moves.push({
              from: { row, col },
              to: { row: nr, col: nc },
              piece,
              captured: target,
              promotion: null,
              isEnPassant: false,
              isCastle: null,
            });
          }
        } else if (
          this.enPassant &&
          this.enPassant.row === nr &&
          this.enPassant.col === nc
        ) {
          const epCaptured = this.board[row][nc];
          if (epCaptured && epCaptured.color === enemy && epCaptured.type === 'p') {
            moves.push({
              from: { row, col },
              to: { row: nr, col: nc },
              piece,
              captured: epCaptured,
              promotion: null,
              isEnPassant: true,
              isCastle: null,
              capturedSquare: { row, col: nc },
            });
          }
        }
      }
    } else if (type === 'n') {
      for (const [dr, dc] of KNIGHT_OFFSETS) {
        const nr = row + dr;
        const nc = col + dc;
        if (!inBounds(nr, nc)) continue;
        const target = this.board[nr][nc];
        if (!target || target.color === enemy) {
          moves.push({
            from: { row, col },
            to: { row: nr, col: nc },
            piece,
            captured: target || null,
            promotion: null,
            isEnPassant: false,
            isCastle: null,
          });
        }
      }
    } else if (type === 'b' || type === 'r' || type === 'q') {
      const dirs = type === 'b' ? BISHOP_DIRS : type === 'r' ? ROOK_DIRS : QUEEN_DIRS;
      for (const [dr, dc] of dirs) {
        let nr = row + dr;
        let nc = col + dc;
        while (inBounds(nr, nc)) {
          const target = this.board[nr][nc];
          if (!target) {
            moves.push({
              from: { row, col },
              to: { row: nr, col: nc },
              piece,
              captured: null,
              promotion: null,
              isEnPassant: false,
              isCastle: null,
            });
          } else {
            if (target.color === enemy) {
              moves.push({
                from: { row, col },
                to: { row: nr, col: nc },
                piece,
                captured: target,
                promotion: null,
                isEnPassant: false,
                isCastle: null,
              });
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
    } else if (type === 'k') {
      for (const [dr, dc] of KING_OFFSETS) {
        const nr = row + dr;
        const nc = col + dc;
        if (!inBounds(nr, nc)) continue;
        const target = this.board[nr][nc];
        if (!target || target.color === enemy) {
          moves.push({
            from: { row, col },
            to: { row: nr, col: nc },
            piece,
            captured: target || null,
            promotion: null,
            isEnPassant: false,
            isCastle: null,
          });
        }
      }

      // FIDE Castling rules (Art. 3.8.2):
      // 1. Neither King nor involved Rook has previously moved
      // 2. All squares between King and Rook are vacant
      // 3. King is not currently in check
      // 4. King does not pass through or land on a square attacked by enemy pieces
      const homeRow = color === 'w' ? 7 : 0;
      if (row === homeRow && col === 4 && !this.isSquareAttacked(homeRow, 4, enemy)) {
        const canK = color === 'w' ? this.castling.wK : this.castling.bK;
        const canQ = color === 'w' ? this.castling.wQ : this.castling.bQ;

        // Kingside (O-O)
        const ksRook = this.board[homeRow][7];
        if (
          canK &&
          ksRook &&
          ksRook.color === color &&
          ksRook.type === 'r' &&
          !this.board[homeRow][5] &&
          !this.board[homeRow][6] &&
          !this.isSquareAttacked(homeRow, 5, enemy) &&
          !this.isSquareAttacked(homeRow, 6, enemy)
        ) {
          moves.push({
            from: { row: homeRow, col: 4 },
            to: { row: homeRow, col: 6 },
            piece,
            captured: null,
            promotion: null,
            isEnPassant: false,
            isCastle: 'K',
          });
        }

        // Queenside (O-O-O) — Note: b1/b8 only needs to be empty, NOT unattacked per FIDE rules!
        const qsRook = this.board[homeRow][0];
        if (
          canQ &&
          qsRook &&
          qsRook.color === color &&
          qsRook.type === 'r' &&
          !this.board[homeRow][1] &&
          !this.board[homeRow][2] &&
          !this.board[homeRow][3] &&
          !this.isSquareAttacked(homeRow, 3, enemy) &&
          !this.isSquareAttacked(homeRow, 2, enemy)
        ) {
          moves.push({
            from: { row: homeRow, col: 4 },
            to: { row: homeRow, col: 2 },
            piece,
            captured: null,
            promotion: null,
            isEnPassant: false,
            isCastle: 'Q',
          });
        }
      }
    }

    return moves;
  }

  _applyMoveToBoard(board, move) {
    const next = cloneBoard(board);
    const movingPiece = { color: move.piece.color, type: move.promotion || move.piece.type };

    next[move.from.row][move.from.col] = null;
    if (move.isEnPassant) {
      next[move.from.row][move.to.col] = null;
    }
    next[move.to.row][move.to.col] = movingPiece;

    if (move.isCastle === 'K') {
      const r = move.from.row;
      next[r][5] = next[r][7];
      next[r][7] = null;
    } else if (move.isCastle === 'Q') {
      const r = move.from.row;
      next[r][3] = next[r][0];
      next[r][0] = null;
    }

    return next;
  }

  /**
   * Returns all strictly legal moves for a given color (defaults to side to move).
   */
  getLegalMoves(color = this.turn) {
    const legal = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (!p || p.color !== color) continue;
        const pseudo = this._generatePseudoMovesForSquare(r, c);
        for (const m of pseudo) {
          const nextBoard = this._applyMoveToBoard(this.board, m);
          if (!this.isInCheck(color, nextBoard)) {
            legal.push(m);
          }
        }
      }
    }
    return legal;
  }

  getLegalMovesFrom(row, col) {
    if (this.status !== 'playing') return [];
    const p = this.board[row]?.[col];
    if (!p || p.color !== this.turn) return [];
    const pseudo = this._generatePseudoMovesForSquare(row, col);
    return pseudo.filter((m) => {
      const nextBoard = this._applyMoveToBoard(this.board, m);
      return !this.isInCheck(this.turn, nextBoard);
    });
  }

  /**
   * Checks whether moving from -> to requires a pawn promotion choice.
   */
  isPromotionMove(fromRow, fromCol, toRow, toCol) {
    const moves = this.getLegalMovesFrom(fromRow, fromCol);
    return moves.some((m) => m.to.row === toRow && m.to.col === toCol && m.promotion !== null);
  }

  /**
   * Computes exact FIDE repetition key:
   * Piece placement + side to move + castling rights + legal en passant target (only if a legal EP capture exists).
   */
  _computeRepetitionKey() {
    const rows = [];
    for (let r = 0; r < 8; r++) {
      let str = '';
      let empty = 0;
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (!p) {
          empty++;
        } else {
          if (empty > 0) {
            str += empty;
            empty = 0;
          }
          str += p.color === 'w' ? p.type.toUpperCase() : p.type;
        }
      }
      if (empty > 0) str += empty;
      rows.push(str);
    }

    let castle = '';
    if (this.castling.wK) castle += 'K';
    if (this.castling.wQ) castle += 'Q';
    if (this.castling.bK) castle += 'k';
    if (this.castling.bQ) castle += 'q';
    if (!castle) castle = '-';

    // FIDE Art. 9.2.2: En passant only distinguishes a position if an en passant capture is legally possible.
    let ep = '-';
    if (this.enPassant) {
      const legalMoves = this.getLegalMoves(this.turn);
      const hasLegalEP = legalMoves.some((m) => m.isEnPassant);
      if (hasLegalEP) {
        ep = coordsToSquare(this.enPassant.row, this.enPassant.col);
      }
    }

    return `${rows.join('/')} ${this.turn} ${castle} ${ep}`;
  }

  /**
   * Formats a move in Standard Algebraic Notation (International and Spanish).
   */
  _formatSAN(move, allLegalMoves, isCheck, isCheckmate, lang = 'intl') {
    const letters = lang === 'es' ? SAN_LETTERS_ES : SAN_LETTERS_INTL;
    let san = '';

    if (move.isCastle === 'K') {
      san = 'O-O';
    } else if (move.isCastle === 'Q') {
      san = 'O-O-O';
    } else {
      const { piece, from, to, captured, promotion } = move;
      if (piece.type === 'p') {
        if (captured) {
          san += FILES[from.col] + 'x';
        }
        san += coordsToSquare(to.row, to.col);
        if (promotion) {
          san += '=' + letters[promotion];
        }
      } else {
        san += letters[piece.type];

        // Disambiguation: check other legal moves of same piece type to same destination
        const ambiguous = allLegalMoves.filter(
          (m) =>
            m !== move &&
            m.piece.type === piece.type &&
            m.to.row === to.row &&
            m.to.col === to.col &&
            (m.from.row !== from.row || m.from.col !== from.col)
        );

        if (ambiguous.length > 0) {
          const sameFile = ambiguous.some((m) => m.from.col === from.col);
          const sameRank = ambiguous.some((m) => m.from.row === from.row);
          if (!sameFile) {
            san += FILES[from.col];
          } else if (!sameRank) {
            san += RANKS[from.row];
          } else {
            san += FILES[from.col] + RANKS[from.row];
          }
        }

        if (captured) {
          san += 'x';
        }
        san += coordsToSquare(to.row, to.col);
      }
    }

    if (isCheckmate) {
      san += '#';
    } else if (isCheck) {
      san += '+';
    }

    return san;
  }

  /**
   * Executes a move specified by coordinates (or square strings).
   * Returns the rich move record if legal, or null if illegal.
   */
  makeMove(from, to, promotion = null) {
    if (this.status !== 'playing') return null;

    const fromCoords = typeof from === 'string' ? squareToCoords(from) : from;
    const toCoords = typeof to === 'string' ? squareToCoords(to) : to;
    if (!fromCoords || !toCoords) return null;

    const allLegalMoves = this.getLegalMoves(this.turn);
    const matching = allLegalMoves.filter(
      (m) =>
        m.from.row === fromCoords.row &&
        m.from.col === fromCoords.col &&
        m.to.row === toCoords.row &&
        m.to.col === toCoords.col
    );

    if (matching.length === 0) return null;

    let chosenMove;
    if (matching.some((m) => m.promotion !== null)) {
      const promoType = (promotion || 'q').toLowerCase();
      chosenMove = matching.find((m) => m.promotion === promoType);
      if (!chosenMove) return null;
    } else {
      chosenMove = matching[0];
    }

    const fenBefore = this.getFEN();
    const movingColor = this.turn;
    const moveNumber = this.fullMoveNumber;

    // Apply move to board
    this.board = this._applyMoveToBoard(this.board, chosenMove);

    // Update castling rights
    if (chosenMove.piece.type === 'k') {
      if (movingColor === 'w') {
        this.castling.wK = false;
        this.castling.wQ = false;
      } else {
        this.castling.bK = false;
        this.castling.bQ = false;
      }
    }
    // If a rook moves from or is captured on a corner square, revoke that castling right
    const revokeCornerRook = (r, c) => {
      if (r === 7 && c === 7) this.castling.wK = false;
      if (r === 7 && c === 0) this.castling.wQ = false;
      if (r === 0 && c === 7) this.castling.bK = false;
      if (r === 0 && c === 0) this.castling.bQ = false;
    };
    revokeCornerRook(chosenMove.from.row, chosenMove.from.col);
    revokeCornerRook(chosenMove.to.row, chosenMove.to.col);

    // Update en passant target square
    if (chosenMove.isDoublePawnPush) {
      this.enPassant = {
        row: (chosenMove.from.row + chosenMove.to.row) / 2,
        col: chosenMove.from.col,
      };
    } else {
      this.enPassant = null;
    }

    // Update halfmove clock (50/75-move rule)
    if (chosenMove.piece.type === 'p' || chosenMove.captured) {
      this.halfMoveClock = 0;
    } else {
      this.halfMoveClock++;
    }

    // Update turn & fullmove number
    if (movingColor === 'b') {
      this.fullMoveNumber++;
    }
    this.turn = oppositeColor(movingColor);

    // Clear pending draw offer when a move is played
    this.drawOfferBy = null;

    // Track repetition count
    const repKey = this._computeRepetitionKey();
    const newCount = (this.positionCounts.get(repKey) || 0) + 1;
    this.positionCounts.set(repKey, newCount);

    // Evaluate game end conditions & check/checkmate flags
    const opponentInCheck = this.isInCheck(this.turn);
    const opponentMoves = this.getLegalMoves(this.turn);
    const isCheckmate = opponentInCheck && opponentMoves.length === 0;

    const sanIntl = this._formatSAN(chosenMove, allLegalMoves, opponentInCheck, isCheckmate, 'intl');
    const sanEs = this._formatSAN(chosenMove, allLegalMoves, opponentInCheck, isCheckmate, 'es');

    this._evaluateStatusAfterPosition(opponentInCheck, opponentMoves, newCount);

    const record = {
      ply: this.history.length + 1,
      moveNumber,
      color: movingColor,
      from: { ...chosenMove.from },
      to: { ...chosenMove.to },
      fromSq: coordsToSquare(chosenMove.from.row, chosenMove.from.col),
      toSq: coordsToSquare(chosenMove.to.row, chosenMove.to.col),
      piece: { ...chosenMove.piece },
      captured: chosenMove.captured ? { ...chosenMove.captured } : null,
      promotion: chosenMove.promotion,
      isEnPassant: chosenMove.isEnPassant,
      isCastle: chosenMove.isCastle,
      isCheck: opponentInCheck,
      isCheckmate,
      sanIntl,
      sanEs,
      fenBefore,
      fenAfter: this.getFEN(),
    };

    this.history.push(record);
    this.snapshots.push(this._createSnapshot());

    return record;
  }

  /**
   * Evaluates FIDE automatic game-ending conditions and claimable draw flags.
   * Per FIDE Laws of Chess, checkmate always takes precedence over 75-move or 5-fold rules.
   */
  _evaluateStatusAfterPosition(inCheck = null, legalMoves = null, repCount = null) {
    const sideInCheck = inCheck !== null ? inCheck : this.isInCheck(this.turn);
    const moves = legalMoves !== null ? legalMoves : this.getLegalMoves(this.turn);
    const currentRepCount =
      repCount !== null ? repCount : this.positionCounts.get(this._computeRepetitionKey()) || 1;

    this.canClaimThreefold = false;
    this.canClaimFiftyMove = false;

    if (moves.length === 0) {
      if (sideInCheck) {
        this.status = 'checkmate';
        this.winner = oppositeColor(this.turn);
        this.terminationReason = 'Jaque mate (Art. 5.1.1 FIDE)';
      } else {
        this.status = 'stalemate';
        this.winner = null;
        this.terminationReason = 'Tablas por rey ahogado (Art. 5.2.1 FIDE)';
      }
      return;
    }

    if (this.isInsufficientMaterial()) {
      this.status = 'draw_insufficient';
      this.winner = null;
      this.terminationReason = 'Tablas por posición muerta / material insuficiente (Art. 5.2.2 FIDE)';
      return;
    }

    if (currentRepCount >= 5) {
      this.status = 'draw_fivefold';
      this.winner = null;
      this.terminationReason = 'Tablas automáticas por quíntuple repetición (Art. 9.6.1 FIDE)';
      return;
    }

    if (this.halfMoveClock >= 150) {
      this.status = 'draw_seventyfive';
      this.winner = null;
      this.terminationReason = 'Tablas automáticas por regla de los 75 movimientos (Art. 9.6.2 FIDE)';
      return;
    }

    // Claimable draws (FIDE Art. 9.2 and Art. 9.3)
    this.canClaimThreefold = currentRepCount >= 3;
    this.canClaimFiftyMove = this.halfMoveClock >= 100;
  }

  /**
   * FIDE Art. 5.2.2 Dead Position (Insufficient Material):
   * - K vs K
   * - K+B vs K
   * - K+N vs K
   * - K+B(s) vs K+B(s) where ALL bishops on the board stand on the exact same square color.
   */
  isInsufficientMaterial() {
    const pieces = { w: [], b: [] };
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (!p || p.type === 'k') continue;
        // Any pawn, rook, or queen means checkmate is theoretically possible
        if (p.type === 'p' || p.type === 'r' || p.type === 'q') return false;
        pieces[p.color].push({ type: p.type, squareColor: (r + c) % 2 });
      }
    }

    const totalMinor = pieces.w.length + pieces.b.length;
    // K vs K, K+B vs K, K+N vs K
    if (totalMinor <= 1) return true;

    // Only bishops left and ALL bishops on the board are on the same color squares
    const allPieces = [...pieces.w, ...pieces.b];
    if (allPieces.every((p) => p.type === 'b')) {
      const firstColor = allPieces[0].squareColor;
      if (allPieces.every((p) => p.squareColor === firstColor)) {
        return true;
      }
    }

    return false;
  }

  /**
   * FIDE Art. 6.9: Determines if `matingColor` has sufficient material to deliver checkmate
   * by ANY legal sequence of moves against `flaggedColor` (for timeout evaluation).
   */
  canCheckmateByAnyLegalSequence(matingColor) {
    const oppColor = oppositeColor(matingColor);
    const mine = [];
    const theirs = [];

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (!p || p.type === 'k') continue;
        const entry = { type: p.type, squareColor: (r + c) % 2 };
        if (p.color === matingColor) mine.push(entry);
        else theirs.push(entry);
      }
    }

    // Lone king can NEVER deliver checkmate
    if (mine.length === 0) return false;

    // Pawn, Rook, or Queen can always theoretically checkmate
    if (mine.some((p) => p.type === 'p' || p.type === 'r' || p.type === 'q')) return true;

    // Two or more knights, bishop+knight, or opposite-color bishops can checkmate even vs lone King
    const myBishops = mine.filter((p) => p.type === 'b');
    const myKnights = mine.filter((p) => p.type === 'n');

    if (myKnights.length >= 2) return true;
    if (myKnights.length >= 1 && myBishops.length >= 1) return true;
    if (myBishops.length >= 2) {
      const colors = new Set(myBishops.map((b) => b.squareColor));
      if (colors.size >= 2) return true;
    }

    // Single Knight vs ...
    if (myKnights.length === 1 && myBishops.length === 0) {
      // K+N vs lone K cannot mate; against any piece (P, N, B, R, Q), corner helpmate exists!
      return theirs.length > 0;
    }

    // Only same-color bishop(s) vs ...
    if (myBishops.length >= 1 && myKnights.length === 0) {
      if (theirs.length === 0) return false; // K+B(same color) vs lone K cannot mate
      const myBishopColor = myBishops[0].squareColor;
      // If opponent has anything other than same-color bishops (e.g., pawn, knight, rook, queen, or opposite-color bishop),
      // opponent can self-block in a corner and be mated!
      const oppHasNonSameColorBishop = theirs.some(
        (p) => p.type !== 'b' || p.squareColor !== myBishopColor
      );
      return oppHasNonSameColorBishop;
    }

    return true;
  }

  /**
   * Claim threefold repetition draw (FIDE Art. 9.2).
   */
  claimThreefoldDraw() {
    if (this.status !== 'playing' || !this.canClaimThreefold) return false;
    this.status = 'draw_threefold';
    this.winner = null;
    this.terminationReason = 'Tablas reclamadas por triple repetición (Art. 9.2 FIDE)';
    return true;
  }

  /**
   * Claim 50-move rule draw (FIDE Art. 9.3).
   */
  claimFiftyMoveDraw() {
    if (this.status !== 'playing' || !this.canClaimFiftyMove) return false;
    this.status = 'draw_fifty';
    this.winner = null;
    this.terminationReason = 'Tablas reclamadas por regla de los 50 movimientos (Art. 9.3 FIDE)';
    return true;
  }

  offerDraw(color) {
    if (this.status !== 'playing') return false;
    this.drawOfferBy = color;
    return true;
  }

  acceptDraw() {
    if (this.status !== 'playing' || !this.drawOfferBy) return false;
    this.status = 'draw_agreement';
    this.winner = null;
    this.drawOfferBy = null;
    this.terminationReason = 'Tablas por mutuo acuerdo (Art. 9.1 FIDE)';
    return true;
  }

  declineDraw() {
    this.drawOfferBy = null;
  }

  resign(color) {
    if (this.status !== 'playing') return false;
    this.status = 'resigned';
    this.winner = oppositeColor(color);
    const label = color === 'w' ? 'Blancas' : 'Negras';
    this.terminationReason = `${label} abandonan (Art. 5.1.2 FIDE)`;
    return true;
  }

  /**
   * Handles clock flag fall per FIDE Art. 6.9.
   */
  flagFall(flaggedColor) {
    if (this.status !== 'playing') return false;
    const opp = oppositeColor(flaggedColor);
    if (this.canCheckmateByAnyLegalSequence(opp)) {
      this.status = 'timeout';
      this.winner = opp;
      const loserLabel = flaggedColor === 'w' ? 'Blancas' : 'Negras';
      this.terminationReason = `Tiempo agotado para ${loserLabel} (Art. 6.9 FIDE)`;
    } else {
      this.status = 'draw_timeout_insufficient';
      this.winner = null;
      this.terminationReason =
        'Tablas por caída de bandera sin material de mate del rival (Art. 6.9 FIDE)';
    }
    return true;
  }

  getResultString() {
    if (this.status === 'playing') return '*';
    if (this.winner === 'w') return '1-0';
    if (this.winner === 'b') return '0-1';
    return '1/2-1/2';
  }

  /**
   * Computes captured pieces and material advantage at a given ply (defaults to latest).
   */
  getMaterialSummary(plyIndex = this.history.length) {
    const startCounts = { p: 8, n: 2, b: 2, r: 2, q: 1 };
    const snap = this.getSnapshotAt(plyIndex);
    const current = {
      w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
      b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    };

    let wPoints = 0;
    let bPoints = 0;

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = snap.board[r][c];
        if (!p || p.type === 'k') continue;
        current[p.color][p.type]++;
        if (p.color === 'w') wPoints += PIECE_VALUES[p.type];
        else bPoints += PIECE_VALUES[p.type];
      }
    }

    // Captured pieces calculated directly from history up to plyIndex (accurate even with promotions!)
    const capturedByWhite = [];
    const capturedByBlack = [];
    for (let i = 0; i < Math.min(plyIndex, this.history.length); i++) {
      const m = this.history[i];
      if (m.captured) {
        if (m.color === 'w') capturedByWhite.push(m.captured.type);
        else capturedByBlack.push(m.captured.type);
      }
    }

    const order = { q: 1, r: 2, b: 3, n: 4, p: 5 };
    capturedByWhite.sort((a, b) => order[a] - order[b]);
    capturedByBlack.sort((a, b) => order[a] - order[b]);

    return {
      capturedByWhite,
      capturedByBlack,
      whiteAdvantage: Math.max(0, wPoints - bPoints),
      blackAdvantage: Math.max(0, bPoints - wPoints),
      startCounts,
      current,
    };
  }

  /**
   * Generates a FIDE-compliant PGN string.
   */
  exportPGN({
    event = 'Partida Reglamentaria FIDE',
    site = 'Web Chess Board',
    white = 'Blancas',
    black = 'Negras',
    timeControl = '-',
    lang = 'intl',
  } = {}) {
    const now = new Date();
    const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
    const result = this.getResultString();

    const headers = [
      `[Event "${event}"]`,
      `[Site "${site}"]`,
      `[Date "${dateStr}"]`,
      `[Round "-"]`,
      `[White "${white}"]`,
      `[Black "${black}"]`,
      `[Result "${result}"]`,
      `[TimeControl "${timeControl}"]`,
    ];

    if (this.initialFEN !== INITIAL_FEN) {
      headers.push(`[SetUp "1"]`);
      headers.push(`[FEN "${this.initialFEN}"]`);
    }
    if (this.terminationReason) {
      headers.push(`[Termination "${this.terminationReason}"]`);
    }

    const tokens = [];
    for (let i = 0; i < this.history.length; i++) {
      const m = this.history[i];
      const san = lang === 'es' ? m.sanEs : m.sanIntl;
      if (m.color === 'w') {
        tokens.push(`${m.moveNumber}. ${san}`);
      } else {
        if (i === 0) {
          tokens.push(`${m.moveNumber}... ${san}`);
        } else {
          tokens.push(san);
        }
      }
    }
    tokens.push(result);

    return `${headers.join('\n')}\n\n${tokens.join(' ')}\n`;
  }
}
