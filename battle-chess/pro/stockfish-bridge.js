// Web Worker bridge for Stockfish 18 Lite Single-Threaded NNUE WASM
// Supports: MultiPV (top 3 lines), Elo strength levels, UCI_Chess960, custom depth/time, and Infinite Analysis.

export const ELO_LEVELS = [
  null,
  { id: 1, name: "Beginner", elo: 600,  label: "Beginner (~600)",  skill: 0,  limitElo: 1320, depth: 2,  movetime: 180, jitter: 0.45 },
  { id: 2, name: "Novice",   elo: 900,  label: "Novice (~900)",    skill: 2,  limitElo: 1320, depth: 4,  movetime: 240, jitter: 0.25 },
  { id: 3, name: "Casual",   elo: 1200, label: "Casual (~1200)",   skill: 5,  limitElo: 1320, depth: 6,  movetime: 350, jitter: 0.10 },
  { id: 4, name: "Club",     elo: 1500, label: "Club (~1500)",     skill: 10, limitElo: 1500, depth: 10, movetime: 500, jitter: 0 },
  { id: 5, name: "Strong",   elo: 1800, label: "Strong (~1800)",   skill: 14, limitElo: 1800, depth: 12, movetime: 700, jitter: 0 },
  { id: 6, name: "Expert",   elo: 2100, label: "Expert (~2100)",   skill: 17, limitElo: 2100, depth: 14, movetime: 900, jitter: 0 },
  { id: 7, name: "Master",   elo: 2400, label: "Master (~2400)",   skill: 19, limitElo: 2400, depth: 16, movetime: 1100, jitter: 0 },
  { id: 8, name: "Max",      elo: 2700, label: "Max (~2700+)",     skill: 20, limitElo: 0,    depth: 18, movetime: 1350, jitter: 0 }
];

export class StockfishBridge {
  constructor(workerUrl = "./engine/stockfish-18-lite-single.js") {
    this.workerUrl = workerUrl;
    this.worker = null;
    this.ready = false;
    this.failed = false;
    this.engineName = "Stockfish 18 Lite WASM";
    this._initPromise = null;
    this._listeners = new Set();
    this._queue = Promise.resolve();
    this._activeSearch = null;
  }

  init() {
    if (this._initPromise) return this._initPromise;
    this._initPromise = new Promise((resolve) => {
      try {
        const w = new Worker(this.workerUrl);
        this.worker = w;
        const timeout = setTimeout(() => {
          if (!this.ready) {
            this.failed = true;
            try { w.terminate(); } catch (e) {}
            this.worker = null;
            resolve({ ok: false, error: "Stockfish init timed out" });
          }
        }, 15000);

        w.onerror = (err) => {
          if (!this.ready) {
            clearTimeout(timeout);
            this.failed = true;
            this.worker = null;
            resolve({ ok: false, error: String(err && err.message || "Worker error") });
          }
        };

        let uciOk = false;
        w.onmessage = (e) => {
          const raw = typeof e.data === "string" ? e.data : String(e.data || "");
          const lines = raw.split(/\r?\n/);
          for (const line of lines) {
            if (!line) continue;
            if (line.startsWith("id name ")) {
              this.engineName = line.slice(8).trim();
            }
            if (!uciOk && line === "uciok") {
              uciOk = true;
              w.postMessage("setoption name Hash value 16");
              w.postMessage("isready");
            } else if (!this.ready && line === "readyok") {
              clearTimeout(timeout);
              this.ready = true;
              resolve({ ok: true, engineName: this.engineName });
            }
            for (const fn of this._listeners) {
              try { fn(line); } catch (ex) {}
            }
          }
        };
        w.postMessage("uci");
      } catch (e) {
        this.failed = true;
        resolve({ ok: false, error: String(e && e.message || e) });
      }
    });
    return this._initPromise;
  }

  _send(cmd) {
    if (this.worker && this.ready) this.worker.postMessage(cmd);
  }

  stop() {
    if (this._activeSearch) {
      this._activeSearch.cancelled = true;
      this._send("stop");
    }
  }

  _enqueue(fn) {
    const p = this._queue.then(fn, fn);
    this._queue = p.catch(() => {});
    return p;
  }

  _parseInfoLine(line, turnIsWhite) {
    if (!line.startsWith("info ") || !line.includes(" pv ")) return null;
    const dm = line.match(/\bdepth\s+(\d+)/);
    const mpv = line.match(/\bmultipv\s+(\d+)/);
    const scCp = line.match(/\bscore\s+cp\s+(-?\d+)/);
    const scMate = line.match(/\bscore\s+mate\s+(-?\d+)/);
    const pvM = line.match(/\bpv\s+(.+)$/);
    if (!pvM) return null;

    const sign = turnIsWhite ? 1 : -1;
    let cp = null, mate = null;
    if (scMate) {
      mate = parseInt(scMate[1], 10) * sign;
      cp = mate > 0 ? 10000 - Math.abs(mate) * 10 : -10000 + Math.abs(mate) * 10;
    } else if (scCp) {
      cp = parseInt(scCp[1], 10) * sign;
    } else {
      return null;
    }
    const uciMoves = pvM[1].trim().split(/\s+/);
    return {
      depth: dm ? parseInt(dm[1], 10) : 0,
      pvIndex: mpv ? parseInt(mpv[1], 10) : 1,
      cp,
      mate,
      uciMoves,
      bestUci: uciMoves[0] || ""
    };
  }

  // Run MultiPV analysis on a FEN (supports depth, movetime, infinite, and chess960)
  analyze(fen, opts = {}) {
    const multiPV = opts.multiPV || 3;
    const infinite = !!opts.infinite;
    const depth = opts.depth || 14;
    const movetime = opts.movetime || 950;
    const chess960 = !!opts.chess960;
    const onUpdate = opts.onUpdate || null;
    const turnIsWhite = (fen.split(" ")[1] || "w") === "w";

    if (this._activeSearch && !opts.noCancel) {
      this.stop();
    }

    return this._enqueue(async () => {
      const st = await this.init();
      if (!st.ok) return null;

      return new Promise((resolve) => {
        const state = { cancelled: false, infinite, linesMap: new Map(), maxDepth: 0, bestUci: "" };
        this._activeSearch = state;

        let safetyTimer = null;
        const finish = (bestUci) => {
          if (safetyTimer) clearTimeout(safetyTimer);
          this._listeners.delete(onLine);
          if (this._activeSearch === state) this._activeSearch = null;
          const lines = Array.from(state.linesMap.values()).sort((a, b) => a.pvIndex - b.pvIndex);
          resolve({
            cancelled: state.cancelled,
            depth: state.maxDepth,
            bestUci: bestUci || (lines[0] && lines[0].bestUci) || "",
            lines
          });
        };

        const onLine = (line) => {
          const parsed = this._parseInfoLine(line, turnIsWhite);
          if (parsed) {
            state.linesMap.set(parsed.pvIndex, parsed);
            if (parsed.depth > state.maxDepth) state.maxDepth = parsed.depth;
            if (onUpdate && !state.cancelled) {
              const lines = Array.from(state.linesMap.values()).sort((a, b) => a.pvIndex - b.pvIndex);
              onUpdate({ depth: state.maxDepth, lines, bestUci: lines[0] ? lines[0].bestUci : "" });
            }
          } else if (line.startsWith("bestmove ")) {
            const bm = line.split(/\s+/)[1] || "";
            finish(bm === "(none)" ? "" : bm);
          }
        };

        this._listeners.add(onLine);
        this._send("setoption name UCI_Chess960 value " + (chess960 ? "true" : "false"));
        this._send("setoption name UCI_LimitStrength value false");
        this._send("setoption name Skill Level value 20");
        this._send("setoption name MultiPV value " + multiPV);
        this._send("position fen " + fen);

        if (infinite) {
          this._send("go infinite");
        } else if (opts.mode === "depth") {
          this._send("go depth " + depth);
          safetyTimer = setTimeout(() => { this._send("stop"); setTimeout(() => finish(""), 350); }, 18000);
        } else if (opts.mode === "time") {
          this._send("go movetime " + movetime);
          safetyTimer = setTimeout(() => { this._send("stop"); setTimeout(() => finish(""), 350); }, movetime + 3500);
        } else {
          this._send("go depth " + depth + " movetime " + movetime);
          safetyTimer = setTimeout(() => { this._send("stop"); setTimeout(() => finish(""), 350); }, movetime + 3500);
        }
      });
    });
  }

  // Choose an opponent move at the requested Elo strength (1..8), supporting Chess960
  playMove(fen, levelId = 3, opts = {}) {
    const cfg = ELO_LEVELS[Math.max(1, Math.min(8, levelId | 0))] || ELO_LEVELS[3];
    const chess960 = !!opts.chess960;
    const turnIsWhite = (fen.split(" ")[1] || "w") === "w";

    if (this._activeSearch) this.stop();

    return this._enqueue(async () => {
      const st = await this.init();
      if (!st.ok) return null;

      return new Promise((resolve) => {
        const useJitter = cfg.jitter > 0;
        const multiPV = useJitter ? 4 : 1;
        const state = { cancelled: false, linesMap: new Map(), maxDepth: 0 };
        this._activeSearch = state;

        let safetyTimer = null;
        const finish = (bestUci) => {
          if (safetyTimer) clearTimeout(safetyTimer);
          this._listeners.delete(onLine);
          if (this._activeSearch === state) this._activeSearch = null;
          const lines = Array.from(state.linesMap.values()).sort((a, b) => a.pvIndex - b.pvIndex);
          let chosen = bestUci || (lines[0] && lines[0].bestUci) || "";
          if (useJitter && lines.length > 1 && Math.random() < cfg.jitter) {
            const pick = lines[Math.min(lines.length - 1, 1 + Math.floor(Math.random() * (lines.length - 1)))];
            if (pick && pick.bestUci) chosen = pick.bestUci;
          }
          const top = lines[0] || { cp: 0, mate: null, depth: state.maxDepth };
          resolve({ uci: chosen, cp: top.cp, mate: top.mate, depth: state.maxDepth, elo: cfg.elo });
        };

        const onLine = (line) => {
          const parsed = this._parseInfoLine(line, turnIsWhite);
          if (parsed) {
            state.linesMap.set(parsed.pvIndex, parsed);
            if (parsed.depth > state.maxDepth) state.maxDepth = parsed.depth;
          } else if (line.startsWith("bestmove ")) {
            const bm = line.split(/\s+/)[1] || "";
            finish(bm === "(none)" ? "" : bm);
          }
        };

        this._listeners.add(onLine);
        this._send("setoption name UCI_Chess960 value " + (chess960 ? "true" : "false"));
        this._send("setoption name MultiPV value " + multiPV);
        if (cfg.limitElo > 0) {
          this._send("setoption name UCI_LimitStrength value true");
          this._send("setoption name UCI_Elo value " + cfg.limitElo);
        } else {
          this._send("setoption name UCI_LimitStrength value false");
        }
        this._send("setoption name Skill Level value " + cfg.skill);
        this._send("position fen " + fen);
        this._send("go depth " + cfg.depth + " movetime " + cfg.movetime);

        safetyTimer = setTimeout(() => {
          this._send("stop");
          setTimeout(() => finish(""), 350);
        }, cfg.movetime + 3500);
      });
    });
  }
}

export function formatScore(cp, mate) {
  if (mate !== null && mate !== undefined) {
    return (mate > 0 ? "+M" : "-M") + Math.abs(mate);
  }
  const v = (cp || 0) / 100;
  return (v >= 0 ? "+" : "") + v.toFixed(1);
}

export function pvToSan(Chess, fen, uciMoves, maxPlies = 8, chess960 = false) {
  const out = [];
  try {
    const p = new Chess.Position(fen, chess960);
    const n = Math.min(uciMoves.length, maxPlies);
    for (let i = 0; i < n; i++) {
      const m = p.moveFromUCI(uciMoves[i]);
      if (!m) break;
      out.push(p.san(m));
      p.make(m);
    }
  } catch (e) {}
  return out;
}
