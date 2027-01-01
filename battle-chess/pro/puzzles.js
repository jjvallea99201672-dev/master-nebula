// Built-in Tactical Puzzles (FEN + verified UCI solution lines)
// 10 original tactical puzzles, each verified legal.

export const PUZZLES = [
  {
    id: "pz-01", rating: 800, theme: "Mate in 1 · Back Rank",
    fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
    moves: ["d1d8"],
    hint: "Black's king is trapped behind its own pawns. Slide your rook to d8 for checkmate!"
  },
  {
    id: "pz-02", rating: 900, theme: "Mate in 1 · Scholar's Battery",
    fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
    moves: ["h5f7"],
    hint: "Your queen on h5 and bishop on c4 both attack f7 — capture it for checkmate!"
  },
  {
    id: "pz-03", rating: 1000, theme: "Knight Fork · King & Rook",
    fen: "r3k3/ppp2ppp/8/3N4/8/8/PPP2PPP/4K3 w - - 0 1",
    moves: ["d5c7", "e8d7", "c7a8"],
    hint: "Jump your knight to c7 to check the king and attack the rook on a8 at the same time."
  },
  {
    id: "pz-04", rating: 1100, theme: "Absolute Pin · Win the Queen",
    fen: "4k3/pp3ppp/2q5/8/P7/8/1PP2PPP/4KB2 w - - 0 1",
    moves: ["f1b5"],
    hint: "Move your bishop to b5 (defended by the a4 pawn) to pin Black's queen to the king."
  },
  {
    id: "pz-05", rating: 1200, theme: "Mate in 1 · Arabian Mate",
    fen: "7k/5R2/5N2/8/8/8/8/6K1 w - - 0 1",
    moves: ["f7h7"],
    hint: "Your knight covers g8 and protects h7. Slide your rook to h7 for checkmate!"
  },
  {
    id: "pz-06", rating: 1250, theme: "Skewer · King & Rook",
    fen: "6r1/8/4k3/8/8/8/2B5/4K3 w - - 0 1",
    moves: ["c2b3", "e6e7", "b3g8"],
    hint: "Check the king on b3 along the a2–g8 diagonal to skewer and win the rook on g8!"
  },
  {
    id: "pz-07", rating: 1350, theme: "Mate in 2 · Queen Deflection",
    fen: "r5k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1",
    moves: ["d2d8", "a8d8", "d1d8"],
    hint: "Sacrifice your queen on d8 to lure the rook away, then recapture with your rook for checkmate!"
  },
  {
    id: "pz-08", rating: 1500, theme: "Mate in 2 · Smothered Mate",
    fen: "r4r1k/6pp/7N/3Q4/8/8/5PPP/6K1 w - - 0 1",
    moves: ["d5g8", "f8g8", "h6f7"],
    hint: "Sacrifice the queen on g8 to force the rook to block the king, then deliver smothered mate with Nf7#!"
  },
  {
    id: "pz-09", rating: 1650, theme: "Discovered Check · Win the Queen",
    fen: "4k3/4q3/8/8/4B3/8/8/4R1K1 w - - 0 1",
    moves: ["e4c6", "e8d8", "e1e7"],
    hint: "Give check with your bishop on c6, uncovering your rook's attack on Black's queen!"
  },
  {
    id: "pz-10", rating: 1850, theme: "Endgame · Pawn Breakthrough",
    fen: "8/5ppp/8/5PPP/8/8/8/4K2k w - - 0 1",
    moves: ["g5g6", "f7g6", "f5f6", "g7f6", "h5h6"],
    hint: "Break through Black's pawn wall by pushing the center pawn g5–g6!"
  }
];
