// Nebula Chess: Battle — Pro Coach, Analysis Board, Chess960, Tournament, Clocks, Puzzles & Learn Mode
import { StockfishBridge, ELO_LEVELS, formatScore, pvToSan } from "./stockfish-bridge.js";
import { detectOpening } from "./openings.js";
import { LESSONS, LESSON_CATEGORIES } from "./lessons.js";
import { PUZZLES } from "./puzzles.js";
import { chess960Fen, random960Id } from "./chess960.js";
import { validateFen, exportPGN, importPGN } from "./pgn-fen.js";
import { cpToWinPct, computeDangerHighlights, buildCoachRead, gradeMove, calcAccuracy } from "./tactics.js";

const PRO_KEY = "nebulaBattleChess.pro.v1";

const CLOCK_PRESETS = [
  { id: "off",   label: "Off",   min: 0,  inc: 0,  mode: "fischer" },
  { id: "1+0",   label: "1+0",   min: 1,  inc: 0,  mode: "fischer" },
  { id: "2+1",   label: "2+1",   min: 2,  inc: 1,  mode: "fischer" },
  { id: "3+2",   label: "3+2",   min: 3,  inc: 2,  mode: "fischer" },
  { id: "5+0",   label: "5+0",   min: 5,  inc: 0,  mode: "fischer" },
  { id: "10+0",  label: "10+0",  min: 10, inc: 0,  mode: "fischer" },
  { id: "15+10", label: "15+10", min: 15, inc: 10, mode: "fischer" }
];

export function initBattleChessPro(H) {
  const { THREE, scene, sqPos, Chess: C } = H;
  const $ = id => document.getElementById(id);

  // ---- Persistent Pro Settings ----
  const S = {
    coachLevel: "full",        // "off" | "hints" | "full"
    rated: false,              // Rated / Pro mode (disables undo, hints, eval)
    tournament: false,         // Tournament mode (instant moves, classic board, no hints/grades, premoves on)
    autoQueen: false,          // Auto-queen promotion toggle
    dangerMine: true,          // Highlight my pieces in danger
    dangerOpp: true,           // Highlight opponent pieces I can win
    engineOn: true,            // Analysis engine on/off
    analysisMode: "auto",      // "auto" | "depth" | "time" | "infinite"
    analysisDepth: 14,
    analysisTime: 1000,        // ms
    analysisBoard: false,      // Free move entry + variations
    drawerOpen: false,
    activeTab: "coach",
    clockPreset: "off",
    clockMin: 5,
    clockInc: 0,
    clockType: "fischer",      // "fischer" | "bronstein"
    chess960: false,
    chess960Id: 518,
    doneLessons: {},
    donePuzzles: {},
    puzzleStreak: 0
  };

  try {
    const raw = JSON.parse(localStorage.getItem(PRO_KEY) || "null");
    if (raw && typeof raw === "object") Object.assign(S, raw);
  } catch (e) {}
  function savePro() {
    try { localStorage.setItem(PRO_KEY, JSON.stringify(S)); } catch (e) {}
  }

  // ---- Runtime State ----
  const sf = new StockfishBridge("./engine/stockfish-18-lite-single.js");
  let engineStatus = "loading"; // "loading" | "stockfish" | "fallback"
  let lastAnalysis = null;      // { fen, depth, bestUci, lines: [...] }
  let prevAnalysisForGrade = null; // analysis before the latest move was played
  let moveGrades = [];          // parallel to history: { label, symbol, nag, cls, loss, acc, bestUci, bestSan, cp, mate }
  let variations = {};          // key: plyIndex -> [ { sans: [], moves: [], fenAfter } ]
  let activeVar = null;         // currently viewing a variation branch or null
  let viewPly = null;           // null = live, number 0..history.length = replay ply
  let startFen = C.START;
  let premove = null;           // { from, to } queued during opponent's turn
  let hintArrow = null;         // { from, to, color }
  let betterArrow = null;       // { from, to, color }
  let lastCoachRead = "";
  let reviewRunning = false;
  let reviewReport = null;
  let activeLesson = null;      // { lesson, stepIdx }
  let activePuzzle = null;      // { puzzle, stepIdx }
  let learnSubTab = "learn";    // "learn" | "puzzles"
  let learnCat = "pieces";
  let savedBoardTheme = null;
  let savedBattlesBeforeTourney = null;

  // Clocks runtime
  const CLK = {
    enabled: false,
    ms: [300000, 300000],
    incMs: 0,
    type: "fischer",
    running: false,
    turnStartMs: 0,
    lastTick: 0,
    timer: null
  };

  // ---- 3D Board Overlays (Arrows, Danger Rings, Premove Highlights) ----
  const overlayG = new THREE.Group();
  overlayG.name = "pro-overlays";
  scene.add(overlayG);

  const dangerRings = [];
  const dangerGeo = new THREE.RingGeometry(0.36, 0.46, 36);
  dangerGeo.rotateX(-Math.PI / 2);
  for (let s = 0; s < 120; s++) {
    if (s & 0x88) continue;
    const p = sqPos(s);
    const m = new THREE.Mesh(
      dangerGeo,
      new THREE.MeshBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    m.position.set(p.x, 0.018, p.z);
    m.visible = false;
    overlayG.add(m);
    dangerRings[s] = m;
  }

  const premoveSquares = [];
  const pmGeo = new THREE.PlaneGeometry(0.94, 0.94);
  pmGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 2; i++) {
    const m = new THREE.Mesh(
      pmGeo,
      new THREE.MeshBasicMaterial({ color: 0xb066ff, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    m.position.y = 0.008;
    m.visible = false;
    overlayG.add(m);
    premoveSquares.push(m);
  }

  const arrowGroup = new THREE.Group();
  overlayG.add(arrowGroup);

  function buildArrowMesh(fromSq, toSq, colorHex, yOffset = 0.05) {
    const a = sqPos(fromSq), b = sqPos(toSq);
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return null;
    const g = new THREE.Group();
    const headLen = Math.min(0.42, len * 0.42);
    const shaftLen = Math.max(0.05, len - headLen);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const shaftGeo = new THREE.PlaneGeometry(0.16, shaftLen);
    shaftGeo.rotateX(-Math.PI / 2);
    const shaft = new THREE.Mesh(shaftGeo, mat);
    shaft.position.set(0, yOffset, -shaftLen / 2);
    g.add(shaft);

    const headGeo = new THREE.ConeGeometry(0.24, headLen, 4);
    headGeo.rotateX(-Math.PI / 2);
    const head = new THREE.Mesh(headGeo, mat);
    head.scale.set(1, 0.12, 1);
    head.position.set(0, yOffset + 0.002, -(shaftLen + headLen * 0.45));
    g.add(head);

    g.position.set(a.x, 0, a.z);
    g.rotation.y = Math.atan2(-dx, -dz);
    return g;
  }

  function render3DOverlays() {
    // Clear arrows
    while (arrowGroup.children.length) arrowGroup.remove(arrowGroup.children[0]);
    const allowAssist = isAssistAllowed();

    if (allowAssist && hintArrow) {
      const m = buildArrowMesh(hintArrow.from, hintArrow.to, hintArrow.color || 0x00e5ff, 0.055);
      if (m) arrowGroup.add(m);
    }
    if (allowAssist && betterArrow) {
      const m = buildArrowMesh(betterArrow.from, betterArrow.to, betterArrow.color || 0xffc83d, 0.068);
      if (m) arrowGroup.add(m);
    }

    // Danger rings
    for (let s = 0; s < 120; s++) if (dangerRings[s]) dangerRings[s].visible = false;
    if (allowAssist && S.coachLevel !== "off" && !activeLesson && !activePuzzle && (S.dangerMine || S.dangerOpp)) {
      const pos = H.getPos();
      const mySide = H.G.mode === "cpu" ? H.G.human : pos.turn;
      const { myDanger, oppTargets } = computeDangerHighlights(C, pos, mySide);
      if (S.dangerMine) {
        for (const d of myDanger) {
          if (dangerRings[d.sq]) {
            dangerRings[d.sq].material.color.set(0xff3b5c);
            dangerRings[d.sq].visible = true;
          }
        }
      }
      if (S.dangerOpp) {
        for (const t of oppTargets) {
          if (dangerRings[t.sq]) {
            dangerRings[t.sq].material.color.set(0x2ee6a6);
            dangerRings[t.sq].visible = true;
          }
        }
      }
    }

    // Premove highlight
    if (premove) {
      const pa = sqPos(premove.from), pb = sqPos(premove.to);
      premoveSquares[0].position.set(pa.x, 0.008, pa.z); premoveSquares[0].visible = true;
      premoveSquares[1].position.set(pb.x, 0.008, pb.z); premoveSquares[1].visible = true;
    } else {
      premoveSquares[0].visible = false;
      premoveSquares[1].visible = false;
    }
  }

  // ---- Online Room Fair-Play Guard ----
  function isOnlineActive() {
    const info = window.BC_room && window.BC_room.info ? window.BC_room.info() : null;
    return !!(info && info.code);
  }
  function isOnlineTrainingApproved() {
    const info = window.BC_room && window.BC_room.info ? window.BC_room.info() : null;
    return !!(info && info.training);
  }
  function isOnlineLocked() {
    if (!isOnlineActive()) return false;
    if (H.getOver()) return false; // Post-game review unlocked!
    if (isOnlineTrainingApproved()) return false; // Both players opted into Training Room
    return true;
  }
  function isAssistAllowed() {
    if (S.rated || S.tournament) return false;
    if (isOnlineLocked()) return false;
    return true;
  }

  // ---- Clocks (Fischer Increment + Bronstein Delay) ----
  function formatClock(ms) {
    const clamped = Math.max(0, ms);
    const totalSec = Math.ceil(clamped / 1000);
    if (clamped < 10000) {
      return (clamped / 1000).toFixed(1) + "s";
    }
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return m + ":" + String(s).padStart(2, "0");
  }

  function setupClocks(presetId, customMin, customInc, clockType) {
    S.clockPreset = presetId;
    S.clockType = clockType || S.clockType || "fischer";
    const p = CLOCK_PRESETS.find(x => x.id === presetId);
    if (presetId === "off") {
      CLK.enabled = false;
      CLK.running = false;
      if (CLK.timer) { clearInterval(CLK.timer); CLK.timer = null; }
    } else {
      const mins = p ? p.min : Math.max(0.5, Number(customMin) || 5);
      const inc = p ? p.inc : Math.max(0, Number(customInc) || 0);
      S.clockMin = mins;
      S.clockInc = inc;
      CLK.enabled = true;
      CLK.ms = [Math.round(mins * 60000), Math.round(mins * 60000)];
      CLK.incMs = Math.round(inc * 1000);
      CLK.type = S.clockType;
      CLK.running = false;
      CLK.turnStartMs = CLK.ms[0];
      CLK.lastTick = performance.now();
      ensureClockTimer();
    }
    savePro();
    renderClockUI();
  }

  function ensureClockTimer() {
    if (CLK.timer) clearInterval(CLK.timer);
    CLK.timer = setInterval(() => {
      if (!CLK.enabled || !CLK.running || H.getOver() || S.analysisBoard || activeLesson || activePuzzle) return;
      const now = performance.now();
      const dt = now - CLK.lastTick;
      CLK.lastTick = now;
      const turn = H.getPos().turn;
      CLK.ms[turn] -= dt;
      if (CLK.ms[turn] <= 0) {
        CLK.ms[turn] = 0;
        CLK.running = false;
        const winner = turn === 0 ? "0-1" : "1-0";
        H.triggerTimeout(winner);
      }
      renderClockUI();
    }, 100);
  }

  function onClockMoveComplete(moverSide) {
    if (!CLK.enabled || S.analysisBoard || activeLesson || activePuzzle) return;
    const now = performance.now();
    if (CLK.running) {
      const dt = now - CLK.lastTick;
      CLK.ms[moverSide] = Math.max(0, CLK.ms[moverSide] - dt);
      if (CLK.incMs > 0) {
        if (CLK.type === "fischer") {
          CLK.ms[moverSide] += CLK.incMs;
        } else {
          // Bronstein delay: refund up to incMs of time spent on this move (never exceeds turnStartMs)
          const spent = Math.max(0, CLK.turnStartMs - CLK.ms[moverSide]);
          CLK.ms[moverSide] += Math.min(spent, CLK.incMs);
        }
      }
    }
    CLK.running = !H.getOver();
    CLK.lastTick = now;
    const nextSide = moverSide ^ 1;
    CLK.turnStartMs = CLK.ms[nextSide];
    renderClockUI();
  }

  function renderClockUI() {
    const viewSide = H.getViewSide();
    const topSide = viewSide ^ 1;
    const botSide = viewSide;
    const curTurn = H.getPos().turn;
    const over = !!H.getOver();

    for (const [barId, side] of [["pTop", topSide], ["pBot", botSide]]) {
      const bar = $(barId);
      if (!bar) continue;
      let el = bar.querySelector(".pro-clock");
      if (!CLK.enabled) {
        if (el) el.remove();
        continue;
      }
      if (!el) {
        el = document.createElement("span");
        el.className = "pro-clock";
        bar.appendChild(el);
      }
      el.textContent = formatClock(CLK.ms[side]);
      el.classList.toggle("active", !over && CLK.running && curTurn === side);
      el.classList.toggle("low", !over && CLK.ms[side] < 20000);
    }
  }

  // ---- Tournament Mode (instant moves, classic clean board, no hints/grades) ----
  function applyTournamentMode(on) {
    S.tournament = !!on;
    if (on) {
      if (savedBattlesBeforeTourney === null) savedBattlesBeforeTourney = H.G.battles;
      H.G.battles = false;
      if (!savedBoardTheme && H.boardMats) {
        savedBoardTheme = {
          lc: H.boardMats.light.color.getHex(), le: H.boardMats.light.emissive.getHex(), li: H.boardMats.light.emissiveIntensity,
          dc: H.boardMats.dark.color.getHex(),  de: H.boardMats.dark.emissive.getHex(),  di: H.boardMats.dark.emissiveIntensity
        };
      }
      if (H.boardMats) {
        // Crisp classic tournament board (warm ivory-slate & deep slate-navy, minimal bloom)
        H.boardMats.light.color.setHex(0xd8dfea);
        H.boardMats.light.emissive.setHex(0x101828);
        H.boardMats.light.emissiveIntensity = 0.15;
        H.boardMats.dark.color.setHex(0x3a4f73);
        H.boardMats.dark.emissive.setHex(0x080d1a);
        H.boardMats.dark.emissiveIntensity = 0.12;
      }
      hintArrow = null;
      betterArrow = null;
      hideCoachBanner();
    } else {
      if (savedBattlesBeforeTourney !== null) {
        H.G.battles = savedBattlesBeforeTourney;
        savedBattlesBeforeTourney = null;
      }
      if (savedBoardTheme && H.boardMats) {
        H.boardMats.light.color.setHex(savedBoardTheme.lc);
        H.boardMats.light.emissive.setHex(savedBoardTheme.le);
        H.boardMats.light.emissiveIntensity = savedBoardTheme.li;
        H.boardMats.dark.color.setHex(savedBoardTheme.dc);
        H.boardMats.dark.emissive.setHex(savedBoardTheme.de);
        H.boardMats.dark.emissiveIntensity = savedBoardTheme.di;
      }
    }
    H.save();
    H.renderButtons();
    savePro();
    render3DOverlays();
    renderEvalBar();
    renderProPanel();
  }

  // ---- Eval Bar ----
  function renderEvalBar() {
    const wrap = $("proEvalWrap");
    if (!wrap) return;
    const show = isAssistAllowed() && (S.coachLevel === "full" || S.drawerOpen || S.analysisBoard) && !activeLesson;
    wrap.hidden = !show;
    if (!show) return;
    wrap.classList.toggle("flipped", H.getViewSide() === 1);
    const top = lastAnalysis && lastAnalysis.lines && lastAnalysis.lines[0];
    const pct = top ? cpToWinPct(top.cp, top.mate) : 50;
    $("proEvalFill").style.height = Math.max(4, Math.min(96, pct)).toFixed(1) + "%";
    $("proEvalLabel").textContent = top ? formatScore(top.cp, top.mate) : "0.0";
  }

  // ---- Floating Coach Banner ----
  function showCoachBanner(text, tag = "COACH'S READ") {
    const b = $("proCoachBanner");
    if (!b || !isAssistAllowed()) return;
    b.querySelector(".cb-tag").textContent = tag;
    b.querySelector(".cb-text").textContent = text;
    b.hidden = false;
  }
  function hideCoachBanner() {
    const b = $("proCoachBanner");
    if (b) b.hidden = true;
  }

  // ---- Live Analysis ----
  let analyzeSeq = 0;
  async function runLiveAnalysis(opts = {}) {
    if (!S.engineOn && !opts.force) return;
    if (isOnlineLocked() && !opts.force) return;
    if (S.rated || S.tournament) return;
    if (H.getOver() && !opts.force) return;

    const pos = H.getPos();
    const fen = pos.fen();
    const seq = ++analyzeSeq;
    const is960 = !!pos.chess960;

    const mode = opts.infinite ? "infinite" : S.analysisMode;
    const res = await sf.analyze(fen, {
      multiPV: 3,
      depth: opts.depth || S.analysisDepth || 14,
      movetime: opts.movetime || S.analysisTime || 900,
      infinite: mode === "infinite",
      mode: mode === "auto" ? "auto" : mode,
      chess960: is960,
      onUpdate: (upd) => {
        if (seq !== analyzeSeq) return;
        lastAnalysis = { fen, ...upd };
        renderEvalBar();
        renderAnalysisLines();
      }
    });

    if (!res || res.cancelled || seq !== analyzeSeq) return;
    lastAnalysis = { fen, ...res };
    renderEvalBar();
    renderAnalysisLines();

    if (opts.showHint && res.bestUci) {
      applyHintFromUci(res.bestUci, res.lines[0]);
    }
  }

  function applyHintFromUci(uci, lineInfo) {
    if (!isAssistAllowed()) return;
    const pos = H.getPos();
    const m = pos.moveFromUCI(uci);
    if (!m) return;
    hintArrow = { from: C.mFrom(m), to: C.mTo(m), color: 0x00e5ff };
    const prevTop = prevAnalysisForGrade && prevAnalysisForGrade.lines && prevAnalysisForGrade.lines[0];
    const moverSide = pos.turn;
    const prevForMover = prevTop ? { cp: moverSide === 0 ? prevTop.cp : -prevTop.cp, mate: prevTop.mate !== null ? (moverSide === 0 ? prevTop.mate : -prevTop.mate) : null } : null;
    lastCoachRead = buildCoachRead(C, pos, m, lineInfo, prevForMover);
    render3DOverlays();
    showCoachBanner(lastCoachRead.replace(/^Coach's read:\s*/i, ""), "COACH'S READ");
    renderProPanel();
  }

  async function requestHint() {
    if (!isAssistAllowed()) {
      showCoachBanner("Hints are disabled in Rated / Tournament / Online mode.", "LOCKED");
      return;
    }
    if (activeLesson) {
      const step = activeLesson.lesson.steps[activeLesson.stepIdx];
      if (step && step.accept[0]) {
        const m = H.getPos().moveFromUCI(step.accept[0]);
        if (m) { hintArrow = { from: C.mFrom(m), to: C.mTo(m), color: 0x00e5ff }; render3DOverlays(); }
        showCoachBanner(step.hint, "LESSON HINT");
      }
      return;
    }
    if (activePuzzle) {
      const uci = activePuzzle.puzzle.moves[activePuzzle.stepIdx];
      if (uci) {
        const m = H.getPos().moveFromUCI(uci);
        if (m) { hintArrow = { from: C.mFrom(m), to: C.mTo(m), color: 0x00e5ff }; render3DOverlays(); }
        showCoachBanner(activePuzzle.puzzle.hint, "PUZZLE HINT");
      }
      return;
    }

    const fen = H.getPos().fen();
    if (lastAnalysis && lastAnalysis.fen === fen && lastAnalysis.bestUci) {
      applyHintFromUci(lastAnalysis.bestUci, lastAnalysis.lines[0]);
      return;
    }
    showCoachBanner("Analyzing best move…", "COACH");
    await runLiveAnalysis({ force: true, showHint: true, depth: 12, movetime: 650 });
  }

  // ---- Move Grading ----
  async function gradeLastMove(plyIndex, fenBefore, move, moverSide, matDelta) {
    if (!isAssistAllowed() || S.coachLevel === "off" || activeLesson || activePuzzle) return;
    const is960 = !!H.getPos().chess960;

    let before = (prevAnalysisForGrade && prevAnalysisForGrade.fen === fenBefore && prevAnalysisForGrade.lines && prevAnalysisForGrade.lines.length)
      ? prevAnalysisForGrade
      : await sf.analyze(fenBefore, { multiPV: 2, depth: 10, movetime: 420, chess960: is960, noCancel: true });

    const fenAfter = H.getPos().fen();
    const after = await sf.analyze(fenAfter, { multiPV: 1, depth: 10, movetime: 420, chess960: is960, noCancel: true });
    if (!before || !before.lines || !before.lines.length || !after || !after.lines || !after.lines.length) return;

    const bestLine = before.lines[0];
    const secLine = before.lines[1] || null;
    const afterLine = after.lines[0];

    const posB = new C.Position(fenBefore, is960);
    const bestM = posB.moveFromUCI(bestLine.bestUci);
    const bestSan = bestM ? posB.san(bestM) : bestLine.bestUci;
    const playedUci = posB.uci ? posB.uci(move) : C.toUCI(move);

    const g = gradeMove({
      moverSide,
      bestEvalBefore: { cp: bestLine.cp, mate: bestLine.mate, uci: bestLine.bestUci, san: bestSan },
      secondEvalBefore: secLine ? { cp: secLine.cp, mate: secLine.mate } : null,
      evalAfter: { cp: afterLine.cp, mate: afterLine.mate },
      playedUci,
      materialDeltaForMover: matDelta
    });

    moveGrades[plyIndex] = { ...g, bestUci: bestLine.bestUci, bestSan, cp: afterLine.cp, mate: afterLine.mate, moverSide };

    if (S.coachLevel === "full" && (g.label === "Blunder" || g.label === "Mistake" || g.label === "Inaccuracy")) {
      showCoachBanner(g.label + " (" + g.symbol + ") — Better was " + bestSan + ".", "MOVE GRADE");
    } else if (S.coachLevel === "full" && (g.label === "Brilliant" || g.label === "Great")) {
      showCoachBanner(g.label + " move (" + g.symbol + ")!", "MOVE GRADE");
    }
    renderProPanel();
  }

  // ---- Post-Game Full Review ----
  async function runFullGameReview() {
    if (reviewRunning) return;
    const hist = H.getHistory();
    if (!hist.length) return;
    reviewRunning = true;
    reviewReport = null;
    renderProPanel();

    const is960 = !!H.getPos().chess960;
    const p = new C.Position(startFen, is960);
    const evals = []; // evals[i] = analysis BEFORE ply i (so evals.length === hist.length + 1)
    const progEl = $("proRevProg");

    for (let i = 0; i <= hist.length; i++) {
      if (progEl) progEl.textContent = "Analyzing move " + i + " / " + hist.length + "…";
      const res = await sf.analyze(p.fen(), { multiPV: 2, depth: 10, movetime: 280, chess960: is960, noCancel: true });
      evals.push(res && res.lines && res.lines.length ? res : { lines: [{ cp: 0, mate: null, bestUci: "" }] });
      if (i < hist.length) p.make(hist[i]);
    }

    // Compute grades & key moments
    const p2 = new C.Position(startFen, is960);
    const whiteGrades = [], blackGrades = [], moments = [];
    const counts = { Brilliant: 0, Great: 0, Best: 0, Good: 0, Inaccuracy: 0, Mistake: 0, Blunder: 0 };

    for (let i = 0; i < hist.length; i++) {
      const m = hist[i];
      const moverSide = p2.turn;
      const before = evals[i].lines[0];
      const sec = evals[i].lines[1] || null;
      const after = evals[i + 1].lines[0];
      const bestM = p2.moveFromUCI(before.bestUci);
      const bestSan = bestM ? p2.san(bestM) : before.bestUci;
      const san = H.getSans()[i] || p2.san(m);
      const playedUci = p2.uci ? p2.uci(m) : C.toUCI(m);
      const fenBefore = p2.fen();

      // Simple material delta for Brilliant detection
      const cap = p2.b[C.mTo(m)];
      const matDelta = cap ? ([0,1,3,3,5,9,0][cap & 7] || 0) : 0;
      p2.make(m);

      const g = gradeMove({
        moverSide,
        bestEvalBefore: { cp: before.cp, mate: before.mate, uci: before.bestUci, san: bestSan },
        secondEvalBefore: sec ? { cp: sec.cp, mate: sec.mate } : null,
        evalAfter: { cp: after.cp, mate: after.mate },
        playedUci,
        materialDeltaForMover: matDelta
      });
      const rec = { ...g, ply: i, san, bestUci: before.bestUci, bestSan, cp: after.cp, mate: after.mate, moverSide, fenBefore };
      moveGrades[i] = rec;
      counts[g.label] = (counts[g.label] || 0) + 1;
      if (moverSide === 0) whiteGrades.push(rec); else blackGrades.push(rec);
      if (g.label === "Blunder" || g.label === "Mistake" || g.label === "Brilliant" || g.label === "Great") {
        moments.push(rec);
      }
    }

    reviewReport = {
      whiteAcc: calcAccuracy(whiteGrades),
      blackAcc: calcAccuracy(blackGrades),
      counts,
      moments,
      evalSeries: evals.map(e => cpToWinPct(e.lines[0].cp, e.lines[0].mate))
    };
    reviewRunning = false;
    renderProPanel();
  }

  // ---- Replay / Navigation (Clickable SAN list & Arrow Keys) ----
  function jumpToPly(targetPly) {
    const hist = H.getHistory();
    const clamped = Math.max(0, Math.min(hist.length, targetPly));
    if (clamped === hist.length && !activeVar) {
      viewPly = null;
      $("proReplayBanner").hidden = true;
      H.restoreLivePosition();
    } else {
      viewPly = clamped;
      const p = new C.Position(startFen, !!H.getPos().chess960);
      for (let i = 0; i < clamped; i++) p.make(hist[i]);
      H.displaySnapshotPosition(p);
      $("proReplayBanner").hidden = false;
      $("proReplayTxt").textContent = "Viewing move " + clamped + " / " + hist.length;
    }
    hintArrow = null;
    betterArrow = null;
    render3DOverlays();
    renderProPanel();
    if (S.engineOn && isAssistAllowed()) runLiveAnalysis();
  }

  function retryFromPly(plyIdx) {
    const hist = H.getHistory();
    const keep = hist.slice(0, plyIdx);
    const is960 = !!H.getPos().chess960;
    const p = new C.Position(startFen, is960);
    const newSans = [];
    for (const m of keep) { newSans.push(p.san(m)); p.make(m); }
    viewPly = null;
    $("proReplayBanner").hidden = true;
    moveGrades = moveGrades.slice(0, plyIdx);
    H.loadGameState(p, keep, newSans, { mode: "cpu", human: p.turn });
    showCoachBanner("Retrying from move " + (Math.floor(plyIdx / 2) + 1) + " — find the better move!", "RETRY");
    renderProPanel();
  }

  // ---- Learn Mode & Puzzles ----
  function startLesson(lesson) {
    activePuzzle = null;
    activeLesson = { lesson, stepIdx: 0 };
    S.analysisBoard = false;
    viewPly = null;
    startFen = lesson.fen;
    const p = new C.Position(lesson.fen, false);
    H.loadGameState(p, [], [], { mode: "two", human: p.turn });
    hintArrow = null; betterArrow = null;
    showCoachBanner(lesson.intro, "LEARN: " + lesson.title.toUpperCase());
    render3DOverlays();
    renderProPanel();
  }

  function startPuzzle(pz) {
    activeLesson = null;
    activePuzzle = { puzzle: pz, stepIdx: 0 };
    S.analysisBoard = false;
    viewPly = null;
    startFen = pz.fen;
    const p = new C.Position(pz.fen, false);
    H.loadGameState(p, [], [], { mode: "two", human: p.turn });
    hintArrow = null; betterArrow = null;
    showCoachBanner(pz.theme + " (Rating " + pz.rating + ") — Find the winning move!", "PUZZLE");
    render3DOverlays();
    renderProPanel();
  }

  function checkLearnOrPuzzleMove(uciPlayed) {
    if (activeLesson) {
      const { lesson, stepIdx } = activeLesson;
      const step = lesson.steps[stepIdx];
      if (!step) return;
      if (step.accept.includes(uciPlayed)) {
        hintArrow = null;
        showCoachBanner(step.success, "GREAT JOB!");
        H.SFX.fanfare();
        if (step.reply) {
          setTimeout(() => {
            const rm = H.getPos().moveFromUCI(step.reply);
            if (rm) H.doMove(rm, { internalReply: true });
          }, 420);
        }
        activeLesson.stepIdx++;
        if (activeLesson.stepIdx >= lesson.steps.length) {
          S.doneLessons[lesson.id] = true;
          savePro();
        }
        renderProPanel();
      } else {
        showCoachBanner("Not quite! Try again — or tap Hint for a guiding arrow.", "TRY AGAIN");
        setTimeout(() => H.undoSingleSilent(), 450);
      }
      return;
    }

    if (activePuzzle) {
      const { puzzle, stepIdx } = activePuzzle;
      const expected = puzzle.moves[stepIdx];
      if (uciPlayed === expected) {
        hintArrow = null;
        activePuzzle.stepIdx++;
        if (activePuzzle.stepIdx >= puzzle.moves.length) {
          S.donePuzzles[puzzle.id] = true;
          S.puzzleStreak = (S.puzzleStreak || 0) + 1;
          savePro();
          H.SFX.fanfare();
          showCoachBanner("Puzzle solved! Streak: " + S.puzzleStreak + " 🔥", "SOLVED");
          renderProPanel();
        } else {
          const replyUci = puzzle.moves[activePuzzle.stepIdx];
          activePuzzle.stepIdx++;
          showCoachBanner("Correct! Keep going…", "PUZZLE");
          setTimeout(() => {
            const rm = H.getPos().moveFromUCI(replyUci);
            if (rm) H.doMove(rm, { internalReply: true });
          }, 420);
        }
      } else {
        S.puzzleStreak = 0;
        savePro();
        showCoachBanner("That wasn't the best move — undo & try again, or tap Hint!", "PUZZLE");
        setTimeout(() => H.undoSingleSilent(), 450);
        renderProPanel();
      }
    }
  }

  // ---- Build DOM UI ----
  function buildDOM() {
    // 1. Eval bar
    const evalWrap = document.createElement("div");
    evalWrap.id = "proEvalWrap";
    evalWrap.innerHTML = '<div id="proEvalFill"></div><div id="proEvalLabel">0.0</div>';
    document.body.appendChild(evalWrap);

    // 2. Floating Coach's Read banner
    const banner = document.createElement("div");
    banner.id = "proCoachBanner";
    banner.hidden = true;
    banner.innerHTML = '<span class="cb-tag">COACH&#39;S READ</span><span class="cb-text"></span><button class="cb-close" aria-label="Close">×</button>';
    banner.querySelector(".cb-close").onclick = () => { banner.hidden = true; };
    document.body.appendChild(banner);

    // 3. Replay banner
    const rep = document.createElement("div");
    rep.id = "proReplayBanner";
    rep.hidden = true;
    rep.innerHTML = '<span id="proReplayTxt">Viewing move</span><button class="pro-btn gold" id="proBackLive" style="padding:2px 8px;font-size:11px">Back to live</button>';
    document.body.appendChild(rep);
    $("proBackLive").onclick = () => { activeVar = null; jumpToPly(H.getHistory().length); };

    // 4. Pro Sidebar / Bottom Sheet
    const drawer = document.createElement("aside");
    drawer.id = "proDrawer";
    if (!S.drawerOpen) drawer.classList.add("collapsed");
    drawer.innerHTML = `
      <div class="pro-head">
        <div class="pro-title">PRO <span>COACH</span></div>
        <span class="pro-engine-pill" id="proEngPill">Stockfish 18…</span>
        <div class="pro-row" style="gap:2px">
          <button class="pro-x" id="proAboutBtn" title="About & Shortcuts">?</button>
          <button class="pro-x" id="proCloseBtn" aria-label="Close panel">×</button>
        </div>
      </div>
      <div class="pro-tabs" id="proTabs">
        <button data-t="coach">Coach</button>
        <button data-t="analysis">Analysis</button>
        <button data-t="play">960/Clock</button>
        <button data-t="review">Review</button>
        <button data-t="learn">Learn</button>
      </div>
      <div class="pro-body">
        <div class="pro-pane" id="pane-coach"></div>
        <div class="pro-pane" id="pane-analysis" hidden></div>
        <div class="pro-pane" id="pane-play" hidden></div>
        <div class="pro-pane" id="pane-review" hidden></div>
        <div class="pro-pane" id="pane-learn" hidden></div>
      </div>
    `;
    document.body.appendChild(drawer);

    $("proCloseBtn").onclick = () => toggleDrawer(false);
    $("proAboutBtn").onclick = () => openAboutModal();
    $("proTabs").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-t]");
      if (!b) return;
      S.activeTab = b.dataset.t;
      savePro();
      renderProPanel();
    });

    // 5. About & Keyboard Shortcuts Modal
    const about = document.createElement("div");
    about.id = "proAboutDlg";
    about.className = "overlay";
    about.hidden = true;
    about.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-label="About & Keyboard Shortcuts" style="max-width:460px;text-align:left">
        <h3 style="color:var(--cyan);text-shadow:0 0 12px rgba(0,229,255,.5)">NEBULA CHESS: BATTLE PRO</h3>
        <p style="font-size:12.5px;color:var(--dim);margin:6px 0">
          Created by <b style="color:var(--gold)">Jay Vallea · Master Nebula</b>. Powered by
          <b style="color:var(--cyan)">Stockfish 18 Lite Single-Threaded WASM</b> (Another Intelligence engine running locally in a Web Worker — zero server tracking).
        </p>
        <p style="font-size:11.5px;color:var(--dim);margin:6px 0">
          <b>Licenses & Credits:</b><br>
          • Stockfish 18 &amp; Stockfish.js: GNU General Public License v3 (<a href="./engine/LICENSE" target="_blank" rel="noopener">engine/LICENSE</a>, <a href="https://github.com/official-stockfish/Stockfish" target="_blank" rel="noopener">Stockfish</a>).<br>
          • 10 original tactical puzzles, each verified legal.
        </p>
        <div style="font-size:11.5px;color:var(--text);background:rgba(5,8,22,.75);border:1px solid rgba(0,229,255,.25);border-radius:10px;padding:8px 10px;margin:8px 0">
          <div style="color:var(--gold);font-weight:800;margin-bottom:4px">KEYBOARD SHORTCUTS</div>
          <div><b>H</b> — Best-move Hint &amp; Coach's Read</div>
          <div><b>Z / Ctrl+Z</b> — Undo / Take-back</div>
          <div><b>F</b> — Flip board</div>
          <div><b>← / → / Home / End</b> — Step through move history</div>
          <div><b>P</b> — Toggle Pro Coach panel</div>
          <div><b>L</b> — Open Learn Mode</div>
          <div><b>T</b> — Toggle Tournament Mode</div>
          <div><b>Space</b> — Skip battle animation</div>
          <div><b>Esc</b> — Deselect / Cancel premove / Close dialog</div>
        </div>
        <div class="row" style="margin-top:12px"><button class="btn gold" id="proAboutClose">Close</button></div>
      </div>
    `;
    document.body.appendChild(about);
    $("proAboutClose").onclick = () => { about.hidden = true; };

    // 6. Add quick HUD buttons in bottom .row
    const row = document.querySelector(".hud.bottom .row");
    if (row) {
      const addBtn = (id, label, cls, onClick) => {
        const b = document.createElement("button");
        b.id = id;
        b.className = "btn" + (cls ? " " + cls : "");
        b.textContent = label;
        b.onclick = onClick;
        row.appendChild(b);
        return b;
      };
      addBtn("bHint", "Hint", "", () => requestHint());
      addBtn("bCoach", "Coach: Full", "", () => {
        const order = ["off", "hints", "full"];
        S.coachLevel = order[(order.indexOf(S.coachLevel) + 1) % 3];
        savePro();
        render3DOverlays();
        renderEvalBar();
        renderProPanel();
      });
      addBtn("bTourney", "Tournament", "", () => applyTournamentMode(!S.tournament));
      addBtn("bLearn", "Learn", "", () => {
        S.activeTab = "learn";
        toggleDrawer(true);
      });
      addBtn("bPro", "Pro Panel", "gold", () => toggleDrawer(!S.drawerOpen));
    }
  }

  function openAboutModal() {
    $("proAboutDlg").hidden = false;
  }

  function toggleDrawer(open) {
    S.drawerOpen = !!open;
    savePro();
    const d = $("proDrawer");
    if (d) d.classList.toggle("collapsed", !S.drawerOpen);
    renderEvalBar();
    renderProPanel();
  }

  // ---- Render Tabs ----
  function renderProPanel() {
    // Update quick HUD buttons
    const bc = $("bCoach");
    if (bc) bc.textContent = "Coach: " + (S.coachLevel === "off" ? "Off" : S.coachLevel === "hints" ? "Hints" : "Full");
    const bt = $("bTourney");
    if (bt) {
      bt.textContent = S.tournament ? "Tournament: On" : "Tournament";
      bt.classList.toggle("gold", S.tournament);
    }
    const bh = $("bHint");
    if (bh) bh.disabled = !isAssistAllowed();

    // Update engine pill
    const pill = $("proEngPill");
    if (pill) {
      pill.textContent = engineStatus === "stockfish" ? "Stockfish 18 WASM" : engineStatus === "fallback" ? "JS Engine (Fallback)" : "Loading SF18…";
    }

    // Highlight active tab
    const tabs = $("proTabs");
    if (tabs) {
      for (const b of tabs.querySelectorAll("button[data-t]")) {
        b.classList.toggle("on", b.dataset.t === S.activeTab);
      }
    }
    for (const id of ["coach", "analysis", "play", "review", "learn"]) {
      const p = $("pane-" + id);
      if (p) p.hidden = id !== S.activeTab;
    }

    if (S.activeTab === "coach") renderCoachPane();
    else if (S.activeTab === "analysis") renderAnalysisPane();
    else if (S.activeTab === "play") renderPlayPane();
    else if (S.activeTab === "review") renderReviewPane();
    else if (S.activeTab === "learn") renderLearnPane();
  }

  function renderCoachPane() {
    const pane = $("pane-coach");
    if (!pane) return;
    const onlineLocked = isOnlineLocked();
    const onlineActive = isOnlineActive();
    const lastIdx = H.getHistory().length - 1;
    const lastG = lastIdx >= 0 ? moveGrades[lastIdx] : null;
    const lastSan = lastIdx >= 0 ? H.getSans()[lastIdx] : "";

    let html = "";
    if (onlineActive) {
      html += `<div class="online-lock">
        <b>Online Room Fair-Play Guard:</b> ${onlineLocked
          ? "Live coaching &amp; hints are disabled so nobody can cheat. Post-Game Review unlocks automatically when the game ends, or both players can opt into Training Room."
          : (H.getOver() ? "Game finished — Post-Game Review is unlocked!" : "Training Room active (both players opted in).")}
        <div class="pro-row" style="margin-top:6px">
          <button class="pro-btn gold" id="proTrainToggle">${isOnlineTrainingApproved() ? "Training Room: ON" : "Request Training Room"}</button>
          ${H.getOver() ? '<button class="pro-btn" id="proGoReview">Open Post-Game Review</button>' : ""}
        </div>
      </div>`;
    }

    html += `
      <div class="pro-card">
        <h4>Coach Level <span class="gold-sub">Saved</span></h4>
        <div class="pro-seg" id="segCoachLvl">
          <button data-v="off" class="${S.coachLevel==='off'?'on':''}">Off</button>
          <button data-v="hints" class="${S.coachLevel==='hints'?'on':''}">Hints</button>
          <button data-v="full" class="${S.coachLevel==='full'?'on':''}">Full</button>
        </div>
      </div>

      <div class="pro-card">
        <h4>Match Mode</h4>
        <div class="pro-seg" id="segMatchMode">
          <button data-v="casual" class="${!S.rated && !S.tournament?'on':''}">Casual / Coach</button>
          <button data-v="rated" class="${S.rated && !S.tournament?'on-gold':''}">Rated / Pro</button>
          <button data-v="tourney" class="${S.tournament?'on-gold':''}">Tournament</button>
        </div>
        <div style="font-size:11px;color:var(--dim)">
          ${S.tournament
            ? "Tournament: instant moves, classic clean board, hints &amp; grades off, premoves active."
            : S.rated
              ? "Rated / Pro: take-backs, hints, eval bar &amp; danger highlights disabled."
              : "Casual / Coach: unlimited take-backs, hints, move grades &amp; danger highlights."}
        </div>
      </div>

      <div class="pro-card">
        <h4>Best-Move Hint <span class="gold-sub">Shortcut: H</span></h4>
        <div class="pro-row">
          <button class="pro-btn gold" id="proHintBtn" ${!isAssistAllowed()?'disabled':''}>Show Best-Move Arrow</button>
          <button class="pro-btn" id="proClearArrow">Clear Arrow</button>
        </div>
        <div style="font-size:12px;color:var(--text);line-height:1.4">${lastCoachRead || "Tap Show Best-Move Arrow to see the engine's top move and Coach's read."}</div>
      </div>

      <div class="pro-card">
        <h4>Last Move Grade</h4>
        ${lastG
          ? `<div class="pro-row">
               <b>${lastSan}</b>
               <span class="grade-badge ${lastG.cls}">${lastG.label} ${lastG.symbol}</span>
               <span style="font-size:11px;color:var(--dim)">(${lastG.acc}% acc)</span>
             </div>
             ${(lastG.label==='Blunder'||lastG.label==='Mistake'||lastG.label==='Inaccuracy') && lastG.bestSan
               ? `<div class="pro-row" style="font-size:11.5px;color:var(--gold)">
                    Better was <b>${lastG.bestSan}</b>
                    <button class="pro-btn" id="proShowBetter" style="padding:2px 7px;font-size:10.5px">Show on board</button>
                  </div>`
               : ""}`
          : '<div style="font-size:11.5px;color:var(--dim)">Play a move in Hints or Full Coach mode to see its grade.</div>'}
      </div>

      <div class="pro-card">
        <h4>Danger Highlights</h4>
        <label class="pro-toggle"><span>My pieces in danger (crimson)</span><input type="checkbox" id="chkDangerMine" ${S.dangerMine?'checked':''}></label>
        <label class="pro-toggle"><span>Opponent pieces to win (emerald)</span><input type="checkbox" id="chkDangerOpp" ${S.dangerOpp?'checked':''}></label>
      </div>
    `;

    pane.innerHTML = html;

    if ($("proTrainToggle")) {
      $("proTrainToggle").onclick = () => {
        if (window.BC_room && window.BC_room.toggleTraining) window.BC_room.toggleTraining();
        setTimeout(() => renderProPanel(), 150);
      };
    }
    if ($("proGoReview")) {
      $("proGoReview").onclick = () => { S.activeTab = "review"; renderProPanel(); };
    }
    $("segCoachLvl").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-v]"); if (!b) return;
      S.coachLevel = b.dataset.v; savePro();
      if (S.coachLevel === "off") { hintArrow = null; betterArrow = null; hideCoachBanner(); }
      render3DOverlays(); renderEvalBar(); renderProPanel();
      if (S.coachLevel === "full") runLiveAnalysis();
    });
    $("segMatchMode").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-v]"); if (!b) return;
      const v = b.dataset.v;
      if (v === "tourney") { S.rated = true; applyTournamentMode(true); }
      else if (v === "rated") { S.rated = true; applyTournamentMode(false); }
      else { S.rated = false; applyTournamentMode(false); }
      H.renderButtons();
    });
    $("proHintBtn").onclick = () => requestHint();
    $("proClearArrow").onclick = () => { hintArrow = null; betterArrow = null; hideCoachBanner(); render3DOverlays(); };
    if ($("proShowBetter") && lastG && lastG.bestUci) {
      $("proShowBetter").onclick = () => {
        // Show arrow from previous position coordinates
        const from = C.nameSq(lastG.bestUci.slice(0, 2));
        const to = C.nameSq(lastG.bestUci.slice(2, 4));
        betterArrow = { from, to, color: 0xffc83d };
        render3DOverlays();
      };
    }
    $("chkDangerMine").onchange = (e) => { S.dangerMine = e.target.checked; savePro(); render3DOverlays(); };
    $("chkDangerOpp").onchange = (e) => { S.dangerOpp = e.target.checked; savePro(); render3DOverlays(); };
  }

  function renderAnalysisLines() {
    const box = $("proPvBox");
    if (!box) return;
    if (!isAssistAllowed()) {
      box.innerHTML = '<div style="font-size:11.5px;color:var(--dim)">Engine lines paused in Rated / Tournament / Online mode.</div>';
      return;
    }
    if (!S.engineOn) {
      box.innerHTML = '<div style="font-size:11.5px;color:var(--dim)">Engine is OFF. Toggle Engine On to stream top 3 lines.</div>';
      return;
    }
    if (!lastAnalysis || !lastAnalysis.lines || !lastAnalysis.lines.length) {
      box.innerHTML = '<div style="font-size:11.5px;color:var(--dim)">Analyzing position…</div>';
      return;
    }
    const is960 = !!H.getPos().chess960;
    const dEl = $("proDepthLbl");
    if (dEl) dEl.textContent = "Depth " + (lastAnalysis.depth || 0) + (S.analysisMode === "infinite" ? " (∞)" : "");
    box.innerHTML = lastAnalysis.lines.slice(0, 3).map((ln, idx) => {
      const sanLine = pvToSan(C, lastAnalysis.fen, ln.uciMoves, 7, is960).join(" ");
      return `<div class="pv-line" data-uci="${ln.bestUci}">
        <span class="pv-score">${formatScore(ln.cp, ln.mate)}</span>
        <span class="pv-moves">#${idx+1} ${sanLine || ln.bestUci}</span>
      </div>`;
    }).join("");
    for (const el of box.querySelectorAll(".pv-line")) {
      el.onclick = () => {
        const uci = el.dataset.uci;
        if (!uci) return;
        const m = H.getPos().moveFromUCI(uci);
        if (m) { hintArrow = { from: C.mFrom(m), to: C.mTo(m), color: 0x00e5ff }; render3DOverlays(); }
      };
    }
  }

  function renderAnalysisPane() {
    const pane = $("pane-analysis");
    if (!pane) return;
    const hist = H.getHistory();
    const sans = H.getSans();
    const ucis = hist.map(m => C.toUCI(m));
    const opening = !H.getPos().chess960 ? detectOpening(ucis) : null;
    const curPly = viewPly === null ? hist.length : viewPly;

    // Build SAN move list HTML
    let sanHtml = "";
    for (let i = 0; i < sans.length; i += 2) {
      const num = Math.floor(i / 2) + 1;
      const gW = moveGrades[i], gB = moveGrades[i + 1];
      const badge = (g) => g && g.symbol ? `<span class="grade-badge ${g.cls}" style="padding:0 4px;font-size:9px">${g.symbol}</span>` : "";
      sanHtml += `<div class="san-num">${num}.</div>`;
      sanHtml += `<div class="san-cell ${curPly===i+1?'cur':''}" data-ply="${i+1}"><span>${sans[i]}</span>${badge(gW)}</div>`;
      if (i + 1 < sans.length) {
        sanHtml += `<div class="san-cell ${curPly===i+2?'cur':''}" data-ply="${i+2}"><span>${sans[i+1]}</span>${badge(gB)}</div>`;
      } else {
        sanHtml += `<div></div>`;
      }
    }

    // Build variations list if any
    const varKeys = Object.keys(variations);
    let varHtml = "";
    if (varKeys.length) {
      varHtml = '<div style="font-size:11px;color:var(--gold);margin-top:4px"><b>Variations:</b> ' +
        varKeys.map(k => variations[k].map((v, vi) =>
          `<button class="pro-btn" data-vk="${k}" data-vi="${vi}" style="padding:2px 6px;font-size:10px;margin:2px">Ply ${k}: ${v.sans.join(" ")}</button>`
        ).join("")).join("") + "</div>";
    }

    pane.innerHTML = `
      ${opening ? `<div class="opening-pill"><b>${opening.eco}</b> · ${opening.name}</div>` : (H.getPos().chess960 ? `<div class="opening-pill"><b>Chess960</b> · Position #${S.chess960Id}</div>` : "")}

      <div class="pro-card">
        <h4>Analysis Board &amp; Engine <span class="gold-sub" id="proDepthLbl">Depth 0</span></h4>
        <label class="pro-toggle"><span>Analysis Board (free moves + branches)</span><input type="checkbox" id="chkAnBoard" ${S.analysisBoard?'checked':''}></label>
        <label class="pro-toggle"><span>Engine On (Top 3 Lines)</span><input type="checkbox" id="chkEngOn" ${S.engineOn?'checked':''}></label>
        <div class="pro-seg" id="segAnMode">
          <button data-v="auto" class="${S.analysisMode==='auto'?'on':''}">Auto</button>
          <button data-v="depth" class="${S.analysisMode==='depth'?'on':''}">Depth</button>
          <button data-v="time" class="${S.analysisMode==='time'?'on':''}">Time</button>
          <button data-v="infinite" class="${S.analysisMode==='infinite'?'on-gold':''}">Infinite ∞</button>
        </div>
        ${S.analysisMode === "depth" ? `
          <div class="pro-row" style="font-size:11px">Depth:
            <select id="selAnDepth" style="background:#080d22;color:var(--cyan);border:1px solid var(--line);border-radius:6px;padding:2px 6px">
              ${[10,14,18,22].map(d => `<option value="${d}" ${S.analysisDepth===d?'selected':''}>${d} plies</option>`).join("")}
            </select>
          </div>` : ""}
        ${S.analysisMode === "time" ? `
          <div class="pro-row" style="font-size:11px">Time/move:
            <select id="selAnTime" style="background:#080d22;color:var(--cyan);border:1px solid var(--line);border-radius:6px;padding:2px 6px">
              ${[[500,"0.5s"],[1000,"1.0s"],[2000,"2.0s"],[5000,"5.0s"]].map(([ms,lbl]) => `<option value="${ms}" ${S.analysisTime===ms?'selected':''}>${lbl}</option>`).join("")}
            </select>
          </div>` : ""}
        <div id="proPvBox" style="display:flex;flex-direction:column;gap:4px"></div>
      </div>

      <div class="pro-card">
        <h4>Move List (SAN) <span class="gold-sub">← / → keys</span></h4>
        <div class="san-list" id="proSanList">${sanHtml || '<div style="grid-column:1/-1;color:var(--dim);padding:6px;text-align:center">No moves yet.</div>'}</div>
        ${varHtml}
        <div class="san-nav">
          <button class="pro-btn" id="navStart">|&lt;&lt;</button>
          <button class="pro-btn" id="navPrev">&lt;</button>
          <button class="pro-btn" id="navNext">&gt;</button>
          <button class="pro-btn" id="navEnd">&gt;&gt;|</button>
        </div>
      </div>

      <div class="pro-card">
        <h4>PGN &amp; FEN / Position Setup</h4>
        <div class="pro-row">
          <button class="pro-btn" id="btnCopyFen">Copy FEN</button>
          <button class="pro-btn" id="btnLoadFen">Load FEN</button>
          <button class="pro-btn gold" id="btnExportPgn">Export PGN</button>
          <button class="pro-btn" id="btnImportPgn">Import PGN</button>
        </div>
        <textarea class="pro-ta" id="proPgnFenBox" placeholder="Paste FEN or PGN here…">${H.getPos().fen()}</textarea>
        <div id="proPgnMsg" style="font-size:11px;color:var(--gold)"></div>
      </div>
    `;

    renderAnalysisLines();

    $("chkAnBoard").onchange = (e) => {
      S.analysisBoard = e.target.checked;
      activeLesson = null; activePuzzle = null;
      savePro();
      if (S.analysisBoard) {
        H.G.mode = "two";
        if (S.engineOn) runLiveAnalysis();
      }
      renderProPanel();
    };
    $("chkEngOn").onchange = (e) => {
      S.engineOn = e.target.checked; savePro();
      if (!S.engineOn) sf.stop(); else runLiveAnalysis({ force: true });
      renderAnalysisLines();
    };
    $("segAnMode").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-v]"); if (!b) return;
      S.analysisMode = b.dataset.v; savePro();
      renderProPanel();
      if (S.engineOn) runLiveAnalysis({ force: true });
    });
    if ($("selAnDepth")) $("selAnDepth").onchange = (e) => { S.analysisDepth = +e.target.value; savePro(); runLiveAnalysis({ force: true }); };
    if ($("selAnTime")) $("selAnTime").onchange = (e) => { S.analysisTime = +e.target.value; savePro(); runLiveAnalysis({ force: true }); };

    $("proSanList").addEventListener("click", (e) => {
      const c = e.target.closest(".san-cell[data-ply]");
      if (!c) return;
      activeVar = null;
      jumpToPly(+c.dataset.ply);
    });
    for (const vb of pane.querySelectorAll("button[data-vk]")) {
      vb.onclick = () => {
        const v = variations[vb.dataset.vk][+vb.dataset.vi];
        if (!v) return;
        activeVar = v;
        const p = new C.Position(v.fenAfter, !!H.getPos().chess960);
        H.displaySnapshotPosition(p);
        $("proReplayBanner").hidden = false;
        $("proReplayTxt").textContent = "Variation: " + v.sans.join(" ");
        if (S.engineOn) runLiveAnalysis();
      };
    }
    $("navStart").onclick = () => jumpToPly(0);
    $("navPrev").onclick = () => jumpToPly((viewPly === null ? hist.length : viewPly) - 1);
    $("navNext").onclick = () => jumpToPly((viewPly === null ? hist.length : viewPly) + 1);
    $("navEnd").onclick = () => { activeVar = null; jumpToPly(hist.length); };

    $("btnCopyFen").onclick = async () => {
      const f = H.getPos().fen();
      $("proPgnFenBox").value = f;
      try { await navigator.clipboard.writeText(f); } catch (e) {}
      $("proPgnMsg").textContent = "FEN copied to box & clipboard.";
    };
    $("btnLoadFen").onclick = () => {
      const txt = $("proPgnFenBox").value.trim();
      const v = validateFen(C, txt);
      if (!v.ok) { $("proPgnMsg").textContent = "Invalid FEN: " + v.error; return; }
      activeLesson = null; activePuzzle = null; viewPly = null;
      startFen = v.fen; moveGrades = []; variations = {};
      H.loadGameState(v.position, [], [], { mode: S.analysisBoard ? "two" : H.G.mode });
      $("proPgnMsg").textContent = "FEN position loaded!";
      renderProPanel();
      if (S.engineOn) runLiveAnalysis();
    };
    $("btnExportPgn").onclick = async () => {
      const pgn = exportPGN({
        sans: H.getSans(),
        result: H.getOver() ? H.getOver().result : "*",
        opening,
        startFen,
        standardStart: startFen === C.START,
        grades: moveGrades
      });
      $("proPgnFenBox").value = pgn;
      try { await navigator.clipboard.writeText(pgn); } catch (e) {}
      $("proPgnMsg").textContent = "PGN exported (" + H.getSans().length + " plies).";
    };
    $("btnImportPgn").onclick = () => {
      const txt = $("proPgnFenBox").value.trim();
      const res = importPGN(C, txt);
      if (!res.ok) { $("proPgnMsg").textContent = "PGN error: " + res.error; return; }
      activeLesson = null; activePuzzle = null; viewPly = null;
      startFen = res.startFen; moveGrades = []; variations = {};
      H.loadGameState(res.pos, res.moves, res.sans, { mode: "two" });
      $("proPgnMsg").textContent = "Imported PGN (" + res.sans.length + " plies)!";
      renderProPanel();
      if (S.engineOn) runLiveAnalysis();
    };
  }

  function renderPlayPane() {
    const pane = $("pane-play");
    if (!pane) return;
    pane.innerHTML = `
      <div class="pro-card">
        <h4>Freestyle / Chess960 <span class="gold-sub">UCI_Chess960</span></h4>
        <div style="font-size:11.5px;color:var(--dim)">
          Scharnagl Position #0–959 (#518 = Standard). Current: <b style="color:var(--gold)">#${S.chess960Id}</b> ${S.chess960 ? "(960 Active)" : "(Standard)"}
        </div>
        <div class="pro-row">
          <input type="number" id="in960Id" min="0" max="959" value="${S.chess960Id}" style="width:76px;background:#080d22;color:var(--cyan);border:1px solid var(--line);border-radius:8px;padding:5px 7px;font-weight:700">
          <button class="pro-btn" id="btnRand960">Random #</button>
          <button class="pro-btn gold" id="btnStart960">Play 960</button>
        </div>
      </div>

      <div class="pro-card">
        <h4>Chess Clocks <span class="gold-sub">${CLK.enabled ? S.clockPreset + " " + S.clockType : "Off"}</span></h4>
        <div class="pro-seg" id="segClockPreset">
          ${CLOCK_PRESETS.map(p => `<button data-v="${p.id}" class="${S.clockPreset===p.id?'on':''}">${p.label}</button>`).join("")}
        </div>
        <div class="pro-row" style="font-size:11.5px;margin-top:4px">
          <span>Min:</span>
          <input type="number" id="inClkMin" min="0.5" max="180" step="0.5" value="${S.clockMin}" style="width:54px;background:#080d22;color:var(--cyan);border:1px solid var(--line);border-radius:6px;padding:3px 5px">
          <span>+Sec:</span>
          <input type="number" id="inClkInc" min="0" max="60" value="${S.clockInc}" style="width:48px;background:#080d22;color:var(--cyan);border:1px solid var(--line);border-radius:6px;padding:3px 5px">
        </div>
        <div class="pro-seg" id="segClockType">
          <button data-v="fischer" class="${S.clockType==='fischer'?'on':' '}">Fischer Increment</button>
          <button data-v="bronstein" class="${S.clockType==='bronstein'?'on':' '}">Bronstein Delay</button>
        </div>
        <button class="pro-btn gold" id="btnApplyCustomClk">Apply Custom Clock</button>
      </div>

      <div class="pro-card">
        <h4>Engine Strength (Elo)</h4>
        <select id="selEloLevel" style="width:100%;background:#080d22;color:var(--gold);border:1px solid rgba(255,200,61,.45);border-radius:8px;padding:6px 8px;font-weight:700">
          ${ELO_LEVELS.slice(1).map(l => `<option value="${l.id}" ${H.G.level===l.id?'selected':''}>${l.label}</option>`).join("")}
        </select>
        <label class="pro-toggle" style="margin-top:4px"><span>Auto-Queen on promotion</span><input type="checkbox" id="chkAutoQueen" ${S.autoQueen?'checked':''}></label>
      </div>
    `;

    $("btnRand960").onclick = () => {
      const id = random960Id();
      $("in960Id").value = id;
      S.chess960Id = id;
    };
    $("btnStart960").onclick = () => {
      const id = Math.max(0, Math.min(959, parseInt($("in960Id").value, 10) || 0));
      startChess960Game(id);
    };
    $("segClockPreset").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-v]"); if (!b) return;
      setupClocks(b.dataset.v, S.clockMin, S.clockInc, S.clockType);
      renderProPanel();
    });
    $("segClockType").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-v]"); if (!b) return;
      S.clockType = b.dataset.v;
      if (CLK.enabled) CLK.type = S.clockType;
      savePro(); renderProPanel();
    });
    $("btnApplyCustomClk").onclick = () => {
      setupClocks("custom", $("inClkMin").value, $("inClkInc").value, S.clockType);
      renderProPanel();
    };
    $("selEloLevel").onchange = (e) => {
      H.G.level = +e.target.value; H.save(); H.renderBars();
    };
    $("chkAutoQueen").onchange = (e) => { S.autoQueen = e.target.checked; savePro(); };
  }

  function startChess960Game(id) {
    const info = chess960Fen(id);
    S.chess960 = true;
    S.chess960Id = info.id;
    savePro();
    activeLesson = null; activePuzzle = null; viewPly = null;
    startFen = info.fen;
    moveGrades = []; variations = {};
    const p = new C.Position(info.fen, true);
    H.loadGameState(p, [], [], { mode: H.G.mode, human: H.G.human });
    showCoachBanner("Freestyle Chess960 #" + info.id + " (" + info.backRank + ") — Castle by tapping King then Rook or g/c square!", "CHESS960");
    renderProPanel();
    if (S.engineOn) runLiveAnalysis();
  }

  function renderReviewPane() {
    const pane = $("pane-review");
    if (!pane) return;
    const hist = H.getHistory();
    const canReview = hist.length > 0 && (!isOnlineActive() || !!H.getOver() || isOnlineTrainingApproved());

    let html = `
      <div class="pro-card">
        <h4>Post-Game Review <span class="gold-sub">Stockfish 18</span></h4>
        <button class="pro-btn gold" id="btnRunReview" ${!canReview || reviewRunning ? 'disabled' : ''}>
          ${reviewRunning ? "Analyzing Game…" : "Analyze Full Game (" + hist.length + " plies)"}
        </button>
        <div id="proRevProg" style="font-size:11px;color:var(--cyan)">${!canReview && isOnlineActive() ? "Finish the online game to unlock Post-Game Review." : ""}</div>
      </div>
    `;

    if (reviewReport) {
      const r = reviewReport;
      // Build SVG eval sparkline
      const pts = r.evalSeries.map((v, i) => {
        const x = r.evalSeries.length > 1 ? (i / (r.evalSeries.length - 1)) * 280 : 0;
        const y = 56 - (v / 100) * 52;
        return x.toFixed(1) + "," + y.toFixed(1);
      }).join(" ");

      html += `
        <div class="acc-grid">
          <div class="acc-box"><div class="acc-val">${r.whiteAcc !== null ? r.whiteAcc + "%" : "—"}</div><div class="acc-lbl">Starlight (White) Accuracy</div></div>
          <div class="acc-box gold"><div class="acc-val">${r.blackAcc !== null ? r.blackAcc + "%" : "—"}</div><div class="acc-lbl">Eclipse (Black) Accuracy</div></div>
        </div>

        <div class="pro-card">
          <h4>Evaluation Graph</h4>
          <svg viewBox="0 0 280 60" style="width:100%;height:60px;background:rgba(4,7,18,.8);border-radius:8px;border:1px solid rgba(0,229,255,.2)">
            <line x1="0" y1="30" x2="280" y2="30" stroke="rgba(255,200,61,.35)" stroke-dasharray="3,3" />
            <polyline fill="none" stroke="#00e5ff" stroke-width="2" points="${pts}" />
          </svg>
          <div class="pro-row" style="font-size:10.5px;justify-content:space-between">
            <span class="grade-badge g-brilliant">!! ${r.counts.Brilliant}</span>
            <span class="grade-badge g-great">! ${r.counts.Great}</span>
            <span class="grade-badge g-best">★ ${r.counts.Best}</span>
            <span class="grade-badge g-inacc">?! ${r.counts.Inaccuracy}</span>
            <span class="grade-badge g-mistake">? ${r.counts.Mistake}</span>
            <span class="grade-badge g-blunder">?? ${r.counts.Blunder}</span>
          </div>
        </div>

        <div class="pro-card">
          <h4>Key Moments &amp; Blunders (${r.moments.length})</h4>
          ${r.moments.length
            ? r.moments.map(m => `
              <div class="moment-item">
                <div class="pro-row" style="justify-content:space-between">
                  <span><b>Move ${Math.floor(m.ply/2)+1}${m.moverSide?'…':'.'} ${m.san}</b> <span class="grade-badge ${m.cls}">${m.label} ${m.symbol}</span></span>
                  <span style="color:var(--dim);font-size:10.5px">${formatScore(m.cp, m.mate)}</span>
                </div>
                ${m.bestSan && (m.label==="Blunder"||m.label==="Mistake") ? `<div style="color:var(--gold);font-size:11px">Better was <b>${m.bestSan}</b></div>` : ""}
                <div class="pro-row">
                  <button class="pro-btn" data-jump="${m.ply+1}" style="padding:2px 7px;font-size:10.5px">View</button>
                  <button class="pro-btn gold" data-retry="${m.ply}" style="padding:2px 7px;font-size:10.5px">Retry from here</button>
                </div>
              </div>`).join("")
            : '<div style="font-size:11.5px;color:var(--dim)">Clean game — no blunders or mistakes detected!</div>'}
        </div>
      `;
    }

    pane.innerHTML = html;
    if ($("btnRunReview")) $("btnRunReview").onclick = () => runFullGameReview();
    for (const b of pane.querySelectorAll("button[data-jump]")) {
      b.onclick = () => jumpToPly(+b.dataset.jump);
    }
    for (const b of pane.querySelectorAll("button[data-retry]")) {
      b.onclick = () => retryFromPly(+b.dataset.retry);
    }
  }

  function renderLearnPane() {
    const pane = $("pane-learn");
    if (!pane) return;

    let html = `
      <div class="pro-seg" id="segLearnSub">
        <button data-v="learn" class="${learnSubTab==='learn'?'on-gold':''}">Learn Mode (Beginner)</button>
        <button data-v="puzzles" class="${learnSubTab==='puzzles'?'on-gold':''}">Tactical Puzzles</button>
      </div>
    `;

    if (learnSubTab === "learn") {
      const list = LESSONS.filter(l => l.category === learnCat);
      html += `
        <div class="pro-seg" id="segLearnCat" style="margin-top:6px">
          ${LESSON_CATEGORIES.map(c => `<button data-v="${c.id}" class="${learnCat===c.id?'on':''}" style="font-size:10px;padding:4px">${c.label}</button>`).join("")}
        </div>
        ${activeLesson ? `
          <div class="pro-card" style="border-color:var(--gold)">
            <h4>${activeLesson.lesson.title} <span class="gold-sub">${activeLesson.lesson.difficulty}</span></h4>
            <div style="font-size:12px;line-height:1.4">${activeLesson.lesson.intro}</div>
            <div class="pro-row">
              <button class="pro-btn gold" id="btnLessonHint">Show Hint</button>
              <button class="pro-btn" id="btnLessonReset">Restart</button>
              <button class="pro-btn" id="btnLessonExit">Exit Learn</button>
            </div>
          </div>` : ""}
        <div style="display:flex;flex-direction:column;gap:5px;margin-top:4px">
          ${list.map(l => `
            <div class="lesson-item ${activeLesson && activeLesson.lesson.id===l.id?'active':''}" data-lid="${l.id}">
              <span>${l.title}</span>
              <span class="lesson-done">${S.doneLessons[l.id] ? "✓ Done" : l.difficulty}</span>
            </div>`).join("")}
        </div>
      `;
    } else {
      html += `
        <div class="pro-card">
          <h4>Tactical Puzzles <span class="gold-sub">Streak: ${S.puzzleStreak || 0} 🔥</span></h4>
          <div style="font-size:10.5px;color:var(--dim)">10 original tactical puzzles, each verified legal.</div>
          ${activePuzzle ? `
            <div style="font-size:12px;color:var(--gold);font-weight:700">${activePuzzle.puzzle.theme} · Rating ${activePuzzle.puzzle.rating}</div>
            <div class="pro-row">
              <button class="pro-btn gold" id="btnPzHint">Show Hint</button>
              <button class="pro-btn" id="btnPzNext">Next Puzzle →</button>
              <button class="pro-btn" id="btnPzExit">Exit</button>
            </div>` : ""}
        </div>
        <div style="display:flex;flex-direction:column;gap:5px;margin-top:4px">
          ${PUZZLES.map(pz => `
            <div class="lesson-item ${activePuzzle && activePuzzle.puzzle.id===pz.id?'active':''}" data-pid="${pz.id}">
              <span><b>${pz.rating}</b> · ${pz.theme}</span>
              <span class="lesson-done">${S.donePuzzles[pz.id] ? "✓" : "Play"}</span>
            </div>`).join("")}
        </div>
      `;
    }

    pane.innerHTML = html;

    $("segLearnSub").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-v]"); if (!b) return;
      learnSubTab = b.dataset.v; renderProPanel();
    });
    if ($("segLearnCat")) {
      $("segLearnCat").addEventListener("click", (e) => {
        const b = e.target.closest("button[data-v]"); if (!b) return;
        learnCat = b.dataset.v; renderProPanel();
      });
    }
    for (const el of pane.querySelectorAll(".lesson-item[data-lid]")) {
      el.onclick = () => { const l = LESSONS.find(x => x.id === el.dataset.lid); if (l) startLesson(l); };
    }
    for (const el of pane.querySelectorAll(".lesson-item[data-pid]")) {
      el.onclick = () => { const p = PUZZLES.find(x => x.id === el.dataset.pid); if (p) startPuzzle(p); };
    }
    if ($("btnLessonHint")) $("btnLessonHint").onclick = () => requestHint();
    if ($("btnLessonReset")) $("btnLessonReset").onclick = () => startLesson(activeLesson.lesson);
    if ($("btnLessonExit")) $("btnLessonExit").onclick = () => { activeLesson = null; hideCoachBanner(); H.newGame({ mode: "cpu", color: "0", level: H.G.level }); };
    if ($("btnPzHint")) $("btnPzHint").onclick = () => requestHint();
    if ($("btnPzNext")) $("btnPzNext").onclick = () => {
      const idx = PUZZLES.findIndex(x => x.id === activePuzzle.puzzle.id);
      startPuzzle(PUZZLES[(idx + 1) % PUZZLES.length]);
    };
    if ($("btnPzExit")) $("btnPzExit").onclick = () => { activePuzzle = null; hideCoachBanner(); H.newGame({ mode: "cpu", color: "0", level: H.G.level }); };
  }

  // ---- Keyboard Shortcuts ----
  addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT")) return;
    if (e.key === "Escape") {
      premove = null;
      if ($("proAboutDlg")) $("proAboutDlg").hidden = true;
      render3DOverlays();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); H.undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "h") { e.preventDefault(); requestHint(); }
    else if (k === "z") { e.preventDefault(); H.undo(); }
    else if (k === "f") { e.preventDefault(); $("bFlip")?.click(); }
    else if (k === "p") { e.preventDefault(); toggleDrawer(!S.drawerOpen); }
    else if (k === "l") { e.preventDefault(); S.activeTab = "learn"; toggleDrawer(true); }
    else if (k === "t") { e.preventDefault(); applyTournamentMode(!S.tournament); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); jumpToPly((viewPly === null ? H.getHistory().length : viewPly) - 1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); jumpToPly((viewPly === null ? H.getHistory().length : viewPly) + 1); }
    else if (e.key === "Home") { e.preventDefault(); jumpToPly(0); }
    else if (e.key === "End") { e.preventDefault(); activeVar = null; jumpToPly(H.getHistory().length); }
  });

  // ---- Lifecycle Hooks Called by index.html ----
  let _beforeMoveCtx = null;

  const API = {
    sf,
    settings: S,
    getClockState: () => ({ enabled: CLK.enabled, ms: CLK.ms.slice(), incMs: CLK.incMs, type: CLK.type, running: CLK.running }),
    isUndoBlocked: () => (S.rated || S.tournament) && !S.analysisBoard && !activeLesson && !activePuzzle,
    isAutoQueen: () => S.autoQueen,
    isAnalysisBoard: () => S.analysisBoard,
    isViewingHistory: () => viewPly !== null,
    isInstantMove: () => S.tournament,
    getPremove: () => premove,
    setPremove: (from, to) => { premove = (from >= 0 && to >= 0 && from !== to) ? { from, to } : null; render3DOverlays(); },
    clearPremove: () => { premove = null; render3DOverlays(); },
    consumePremoveIfLegal: () => {
      if (!premove) return false;
      const pm = premove;
      premove = null;
      render3DOverlays();
      const legal = H.getLegal();
      const cands = legal.filter(m => C.mFrom(m) === pm.from && C.mTo(m) === pm.to);
      if (!cands.length) return false;
      const chosen = cands.length > 1 ? (cands.find(m => C.mPromo(m) === C.Q) || cands[0]) : cands[0];
      setTimeout(() => H.doMove(chosen), 20);
      return true;
    },
    tryVariationMove: (from, to) => {
      if (!S.analysisBoard || viewPly === null) return false;
      const p = new C.Position(startFen, !!H.getPos().chess960);
      const hist = H.getHistory();
      for (let i = 0; i < viewPly; i++) p.make(hist[i]);
      const m = p.moveFromTo(from, to, 0) || p.moveFromTo(from, to, C.Q);
      if (!m) return false;
      const san = p.san(m);
      p.make(m);
      if (!variations[viewPly]) variations[viewPly] = [];
      const v = { sans: [san], moves: [m], fenAfter: p.fen() };
      variations[viewPly].push(v);
      activeVar = v;
      H.displaySnapshotPosition(p);
      $("proReplayBanner").hidden = false;
      $("proReplayTxt").textContent = "Variation at ply " + viewPly + ": " + san;
      renderProPanel();
      if (S.engineOn) runLiveAnalysis();
      return true;
    },
    onBeforeMove: (m, fenBefore) => {
      const pos = H.getPos();
      const cap = pos.b[C.mTo(m)];
      const matDelta = cap ? ([0,1,3,3,5,9,0][cap & 7] || 0) : 0;
      prevAnalysisForGrade = lastAnalysis && lastAnalysis.fen === fenBefore ? lastAnalysis : null;
      _beforeMoveCtx = { fenBefore, moverSide: pos.turn, matDelta, plyIndex: H.getHistory().length };
      hintArrow = null;
      betterArrow = null;
    },
    onAfterMove: (m, san, opts = {}) => {
      const ctx = _beforeMoveCtx;
      _beforeMoveCtx = null;
      render3DOverlays();
      renderClockUI();
      if (ctx) onClockMoveComplete(ctx.moverSide);

      if (!opts.internalReply && (activeLesson || activePuzzle)) {
        const uci = C.toUCI(m);
        checkLearnOrPuzzleMove(uci);
        return;
      }

      if (ctx && isAssistAllowed() && S.coachLevel !== "off") {
        gradeLastMove(ctx.plyIndex, ctx.fenBefore, m, ctx.moverSide, ctx.matDelta);
      }
      if (S.engineOn && isAssistAllowed()) {
        runLiveAnalysis();
      }
      renderProPanel();
    },
    onUndo: () => {
      moveGrades.length = H.getHistory().length;
      hintArrow = null; betterArrow = null;
      render3DOverlays();
      renderProPanel();
      if (S.engineOn && isAssistAllowed()) runLiveAnalysis();
    },
    onNewGame: (o = {}) => {
      activeLesson = null; activePuzzle = null; viewPly = null; activeVar = null;
      moveGrades = []; variations = {}; reviewReport = null;
      hintArrow = null; betterArrow = null; premove = null; lastCoachRead = "";
      hideCoachBanner();
      $("proReplayBanner").hidden = true;
      if (o.chess960) {
        S.chess960 = true;
        S.chess960Id = o.chess960Id !== undefined ? o.chess960Id : S.chess960Id;
        startFen = chess960Fen(S.chess960Id).fen;
      } else {
        S.chess960 = false;
        S.chess960Id = 518;
        startFen = C.START;
      }
      if (o.clockPreset) setupClocks(o.clockPreset, S.clockMin, S.clockInc, S.clockType);
      else if (CLK.enabled) setupClocks(S.clockPreset, S.clockMin, S.clockInc, S.clockType);
      render3DOverlays();
      renderEvalBar();
      renderProPanel();
      if (S.engineOn && isAssistAllowed()) runLiveAnalysis();
    },
    onRender: () => {
      render3DOverlays();
      renderClockUI();
      renderEvalBar();
    },
    playStockfishMove: async (fen, levelId, is960) => {
      if (engineStatus !== "stockfish") return null;
      return sf.playMove(fen, levelId, { chess960: !!is960 });
    },
    requestHint,
    runFullGameReview,
    startChess960Game,
    setupClocks,
    applyTournamentMode,
    startLessonById: (id) => { const l = LESSONS.find(x => x.id === id); if (l) startLesson(l); },
    startPuzzleById: (id) => { const p = PUZZLES.find(x => x.id === id); if (p) startPuzzle(p); },
    toggleDrawer,
    setTab: (t) => { S.activeTab = t; savePro(); renderProPanel(); },
    getStatus: () => ({
      engineStatus,
      engineName: sf.engineName,
      coachLevel: S.coachLevel,
      rated: S.rated,
      tournament: S.tournament,
      chess960: S.chess960,
      chess960Id: S.chess960Id,
      lastAnalysis,
      moveGrades: moveGrades.slice(),
      hintArrow,
      betterArrow,
      reviewReport,
      clock: { enabled: CLK.enabled, ms: CLK.ms.slice(), incMs: CLK.incMs, type: CLK.type, running: CLK.running }
    })
  };

  window.__PRO = API;
  window.NebulaPro = API;

  buildDOM();
  if (S.tournament) applyTournamentMode(true);
  if (S.clockPreset && S.clockPreset !== "off") setupClocks(S.clockPreset, S.clockMin, S.clockInc, S.clockType);
  renderProPanel();
  renderEvalBar();

  sf.init().then((res) => {
    engineStatus = res.ok ? "stockfish" : "fallback";
    renderProPanel();
    if (res.ok && S.engineOn && isAssistAllowed()) {
      runLiveAnalysis();
    }
  });

  return API;
}
