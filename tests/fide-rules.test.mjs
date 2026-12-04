import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ChessEngine, INITIAL_FEN, parsePGNGames } from '../js/chess-engine.js';
import { getPieceSVG } from '../js/pieces-svg.js';
import { ChessClock, formatClockTime, CLOCK_PRESETS } from '../js/clock.js';

/**
 * Recursive Perft helper to verify 100% move-generation accuracy against known chess benchmarks.
 */
function perft(engine, depth) {
  if (depth === 0) return 1;
  const moves = engine.getLegalMoves(engine.turn);
  if (depth === 1) return moves.length;

  let nodes = 0;
  const savedFEN = engine.getFEN();
  for (const m of moves) {
    const clone = new ChessEngine(savedFEN);
    clone.makeMove(m.from, m.to, m.promotion);
    nodes += perft(clone, depth - 1);
  }
  return nodes;
}

test('Perft initial position (depth 1, 2, 3) matches exact FIDE move counts', () => {
  const e = new ChessEngine(INITIAL_FEN);
  assert.equal(perft(e, 1), 20);
  assert.equal(perft(e, 2), 400);
  assert.equal(perft(e, 3), 8902);
});

test('Perft Kiwipete position (depth 1, 2) covering castling, promotions, en passant, pins', () => {
  const kiwipete = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
  const e = new ChessEngine(kiwipete);
  assert.equal(perft(e, 1), 48);
  assert.equal(perft(e, 2), 2039);
});

test('FIDE Castling: allows O-O-O even when b1 is attacked, blocks when king passes through check or is in check', () => {
  // Black rook on b8 attacks b1 (white queenside rook passes through b1, king does NOT) -> O-O-O MUST be legal!
  const e1 = new ChessEngine('1r2k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  const moves1 = e1.getLegalMovesFrom(7, 4);
  assert.ok(moves1.some((m) => m.isCastle === 'Q'), 'O-O-O should be allowed when only b1 is attacked');
  assert.ok(moves1.some((m) => m.isCastle === 'K'), 'O-O should be allowed');

  // Black rook on d8 attacks d1 (king passes through d1) -> O-O-O MUST be illegal!
  const e2 = new ChessEngine('3rk3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  const moves2 = e2.getLegalMovesFrom(7, 4);
  assert.ok(!moves2.some((m) => m.isCastle === 'Q'), 'O-O-O must be blocked when d1 is attacked');
  assert.ok(moves2.some((m) => m.isCastle === 'K'), 'O-O should still be allowed');

  // King in check -> neither castling allowed
  const e3 = new ChessEngine('4r2k/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  const moves3 = e3.getLegalMovesFrom(7, 4);
  assert.ok(!moves3.some((m) => m.isCastle), 'Castling must be illegal while in check');
});

test('FIDE En Passant: legal capture and horizontal pin exclusion', () => {
  // Normal en passant
  const e1 = new ChessEngine('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
  const rec = e1.makeMove('e5', 'd6');
  assert.ok(rec, 'En passant capture e5xd6 must be legal');
  assert.equal(rec.isEnPassant, true);
  assert.equal(rec.sanIntl, 'exd6');
  assert.equal(e1.board[3][3], null, 'Captured black pawn on d5 must be removed');

  // Horizontal pin edge case: White King a5, White Pawn d5, Black Pawn e5, Black Rook h5
  // Capturing dxe6 en passant would remove BOTH pawns and expose King on a5 to Rook on h5 -> ILLEGAL!
  const e2 = new ChessEngine('4k3/8/8/K2Pp2r/8/8/8/8 w - e6 0 1');
  const epAttempt = e2.makeMove('d5', 'e6');
  assert.equal(epAttempt, null, 'En passant exposing own king horizontally must be illegal');
});

test('FIDE Pawn Promotion: Queen, Rook, Bishop, Knight and SAN formatting', () => {
  const e = new ChessEngine('3k4/5P2/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(e.isPromotionMove(1, 5, 0, 5), true);
  const rec = e.makeMove('f7', 'f8', 'n');
  assert.ok(rec);
  assert.equal(rec.promotion, 'n');
  assert.equal(rec.sanIntl, 'f8=N');
  assert.equal(rec.sanEs, 'f8=C');
  assert.equal(e.board[0][5].type, 'n');
});

test('FIDE Checkmate (Fool\'s Mate) and SAN # notation', () => {
  const e = new ChessEngine();
  e.makeMove('f2', 'f3');
  e.makeMove('e7', 'e5');
  e.makeMove('g2', 'g4');
  const mate = e.makeMove('d8', 'h4');
  assert.ok(mate);
  assert.equal(mate.sanIntl, 'Qh4#');
  assert.equal(mate.sanEs, 'Dh4#');
  assert.equal(e.status, 'checkmate');
  assert.equal(e.winner, 'b');
  assert.equal(e.getResultString(), '0-1');
});

test('FIDE Stalemate (Art. 5.2.1)', () => {
  const e = new ChessEngine('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1');
  // Move Qg6? No, Qg7 is mate; move Kf6 -> actually start directly with Qf7-g7? Let's do standard stalemate: Qb6 with Black King on a8, White King on c6 -> stalemate!
  const e2 = new ChessEngine('k7/8/2K5/8/1Q6/8/8/8 w - - 0 1');
  e2.makeMove('b4', 'b6');
  assert.equal(e2.status, 'stalemate');
  assert.equal(e2.winner, null);
  assert.equal(e2.getResultString(), '1/2-1/2');
});

test('FIDE Dead Position / Insufficient Material (Art. 5.2.2)', () => {
  // K vs K
  const e1 = new ChessEngine('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(e1.status, 'draw_insufficient');

  // K+B vs K+B on SAME color squares -> Dead position
  const e2 = new ChessEngine('4k3/8/8/2b5/8/8/5B2/4K3 w - - 0 1'); // c5 (row 3, col 2 => 5 odd), f2 (row 6, col 5 => 11 odd) -> both dark squares!
  assert.equal(e2.status, 'draw_insufficient');

  // K+B vs K+B on OPPOSITE color squares -> NOT dead position (helpmate possible!)
  const e3 = new ChessEngine('4k3/8/8/3b4/8/8/5B2/4K3 w - - 0 1'); // d5 (3+3=6 even light), f2 (6+5=11 odd dark)
  assert.equal(e3.status, 'playing');
});

test('FIDE Threefold Repetition (claimable Art. 9.2) & Fivefold Repetition (automatic Art. 9.6.1)', () => {
  const e = new ChessEngine();
  // Cycle 1 -> 2nd occurrence
  e.makeMove('g1', 'f3'); e.makeMove('g8', 'f6');
  e.makeMove('f3', 'g1'); e.makeMove('f6', 'g8');
  assert.equal(e.canClaimThreefold, false);

  // Cycle 2 -> 3rd occurrence: claimable, NOT automatic
  e.makeMove('g1', 'f3'); e.makeMove('g8', 'f6');
  e.makeMove('f3', 'g1'); e.makeMove('f6', 'g8');
  assert.equal(e.canClaimThreefold, true);
  assert.equal(e.status, 'playing');

  // Cycle 3 -> 4th occurrence
  e.makeMove('g1', 'f3'); e.makeMove('g8', 'f6');
  e.makeMove('f3', 'g1'); e.makeMove('f6', 'g8');
  assert.equal(e.status, 'playing');

  // Cycle 4 -> 5th occurrence: AUTOMATIC draw per FIDE Art. 9.6.1!
  e.makeMove('g1', 'f3'); e.makeMove('g8', 'f6');
  e.makeMove('f3', 'g1'); e.makeMove('f6', 'g8');
  assert.equal(e.status, 'draw_fivefold');
  assert.equal(e.getResultString(), '1/2-1/2');
});

test('FIDE 50-Move Rule (Art. 9.3), 75-Move Rule (Art. 9.6.2), and Checkmate Precedence', () => {
  // Position at halfMoveClock = 99 -> one non-pawn non-capture move reaches 100 (claimable)
  const e1 = new ChessEngine('4k3/8/8/8/8/8/4R3/4K3 w - - 99 60');
  e1.makeMove('e2', 'e3');
  assert.equal(e1.halfMoveClock, 100);
  assert.equal(e1.canClaimFiftyMove, true);
  assert.equal(e1.status, 'playing');
  assert.equal(e1.claimFiftyMoveDraw(), true);
  assert.equal(e1.status, 'draw_fifty');

  // Position at halfMoveClock = 149 -> non-mating move reaches 150 -> AUTOMATIC draw (Art. 9.6.2)
  const e2 = new ChessEngine('4k3/8/8/8/8/8/4R3/4K3 w - - 149 85');
  e2.makeMove('e2', 'e3');
  assert.equal(e2.status, 'draw_seventyfive');

  // Position at halfMoveClock = 149 -> CHECKMATE move reaches 150 -> CHECKMATE takes precedence per FIDE!
  const e3 = new ChessEngine('4k3/8/4K3/8/8/8/R7/8 w - - 149 85');
  e3.makeMove('a2', 'a8');
  assert.equal(e3.status, 'checkmate', 'Checkmate on 150th half-move must take precedence over 75-move draw');
  assert.equal(e3.winner, 'w');
});

test('FIDE Art. 6.9 Flag Fall: Draw if opponent cannot checkmate, Win if opponent can checkmate', () => {
  // White has lone King, Black has Queen -> White flags -> Black WINS
  const e1 = new ChessEngine('4k2q/8/8/8/8/8/8/4K3 w - - 0 1');
  e1.flagFall('w');
  assert.equal(e1.status, 'timeout');
  assert.equal(e1.winner, 'b');

  // White has Queen, Black has lone King -> White flags -> DRAW (Black cannot mate with lone King!)
  const e2 = new ChessEngine('4k3/8/8/8/8/8/8/4K2Q w - - 0 1');
  e2.flagFall('w');
  assert.equal(e2.status, 'draw_timeout_insufficient');
  assert.equal(e2.getResultString(), '1/2-1/2');

  // White has Pawn, Black has Knight -> White flags -> Black WINS (K+N can helpmate K+P in corner per FIDE Art. 6.9!)
  const e3 = new ChessEngine('4k2n/8/8/8/8/8/4P3/4K3 w - - 0 1');
  e3.flagFall('w');
  assert.equal(e3.status, 'timeout');
  assert.equal(e3.winner, 'b');
});

test('SAN Disambiguation (file, rank, and full square) in International and Spanish', () => {
  // File disambiguation: two rooks on a1 and f1, move a1-d1 -> Rad1 / Tad1
  const e1 = new ChessEngine('4k3/8/8/8/8/8/8/R3KR2 w - - 0 1');
  // Oops, e1 is between a1 and f1! Put king on h1 instead
  const eFile = new ChessEngine('4k3/8/8/8/8/8/8/R4R1K w - - 0 1');
  const mFile = eFile.makeMove('a1', 'd1');
  assert.equal(mFile.sanIntl, 'Rad1');
  assert.equal(mFile.sanEs, 'Tad1');

  // Rank disambiguation: two rooks on a1 and a8, move a1-a4 -> R1a4 / T1a4
  const eRank = new ChessEngine('R7/4k3/8/8/8/8/8/R6K w - - 0 1');
  const mRank = eRank.makeMove('a1', 'a4');
  assert.equal(mRank.sanIntl, 'R1a4');
  assert.equal(mRank.sanEs, 'T1a4');

  // Full-square disambiguation: 3 queens on a1, a5, e1 all able to reach c3 -> Qa1c3 / Da1c3
  const eFull = new ChessEngine('6k1/8/8/Q7/8/8/8/Q3Q2K w - - 0 1');
  const mFull = eFull.makeMove('a1', 'c3');
  assert.equal(mFull.sanIntl, 'Qa1c3');
  assert.equal(mFull.sanEs, 'Da1c3');
});

test('Wooden SVG pieces, FIDE Clock programming, PGN export, and HTML DOM bindings', () => {
  // All 12 wooden SVG pieces
  for (const color of ['w', 'b']) {
    for (const type of ['k', 'q', 'r', 'b', 'n', 'p']) {
      const svg = getPieceSVG(color, type);
      assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
      assert.ok(svg.includes(color === 'w' ? 'wood-light-body' : 'wood-dark-body'));
    }
  }

  // Clock formatting & asymmetric Fischer programming
  assert.ok(CLOCK_PRESETS.length >= 10);
  assert.equal(formatClockTime(900000), '15:00');
  assert.equal(formatClockTime(19400), '0:19.4');
  assert.equal(formatClockTime(0, true), '∞');

  const clock = new ChessClock();
  clock.configure({ mode: 'fischer', whiteMinutes: 5, whiteIncrement: 3, blackMinutes: 10, blackIncrement: 2 });
  assert.equal(clock.getTimeControlPGN(), 'W:300+3/B:600+2');
  clock.switchTurn('w', true);
  assert.equal(clock.remaining.w, 303000);
  assert.equal(clock.activeColor, 'b');
  clock.stop();

  // Scholar's mate PGN export
  const e = new ChessEngine();
  for (const [f, t] of [['e2', 'e4'], ['e7', 'e5'], ['f1', 'c4'], ['b8', 'c6'], ['d1', 'h5'], ['g8', 'f6'], ['h5', 'f7']]) {
    assert.ok(e.makeMove(f, t));
  }
  const pgn = e.exportPGN({ timeControl: '900+10', lang: 'intl' });
  assert.ok(pgn.includes('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0'));

  // Verify every DOM ID referenced across ALL modular UI files exists in index.html
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const uiFiles = [
    '../js/app.js',
    '../js/ui/board-view.js',
    '../js/ui/clock-panel.js',
    '../js/ui/notation-panel.js',
  ];
  const allIds = [];
  for (const rel of uiFiles) {
    const src = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    const ids = [...src.matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]);
    allIds.push(...ids);
  }
  assert.ok(allIds.length > 60, 'Expected DOM bindings across modular UI files to be scanned');
  const missing = allIds.filter((id) => !html.includes(`id="${id}"`));
  assert.deepEqual(missing, [], `Missing DOM IDs in index.html: ${missing.join(', ')}`);

  // Verify Montserrat typography and blue-violet palette (no leftover green accents)
  const css = fs.readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
  assert.ok(html.includes('family=Montserrat'), 'index.html should load Montserrat font');
  assert.ok(css.includes("'Montserrat'"), 'styles.css should use Montserrat');
  assert.ok(css.includes('#5e60f5'), 'styles.css should use blue-violet accent');
  assert.ok(!css.includes('#81b64c'), 'styles.css should not contain green accent');
});

test('PGN Loader: round-trip export/load, comments, nested variations, Spanish SAN, multi-game, and custom FEN', () => {
  // 1. Round-trip with castling, en passant, capture, and checkmate
  const src = new ChessEngine();
  const moves = [
    ['e2', 'e4'], ['e7', 'e5'],
    ['g1', 'f3'], ['b8', 'c6'],
    ['f1', 'c4'], ['f8', 'c5'],
    ['e1', 'g1'], ['g8', 'f6'],
    ['d2', 'd4'], ['e5', 'd4'],
    ['e4', 'e5'], ['d7', 'd5'],
    ['e5', 'f6'], ['d5', 'c4'],
  ];
  for (const [f, t] of moves) assert.ok(src.makeMove(f, t));
  const exported = src.exportPGN({ white: 'Capablanca', black: 'Alekhine', event: 'Torneo FIDE' });

  const reloaded = new ChessEngine();
  const info = reloaded.loadPGN(exported);
  assert.equal(info.movesCount, moves.length);
  assert.equal(reloaded.getFEN(), src.getFEN());
  assert.equal(info.headers.White, 'Capablanca');
  assert.equal(info.headers.Black, 'Alekhine');

  // 2. Real-world PGN with {comments}, [%clk], nested (variations), NAGs $1, and 0-0 castling
  const annotatedPGN = `
[Event "Partida Comentada"]
[White "Jugador A"]
[Black "Jugador B"]
[Result "1-0"]

1. e4 {[%clk 0:15:00]} e5 $1 (1... c5 2. Nf3 (2. Nc3 Nc6)) 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. 0-0! Be7 1-0
`;
  const eAnn = new ChessEngine();
  const annInfo = eAnn.loadPGN(annotatedPGN);
  assert.equal(annInfo.movesCount, 10);
  assert.equal(eAnn.history[8].sanIntl, 'O-O');
  assert.equal(eAnn.winner, 'w');
  assert.equal(eAnn.getResultString(), '1-0');

  // 3. Spanish SAN PGN fallback (C, A, D, T, R)
  const spanishPGN = '1. e4 e5 2. Cf3 Cc6 3. Ab5 a6 4. Aa4 Cf6 5. O-O Ae7 *';
  const eEs = new ChessEngine();
  eEs.loadPGN(spanishPGN);
  assert.equal(eEs.getFEN(), eAnn.getFEN());

  // 4. Multi-game PGN file + custom [FEN] promotion test
  const multiPGN = `
[Event "Juego 1"]
[White "Uno"]
[Black "Dos"]
[Result "0-1"]

1. f3 e5 2. g4 Qh4# 0-1

[Event "Juego 2"]
[White "Tres"]
[Black "Cuatro"]
[SetUp "1"]
[FEN "3k4/5P2/8/8/8/8/8/4K3 w - - 0 1"]
[Result "*"]

1. f8=Q+ Kd7 *
`;
  const parsed = parsePGNGames(multiPGN);
  assert.equal(parsed.length, 2);

  const eGame2 = new ChessEngine();
  const info2 = eGame2.loadPGN(multiPGN, 1);
  assert.equal(info2.totalGames, 2);
  assert.equal(info2.gameIndex, 1);
  assert.equal(eGame2.history[0].sanIntl, 'f8=Q+');
  assert.equal(eGame2.history[1].sanIntl, 'Kd7');

  // 5. Invalid PGN throws a clean Spanish error
  const eBad = new ChessEngine();
  assert.throws(() => eBad.loadPGN('1. e4 e5 2. Qxe8#'), /Jugada ilegal/);
});
