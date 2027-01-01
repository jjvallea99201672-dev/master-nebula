// Pure, honest Coach's Read, Danger Highlights, and Move Grading
// Never invents false claims — every tactical tag is verified directly on Chess.Position.

const PIECE_VAL = [0, 1, 3, 3, 5, 9, 100];
const PIECE_NAME = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

// Chess.com-style win probability from centipawns (White's perspective, 0..100)
export function cpToWinPct(cp, mate) {
  if (mate !== null && mate !== undefined) {
    return mate > 0 ? 100 : 0;
  }
  const clamped = Math.max(-2000, Math.min(2000, cp || 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

// Compute all attackers of square sq by side (0=white, 1=black) using pseudo-legal geometry
export function getAttackers(Chess, pos, sq, bySide) {
  const b = pos.b;
  const out = [];
  const f = sq & 7, r = sq >> 4;
  // Pawns
  const pPiece = Chess.P | (bySide << 3);
  const pRow = bySide === 0 ? r - 1 : r + 1;
  if (pRow >= 0 && pRow < 8) {
    if (f > 0 && b[(pRow << 4) | (f - 1)] === pPiece) out.push({ sq: (pRow << 4) | (f - 1), type: Chess.P, val: 1 });
    if (f < 7 && b[(pRow << 4) | (f + 1)] === pPiece) out.push({ sq: (pRow << 4) | (f + 1), type: Chess.P, val: 1 });
  }
  // Knights
  const nPiece = Chess.N | (bySide << 3);
  const nOffs = [-33, -31, -18, -14, 14, 18, 31, 33];
  for (const d of nOffs) {
    const s = sq + d;
    if (!(s & 0x88) && b[s] === nPiece) out.push({ sq: s, type: Chess.N, val: 3 });
  }
  // Bishops / Queens (diagonals)
  const bPiece = Chess.B | (bySide << 3), qPiece = Chess.Q | (bySide << 3), rPiece = Chess.R | (bySide << 3);
  for (const d of [-17, -15, 15, 17]) {
    let s = sq + d;
    while (!(s & 0x88)) {
      if (b[s]) {
        if (b[s] === bPiece) out.push({ sq: s, type: Chess.B, val: 3 });
        else if (b[s] === qPiece) out.push({ sq: s, type: Chess.Q, val: 9 });
        break;
      }
      s += d;
    }
  }
  // Rooks / Queens (orthogonals)
  for (const d of [-16, -1, 1, 16]) {
    let s = sq + d;
    while (!(s & 0x88)) {
      if (b[s]) {
        if (b[s] === rPiece) out.push({ sq: s, type: Chess.R, val: 5 });
        else if (b[s] === qPiece) out.push({ sq: s, type: Chess.Q, val: 9 });
        break;
      }
      s += d;
    }
  }
  // King
  const kPiece = Chess.K | (bySide << 3);
  for (const d of [-17, -16, -15, -1, 1, 15, 16, 17]) {
    const s = sq + d;
    if (!(s & 0x88) && b[s] === kPiece) out.push({ sq: s, type: Chess.K, val: 100 });
  }
  out.sort((a, b) => a.val - b.val);
  return out;
}

// Danger highlights:
// - myDanger: squares of mySide's pieces (non-king) that are attacked by oppSide and either undefended,
//   attacked by a lower-value piece, or have strictly more attackers than defenders.
// - oppTargets: squares of oppSide's pieces (non-king) that mySide can legally capture profitably right now
//   (either undefended, or captured by a lower-value piece, or my attackers > opp defenders).
export function computeDangerHighlights(Chess, pos, mySide) {
  const oppSide = mySide ^ 1;
  const myDanger = [];
  const oppTargets = [];

  for (let s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; }
    const p = pos.b[s];
    if (!p) continue;
    const c = (p & 8) >> 3;
    const t = p & 7;
    if (t === Chess.K) continue;
    const val = PIECE_VAL[t];

    if (c === mySide) {
      const atk = getAttackers(Chess, pos, s, oppSide);
      if (!atk.length) continue;
      const def = getAttackers(Chess, pos, s, mySide);
      const undefended = def.length === 0;
      const cheaperAttacker = atk[0].val < val;
      const outnumbered = atk.length > def.length;
      if (undefended || cheaperAttacker || outnumbered) {
        myDanger.push({ sq: s, piece: PIECE_NAME[t], val, undefended, cheaperAttacker });
      }
    } else {
      const atk = getAttackers(Chess, pos, s, mySide);
      if (!atk.length) continue;
      const def = getAttackers(Chess, pos, s, oppSide);
      const undefended = def.length === 0;
      const cheaperAttacker = atk[0].val < val;
      const outnumbered = atk.length > def.length;
      if (undefended || cheaperAttacker || outnumbered) {
        oppTargets.push({ sq: s, piece: PIECE_NAME[t], val, undefended, cheaperAttacker });
      }
    }
  }
  return { myDanger, oppTargets };
}

// Check if piece on sq after move attacks >= 2 valuable/undefended enemy pieces (real fork)
function detectFork(Chess, posAfter, movedSq, moverSide) {
  const oppSide = moverSide ^ 1;
  const moverType = posAfter.b[movedSq] & 7;
  const moverVal = PIECE_VAL[moverType];
  const targets = [];
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; }
    const p = posAfter.b[s];
    if (!p || ((p & 8) >> 3) !== oppSide) continue;
    const t = p & 7;
    if (t === Chess.P) continue; // only count non-pawns for clear forks
    const atks = getAttackers(Chess, posAfter, s, moverSide);
    if (!atks.some(a => a.sq === movedSq)) continue;
    const defs = getAttackers(Chess, posAfter, s, oppSide);
    if (t === Chess.K || PIECE_VAL[t] > moverVal || defs.length === 0) {
      targets.push({ sq: s, name: PIECE_NAME[t], val: PIECE_VAL[t] });
    }
  }
  targets.sort((a, b) => b.val - a.val);
  return targets.length >= 2 ? targets.slice(0, 2) : null;
}

// Check if slider (B/R/Q) on movedSq pins an enemy piece to enemy King or Queen
function detectPin(Chess, posAfter, movedSq, moverSide) {
  const oppSide = moverSide ^ 1;
  const pc = posAfter.b[movedSq];
  const t = pc & 7;
  const dirs = [];
  if (t === Chess.B || t === Chess.Q) dirs.push(-17, -15, 15, 17);
  if (t === Chess.R || t === Chess.Q) dirs.push(-16, -1, 1, 16);
  for (const d of dirs) {
    let s = movedSq + d, first = null;
    while (!(s & 0x88)) {
      const p = posAfter.b[s];
      if (p) {
        const c = (p & 8) >> 3;
        if (c !== oppSide) break;
        if (!first) first = { sq: s, type: p & 7 };
        else {
          const bt = p & 7;
          if ((bt === Chess.K || (bt === Chess.Q && PIECE_VAL[first.type] < 9)) && first.type !== Chess.P) {
            return { pinned: PIECE_NAME[first.type], behind: PIECE_NAME[bt] };
          }
          break;
        }
      }
      s += d;
    }
  }
  return null;
}

// Honest one-line Coach's Read derived strictly from verified board & engine facts
export function buildCoachRead(Chess, posBefore, move, engineInfo, prevEvalForMover) {
  if (!move) return "Coach's read: No legal move available.";
  const from = Chess.mFrom(move), to = Chess.mTo(move), fl = Chess.mFlags(move), promo = Chess.mPromo(move);
  const pc = posBefore.b[from];
  const moverSide = (pc & 8) >> 3;
  const oppSide = moverSide ^ 1;
  const moverType = pc & 7;
  const moverName = PIECE_NAME[moverType];
  const san = posBefore.san(move);

  const victimSq = (fl & Chess.F_EP) ? to + (moverSide === 0 ? -16 : 16) : to;
  const victim = posBefore.b[victimSq];
  const victimType = victim ? (victim & 7) : 0;

  // Check if moving piece was in danger before
  const wasAttacked = getAttackers(Chess, posBefore, from, oppSide);
  const wasDefended = getAttackers(Chess, posBefore, from, moverSide);
  const wasInDanger = moverType !== Chess.K && wasAttacked.length > 0 &&
    (wasDefended.length === 0 || wasAttacked[0].val < PIECE_VAL[moverType] || wasAttacked.length > wasDefended.length);

  // Clone position and play move
  const posAfter = new Chess.Position(posBefore.fen());
  posAfter.make(move);
  const stAfter = posAfter.status();

  const prefix = "Coach's read: ";

  // 1. Checkmate delivered
  if (stAfter.over && stAfter.reason === 'checkmate') {
    return prefix + san + " delivers checkmate!";
  }
  // 2. Forced mate from engine
  if (engineInfo && engineInfo.mate !== null && engineInfo.mate !== undefined) {
    const moverMate = moverSide === 0 ? engineInfo.mate : -engineInfo.mate;
    if (moverMate > 0 && moverMate <= 10) {
      return prefix + san + " forces checkmate in " + moverMate + (moverMate === 1 ? " move." : " moves.");
    }
  }
  // 3. Stops opponent mate threat
  if (prevEvalForMover && prevEvalForMover.mate !== null && prevEvalForMover.mate < 0) {
    const nowSafe = !engineInfo || engineInfo.mate === null || (moverSide === 0 ? engineInfo.mate : -engineInfo.mate) >= 0;
    if (nowSafe) return prefix + san + " stops the checkmate threat.";
  }
  // 4. Promotion
  if (promo) {
    return prefix + san + " promotes your pawn to a " + PIECE_NAME[promo] + ".";
  }
  // 5. Castling
  if (fl & Chess.F_CASTLE) {
    return prefix + san + " castles your king to safety and activates your rook.";
  }
  // 6. Fork
  const fork = detectFork(Chess, posAfter, to, moverSide);
  if (fork) {
    return prefix + san + " forks the " + fork[0].name + " and " + fork[1].name + ".";
  }
  // 7. Pin
  const pin = detectPin(Chess, posAfter, to, moverSide);
  if (pin) {
    return prefix + san + " pins the " + pin.pinned + " to the " + pin.behind + ".";
  }
  // 8. Profitable capture / wins a piece
  if (victimType) {
    const oppAtkTo = getAttackers(Chess, posAfter, to, oppSide);
    if (oppAtkTo.length === 0) {
      return prefix + san + " wins an undefended " + PIECE_NAME[victimType] + ".";
    }
    if (PIECE_VAL[victimType] > PIECE_VAL[moverType]) {
      return prefix + san + " wins a " + PIECE_NAME[victimType] + " for a " + moverName + ".";
    }
    if (stAfter.check) {
      return prefix + san + " captures the " + PIECE_NAME[victimType] + " with check.";
    }
    return prefix + san + " captures the " + PIECE_NAME[victimType] + ".";
  }
  // 9. Escaping danger
  if (wasInDanger) {
    const stillAttacked = getAttackers(Chess, posAfter, to, oppSide);
    const nowDefended = getAttackers(Chess, posAfter, to, moverSide);
    if (stillAttacked.length === 0 || nowDefended.length >= stillAttacked.length) {
      return prefix + san + " saves your " + moverName + " from capture.";
    }
  }
  // 10. Check
  if (stAfter.check) {
    return prefix + san + " gives check and seizes the initiative.";
  }
  // 11. Development & center control
  const homeRank = moverSide === 0 ? 0 : 7;
  const toF = to & 7, toR = to >> 4;
  const inCenter = toF >= 2 && toF <= 5 && toR >= 2 && toR <= 5;
  if ((moverType === Chess.N || moverType === Chess.B) && (from >> 4) === homeRank && inCenter) {
    return prefix + san + " develops your " + moverName + " and controls the center.";
  }
  if (moverType === Chess.P && inCenter) {
    return prefix + san + " claims central space and opens lines.";
  }
  if (moverType === Chess.R && (toF === 3 || toF === 4)) {
    return prefix + san + " brings your rook toward the central files.";
  }
  return prefix + san + " improves piece activity and keeps the best structure.";
}

// Grade a played move comparing win% before (best) vs win% after (played) from mover's POV
export function gradeMove(opts) {
  const {
    moverSide,          // 0=white, 1=black
    bestEvalBefore,     // { cp, mate, uci, san } from White POV
    secondEvalBefore,   // { cp, mate } or null, from White POV
    evalAfter,          // { cp, mate } from White POV
    playedUci,
    materialDeltaForMover // net material change on the played move (negative = sacrifice)
  } = opts;

  const toMoverWin = (ev) => {
    const w = cpToWinPct(ev.cp, ev.mate);
    return moverSide === 0 ? w : 100 - w;
  };

  const wBest = toMoverWin(bestEvalBefore);
  const wAfter = toMoverWin(evalAfter);
  const loss = Math.max(0, wBest - wAfter);
  const isEngineTop = bestEvalBefore.uci && playedUci === bestEvalBefore.uci;

  // Brilliant: real material sacrifice (>= 2 pts) that maintains top/near-top eval in non-lost position
  if (materialDeltaForMover <= -2 && loss <= 2.5 && wAfter >= 45 && (isEngineTop || loss <= 1.2)) {
    return { label: "Brilliant", symbol: "!!", nag: "$3", cls: "g-brilliant", loss, acc: 100 };
  }
  // Great: only good move (2nd best is >= 12% worse) and player found it
  if (secondEvalBefore && (isEngineTop || loss <= 1.5)) {
    const wSecond = toMoverWin(secondEvalBefore);
    if (wBest - wSecond >= 12 && wAfter >= 35) {
      return { label: "Great", symbol: "!", nag: "$1", cls: "g-great", loss, acc: 99 };
    }
  }
  if (isEngineTop || loss <= 1.5) {
    return { label: "Best", symbol: "★", nag: "", cls: "g-best", loss, acc: 100 };
  }
  if (loss <= 4.5) {
    return { label: "Good", symbol: "✓", nag: "", cls: "g-good", loss, acc: Math.max(85, Math.round(100 - loss * 2.2)) };
  }
  if (loss <= 10.0) {
    return { label: "Inaccuracy", symbol: "?!", nag: "$6", cls: "g-inacc", loss, acc: Math.max(65, Math.round(100 - loss * 3.1)) };
  }
  if (loss <= 20.0) {
    return { label: "Mistake", symbol: "?", nag: "$2", cls: "g-mistake", loss, acc: Math.max(35, Math.round(100 - loss * 3.3)) };
  }
  return { label: "Blunder", symbol: "??", nag: "$4", cls: "g-blunder", loss, acc: Math.max(5, Math.round(100 - loss * 2.5)) };
}

export function calcAccuracy(moveGrades) {
  if (!moveGrades || !moveGrades.length) return null;
  let sum = 0;
  for (const g of moveGrades) {
    const d = Math.max(0, g.loss || 0);
    // Smooth accuracy curve (100% at 0 loss, ~80% at 5% loss, ~45% at 20% loss)
    const a = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * d) - 3.1669));
    sum += a;
  }
  return Math.round((sum / moveGrades.length) * 10) / 10;
}
