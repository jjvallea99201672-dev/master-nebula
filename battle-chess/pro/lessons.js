// Beginner Learn Mode — gentle, interactive 3D lessons for Brittney and new players
export const LESSON_CATEGORIES = [
  { id: "pieces", label: "How Pieces Move" },
  { id: "mates", label: "Checkmates" },
  { id: "tactics", label: "Forks & Pins" },
  { id: "openings", label: "Opening Basics" }
];

export const LESSONS = [
  // ---- HOW PIECES MOVE ----
  {
    id: "piece-rook",
    category: "pieces",
    title: "The Rook (Golem) — Straight Lines",
    difficulty: "Starter",
    fen: "6k1/8/8/8/3R2p1/8/8/6K1 w - - 0 1",
    intro: "Rooks (Golems) move in straight lines — up, down, left, or right — as far as the path is clear. Slide your white Rook on d4 across the row to capture the black pawn on g4!",
    steps: [
      { accept: ["d4g4"], hint: "Tap your Rook on d4, then tap g4 straight to the right.", success: "Nice! The Rook zoomed straight across the row and won the pawn." }
    ]
  },
  {
    id: "piece-bishop",
    category: "pieces",
    title: "The Bishop (Mage) — Diagonals",
    difficulty: "Starter",
    fen: "6k1/6p1/8/8/3B4/8/8/6K1 w - - 0 1",
    intro: "Bishops (Mages) glide along diagonals and always stay on the same color square. Send your Bishop on d4 along the diagonal to capture the black pawn on g7!",
    steps: [
      { accept: ["d4g7"], hint: "Tap your Bishop on d4 and follow the light diagonal up-right to g7.", success: "Awesome! Your Bishop glided right up the diagonal." }
    ]
  },
  {
    id: "piece-knight",
    category: "pieces",
    title: "The Knight — The L-Shape Jump",
    difficulty: "Starter",
    fen: "6k1/8/5p2/3pp3/4N3/8/8/6K1 w - - 0 1",
    intro: "Knights move in an L-shape (two squares one way, one square to the side) and can jump right over other pieces! Jump your Knight from e4 to capture the black pawn on f6.",
    steps: [
      { accept: ["e4f6"], hint: "From e4, go two squares up to e6 and one square right to f6 — an L-shape!", success: "Great jump! Notice the Knight hopped right over the pawns in the way." }
    ]
  },
  {
    id: "piece-queen",
    category: "pieces",
    title: "The Queen (Sorceress) — All Directions",
    difficulty: "Starter",
    fen: "6k1/8/2n5/8/4Q3/8/8/6K1 w - - 0 1",
    intro: "The Queen (Sorceress) combines the Rook and the Bishop — she can move any number of squares straight OR diagonally! Use your Queen on e4 to capture the black Knight on c6.",
    steps: [
      { accept: ["e4c6"], hint: "Follow the diagonal up-left from e4 to c6.", success: "Boom! The Queen is the strongest warrior on the board." }
    ]
  },
  {
    id: "piece-pawn",
    category: "pieces",
    title: "The Pawn (Sentinel) & Promotion",
    difficulty: "Starter",
    fen: "6k1/3P4/8/8/8/8/8/6K1 w - - 0 1",
    intro: "Pawns move straight forward one square (or two on their first move) and capture diagonally. When a Pawn reaches the very last rank, it promotes into a Queen, Rook, Bishop, or Knight! Push your Pawn from d7 to d8 and promote it into a Queen.",
    steps: [
      { accept: ["d7d8q", "d7d8r"], hint: "Tap the Pawn on d7, then tap d8 and choose the Queen!", success: "You promoted your Sentinel! A brand-new Queen joins the battle." }
    ]
  },
  {
    id: "piece-castle",
    category: "pieces",
    title: "Castling — Protect Your King",
    difficulty: "Starter",
    fen: "r3k2r/ppp2ppp/8/8/8/8/PPP2PPP/R3K2R w KQkq - 0 1",
    intro: "Castling is a special move that tucks your King into safety and brings your Rook into the game at the same time! Move your King two squares toward the right Rook (e1 to g1) to castle kingside.",
    steps: [
      { accept: ["e1g1"], hint: "Tap your King on e1, then tap g1 (two squares to the right).", success: "Safe and sound! Your King is tucked behind pawns and your Rook is active." }
    ]
  },

  // ---- CHECKMATES ----
  {
    id: "mate-backrank",
    category: "mates",
    title: "Back-Rank Checkmate",
    difficulty: "Beginner",
    fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
    intro: "Black's King on g8 is trapped behind its own three pawns — it has no escape squares on the 7th rank! Slide your Rook all the way to the 8th rank (d8) for checkmate in one move.",
    steps: [
      { accept: ["d1d8"], hint: "Move your Rook from d1 up to d8.", success: "Checkmate! The enemy King is trapped by its own pawns on the back rank." }
    ]
  },
  {
    id: "mate-queen-helper",
    category: "mates",
    title: "Queen Kiss of Death",
    difficulty: "Beginner",
    fen: "6k1/8/6K1/8/8/2Q5/8/8 w - - 0 1",
    intro: "A Queen can checkmate right next to the enemy King as long as another piece (like your own King!) protects her. Your King on g6 protects g7 — slide your Queen diagonally from c3 to g7 for checkmate!",
    steps: [
      { accept: ["c3g7"], hint: "Slide your Queen diagonally up-right from c3 to g7 — your King on g6 protects her!", success: "Checkmate! The enemy King cannot capture your Queen because your King defends her." }
    ]
  },
  {
    id: "mate-ladder",
    category: "mates",
    title: "Ladder Mate (Two Rooks)",
    difficulty: "Beginner",
    fen: "4k3/1R6/8/8/8/8/R7/6K1 w - - 0 1",
    intro: "Two Rooks work together like a ladder! Your Rook on b7 already cuts off the entire 7th rank so the black King can't step down. Send your other Rook on a2 all the way to a8 for checkmate!",
    steps: [
      { accept: ["a2a8"], hint: "Slide the Rook on a2 up to a8 to checkmate on the edge.", success: "Textbook Ladder Mate! One Rook builds the wall, the other delivers checkmate." }
    ]
  },
  {
    id: "mate-scholars-defense",
    category: "mates",
    title: "Stop Scholar's Mate!",
    difficulty: "Beginner",
    fen: "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3",
    intro: "Watch out! White's Queen (h5) and Bishop (c4) are both aiming at your weak f7 pawn — that threatens checkmate next move! As Black, block the Queen's attack and kick her away by pushing your g7 pawn to g6.",
    steps: [
      { accept: ["g7g6"], hint: "Tap the black pawn on g7 and push it one square to g6.", success: "Great defense! Pushing g6 blocks the checkmate threat and attacks White's Queen." }
    ]
  },

  // ---- TACTICS (FORKS & PINS) ----
  {
    id: "tactic-royal-fork",
    category: "tactics",
    title: "The Royal Knight Fork",
    difficulty: "Beginner",
    fen: "r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1",
    intro: "A fork attacks two enemy pieces at the same time! Jump your Knight from d5 to c7 — it will check the Black King on e8 AND attack the Rook on a8 at the exact same time!",
    steps: [
      { accept: ["d5c7"], reply: "e8d7", hint: "Jump your Knight from d5 to c7 to attack both e8 and a8.", success: "Royal Fork! The King had to move — now capture the free Rook on a8!" },
      { accept: ["c7a8"], hint: "Take the Rook on a8 with your Knight on c7!", success: "You won a full Rook with a Knight Fork!" }
    ]
  },
  {
    id: "tactic-pin",
    category: "tactics",
    title: "Pinning a Piece to the King",
    difficulty: "Beginner",
    fen: "4k3/8/2q5/8/8/8/8/4KB2 w - - 0 1",
    intro: "A pin traps an enemy piece because moving it would expose the King behind it! Move your Bishop from f1 to b5 to pin Black's Queen on c6 directly to the Black King on e8.",
    steps: [
      { accept: ["f1b5"], hint: "Slide your Bishop from f1 diagonally up-left to b5.", success: "Perfect Pin! Black's Queen cannot move away without leaving the King in check, so you win the Queen!" }
    ]
  },
  {
    id: "tactic-hanging",
    category: "tactics",
    title: "Spot the Free Piece!",
    difficulty: "Starter",
    fen: "4k3/5ppp/8/3n4/8/1B6/5PPP/4K3 w - - 0 1",
    intro: "Before making a move, always check if your opponent left an undefended ('hanging') piece! Here Black's Knight on d5 has no defenders — capture it for free with your Bishop on b3!",
    steps: [
      { accept: ["b3d5"], hint: "Slide your Bishop from b3 diagonally up-right to capture the free Knight on d5.", success: "Nice catch! Spotting undefended pieces is one of the fastest ways to win more games." }
    ]
  },

  // ---- OPENING BASICS ----
  {
    id: "open-center",
    category: "openings",
    title: "Control the Center",
    difficulty: "Starter",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    intro: "In the opening, the four center squares (e4, d4, e5, d5) are the most valuable territory on the board. Start strong by pushing a center pawn two squares — either e2 to e4 or d2 to d4!",
    steps: [
      { accept: ["e2e4", "d2d4"], hint: "Push either your e-pawn (e2→e4) or d-pawn (d2→d4) two squares forward.", success: "Great opening move! You claimed the center and opened diagonals for your Bishop and Queen." }
    ]
  },
  {
    id: "open-develop",
    category: "openings",
    title: "Develop Your Knights Early",
    difficulty: "Starter",
    fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
    intro: "Bring your Knights and Bishops out early so they control the center and clear the way to castle. Develop your kingside Knight from g1 to f3, where it also attacks Black's e5 pawn!",
    steps: [
      { accept: ["g1f3"], hint: "Jump your Knight from g1 to f3.", success: "Classic! Developing with an attack on e5 forces Black to defend while you get closer to castling." }
    ]
  }
];
