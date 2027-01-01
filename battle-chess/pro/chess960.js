// Chess960 (Freestyle Chess) — exact Scharnagl numbering (0..959)
// Position #518 is standard chess: RNBQKBNR

export function scharnaglBackRank(n) {
  let id = ((n | 0) % 960 + 960) % 960;
  const rank = new Array(8).fill("");

  // 1. Light-squared bishop (files 1, 3, 5, 7 -> b, d, f, h)
  const b1 = id % 4; id = Math.floor(id / 4);
  rank[b1 * 2 + 1] = "B";

  // 2. Dark-squared bishop (files 0, 2, 4, 6 -> a, c, e, g)
  const b2 = id % 4; id = Math.floor(id / 4);
  rank[b2 * 2] = "B";

  // 3. Queen on one of the 6 remaining empty squares
  const q = id % 6; id = Math.floor(id / 6);
  let empty = [];
  for (let i = 0; i < 8; i++) if (!rank[i]) empty.push(i);
  rank[empty[q]] = "Q";

  // 4. Two knights on 2 of the 5 remaining empty squares (10 combinations)
  const KNIGHT_PAIRS = [
    [0,1],[0,2],[0,3],[0,4],[1,2],[1,3],[1,4],[2,3],[2,4],[3,4]
  ];
  const pair = KNIGHT_PAIRS[id % 10];
  empty = [];
  for (let i = 0; i < 8; i++) if (!rank[i]) empty.push(i);
  rank[empty[pair[0]]] = "N";
  rank[empty[pair[1]]] = "N";

  // 5. Remaining 3 squares: Rook, King, Rook (left to right -> King always between Rooks)
  empty = [];
  for (let i = 0; i < 8; i++) if (!rank[i]) empty.push(i);
  rank[empty[0]] = "R";
  rank[empty[1]] = "K";
  rank[empty[2]] = "R";

  return rank.join("");
}

export function chess960Fen(n) {
  const id = ((n | 0) % 960 + 960) % 960;
  const whiteBack = scharnaglBackRank(id);
  const blackBack = whiteBack.toLowerCase();
  const rFiles = [];
  for (let i = 0; i < 8; i++) if (whiteBack[i] === "R") rFiles.push(i);
  // Shredder-FEN castling uses rook file letters (e.g. AHah), standard KQkq also supported
  const qFile = String.fromCharCode(65 + rFiles[0]);
  const kFile = String.fromCharCode(65 + rFiles[1]);
  const castle = id === 518 ? "KQkq" : (kFile + qFile + kFile.toLowerCase() + qFile.toLowerCase());
  return {
    id,
    backRank: whiteBack,
    rookFiles: [rFiles[1], rFiles[0], rFiles[1], rFiles[0]], // [wk, wq, bk, bq]
    fen: blackBack + "/pppppppp/8/8/8/8/PPPPPPPP/" + whiteBack + " w " + castle + " - 0 1"
  };
}

export function random960Id() {
  return Math.floor(Math.random() * 960);
}
