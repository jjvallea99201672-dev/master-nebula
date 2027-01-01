// PGN import/export & FEN copy/paste utilities for Battle Chess Pro
export function validateFen(Chess, fen) {
  if (!fen || typeof fen !== 'string') return { ok: false, error: 'Empty FEN string.' };
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4) return { ok: false, error: 'FEN must have at least 4 fields (pieces, turn, castling, en passant).' };
  const ranks = parts[0].split('/');
  if (ranks.length !== 8) return { ok: false, error: 'FEN board must have 8 ranks separated by /.' };
  let wk = 0, bk = 0;
  for (const r of ranks) {
    let files = 0;
    for (const ch of r) {
      if (ch >= '1' && ch <= '8') files += +ch;
      else if ('PNBRQKpnbrqk'.includes(ch)) {
        files++;
        if (ch === 'K') wk++;
        if (ch === 'k') bk++;
      } else return { ok: false, error: 'Invalid piece character: ' + ch };
    }
    if (files !== 8) return { ok: false, error: 'Rank "' + r + '" does not sum to 8 squares.' };
  }
  if (wk !== 1 || bk !== 1) return { ok: false, error: 'Board must have exactly one White King and one Black King.' };
  if (parts[1] !== 'w' && parts[1] !== 'b') return { ok: false, error: 'Side to move must be "w" or "b".' };
  try {
    const p = new Chess.Position(fen.trim());
    p.legalMoves();
    return { ok: true, position: p, fen: p.fen() };
  } catch (e) {
    return { ok: false, error: e.message || 'Could not parse FEN.' };
  }
}

export function exportPGN(opts) {
  const {
    sans = [],
    result = '*',
    white = 'Starlight (White)',
    black = 'Eclipse (Black)',
    event = 'Nebula Chess: Battle',
    site = 'Master Nebula',
    opening = null,
    startFen = null,
    standardStart = true,
    grades = []
  } = opts || {};

  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  const dateStr = d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());

  const headers = [
    ['Event', event],
    ['Site', site],
    ['Date', dateStr],
    ['Round', '?'],
    ['White', white],
    ['Black', black],
    ['Result', result || '*']
  ];
  if (opening) {
    headers.push(['ECO', opening.eco]);
    headers.push(['Opening', opening.name]);
  }
  if (startFen && !standardStart) {
    headers.push(['SetUp', '1']);
    headers.push(['FEN', startFen]);
  }

  const headText = headers.map(([k, v]) => '[' + k + ' "' + String(v).replace(/"/g, "'") + '"]').join('\n');
  const tokens = [];
  for (let i = 0; i < sans.length; i++) {
    if (i % 2 === 0) tokens.push((Math.floor(i / 2) + 1) + '.');
    let tok = sans[i];
    const g = grades[i];
    if (g && g.nag) tok += ' ' + g.nag;
    tokens.push(tok);
  }
  tokens.push(result || '*');

  // Wrap movetext neatly at ~80 chars
  const lines = [];
  let cur = '';
  for (const t of tokens) {
    if (cur.length + t.length + 1 > 80 && cur) { lines.push(cur); cur = t; }
    else cur = cur ? cur + ' ' + t : t;
  }
  if (cur) lines.push(cur);
  return headText + '\n\n' + lines.join('\n') + '\n';
}

export function importPGN(Chess, pgnText) {
  if (!pgnText || typeof pgnText !== 'string') return { ok: false, error: 'Empty PGN.' };
  const headers = {};
  const headerRe = /\[\s*([A-Za-z0-9_]+)\s+"([^"]*)"\s*\]/g;
  let m;
  while ((m = headerRe.exec(pgnText)) !== null) {
    headers[m[1]] = m[2];
  }

  // Strip headers, comments {..}, ;.. to EOL, and recursive (...) variations
  let body = pgnText.replace(headerRe, ' ');
  body = body.replace(/\{[^}]*\}/g, ' ');
  body = body.replace(/;[^\n]*/g, ' ');
  let prev;
  do {
    prev = body;
    body = body.replace(/\([^()]*\)/g, ' ');
  } while (body !== prev);

  const startFen = headers.FEN ? headers.FEN.trim() : Chess.START;
  const v = validateFen(Chess, startFen);
  if (!v.ok) return { ok: false, error: 'Invalid FEN in PGN header: ' + v.error };
  const pos = v.position;

  const rawTokens = body.trim().split(/\s+/).filter(Boolean);
  const moves = [];
  const sans = [];
  const resultTokens = new Set(['1-0', '0-1', '1/2-1/2', '*']);

  for (let tok of rawTokens) {
    if (resultTokens.has(tok)) break;
    if (/^\$\d+$/.test(tok)) continue; // NAG
    // Strip leading move numbers like "1." or "12..."
    tok = tok.replace(/^\d+\.+/, '');
    if (!tok || /^\.+$/.test(tok)) continue;
    // Strip trailing annotation glyphs ! ? + #
    const clean = tok.replace(/[!?+#]+$/g, '').replace(/0-0-0/g, 'O-O-O').replace(/0-0/g, 'O-O');
    if (!clean) continue;

    const legal = pos.legalMoves();
    let found = 0;
    for (const lm of legal) {
      const s = pos.san(lm, legal).replace(/[+#]+$/g, '');
      if (s === clean) { found = lm; break; }
    }
    if (!found) {
      // Try UCI fallback just in case
      const uciM = pos.moveFromUCI(clean.toLowerCase());
      if (uciM) found = uciM;
    }
    if (!found) {
      return { ok: false, error: 'Illegal or unrecognized move "' + tok + '" at ply ' + (moves.length + 1) + '.' };
    }
    sans.push(pos.san(found, legal));
    pos.make(found);
    moves.push(found);
  }

  return { ok: true, headers, startFen, pos, moves, sans };
}
