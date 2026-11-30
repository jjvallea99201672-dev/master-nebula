# MULE Sled — continued design
**Started:** 2026-11-18, from a pasted design thread (user + another engine).
**Status:** design in progress, not built, not verified hardware. Numbers below are
Ember-checked where marked; the rest are the thread's figures, carried forward
as design inputs, not facts. **Round 2 (2026-11-18) resolved the round-1 open
questions — §6 is current, and §2–§3 figures are superseded wherever §6
says so.** **Round 3 (2026-11-18) added §7 — joint drawn, fans and power
sourced.** **Round 4 (2026-11-18) added §8 — control sim.** **Round 5
(2026-11-18) added §9 — bridge station-keeping sim.** **Round 6 (2026-11-18)
added §10 — crossing-rate / operations sim.** **Round 7 (2026-11-18) added
§11 — the car as power plant.** **Round 8 (2026-11-18) added §12 —
flying-car transit sim.** **Round 9 (2026-11-18) added §13 — cost estimate.**
**Round 10 (2026-11-18) added §14 — prototype build plan.** **Round 11
(2026-11-18) added §15 — MULE for rockets.** **Round 12 (2026-11-18) added
§16 — gimballed allocation.** **Round 13 (2026-11-18) added §17 — the
tethered test rig.** **Round 15 (2026-11-18) added §18 — BellNet for the
MULE bridge.** **Round 16 (2026-11-19) added §18.9 — simulated bench test.**

## 1. The concept (recap)

Car stays a car. Sled stays a sled. They only meet for 5 minutes.

- Drive onto the flatbed sled, auto-lock (wheel chocks + tie-downs, ~30 s),
  lift, fly, land, drive off.
- No wings, no runway, no transforming. If the sled breaks, the car still
  drives. If the car breaks, the sled still flies empty.
- Military first: loud, expensive, short hops are fine. Civilian later, when
  batteries and rules catch up.

**Sled (from the thread):** deck 5.2 m × 2.4 m, ~600 kg empty, carbon +
titanium frame, 4 retractable legs, 12 electric ducted fans in 2 rows of 6,
~2,800 N each (33,600 N total). Car adds 4 cold-gas thrusters, ~2,000 N each
(8,000 N total). Swappable 150 kWh pack + turbine range extender. Fly-by-wire,
auto-hover, auto-land, GPS + inertial + lidar, remote return-to-base.

## 2. Numbers checked (Ember, momentum theory, sea level)

| Claim from the thread | Check | Verdict |
|---|---|---|
| ~26 kN to hover 2,650 kg | 2,650 × 9.81 = **26.0 kN** | holds |
| Combined lift 41,600 N, 1.5× margin | 33,600 + 8,000 = 41,600 N → **1.60×** | holds, slightly better than stated |
| 2 fans dead, still land | 10 fans + car thrusters = 36,000 N → **1.38×** | holds (even 3 dead: 1.28×) |
| Hover power 1–1.5 MW | 0.8 m fans: ideal 1.09 MW, realistic **~1.6 MW** (FoM 0.75 + profile). 0.6 m fans: ~2.1 MW | close, slightly optimistic; fan diameter decides it |
| 75–100 kWh pack = 4–6 min | At 1.5 MW: 75 kWh = **3.0 min**, 100 kWh = **4.0 min**; 150 kWh = 6.0 min | holds only at the low end (~1 MW draw); at full hover power it's 3–4 min |
| Turbine extender → 25–30 min | Needs turbine averaging **1.14 MW** for 25 min (150 kWh pack). 500 kW turbine → 9 min; 1 MW → 18 min | **DOES NOT CLOSE as written.** A 1.1 MW turboshaft is helicopter-engine class (~200 kg) and breaks the 600 kg sled budget. Either the flight time is ~10 min, or the sled gets heavier (which needs more thrust). This is the one number to fix. |

## 3. MULE Bridge — the second product

Same sled, same thrusters, same deck. Just park them in a line instead of
flying them in a line. A bridge doesn't have to fly anywhere. It just has to
hold still.

> Round 2 (§6) supersedes the figures in this section: the bridge now uses
> config C — 614 kg sled, 6.6 m deck, 4 sleds for a 25 m river, pier margin
> 1.60×, tether 400 kW at 1,000 V DC.

### Geometry

- Sleds sit **end to end across the river**, decks forming the road. Each sled
  covers 5.2 m of road + a ~1 m hinged gap plate to the next sled = **6.2 m
  pitch**.
- Road width is the sled width: **2.4 m, single lane**, cars only. A car is
  ~1.9 m wide, so it fits with ~25 cm a side and no shoulder. For trucks,
  pair sleds side by side (two abreast per pier → 4.8 m deck).
- Sled count for a river of width W: `ceil(W / 6.2)`.

| River width | Sleds | Deck length |
|---|---|---|
| 20 m | 4 | 24.8 m |
| 25 m | 5 | 31.0 m |
| 30 m | 5 | 31.0 m |
| 40 m | 7 | 43.4 m |

The thread's "5 sleds" falls out of this for a 25–30 m river — the size of
the rivers around northern New Brunswick.

### Loads — one pier, car centred on it

- Pier load: sled 600 kg + car 1,850 kg + plates/tether share ~100 kg =
  **2,550 kg → 25.0 kN**. Margin vs 33.6 kN max: **1.34×**.
- Fan-out tolerance per pier: 1 dead → 1.23×, 2 dead → **1.12×**, 3 dead →
  **1.01×** (zero margin). The bridge tolerates 2 fan failures per pier.
- Vehicle cap per pier: ~2,000 kg at 1.3× margin. A Model 3 (1,850 kg)
  fits. A loaded pickup doesn't — pair the sleds for heavier vehicles.

### Power — the tether is the unlock

- Empty sled holding station: **~172 kW** realistic.
- Pier with a car on it: **~1,510 kW** realistic. The car is the load, not
  the hold.
- So the tether does **not** carry full pier power. It carries the hold
  (~172 kW per sled) plus trickle-charging. The sled's battery pays the
  transient when a car is on that pier: **~7.4 kWh per car per pier**
  (20 s crossing), so **~20 cars per 150 kWh pack** before a sled needs a
  pack swap or a recharge pause.
- Generator on the bank: 5 sleds × 172 kW hold + charging headroom ≈
  **1 MW-class towable diesel genset** — standard military kit, truck-sized.
- Tether: sized for ~200 kW per sled at 1,000 V DC ≈ 200 A. The sled
  unspools it as it flies out from the bank — no separate cable-laying step.
  High-voltage tether over water is its own hazard: insulated, armoured,
  breakaway connectors, and a dead-man cut if a cable is severed (sled falls
  back to battery and auto-lands).

### Wind and station-keeping — why the deck can't be rigid

- Side force on a car in a gust: 40 km/h → ~237 N, 80 km/h → ~949 N.
  The sled counters by tilting into the wind: **0.5° at 40 km/h, 2.1° at
  80 km/h**. Easy — but five sleds will never tilt identically.
- So the deck **must be articulated**: hinged gap plates between sleds,
  like a pontoon bridge. A rigid beam would fight the sleds and buckle.
- Position holding: GPS + inertial + lidar off the banks, plus vision.
  If GPS is jammed, lidar + inertial holds station — the river banks are
  strong lidar features.
- Ops limit (proposed, not tested): pause crossings above ~80 km/h gusts.

### Failure modes

- **Fan loss:** 2 per pier is survivable (1.12×). At 3, the pier can't hold
  a car — the car accelerates off it, or the sled descends on its neighbours.
- **One sled sinks:** the hinged plates tie it to its neighbours, which
  pick up the load. A sinking pier with no car on it is only 600 kg for the
  neighbours to carry — easy. With a car on it, the driver gets off it fast.
- **Thrust loss over water:** sealed carbon hull is buoyant — the sled
  floats like a pontoon. Over land, the legs take it. This is free insurance
  if the hull is sealed anyway.
- **Tether cut:** sled falls back to battery, ~5 min to land safely or let
  the car drive off. Auto-land sequence, no pilot input needed.

### Deployment — the timeline that sells it

Sleds on site (truck-carried to the bank):

| Time | What happens |
|---|---|
| T+0 | Order. Sleds roll off the truck, spin up. |
| T+2 min | Sleds fly out, take station over the river in a line, 3 m above the water, unspooling tethers. |
| T+5 min | Gap plates lock, guide rails up. |
| T+8 min | First vehicle crosses. |

**~8–15 minutes from arrival to first crossing**, vs ~12 hours for a
pontoon bridge under fire. If the sleds self-deploy from a base 20 km away,
add transit time (~15 min at cruise).

### Civilian version

Same kit, unmarked. Flood, hurricane, earthquake — road gone, bridge out.
Fly the bridge in for ambulances, food trucks, people getting out. Quieter
ducted fans, same tether, hold all day. The bridge version is the civilian
case that makes sense first: it never flies over a city, never leaves the
river, and the tether means it never runs out of power mid-crossing.

## 4. What to build first (prototype sequence)

1. **Single sled, sandbags.** Hover a 2,650 kg sandbag load in a field.
   Proves thrust, power, and control before any car is involved.
2. **Two sleds + one gap plate.** Station-keeping test: hold a 6 m span
   steady in wind, prove the articulated joint works.
3. **Five sleds, no river.** Bridge over a field, drive a car across.
4. **Five sleds over water.** Same, with the tether and the generator.
   Then the flood call-out is real.

## 5. Open questions — round 2 resolutions (2026-11-18)

Round 1 left five open questions. All five are resolved in §6; the new
open list is §6.9.

## 6. Design round 2 — closing the open questions

### 6.1 The 600 kg sled doesn't close — split the configs

Itemised mass budget (solid-state pack at 400 Wh/kg, 500 kW turbine
~100 kg, avionics + lidar + legs + locks + tether spool ~100 kg,
frame ~150 kg):

- The thread's sled at 600 kg with a 150 kWh pack (375 kg) + turbine
  (100 kg) + 12 fans (~200 kg) + frame (150 kg) + avionics (100 kg) =
  **~929 kg, not 600.** The 600 kg figure only works with no pack and no
  turbine.
- Fix: the pack is swappable (the thread already says so), so split the
  configs. **Bridge config** carries a 40 kWh buffer pack (100 kg), no
  turbine: sled **554–614 kg** depending on fan config. **Flying config**
  carries the 150 kWh pack + 500 kW turbine: sled **929–989 kg**.
  All numbers in §6.2 use these masses, not 600 kg.

### 6.2 Fan trade study — A / B / C

|  | A | B | C (baseline) |
|---|---|---|---|
| Fans | 12 × 0.8 m | 10 × 1.0 m | 12 × 1.0 m |
| Thrust each / total | 2,800 N / 33,600 N | 3,360 N / 33,600 N | 3,360 N / 40,320 N |
| Disk area | 6.03 m² | 7.85 m² | 9.42 m² |
| Deck length | 5.2 m | 5.6 m | 6.6 m |
| Bridge sled | 554 kg | 570 kg | 614 kg |
| Flying sled | 929 kg | 945 kg | 989 kg |
| Hover power, realistic | 1,717 kW | 1,518 kW | 1,419 kW |
| Flying margin, combined | 1.53× | 1.52× | 1.73× |
| Flying margin, sled alone | 1.23× | 1.23× | 1.45× |
| Flying, 2 fans dead | 1.32× | 1.27× | 1.49× |
| Pier margin (car centred) | 1.37× | 1.36× | 1.60× |
| Pier, 2 fans dead | 1.14× | 1.09× | 1.34× |
| Sleds for a 25 m river | 5 | 4 | 4 |

**Recommendation: C as the baseline, B as the compact fallback, A retired.**
C wins on every margin and on power, needs one fewer sled per river, and
its 6.6 m deck fixes a real fit problem the thread missed: a 5.2 m deck
barely fits a Model 3 (4.72 m) and does **not** fit a light pickup
(Ranger 5.35 m). C fits both. Cost: the biggest, heaviest sled and the most
expensive fans.

### 6.3 Flight time — the 25-minute figure is dropped

With the honest masses and a 500 kW turbine:

| Config | Battery-only | + 500 kW turbine |
|---|---|---|
| A | 5.2 min | 7.4 min |
| B | 5.9 min | 8.8 min |
| C | 6.3 min | 9.8 min |

The thread's 25–30 min is gone. A 1 MW turbine would give C ~18 min, but
that's a ~200 kg helicopter engine and it pushes the flying sled past
1,000 kg. **Decision: ~10 min is the design flight time.** It fits the
military use cases in the thread anyway — every hop described is a
5-minute crossing, and the bridge never flies at all.

### 6.4 Car cold-gas thrusters — seconds only, sled must hover alone

Checked: nitrogen cold gas, Isp ~65 s. One 2,000 N thruster burns
**3.14 kg/s**. Four thrusters:

| Assist length | Gas | Tank volume (300 bar) | System mass |
|---|---|---|---|
| 1 s | 12.5 kg | 55 L | ~50 kg |
| 2 s | 25.1 kg | 109 L | ~90 kg |
| 3 s | 37.6 kg | 164 L | ~129 kg |
| 5 s | 62.7 kg | 273 L | ~209 kg |

The thread's "combined 41,600 N" is only true for the first 1–3 seconds —
after the gas is gone it's the sled's thrust alone. **Design rule: the sled
must hover on its own fans; the car thrusters are a takeoff puff, never a
requirement.** The margins in §6.2 already assume the car thrusters
contribute nothing after liftoff (sled-alone margin 1.23–1.45×). A 1-second
puff (~50 kg of tanks) is the sensible fit; 5 seconds costs 209 kg and
isn't worth it.

### 6.5 Tether — 1,000 V DC, 400 kW bridge spec

- **Decision: 1,000 V DC.** It's the EV fast-charge voltage class, so
  connectors, breakers and cable exist off the shelf. 3,000 V would cut the
  cable weight by two-thirds but the shock and insulation burden over water
  isn't worth it for a first build.
- Bridge spec (config C): tether **400 kW per sled**. Hold power is only
  ~143 kW, so ~257 kW goes to recharging the buffer between cars.
- Crossing rate: each car costs a pier ~6.0 kWh (20 s on the pier). The
  40 kWh buffer covers **~7 cars in a burst**, then the tether recharges at
  ~1.4 min per car. Sustained rate: **~1 car every 1.4 min**. A 250 kW
  tether would stretch that to ~1.8 min per car and save cable weight —
  the 400 kW number is the one to build to, the 250 kW is the fallback.
- The tether unspools from the sled as it flies out; breakaway connectors
  and a dead-man cut if a cable is severed (sled falls back to battery and
  auto-lands, §3).

### 6.6 Deck joint — designed, not yet drawn

- Gap plate: **1.2 m long × 2.4 m wide**, steel-reinforced composite,
  hinged to both neighbouring sled decks on **30 mm steel pins**.
  Each pin takes ~half a car in shear (~9 kN) — a 30 mm pin is far inside
  its rating; the pins are sized by fatigue and corrosion, not strength.
- Tapered lead-in edges (15°) on both ends so tires never catch the seam.
- The plate rotates freely in pitch (that's the point — §3) but is locked
  against sideways shift by guide lugs.
- Folding guide rails on the plate edges, raised once the bridge is in
  station; they also act as the visual lane edge at night (reflective).
- Still to draw: the pin housing and the rail hinge. Text dimensions above
  are the spec to draw from.

### 6.7 Bridge geometry — updated for the C deck

Pitch is deck + 1 m gap plate = **7.6 m** (C). Sleds per river:

| River width | Sleds (C) | Deck length |
|---|---|---|
| 20 m | 3 | 22.8 m |
| 25 m | 4 | 30.4 m |
| 30 m | 4 | 30.4 m |
| 40 m | 6 | 45.6 m |

(For A/B decks, see §6.2 — A needs 5 sleds for 25 m, B needs 4.)

### 6.8 Prototype step 1 — test plan

1. **Thrust stand.** One 1.0 m fan unit on a stand: verify 3,360 N at rated
   power, measure power vs thrust curve, thermal soak 10 min.
   Pass: within 5% of the design curve, no over-temp.
2. **Single sled, sandbags.** C-config sled, 2,839 kg sandbag load,
   tethered hover in a netted area, 60 s. Measure power draw, hold
   position within ±0.5 m, vibration at the deck.
   Pass: power within 10% of the 1,419 kW prediction, position held.
3. **Fan-out.** Same hover, cut 2 fans by throttle command, verify
   controlled descent and landing, no tip-over.
   Pass: lands level, deck stays within 5° of horizontal throughout.

### 6.9 Open questions (new list) — resolved in §7 (round 3), except the control sim, which is round 4

- Deck joint drawing — **done**, see §7.1.
- Real fan units — **researched**, see §7.2.
- Tether connector design — **specced**, see §7.4.
- Generator truck spec — **specced**, see §7.3.
- Fly-by-wire control software — **outlined**, see §7.5; the sim is round 4.
- Noise measurement — **estimated + planned**, see §7.6.

## 7. Design round 3 — joint drawn, fans and power sourced (2026-11-18)

### 7.1 Deck joint — drawn

Drawing: [deck_joint_drawing.html](deck_joint_drawing.html) — Fig 1
longitudinal section, Fig 2 plan view, parts list, notes.

The drawing caught a real design error: a plate pinned rigidly at both ends
would bind. Each sled holds station independently, so in wind the gap
breathes by millimetres and the decks pitch a degree or two. The fix is in
the drawing — **pinned at one end only (Ø30 mm transverse pin, 3-lug
clevis); the far end rides in a slotted bearing (±50 mm slide)** and bears
on a pad. Station-keeping tolerance is ±50 mm; beyond that, stop crossings
and re-station. If a plate ever disengages it stays pinned at the fixed end
and hangs — it doesn't fall in the river. Plate top is flush with the decks
(70 mm recess), 15° lead-in tapers both ends, folding guide rails, anti-shift
lugs. Pin load is ~9 kN in shear per side — the pins are wear items, not
strength items; check for elongation and corrosion after every deployment.

### 7.2 Fans — no off-the-shelf 1.0 m / 3,360 N set exists

Researched (web, 2026-11-18):

- Largest credible off-the-shelf aerospace EDF: **Schübeler eP05-21** —
  ~0.5 m diameter, **680 N** static thrust, 21 kW, 8.3 kg, 61 dBA at ~400 ft
  flyby. That's one-fifth of the 3,360 N per station the C config needs.
- Custom-class data point: a builder's 570 mm fan claims 1,650 N at 100 kW
  (29 kg) — physically plausible, unproven.
- Manned eVTOL lift fans are 1.6 m class and custom (a published 1.8 t
  eVTOL design uses four 1.6 m tilting ducted fans). Nothing to buy there.
- The design's FoM 0.75 assumption is supported: an MDPI test-stand study
  of a 390 mm EDF measured figure of merit 0.7–0.75 at medium speeds.

Options:

- **(a) Cluster (buyable now):** 5 × eP05-21 per station = 3,400 N,
  105 kW, 41.5 kg per station, 60 fans total. Graceful degradation — lose
  one fan of 60 and you lose 1.7% of thrust, not 8.3%. Cost: ~234 kg more
  fan mass than the 12-fan layout, and 60 ESCs/motors to wire.
- **(b) Custom 1.0 m fan:** a development program, lighter, but nothing to
  buy — it has to be designed, built and tested.

**Recommendation: prototype on clusters (a), production on a custom 1.0 m
fan (b).** The cluster also makes the prototype's fan-out test trivially
survivable. The cluster's mass penalty has to be re-run through the mass
budget when the prototype is specced — the 554–614 kg bridge sled figures
in §6.2 assume the 12-fan layout.

### 7.3 Generator truck — spec from research

- 1 MW towable diesel, real units: Toros TPP 1000 — 9,690 kg, 9.0 × 2.1 ×
  2.65 m, 4 axles, 195 L/h at full load; Cummins KTA38-G5 1000 kVA —
  8,120 kg open / 10,270 kg soundproof, 209 L/h; big rental unit (Herc
  Cummins C1000D6RG) — 18.7 t, 242 L/h. Working spec: **~7–10 t trailer,
  ~9 m long, ~200 L/h at full load**.
- Sizing: a 4-sled bridge at max crossing rate draws ~400 kW average per
  sled → 1.6 MW. So **one 1 MW genset per 2 sleds at max rate; a 4-sled
  bridge takes 2 gensets, one per bank**. At a reduced rate (~1 car per
  2.5 min per pier) one genset covers 4 sleds.
- Fuel: at ~60% average load, ~120 L/h per genset → 24 h of operations
  needs ~2,900 L per genset. A fuel bowser on site, not jerry cans.

### 7.4 Tether connector — spec

- 400 A at 1,000 V DC per tether. Connector class: parallel high-current
  DC quick-disconnects (Anderson SB-series class, 350 A each, two in
  parallel per pole) or a single 500 A unit — spec the class now, the exact
  part number once the cable is sized.
- **Breakaway:** the connector separates at ~500 N pull. A snag disconnects;
  it doesn't drag the sled down.
- **Dead-man:** a pilot loop runs in the tether. If continuity breaks,
  contactors open at both ends (generator side and sled side) within 50 ms;
  the sled falls back to battery and auto-lands (§3).
- Cable: 400 A needs ~120 mm² copper per conductor; the pair + sheath runs
  ~2.5–3 kg/m, so 30 m is ~75–90 kg — mostly ground-supported (catenary
  from the bank), roughly half of it airborne.

### 7.5 Control architecture — outline

- **Sensors:** RTK GPS (cm-level), IMU, lidar altimeter, per-fan RPM and
  current telemetry, tether tension.
- **Estimator:** GPS/INS fusion; position hold ±0.5 m in gusts (the
  prototype pass criterion from §6.8).
- **Loops:** outer position loop → attitude loop → control allocation
  (12 fans → 4 axes: thrust, roll, pitch, yaw). Allocation is a
  least-squares solve re-run every cycle; on a fan failure the dead fan is
  removed from the allocation and the rest re-solve — that is what makes
  fan-out survivable rather than lucky.
- **Bridge mode:** one leader sled, the rest followers holding *relative*
  position to the leader, not absolute GPS. The whole bridge drifts together
  in a gust instead of the sleds fighting each other.
- **Modes:** takeoff, transit, station-keep (bridge), landing, emergency
  (battery auto-land on tether loss; controlled descent on fan-out).
- **Next step (round 4):** build the allocation + hover sim in Python —
  show the sled holding position and surviving a 2-fan failure in sim
  before any hardware is bought.

### 7.6 Noise — estimate + measurement plan

- Reference points: Schübeler eP05-21 — 61 dBA at ~400 ft flyby. An MDPI
  test-stand measurement on a 390 mm EDF found SPL near 120 dB above
  6,000 RPM — close-in, on the stand, **not** an environmental figure; do
  not quote it as one.
- Rough scaling for the 1.0 m fan (tip speed ~180 m/s, Mach 0.52,
  ~3,400 RPM): inverse-square from the Schübeler figure suggests
  **~85–93 dBA at 7 m**. Rough — label it as an estimate, not a measurement.
- Plan: measure at 7 m and at 120 m in prototype testing. The civilian case
  depends on the measurement, not the estimate.

### 7.7 Open questions (new list) — control sim done and tether cable closed in §8 (round 4); the rest carries to the round-5 list at §8.7

- Fan supplier outreach: eP05-21 pricing and lead time for 60 units
  (prototype cluster).
- Joint drawing review (his call), then build one joint and load-test the
  pin.
- Noise: nothing to do until the prototype fan runs.

## 8. Design round 4 — control sim (2026-11-18)

  

Script: `mule_control_sim.py` ; plots: `mule_control_sim_plots.png`.

  

Method: cascaded PID (position → attitude → allocation), bounded least-squares allocation (scipy `lsq_linear`, BVLS) re-solved every 10 ms. Roll/pitch weighted 10× over thrust and yaw — stay level first, accept descent second, let the heading drift third. The first version of the sim used solve-then-clip allocation and diverged after a fan failure; the bounded solver is the fix, and it’s the version that ships. Fan lag 0.15 s. Wind: steady 5 m/s + a 12 m/s gust at t=20 s + turbulence.

  

Results (config C flying, 2,839 kg, hover at 30 m):

  
  

    
      
      
    
    
      
        
        
      
      
        
        
      
      
        
        
      
      
        
        
      
      
        
        
      
      
        
        
      
      
        
        
      
    
  | Scenario | Outcome |
|---|---|
| S1 nominal | PASS — 0.41 m, 3.12°, 1,418 kW (matches the 1,419 kW prediction) |
| S2 one fan out (fan 5) | Holds hover, PASS — but one fan rides at max; zero margin for a further gust |
| S3 two fans out, same row/end | Level descent, touchdown 41.1 s, impact 4.6 m/s, tilt ≤3.12° |
| S3b S3 with 3,500 N fans | Holds hover, PASS — slow yaw drift 26°/30 s, fans at max |
| S4 two fans out, one per row/end | Level descent, touchdown 41.4 s, impact 4.6 m/s, tilt ≤3.12° |
| S4b S4 with 3,500 N fans | Holds hover, PASS |
| S5 cluster (60 fans), two out in one station | Holds hover, PASS — 717 kW, no saturation |

  
  

Findings:

  

    
1. Nominal hover passes and the power model is validated (1,418 kW measured in sim vs 1,419 kW predicted).
    
2. One fan out: holds hover, but one fan rides at max. Operational rule: after a fan failure, land at the next opportunity; don’t keep flying through gusts.
    
3. Two fans out at one end (either arrangement): max level thrust is 8×f<sub>max</sub> = 26,880 N vs 27,851 N needed — shortfall 971 N (3.5%). The sled descends level and touches down at 4.6 m/s from 30 m — a hard landing. The sim corrected a hand calc here: an earlier estimate said the worst case needed 4,178 N/fan (assuming all front fans equal, all rear fans equal). The LP optimum shuts down the worst fans (rear-far, the worst for pitch balance) and runs the rest at max — both end-loss arrangements cost the same 971 N. Verified by LP (scipy `linprog`) as well as by the sim.
    
4. The fix: uprate the fans to 3,500 N (8×3,500 = 28,000 ≥ 27,851) — S3b/S4b hold hover. It costs power (mean ~1,575 kW, +11%) and leaves no margin, and S3b slowly yaws (26° in 30 s) — acceptable in an emergency, not a cruise condition.
    
5. The cluster prototype is the redundancy winner: two fans out in one station, no saturation, holds hover at 717 kW (datasheet scaling; momentum theory without the duct says ~1,270 kW — the thrust stand settles it).
    
6. Emergency option for the 3,360 N two-fan case: the car’s cold-gas thrusters (8,000 N for ~2 s) can arrest the descent in the last 2 s — the shortfall is only 971 N, so a 2 s burn removes ~5 m/s of fall speed, more than the 4.6 m/s impact speed. A real procedure, but only if the gas is still on board (it was meant for takeoff). Not a design basis.
  
  

Tether cable (closes the §7.7 item for a 30 m nominal route): 120 mm² Cu, 400 A, 1,000 V DC — 20 m: drop 2.4 V, 52 kg; 30 m: 3.7 V, 78 kg; 40 m: 4.9 V, 104 kg. Roughly half the cable weight is airborne (catenary), the rest ground-supported.

  

### 8.7 Open questions (new list, round 5) — bridge sim done in §9 (round 5); the rest carries to the round-6 list at §9.7

  

    
- Fan supplier outreach: eP05-21 pricing and lead time for 60 units.
    
- Joint drawing review (his call), then build one joint and load-test the pin.
    
- Noise: nothing to do until the prototype fan runs.
  

  

## 9. Design round 5 — bridge station-keeping sim (2026-11-18)

  

Script: `mule_bridge_sim.py` ; plots: `mule_bridge_sim_plots.png`.

  

Method: 4 sleds (614 kg each), 3-DOF + tilt lag + battery, 3 m hover, 25 m river. Wind: travelling gust front (10 m/s across the bridge) + independent turbulence per sled. Plates couple neighbours as bump stops beyond the ±50 mm slot (100 kN/m). Car: 1,850 kg at 2.8 m/s from t=10 s. Battery: 40 kWh, tether 400 kW, recharge 200 kW max.

  

Results:

  
  

    
      
      
      
      
      
      
      
    
    
      
        
        
        
        
        
        
        
      
      
        
        
        
        
        
        
        
      
      
        
        
        
        
        
        
        
      
      
        
        
        
        
        
        
        
      
      
        
        
        
        
        
        
        
      
    
  | Scenario | Gap (x/y) | Plate force | Plate angle | Pier sag | Pin shear | Min SOC |
|---|---|---|---|---|---|---|
| B1 no car, independent | 70/70 mm | 2,024 N | 0.53° | 0.00 m | — | 100% |
| B2 no car, leader-follower | 70/70 mm | 1,986 N | 0.53° | 0.00 m | — | 100% |
| B3 car, leader-follower | 75/75 mm | 2,476 N | 0.56° | 0.09 m | 9,810 N | 98.7% |
| B4 car, independent | 75/75 mm | 2,538 N | 0.57° | 0.09 m | 9,810 N | 98.7% |
| B5 car, leader-follower, 2 fans out on sled 1 | 75/75 mm | 2,476 N | 0.56° | 0.09 m | 9,810 N | 98.7% |

  
  

Findings:

  

    
1. **Leader-follower and independent hold are nearly identical.** The gap error is dominated by independent turbulence per sled, not by the gust front — the gust is slow (5 s wide), so all sleds track it together, and the 0.76 s front delay across the bridge barely matters. The leader-follower is still worth having (GPS dropout, faster gust fronts), but it is NOT the gap solution. What matters is the turbulence level and the position-loop stiffness, and the loop is already near its stability limit (tilt lag 0.3 s), so stiffening it isn’t free.
    
2. **The gap exceeds the slot by 20–25 mm** (70–75 mm vs ±50 mm), and the plates absorb it at ~2–2.5 kN. That is trivial for the pins (capacity ~400 kN in double shear). The cheap fix is to widen the slot to ±75 mm, which the sim says the gap never exceeds. Accepting the 2 kN plate loads is also fine — the plates are doing a small amount of station-keeping by force, which is acceptable at 2 kN but would not be at 20 kN.
    
3. **The car crossing is easy.** Pier sag 0.09 m (min altitude 2.91 m — well above the water), plate angle 0.56°, pin shear 9,810 N (matches the design estimate of ~9 kN), battery dips to 98.7% and recharges within ~10 s. At 10 km/h a single crossing barely touches the battery; the sustained rate (1 car per 1.4 min, round 2) is still the battery constraint, not the single crossing.
    
4. **The fan-out on a pier with a car has no effect.** Sled 1’s max thrust during the failure was 23,748 N against the 26,880 N cap — 12% margin. The bridge is more forgiving than the flying config, as expected (the pier’s thrust margin is 1.60×).
    
5. **Altitude excursions:** the sleds rise up to ~0.6 m above the 3 m hover during the gust period. That’s the vertical disturbance model (a sine at 0.7 rad/s, near the altitude loop’s resonance) rather than a control failure, and it’s upward (away from the water), so it’s not a safety issue. The safety-critical direction (sag) is only 0.09 m. Real broadband turbulence would excite the resonance less.
    
6. **Unmodelled:** the tether cable’s mechanical restraint (it would help hold the sleds once taut) and ground effect — both would help, neither is relied on. The turbulence is modelled as fully independent per sled, which is pessimistic (real turbulence is partially correlated across 7.6 m), so the real gap error is likely smaller than 70–75 mm.
  
  

### 9.7 Open questions (new list, round 6) — ops sim done in §10 (round 6); the rest carries to the round-7 list at §10.7

  

    
- Widen the joint slot to ±75 mm (or accept the 2 kN plate loads) — a decision, not more sim.
    
- Fan supplier outreach: eP05-21 pricing and lead time for 60 units.
    
- Joint drawing review (his call), then build one joint and load-test the pin.
    
- Noise: nothing to do until the prototype fan runs.
  

  

## 10. Design round 6 — crossing-rate / operations sim (2026-11-18)

  

Script: `mule_bridge_ops_sim.py` ; plots: `mule_bridge_ops_plots.png`.

  

Method: 4 piers, 40 kWh battery each, 400 kW tether, 200 kW max recharge. Pier power from momentum theory on the actual load (same load-sharing as the bridge sim). A car enters only if (a) 5 s headway since the last entry and (b) every pier’s SOC ≥ 20% — the gate that stops a car starting a crossing on a nearly dead battery. Two gensets, one per bank; fuel 30 + 0.17×P kW L/h (linear fit to the round-3 units).

  

Results (1 hour each):

  
  

    
      
      
      
      
      
      
    
    
      
        
        
        
        
        
        
      
      
        
        
        
        
        
        
      
      
        
        
        
        
        
        
      
      
        
        
        
        
        
        
      
      
        
        
        
        
        
        
      
    
  | Scenario | Crossed | Queue at end | Mean wait | Min SOC | Fuel |
|---|---|---|---|---|---|
| O1 1/84 s, 2.8 m/s (round-2 rate) | 43 | 0 | 0 s | 98.7% | 178 L |
| O2 burst 1/15 s for 10 min | 40 | 0 | 0 s | 98.7% | 177 L |
| O3 1/30 s sustained | 120 | 0 | 0 s | 98.7% | 216 L |
| O4 1/84 s, 1.0 m/s (slow) | 43 | 0 | 0 s | 96.2% | 216 L |
| O5 1/5 s sustained (max) | 331 | 388 | 747 s | 19.0% | 303 L |

  
  

Findings:

  

    
1. Round 2’s rate claims were far too conservative — and the sim says why. The “6.0 kWh per car” figure implied ~26 s on a pier, i.e. a near-standstill crossing (0.29 m/s). At a normal 10 km/h (2.8 m/s) a car is on a pier’s zone for 2.7 s and costs 0.56 kWh. The energy per car, the burst limit and the sustained rate are all functions of crossing speed: 2.8 m/s → 0.56 kWh, burst 71 cars, sustained ≥8 s between cars; 1.0 m/s → 1.58 kWh, burst 25, sustained ≥22 s; 0.5 m/s → 3.16 kWh, burst 13, sustained ≥44 s. Round 2’s “1 car per 1.4 min” and “~7 cars per burst” are the near-standstill numbers, not the 10 km/h numbers. At 10 km/h the bridge does 3–4× better than round 2 claimed.
    
2. The sustained rate is not the binding constraint at normal speeds. 1 car per 30 s (3× the round-2 rate) runs all hour with the battery at 98.7% and no queue. Even the 10-minute burst (O2) barely moves the SOC.
    
3. The maximum throughput is ~330 cars/hour, gated by the battery. At 1 car per 5 s the bridge crosses 331 in the hour, the gate cycles 258 times, and the queue grows to 388 cars with a 12.5-minute mean wait. Piers 1 and 2 are the bottlenecks (they have two adjacent plates each, so they carry slightly more load-time than the end piers 0 and 3) — they ride the 20% gate line while the end piers recover to ~65%.
    
4. Fuel is rate-dependent. 178 L/h at the round-2 rate (4,274 L per 24 h for both gensets), 216 L/h at 1/30 s (5,178 L/24 h), 303 L/h at max throughput (7,277 L/24 h). Round 3’s “~2,900 L per genset per 24 h” (5,800 L total) sits between the 1/30 s and max-throughput figures — a reasonable middle estimate. Fuel bowser sizing: ~4,300 L for a day at the round-2 rate, ~7,300 L at max throughput.
    
5. A slow crossing costs more, not less. At 1.0 m/s the same 43 cars burn 216 L (vs 178 L at 2.8 m/s) and dip the battery to 96.2% — because each car spends 7.6 s on a pier instead of 2.7 s. The operations rule that follows: keep the cars moving at 10 km/h; a crawl or a stop on the bridge is what drains the battery.
  
  

Sim hygiene note: the first run used dt=1 s and produced a spurious asymmetry (pier 2’s min SOC 59% vs pier 0’s 18%) — a phase-lock between the 1 s steps, the 2.8 m/s car and the 1.0 m plates. Re-running at dt=0.1 s removed it (all piers symmetric in O1–O4). The dt=0.1 s numbers are the ones reported here.

  

### 10.7 Open questions (new list, round 7) — car-as-generator done in §11 (round 7); the rest carries to the round-8 list at §11.7

  

    
- Widen the joint slot to ±75 mm (or accept the 2 kN plate loads) — a decision, not more sim.
    
- Fan supplier outreach: eP05-21 pricing and lead time for 60 units.
    
- Joint drawing review (his call), then build one joint and load-test the pin.
    
- Noise: nothing to do until the prototype fan runs.
  

  

## 11. Design round 7 — the car as power plant (2026-11-18)

  

The user’s idea: the car is already strapped to the deck with its wheels on it. Put roller pads under the drive wheels (like a dyno) and the car generates power into the sled — or, for an EV, plug it in and the EV battery becomes the sled battery. The vehicle stops being just weight and becomes fuel.

  

Numbers (verified):

  

    
- Gas car: 150 hp = 112 kW at the crank, ~80 kW after drivetrain + roller + generator losses (~29%).
    
- Flying hover: 1,418 kW. Gas car 80 kW = 5.6% of hover; EV 100 kW = 7.0%.
    
- Bridge pier, empty: 143 kW (sim, round 5). The design file’s ~172 kW (round 1) is the older estimate; the sim’s 143 kW is the current number.
    
- Bridge pier, with a car on it: 1,147 kW. The car’s incremental cost is 1,005 kW.
  

  

**The correction (the honest split):** the car’s 80 kW is 56% of the EMPTY pier’s hold power — but the car is ON the pier when it generates, so the pier isn’t empty. Against the pier the car is actually standing on, the 80 kW is 7.0% of the loaded 1,147 kW, 8.0% of the 1,005 kW the car’s weight costs, and 10.7% of the 747 kW the battery has to supply. The EV’s 100 kW is 8.7% of the loaded pier and 13.4% of the battery drain. The car is still a net drain on the battery (667 kW after its 80 kW), just 11% less of one. The bridge does NOT get more stable the more traffic is on it in the energy sense — each car still costs more than it gives. What the car’s generation DOES do is stretch the battery and raise the throughput (below).

  

EV vs gas (the split that matters):

  

    
- **EV plug-in is the strong version.** The hardware is a DC connector + cable + power electronics, ~15 kg — it doesn’t move the power budget. 100 kW out, and the pack is there if the car dwells. For a crossing car (2.7 s on a pier) the pack size is irrelevant — 100 kW × 2.7 s is 0.075 kWh, a rounding error against the 75 kWh pack. The pack only matters if the car DWELLS on the pier (traffic jam, or parked deliberately as a power source): a dwelling EV extends the tether-out endurance from 2.1 min to 6.6 min (40 kWh pier + 75 kWh EV, drain 1,047 kW). Real, but it’s minutes, not hours, and it drains the driver’s own battery — the sled must stop at a floor (e.g. 20% SOC or enough to drive 50 km off the bridge), and the driver has to agree.
    
- **Gas-car rollers are the weak version.** A roller pad + generator is ~120–180 kg (two steel drums, a generator, frame). That mass is carried by the sled always, and it raises the power draw: the break-even is ~113 kg of roller hardware. At 150 kg the rollers are a net −26 kW on a loaded pier and +55 kW on an empty pier (pure loss, no generation). At 100 kg they’re a net +9 kW — marginal. So the rollers only close if the whole unit comes in under ~113 kg, and even then the gain is small. Plus the seizure risk: a roller seizing under a drive wheel transmits the full drivetrain torque into the wheel/suspension — the roller needs a shear pin / torque limiter, and even then it’s a failure mode the plug-in doesn’t have. **Recommendation: EV plug-in primary; gas cars ride as dead weight (the original design); rollers only if a sub-113 kg unit exists and the safety case is made.**
  

  

**Control (the user’s catch, agreed):** the driver cannot control it. If the driver lifts off mid-crossing the sled loses 80 kW instantly. So the sled computer commands the output — drive-by-wire (“hold 2,500 RPM”) for gas, a DC discharge command (“output 80 kW”) for an EV — and the driver is cargo. The saving grace is the battery: it absorbs the transient, so an 80 kW step is small against the 747 kW the battery is already supplying. The sled doesn’t destabilise; it just loses margin. If the driver overrides for a long time, the throughput drops (the sim’s O5 numbers, not O6/O7).

  

Throughput (measured in the ops sim, round 6 extended with a car-generation parameter):

  

    
- O5 no generation: 331 cars/hour.
    
- O6 gas 80 kW: 366 cars/hour (+11%).
    
- O7 EV 100 kW: 375 cars/hour (+13%). Fuel is unchanged (303 → 304 L/h) — the car’s generation relieves the battery, not the tether: the tether still draws its full 400 kW whenever a car is on the pier. The tether is still essential, and its mechanical problems (cable weight, snag risk, breakaway) are untouched by the car’s generation.
  

  

Flying mode: 5.6% of hover (gas) / 7.0% (EV). It doesn’t change the flight envelope. As an emergency backup it adds ~25 s of hover time if the turbine quits (battery 150 kWh at 1,338 kW instead of 1,418 kW). The more useful flying-mode case is a controlled descent at lower power, where the car’s 80–100 kW is a larger fraction — but the primary remains the turbine + battery.

  

### 11.7 Open questions (new list, round 8) — transit sim done in §12 (round 8); the rest carries to the round-9 list at §12.7

  

    
- Widen the joint slot to ±75 mm (or accept the 2 kN plate loads) — a decision, not more sim.
    
- Fan supplier outreach: eP05-21 pricing and lead time for 60 units.
    
- Joint drawing review (his call), then build one joint and load-test the pin.
    
- Noise: nothing to do until the prototype fan runs.
    
- Car-as-generator: EV plug-in hardware spec (connector, power electronics, V2G interface) — needs the EV’s DC discharge protocol; roller unit only if a sub-113 kg design is found.
  

  

## 12. Design round 8 — flying-car transit sim (2026-11-18)

  

Script: `mule_transit_sim.py` ; plots: `mule_transit_sim_plots.png`.

  

Method: point mass, 2,839 kg (989 kg sled + 1,850 kg car), 12×1.0 m fans, 150 kWh battery, 500 kW turbine (started on the ground, throttles to match the fan power below 500 kW). Altitude PID commands total thrust; speed PID commands tilt (limit 25°, lag 0.5 s). Drag 0.5·ρ·v²·CdA with CdA = 6.0 m² (Cd 1.0, frontal area 6 m² — an estimate; at 30 m/s the drag power is only ~7% of the total, so the Cd uncertainty doesn’t move the answer much at cruise). Phases: takeoff (to 30 m) → accelerate → cruise → decelerate → land. The altitude setpoint is rate-limited (climb 3 m/s, descend 2 m/s).

  

Results:

  
  

    
      
      
      
      
      
    
    
      
        
        
        
        
        
      
      
        
        
        
        
        
      
      
        
        
        
        
        
      
      
        
        
        
        
        
      
      
        
        
        
        
        
      
      
        
        
        
        
        
      
    
  | Scenario | Outcome | Distance | Time | Battery left |
|---|---|---|---|---|
| T1 15 km at 30 m/s | Landed | 14.5 km | 8.7 min | 9.3% |
| T2 range sweep | Battery to 0% | 8.6 km @ 15 m/s … 25.4 km @ 55 m/s | — | 0% |
| T3a 1 fan out at 7.5 km | Landed | 14.5 km | — | 9.3% |
| T3b 2 fans out at 7.5 km | Ground contact at 7.9 km, 5.0 m/s vertical | 7.9 km | — | 51.7% |
| T4 turbine failure at 7.5 km | Battery exhausted at 13.5 km, 30 m — falls | 13.5 km | — | 0% |
| T5 EV +100 kW | Landed | 14.5 km | — | 19.0% (vs 9.3%) |

  
  

Findings:

  

    
1. **The 15 km hop works, with 9.3% battery left.** 8.7 min, max power 1,757 kW (climb + acceleration), max tilt 25° (transient, during acceleration — the cruise tilt at 30 m/s is ~7°). The car tie-downs must handle the 25° tilt + ~4 m/s² acceleration. The “10 minute flight” from round 2 is confirmed (9.7 min to battery exhaustion at 30 m/s).
    
2. **Range rises with speed, to the tilt limit.** 8.6 km at 15 m/s, 16.7 km at 30 m/s, 25.4 km at 55 m/s. The power is nearly constant (the drag is small next to the weight), so going faster covers more ground in the same battery. The 25° tilt limit caps the speed at ~59 m/s. The practical cruise is 30 m/s (108 km/h, 7° tilt, comfortable) for ~17 km, or 50 m/s (180 km/h, 19° tilt) for ~24 km if the mission needs the range. The drag coefficient barely matters at 30 m/s (7% of the power) but dominates above ~55 m/s.
    
3. **1 fan out in cruise: no effect.** Lands normally, same battery as nominal. The thrust cap (33,600 N) still clears the cruise requirement (~28,000 N).
    
4. **2 fans out in cruise: emergency landing 400 m past the failure, at 5.0 m/s vertical.** The max level thrust (26,880 N) is below the weight (27,851 N), so the sled cannot hold altitude at any speed — it descends and hits the ground at 7.9 km, 5.0 m/s vertical (equivalent to a 1.3 m drop). The battery is at 51.7% — the failure is a thrust limit, not an energy limit. The legs must absorb a 5 m/s touchdown, and the landing site is wherever the sled happens to be (no choosing). Note the 3,500 N fan uprate from round 4 (which closes the two-fan case in hover, 28,000 N ≥ 27,851 N) is what makes this survivable as a controlled descent rather than a fall — with 3,500 N fans the sled holds altitude and lands normally. The sim ran the 3,360 N fans; the uprate case is the round-4 result applied here.
    
5. **Turbine failure at the midpoint:** the battery carries it 6.0 km, then it falls from 30 m at 13.5 km. The battery-only range is ~6 km past the failure point. The operational fix (not in the sim): land immediately on turbine failure — the sled would be down safely at ~8 km with battery to spare, instead of flying on until it falls. This is an emergency-procedure item, not a design change.
    
6. **The EV’s 100 kW saves ~15 kWh over 15 km** (battery 19.0% left vs 9.3%), extending the range at 30 m/s from 16.7 km to ~18.5 km. Consistent with the round-7 finding (the car’s generation is 7% of hover, worth having, not decisive).
  
  

Sim hygiene note: the first version had two bugs — a 30 m altitude step that saturated the thrust (max power 2,472 kW) and a ground-contact model that let the sled slide along the ground after a fan-out (it “landed” at 14.5 km instead of 7.9 km). Both are fixed (rate-limited setpoint; ground contact before the landing phase stops the sim and reports the impact speed). The numbers above are the fixed version.

  

### 12.7 Open questions (new list, round 9) — cost estimate done in §13 (round 9); the rest carries to the round-10 list at §13.7

  

    
- Widen the joint slot to ±75 mm (or accept the 2 kN plate loads) — a decision, not more sim.
    
- Fan supplier outreach: eP05-21 pricing and lead time for 60 units.
    
- Joint drawing review (his call), then build one joint and load-test the pin.
    
- Noise: nothing to do until the prototype fan runs.
    
- Car-as-generator: EV plug-in hardware spec (connector, power electronics, V2G interface); roller unit only if a sub-113 kg design is found.
    
- Emergency procedures (from the transit sim): land immediately on turbine failure; the 2-fan-out landing is a 5 m/s touchdown — the legs must be rated for it.
  

  

## 13. Design round 9 — cost estimate (2026-11-18)

  

Script: `mule_cost_estimate.py` (the numbers are computed from the line items, not hand-typed).

  

Method: ROM (rough order of magnitude), not a quote. Every line item carries low / mid / high and a basis. “Verified” = a real list price found in a web search (Nov 2026); “estimate” = scaled from a verified anchor or a standard rule of thumb.

  

Verified anchors: Schübeler DS-215-DIA HST 195 mm EDF + motor $4,790 (245 N); EMRAX 228 124 kW peak €2,790 / £3,909; eVTOL propulsion motors ~$18,000/unit average (2025) and $320-450/kW; BNEF 2026 lithium pack $105/kWh; M250-C20B turboshaft $323,400 new (2012) / $299,000 used (2026) — the design needs the C47B class (606 kW) for its 500 kW; 1 MW genset Chinese $60,000-133,000, Cummins $60,000-80,000, Cat 1.5-1.9 MW towable $764,000-1,380,000; RTK GPS $206-999.

  

Headline numbers (low / mid / high):

  
  

    
      
      
      
      
    
    
      
      
      
      
      
      
      
      
      
    
  | Item | Low | Mid | High |
|---|---|---|---|
| Bridge sled, production | $203k | $359k | $688k |
| Flying sled, production | $417k | $671k | $1,153k |
| Prototype sled (cluster fans) | $272k | $583k | $948k |
| Bridge system (4 sleds + 2 gensets + infra) | $1,043k | $1,992k | $3,832k |
| Development (fan + software + test) | $1,000k | $2,100k | $4,100k |
| First bridge system (dev + prototype + bridge) | $2,315k | $4,675k | $8,880k |
| First bridge system, + 20% contingency | $2,778k | $5,609k | $10,656k |
| One more bridge (hardware only) | $1,043k | $1,992k | $3,832k |
| One flying sled (marginal, dev already paid) | $417k | $671k | $1,153k |

  
  

Cost drivers: the propulsion (fans + motors + ESCs) is ~77% of a bridge sled. The turbine is the second-biggest item on the flying sled. The custom-fan development ($0.7M-3.0M) is the biggest single non-recurring item.

  

**The prototype paradox:** the cluster fans ($225k-800k for 60) cost MORE than the production fan set ($156k-540k for 12 custom fans + motors + ESCs), because there are 60 of them. The prototype avoids the $0.7M-3.0M custom-fan development instead. For a single prototype the cluster is cheaper overall; for production the custom fan wins.

  

Operating cost (fuel + electricity only): bridge $303/h at the round-2 rate (43 cars/h, $7.04/car) to $515/h at max throughput (331 cars/h, $1.56/car). Flying: ~$69 per 15 km hop ($4.62/km) — ~31 L jet fuel + 150 kWh electricity. Maintenance and spares excluded (allow ~10-15% of hardware cost per year).

  

**The honest comparison:** a conventional modular steel bridge (Bailey-type) for a 25 m span is roughly $150k-250k in materials plus erection — about 10× cheaper than the MULE bridge hardware. The MULE’s value is deployment speed (a bridge in minutes, not days, with no bank preparation) and the flying mode, not cost. If the requirement is a static crossing and cost is the driver, the MULE loses. If the requirement is a crossing in minutes, or a vehicle that also flies, there is no conventional competitor.

  

Excluded: the car (payload, supplied separately); certification / airworthiness ($0.5M-2M+ if required); maintenance/spares; taxes, shipping.

  

### 13.7 Open questions (new list, round 10) — prototype build plan done in §14 (round 10); the rest carries to the round-11 list at §14.7

  

    
- Widen the joint slot to ±75 mm (or accept the 2 kN plate loads) — a decision, not more sim.
    
- Fan supplier outreach: eP05-21 pricing and lead time for 60 units. Now a cost question too: the cluster fan price is the biggest uncertainty in the prototype, $225k-800k.
    
- Joint drawing review (his call), then build one joint and load-test the pin.
    
- Noise: nothing to do until the prototype fan runs.
    
- Car-as-generator: EV plug-in hardware spec; roller unit only if a sub-113 kg design is found.
    
- Emergency procedures: land immediately on turbine failure; the 2-fan-out landing is a 5 m/s touchdown — the legs must be rated for it.
  

  

## 14. Design round 10 — prototype build plan (2026-11-18)

  

Script: `mule_build_plan.py` (critical path and totals computed from the phase table, not hand-typed). Costs use the round-9 line items. Durations are working weeks for a small team.

  
  

    
      
      
      
      
      
      
    
    
      
        
        
        
        
        
        
      
      
        
        
        
        
        
        
      
      
        
        
        
        
        
        
      
      
        
        
        
        
        
        
      
      
        
        
        
        
        
        
      
      
        
        
        
        
        
        
      
      
        
        
        
        
        
        
      
      
        
        
        
        
        
        
      
      
        
        
        
        
        
        
      
      
        
        
        
        
        
        
      
    
  | ID | Phase | Weeks | Start–Finish | Cost (mid) | Go / no-go gate |
|---|---|---|---|---|---|
| P0 | Fan verification (thrust stand) | 6 | 0–6 | $40k | eP05-21 thrust within 5% of 680 N; power within 10% of 21 kW |
| P1 | Single-station test rig (5-fan cluster) | 6 | 6–12 | $65k | cluster gives 3,400 N; 1 fan out loses <20% thrust |
| P1b | Flight control software | 52 | 0–52 | $400k | basic hover controller by week 12; full allocation + leader-follower by week 52 |
| P2 | Single sled, tethered hover | 16 | 12–28 | $600k | hold ±0.5 m for 60 s; power within 10% of prediction (143 kW empty, 1,147 kW loaded) |
| P3 | Fan-out test (same sled) | 2 | 28–30 | $20k | deck within 5°; controlled landing, no damage |
| P4 | Deck joint bench test | 4 | 0–4 | $15k | pin load 9 kN; slot travel ±50 mm, no bind |
| P5 | Two-sled bridge, first crossing | 12 | 52–64 | $600k | gap within slot; plate load ~2.5 kN; pier sag ~0.09 m |
| P6 | Four-sled bridge, full system | 16 | 64–80 | $1,800k | 1 car/30 s sustained, no queue; SOC >20%; fuel matches sim (178–216 L/h) |
| P7 | Flying sled, 15 km hop | 20 | 52–72 | $800k | 15 km in 8.7 min, battery ≥9%; fan-out and turbine-failure procedures work |
| P8 | Custom 1.0 m fan development | 72 | 0–72 | $1,500k | 3,360 N within 5% of design curve; 10 min thermal soak |

  
  

**Project duration: 80 weeks (18.5 months).** Critical path is the software — P1b → P5 → P6 — not the hardware. The multi-sled phases need the full control system, and that takes a year to write and test. **Total cost: $2,795k / $5,840k / $10,165k (low / mid / high).** The 20% contingency from round 9 applies on top.

  

What the plan is built around:

  

    
- **Retire the biggest risk first.** P0–P1 test the fan before any sled is built. If the eP05-21 does not meet its spec, the cluster design changes while the fix is still cheap — a thrust stand and a few fans, not a finished sled.
    
- **The software is the long pole.** P2 flies on a basic hover controller (P1b’s week-12 output), but the two-sled and four-sled phases wait for the full allocation and leader-follower logic at week 52. That is the honest schedule: the control code, not the metal, sets the date.
    
- **The custom fan runs in parallel from week 0 and finishes at week 72,** before the bridge is demonstrated at week 80. The bridge is demonstrated with cluster-fan prototype sleds; converting it to production sleds (custom fans) is the round-9 bridge-system hardware ($1,043k–3,832k) after P8.
    
- **Cross-check:** the build-plan total ($2,795k–10,165k) agrees with the round-9 program total (first bridge + flying sled, $2,732k–10,033k) within a few percent — two different ways of counting the same program, landing in the same place.
  

  

Team (small): structures, controls, power electronics, test operator/pilot, machinist/fabricator. Test site: flat field ~100×100 m, a river or gap for the bridge, clear airspace.

  

### 14.7 Open questions (new list, round 11) — rockets done in §15 (round 11); the rest carries to the round-12 list at §15.7

  

    
- Widen the joint slot to ±75 mm (or accept the 2 kN plate loads) — a decision, not more sim.
    
- Fan supplier outreach: eP05-21 pricing and lead time for 60 units.
    
- Joint drawing review (his call), then build one joint and load-test the pin.
    
- Noise: nothing to do until the prototype fan runs.
    
- Car-as-generator: EV plug-in hardware spec; roller unit only if a sub-113 kg design is found.
    
- Emergency procedures: land immediately on turbine failure; the 2-fan-out landing is a 5 m/s touchdown — the legs must be rated for it.
    
- The design is now fully simmed, costed, and planned. What remains is a go decision on P0 (the thrust stand) — the cheapest first step.
  

  

## 15. Design round 11 — MULE for rockets (2026-11-18)

  

The user’s framing, kept: rockets already land, and the dangerous part is not the descent but the last 10 seconds — the touchdown, and the fact that missing the pad by 2 m or tipping 3° loses the vehicle. MULE’s whole design is about that last 10 seconds. Three versions.

  

### 15.1 Version 1 — The Catch Sled

  

A MULE sled scaled up, the car stripped off, a catch cradle in its place: a deck with the same joint idea — pinned one end, slotted ±75 mm the other, 15° lead-in rails, shock absorbers. The booster does not land on the ground; it lands on the sled. The sled hovers at ~100 m, matches the booster’s descent rate, slides under it, and the booster touches the cradle at ~1 m/s relative speed instead of 0 m/s absolute. The sled absorbs the hit with the slot + shock system (the same way the gap plate absorbs a car crossing at 10 km/h), then flies the booster back to the pad and sets it down gently, or sets it down where it is.

  

**Numbers, checked (one correction).** Falcon 9 booster empty ~25,000 kg (with legs; ~22,000 kg without) needs ~245 kN to hover — that figure is right. But it is only the booster’s weight. The catch sled must lift itself too. A scaled-up sled (12 jet engines ~1,800 kg, structure ~3,500 kg, fuel ~300 kg, avionics + cradle ~800 kg) is ~6,400 kg, so sled + booster is ~31,400 kg and the hover thrust is ~308 kN, not 245 kN. And the catch is not a hover: the sled must arrest the booster’s descent. At 0.5 g deceleration the peak thrust is ~462 kN (1.5× hover). From 10 m/s that takes 10.2 m of arrest distance — fine from a 100 m catch altitude. So the engines are ~38 kN each (12 of them) or ~115 kN each (4 of them) — medium turbofans, or CFM56-class, not small jet engines. Fuel burn at hover is ~185 kg/h (SFC 0.6 kg/kN/h), so a 10-minute sortie is ~30–50 kg of fuel — the fuel is not a driver; the structure and the engines are. Impact energy at 1 m/s relative is 12,500 J — small, the shock system handles it easily.

  

**Why it is safer (agreed, with one condition each).** No landing legs on the booster — that is ~2,000 kg turned into payload or fuel — but the booster still needs a way to stand after the sled sets it down (a ground cradle or short support legs), because a legless cylinder tips over. No ground-effect bounce — the catch is in clean air, not 20 m above concrete. If the booster comes in tilted or off-target, the sled moves to meet it; a concrete pad cannot move — and the numbers favour the sled here: the booster’s landing accuracy is a few metres, the sled needs only ~1 m/s of horizontal speed to correct that in the last few seconds, and the slot (±75 mm) plus the 15° lead-in rails absorb what is left. If the catch fails, the sled is disposable and the pad, the ground crew, and the infrastructure are safe — but the sled itself is lost too, and it is a multi-million-dollar machine, so a failed catch costs the sled and the booster.

  

**Honest limit.** Falcon 9 already lands reliably on a pad, so the catch sled does not replace pad landing in general. Its niche is specific: a booster without legs, or a landing on an unprepared surface — the cases where there is no pad to land on. That is exactly MULE’s problem (a car landing on a sled, a sled holding a bridge), just bigger and faster.

  

### 15.2 Version 2 — steal the control, not the hardware

  

The idea: rockets already have engine-out logic, but most of it is “if an engine fails, shut down the opposite engine to stay symmetric.” MULE’s Round 4 logic is better — do not shut down the opposite; re-solve the whole allocation with the failed thruster at zero, let the other 11 pick up the slack, weight roll/pitch 10× so you stay level even if you descend a little. Apply that to a rocket with 9 engines, or to a lander with 12 small thrusters. One thruster out does not mean abort; it means re-solve and keep descending level.

  

Checked with an LP (`mule_rocket_allocation.py`, same `linprog` method as Round 4’s verification). The result corrects the claim in an important way:

  

    
- **9-engine ring, one out:** the re-solve gives 6.936×T<sub>max</sub> (77.1%, torque-balanced). Shutting down the opposite gives 7.0×T<sub>max</sub> (77.8%) — but it is not torque-balanced (residual torque −0.060, −0.342 × T<sub>max</sub> × R, because a 9-ring has no exact opposite engine). The re-solve is the only valid level solution, but it does not gain thrust over the shutdown rule.
    
- **12-station ring (MULE’s own layout), one out:** the re-solve and the shutdown agree exactly at 10.0×T<sub>max</sub> (83.3%), both torque-balanced. The 12-ring has an exact opposite, so the shutdown rule is already optimal.
  

  

So the re-solve’s value is not a thrust gain in the symmetric one-failure case. Its value is (a) it is the general solution — it works for any failure pattern, any geometry, including two engines out and asymmetric failures, where a fixed shutdown rule does not exist or is suboptimal; and (b) it lets you weight roll/pitch 10× over thrust, so you stay level and accept a descent rather than staying at full thrust and tipping — which is what Round 4’s sim showed (the deck stayed at 3.12° tilt even while descending). One refinement: a rocket’s engines gimbal, which gives an extra degree of freedom MULE’s fixed fans do not have. A gimballed re-solve (thrust + gimbal angle as variables) can balance torque by vectoring instead of throttling engines down, so it can do better than the fixed-direction LP above.

  

**Cold-gas puff (agreed).** MULE treats the car’s 4 thrusters as a 2-second puff for takeoff, not primary control. A rocket can treat its RCS the same way: a short puff to fix tilt at touchdown, exactly when the main engine cannot gimbal fast enough. The RCS thrust is small (hundreds of N to a few kN) against the main engine (hundreds of kN), so it corrects a few degrees over a short time — a fine-tuning tool, not a primary.

  

### 15.3 Version 3 — the tethered test rig

  

Rocket landing software is tested on the ground, in sim, then in the air with a real rocket. There is no in-between. MULE’s P0–P2 chain is that in-between: tethered hover with dead-man, auto-land, breakaway at 500 N; a single-station test rig to prove thrust before you fly; a single-sled hover to prove allocation before you put a car on it. For rockets that becomes a tethered hover testbed for a booster section — a 1-tonne test article on a MULE-style sled, tethered to a genset, practicing the last 10 seconds over and over, with a kill switch that drops it onto legs if the control fails.

  

**Numbers.** A 1-tonne article on a MULE-style sled is well inside the sled’s capability (the bridge sled lifts a 1,850 kg car). Sled + article is ~1,614 kg, so the fan power is ~608 kW; the tether provides 400 kW and the 40 kWh battery covers the remaining ~208 kW for about 11 minutes — enough for repeated 10-second runs. One correction on the kill switch: a 3 m drop is a 7.7 m/s impact, harder than the Round 4 hard landing (4.6 m/s). The legs must be rated for 7.7 m/s, or the drop height should be ~1 m (4.4 m/s, matching Round 4).

  

Cheap, repeatable, no pad to blow up. This one can be built with MULE hardware.

  

### 15.4 What MULE does not do for rockets

  

Agreed, as the user stated: it does not replace the booster engine (EDFs will never lift a 25-tonne booster to orbit), it does not solve re-entry, and it does not solve the suicide-burn timing. What it solves is the thing rockets are worst at — touchdown on an unprepared surface, with a vehicle that cannot hover for long, with no room for error. That is exactly what MULE was designed for: a car landing on a sled, a sled holding a bridge, a bridge holding a car, all in the last few seconds, all with no second chance. Rockets need the same thing, just bigger and faster.

  

### 15.7 Open questions (new list, round 12) — gimballed allocation done in §16 (round 12); the rest carries to the round-13 list at §16.7

  

    
- Widen the joint slot to ±75 mm (or accept the 2 kN plate loads) — a decision, not more sim.
    
- Fan supplier outreach: eP05-21 pricing and lead time for 60 units.
    
- Joint drawing review (his call), then build one joint and load-test the pin.
    
- Noise: nothing to do until the prototype fan runs.
    
- Car-as-generator: EV plug-in hardware spec; roller unit only if a sub-113 kg design is found.
    
- Emergency procedures: land immediately on turbine failure; the 2-fan-out landing is a 5 m/s touchdown — the legs must be rated for it.
    
- Rockets: which version first — the catch sled (needs a leg-less booster customer), the control re-solve (a software-only change, the cheapest to prove), or the tethered test rig (buildable with MULE hardware)?
  

  

## 16. Design round 12 — gimballed allocation (2026-11-18)

  

Round 11 suggested a rocket’s gimballed re-solve (thrust + gimbal angle as variables) could do better than the fixed-direction LP. This round tests that, and corrects it.

  

Script: `mule_rocket_gimbal.py`. Planar (2D) model: engines on a line at positions x<sub>i</sub>, centre of mass at height h above the engine plane. Each engine has thrust T<sub>i</sub> (0..T<sub>max</sub>) and gimbal angle φ<sub>i</sub> (±10°). Level hover needs net horizontal force 0 and net torque about the CM 0; the objective is maximum vertical thrust. One engine fails. Compared: (a) fixed-direction LP, (b) gimballed re-solve (SLSQP), (c) shut down the opposite engine.

  

**End failure** (the failed engine has an exact mirror). The shutdown rule is already optimal, and the gimbal adds nothing.

  
  

    
      
      
      
    
    
      
        
        
        
      
      
        
        
        
      
      
        
        
        
      
    
  |  | 9-engine line | 12-engine line |
|---|---|---|
| (a) fixed LP | 7.000×T<sub>max</sub> (77.8%) | 10.000×T<sub>max</sub> (83.3%) |
| (c) shut down opposite | 7.000×T<sub>max</sub> (77.8%) | 10.000×T<sub>max</sub> (83.3%) |
| (b) gimballed, h=2 and h=5 | 7.000×T<sub>max</sub>, max \|φ\| 0.00° | 10.000×T<sub>max</sub>, max \|φ\| 0.00° |

  
  

**Middle failure** (the failed engine has no clean mirror). This is the first case where the re-solve gains thrust over the shutdown rule — but the gimbal still adds nothing on top of the LP.

  
  

    
      
      
      
    
    
      
        
        
        
      
      
        
        
        
      
      
        
        
        
      
    
  |  | 9-engine line, engine at x=−2 out | 12-engine line, engine at x=−3.5 out |
|---|---|---|
| (a) fixed LP | 7.500×T<sub>max</sub> (83.3%) | 10.364×T<sub>max</sub> (86.4%) |
| (c) shut down opposite | 7.000×T<sub>max</sub> (77.8%) | 10.000×T<sub>max</sub> (83.3%) |
| (b) gimballed, h=2 and h=5 | 7.500×T<sub>max</sub>, max \|φ\| 0.00° | 10.364×T<sub>max</sub>, max \|φ\| 0.00° |

  
  

The LP’s solution for the middle failure is to throttle the far engine down instead of shutting it off — the 9-engine line runs the far engine at 0.5×T<sub>max</sub> (7 + 0.5 = 7.5); the 12-engine line runs it at 0.364×T<sub>max</sub> (10 + 0.364 = 10.364). The shutdown rule wastes that engine entirely, which is why the re-solve gains +7.1% (9-engine) and +3.6% (12-engine).

  

**Correction to Round 11.** The gimballed re-solve does not add static thrust on top of the fixed-direction LP. The optimizer sets every gimbal angle to 0 in all four cases, at both h=2 and h=5. Vectoring thrust reduces the vertical component (cos φ < 1) and creates a horizontal force that must be cancelled by vectoring another engine the other way, and the torque is already balanced by the thrust distribution alone. So the gimbal is not a static allocation gain.

  

Its real value is elsewhere, and it is real: (a) **minimum throttle.** Rocket engines cannot throttle below ~40–70% (a Merlin’s minimum is ~40%). If the LP wants to run the far engine at 0.364×T<sub>max</sub>, a real engine cannot do that — it must either shut down or stay above its minimum. The gimbal can balance the torque instead, letting the engine stay above its minimum. (b) **Speed.** A gimbal moves in ~0.1 s; throttling an engine takes ~1 s. For a dynamic correction (a gust, a tilt at touchdown), the gimbal is the fast loop and the throttle is the slow one. So the gimbal is a dynamic control tool and a minimum-throttle workaround, not a static thrust gain.

  

**Summary of Version 2 after Rounds 11–12.** The re-solve’s value is: generality (any failure pattern, any geometry), the level-first weighting (roll/pitch 10×, stay level and accept a descent), and a thrust gain over the shutdown rule when the failure has no clean mirror (a middle failure: +7.1% on a 9-engine line, +3.6% on a 12-engine line). It does not gain thrust for an end failure, and the gimbal does not add static thrust on top of it.

  

### 16.7 Open questions (new list, round 13) — tethered test rig done in §17 (round 13); the rest carries to the round-14 list at §17.7

  

    
- Widen the joint slot to ±75 mm (or accept the 2 kN plate loads) — a decision, not more sim.
    
- Fan supplier outreach: eP05-21 pricing and lead time for 60 units.
    
- Joint drawing review (his call), then build one joint and load-test the pin.
    
- Noise: nothing to do until the prototype fan runs.
    
- Car-as-generator: EV plug-in hardware spec; roller unit only if a sub-113 kg design is found.
    
- Emergency procedures: land immediately on turbine failure; the 2-fan-out landing is a 5 m/s touchdown — the legs must be rated for it.
    
- Rockets: which version first — the catch sled, the control re-solve, or the tethered test rig? The rig is now specced (see §17); it is the only version buildable with MULE hardware and it adds no time to the build plan.
  

  

## 17. Design round 13 — the tethered test rig (2026-11-18)

  

Version 3, specced. Rocket landing software is tested on the ground, in sim, then in the air with a real rocket. There is no in-between. This is the in-between: a 1-tonne booster-section test article on a MULE bridge-config sled, tethered to a genset, practicing the last 10 seconds over and over, with a kill switch that drops it onto legs if the control fails.

  

Script: `mule_test_rig.py` (the numbers below are computed, not hand-typed).

  

### 17.1 The test article

  

A 1,000 kg cylinder, ~2 m diameter, ~3 m tall — a booster section at test scale, not a real stage. It carries no engine; the sled’s fans are the thrust. It carries ballast (so the mass can be adjusted from ~500 kg to ~1,500 kg, to test different loadings), an IMU, and a data logger, so the article’s own attitude and acceleration are recorded independently of the sled’s. It mounts to the sled’s deck on a fixed cradle (bolted, not a catch cradle — the article is carried, not caught). The cradle keeps the shock absorbers from the joint design, so the mount absorbs the kill-switch drop.

  

### 17.2 The sled

  

The P2 prototype sled from the build plan (bridge config, 614 kg, 12 fan stations, 40 kWh battery), with two changes: the car deck is replaced by the article cradle, and the landing legs are sized for the kill-switch drop (see §17.4). No new sled is built — the rig is a use of the P2 sled, which is why it is cheap and adds no time.

  

Sled + article is 1,614 kg. Hover thrust 15.8 kN, fan power 608 kW; the tether provides 400 kW and the battery covers the remaining 208 kW, for 11.5 minutes of hover — enough for repeated 10-second runs in one sortie.

  

### 17.3 Tether and genset

  

The standard MULE tether: 1,000 V DC, 400 kW, 120 mm² Cu cable, ~30 m (the rig hovers at 3–10 m, so the tether is short). The genset is the round-3 unit: a 1 MW towable diesel on the ground. The dead-man pilot loop is the safety interlock — breakaway at 500 N, contactors open at both ends within 50 ms. The tether is the rig’s power and its leash.

  

### 17.4 Kill switch and legs

  

If the control fails (tilt > 5° or position error > 1 m), the kill switch cuts the thrust and the sled + article drop onto the legs. Nominal kill-switch height: 1 m. A 1 m drop is a 4.4 m/s impact, 15,833 J, needing a 0.17 m crush stroke at 6 g — and it matches the Round 4 hard landing (4.6 m/s), so the legs are already sized for it. A 3 m drop is 7.7 m/s and needs a 0.50 m crush stroke — a big leg — so the rig flies the kill-switch test at 1 m, not 3 m (the Round 11 figure of 3 m is corrected here).

  

### 17.5 Test program

  

Six runs, each with a pass criterion. ~30 runs total over 6 weeks.

  
  

    
      
      
      
    
    
      
        
        
        
      
      
        
        
        
      
      
        
        
        
      
      
        
        
        
      
      
        
        
        
      
      
        
        
        
      
    
  | Run | What it tests | Pass |
|---|---|---|
| T1 | Tethered hover, 60 s at 10 m | hold ±0.5 m; power within 10% of prediction (608 kW) |
| T2 | Descent and hover: 10 m → 3 m at 1 m/s, hold 30 s, ascend | descent rate within ±0.2 m/s; hover at 3 m ±0.5 m |
| T3 | Tilt disturbance at 3 m hover (ballast shift / commanded roll) | tilt corrected to <1° within 2 s |
| T4 | Fan-out at 3 m hover (cut one station) | re-solve holds level (tilt <3°); controlled landing or hover hold |
| T5 | Gust at 3 m hover | position error <1 m |
| T6 | Kill switch at 1 m (simulated control failure) | impact <5 m/s; no damage to article or sled |

  
  

### 17.6 Data and instrumentation

  

RTK GPS + lidar altimeter (position), IMU on the sled and a separate IMU on the article (attitude, acceleration), ESC telemetry (fan thrusts), tether voltage/current and battery SOC, kill-switch events (trigger condition, drop height, impact speed). Logged at 100 Hz for the fast channels, 10 Hz for the slow ones, and stored for analysis. The data is the point: it validates the Round 4/5 sims against a real vehicle, and it refines the control gains.

  

### 17.7 What it proves for rockets

  

The rig is hardware-in-the-loop for rocket landing software. A rocket’s landing controller — the allocation, the descent controller, the tilt correction — can be run on the rig (with the MULE sled as the vehicle) before it is flown on a real rocket. It proves the allocation logic on a real vehicle with a real test article, not just in sim; it proves the last-10-seconds control (descent, hover, tilt correction) with a representative mass; and it proves the kill switch and the legs. Cheap, repeatable, no pad to blow up.

  

Cost: $350k / $685k / $1,120k total (low / mid / high). The P2 sled is already in the build plan, so the incremental cost is only $50k / $85k / $120k (article + instrumentation + test site and crew). Schedule: the article and instrumentation are built in parallel with P2 (weeks 12–28); the test program runs weeks 28–34. The rig adds no time to the build plan.

  

### 17.8 Open questions (new list, round 15) — BellNet for the bridge done in §18 (round 15); the rest carries to the round-16 list at §18.7

  

    
- Widen the joint slot to ±75 mm (or accept the 2 kN plate loads) — a decision, not more sim.
    
- Fan supplier outreach: eP05-21 pricing and lead time for 60 units.
    
- Joint drawing review (his call), then build one joint and load-test the pin.
    
- Noise: nothing to do until the prototype fan runs.
    
- Car-as-generator: EV plug-in hardware spec; roller unit only if a sub-113 kg design is found.
    
- Emergency procedures: land immediately on turbine failure; the 2-fan-out landing is a 5 m/s touchdown — the legs must be rated for it.
    
- Rockets: the test rig is specced and is the cheapest version to build ($50k–120k incremental, no added time). The remaining rocket question is the catch sled’s customer — a leg-less booster — and the control re-solve’s proof case (the middle-failure gain, +7.1% on a 9-engine line).
  

  

## 18. Design round 15 — BellNet for the MULE bridge (2026-11-18)

  

The user’s pick (idea 3): the bridge sleds talk to each other with bell tones — acoustic, short-range, no radio. BellNet is his protocol, the bridge is his machine. Put them together.

  

Script: `mule_bellnet_bridge.py` (the dyad frequencies and frame durations below are computed from the BellNet21 tone grid, not hand-typed). BellNet21 itself is at `~/workspace/quatrian/bellnet21.py` — whole-tone grid from 300 Hz, 42 codes = 7 low × 6 high dyads, slot 0.50 s, SYNC 378/600/952/600/378. Its rise-in-energy Analyzer decoder is canonical for that line.

  

### 18.1 The honest limit, first

  

The bells cannot replace the radio for the primary control loop, for two reasons, both measured:

  

    
- **Too slow.** The leader-follower needs position updates at ~10 Hz (the Round 5 sim used a 0.1 s comms delay). A position update via bells needs ~6 symbols = 3 s. That is 30× too slow. A full BellNet21 frame with a 1-symbol payload is 16 symbols = 8.0 s.
    
- **Too noisy.** The fans are ~85–93 dBA at 7 m (sled spacing 7.6 m), and the LOW bell tones (300–1200 Hz) overlap the blade-pass harmonics (a 1.0 m fan at ~2,000 RPM, 7 blades: blade-pass ~233 Hz, harmonics 466/699/932 Hz). The HIGH tones (1347–4276 Hz) sit above the dominant harmonics, in a quieter band.
  

  

So the bells are the backup / fallback channel and the audible status channel, not the primary. The radio stays primary. That is still worth building, because the backup does not depend on radio at all — no RF interference, no jamming, no licensing — and because the bells give the operator an audible picture of the bridge’s state.

  

### 18.2 The bridge profile

  

Same BellNet21 dyads and tones, shorter framing. The full frame is too slow for the bridge, so the bridge profile is: a 2-tone sync (378 Hz, 952 Hz — the first and last tones of the BellNet21 SYNC) + payload + a 1-symbol checksum.

  
  

    
      
      
      
    
    
      
      
      
      
    
  | Frame | Symbols | Duration |
|---|---|---|
| Command (1 symbol) | 2 + 1 + 1 = 4 | **2.0 s** |
| Status (3 symbols) | 2 + 3 + 1 = 6 | **3.0 s** |
| Emergency shout (highest dyad ×3, no framing) | 3 | **1.5 s** |
| Full BellNet21 frame, for comparison | 16 | 8.0 s |

  
  

### 18.3 Vocabulary (BellNet21 dyads)

  
  

    
      
      
      
    
    
      
      
      
      
      
      
    
  | Symbol | Low + High | Meaning |
|---|---|---|
| `h` | 378 Hz + 1697 Hz | HOLD — hold position |
| `l` | 378 Hz + 4276 Hz | LAND — land now, all sleds descend |
| `f` | 300 Hz + 4276 Hz | FANOUT — sender reports a fan failure |
| `s` | 600 Hz + 1347 Hz | SOCLOW — battery low (SOC < 20%) |
| `a` | 300 Hz + 1347 Hz | ACK — acknowledge |
| `t` | 600 Hz + 1697 Hz | STATUS — a status broadcast follows (SOC digit + fan-out digit) |

  
  

A status payload is `t` + a SOC digit (0–9, the decile: 9 = 90–100%) + a fan-out digit (0–9, the number of fans out). Example: sled 2 at SOC 80%, 0 fans out sends `t`, `8` (952 Hz + 3394 Hz), `0` (756 Hz + 2138 Hz) — 3.0 s with sync and checksum.

  

The emergency shout is the highest dyad (1200 Hz + 4276 Hz) repeated 3 times, no framing, ~1.5 s. Any sled can shout it at any time, and all sleds descend on hearing it. It is the simplest and fastest signal in the protocol, by design.

  

### 18.4 Fallback mode (radio failed)

  

If the radio link fails (no position update for >0.5 s), the sleds switch to bell mode. The key point: **each sled holds its OWN RTK GPS position.** It does not need the leader’s position to hold still — each sled has its own GPS — so there is no drift problem from the slow bell rate. The bells carry commands and status, not position.

  

A LAND command reaches all sleds in ~2 s; the emergency shout in ~1.5 s. That is fast enough to coordinate a safe landing, which is what the backup is for. The followers do not need 10 Hz updates to land — they need a “land now” command and their own GPS.

  

### 18.5 Audible status (the heartbeat)

  

Each sled sings a short status frame once per cycle, on a rotating schedule (TDMA: 4 sleds, a 20 s cycle, a 5 s slot each — channel usage 4 × 3.0 s / 20 s = 60%). The operator standing on the bank hears the bridge’s state without looking at a screen: the SOC digit and the fan-out count, in the sled’s own voice. A sled at SOC 80% with all fans healthy sings `t 8 0`; a sled with a fan out sings its count. The bridge has a heartbeat you can hear.

  

### 18.6 Noise mitigation

  

The SNR is the key constraint. A horn at 110 dBA at 1 m gives ~92 dBA at 7.6 m (110 − 20·log<sub>10</sub>(7.6)) — about the same as the fan noise, so SNR ~0 dB, marginal. A horn at 120 dBA at 1 m gives ~102 dBA at 7.6 m — SNR ~+12 dB, reliable. The mitigations, in order: use the HIGH tones (1347–4276 Hz, above the blade-pass harmonics); a loud directional horn aimed along the bridge axis (the sleds are in a line, so each sled has a neighbour to its left and right); and, as a fallback, a brief thrust reduction — a “listen window” — so the sleds can hear the bells over their own fans.

  

### 18.7 What it is

  

A protocol spec, not a build. BellNet21 dyads and tones, a bridge profile frame (2.0 s for a command, 3.0 s for a status, 1.5 s for the emergency shout), a fallback mode that holds each sled on its own GPS, and an audible heartbeat the operator can hear. The bells do not replace the radio. They are the channel that still works when the radio does not, and the voice the bridge speaks in.

  

### 18.8 Open questions (new list, round 17)

  

    
- Widen the joint slot to ±75 mm (or accept the 2 kN plate loads) — a decision, not more sim.
    
- Fan supplier outreach: eP05-21 pricing and lead time for 60 units.
    
- Joint drawing review (his call), then build one joint and load-test the pin.
    
- Noise: nothing to do until the prototype fan runs.
    
- Car-as-generator: EV plug-in hardware spec; roller unit only if a sub-113 kg design is found.
    
- Emergency procedures: land immediately on turbine failure; the 2-fan-out landing is a 5 m/s touchdown — the legs must be rated for it.
    
- Rockets: the test rig is specced; the catch sled needs a customer.
    
- BellNet bridge: the protocol is specced (§18). The SNR was answered in simulation in round 16 (§18.9) — decodable at every design SNR, high tones surviving every time. The real bench test (horn + mic + running fan) still stands as the check that would close it.
  

  

### 18.9 Round 16 — simulated bench test (2026-11-19)

  

Simulation-first answer to the open test in §18.8: is a HIGH bell tone actually decodable over fan noise at 7.6 m? No hardware, no horn, no fan — the real bench test still stands.

  

Script: `mule_bellnet_bench_sim.py`, results in `mule_bellnet_bench_sim_results_2026-11-19.md` (+ raw `mule_bellnet_bench_sim_results.json`). Frames synthesised with the BellNet21 bell shape (0.46 s bells, 1.5f overtone), bridge profile: 2-tone sync (378, 952 Hz) + payload + 1-symbol checksum (code-sum mod 42), slot 0.50 s. Frames tested: LAND `l`, STATUS `t80`, HOLD `h`, emergency shout `9` ×3. Fan noise (synthetic, stated model): broadband pink-ish noise + harmonic tones at 233/466/699/932/1165 Hz, scaled to the target SNR. Decoding: canonical BellNet21 rise-in-energy Analyzer, symbols read at known slot times after a 2-tone sync search.

  

**Result: decodable at every SNR the design actually implies, with margin.** 72 trials (4 frames × 9 SNR levels × 2 seeds), 216 symbols, sync found in all 72.

  
  

    
      
      
    
    
      
      
      
      
      
      
      
      
      
    
  | SNR (in-slot bell RMS vs noise RMS) | Symbols correct |
|---|---|
| clean | 24/24 |
| +17 dB (120 dB horn / 85 dB fan) | 24/24 |
| +9 dB (120 dB horn / 93 dB fan) | 24/24 |
| +7 dB (110 dB horn / 85 dB fan) | 24/24 |
| −1 dB (110 dB horn / 93 dB fan) | 24/24 |
| −5 dB (stress) | 24/24 |
| −10 dB (stress) | 22/24 |
| −15 dB (stress) | 18/24 |
| −20 dB (stress) | 13/24 |

  
  

First errors appear at −10 dB — about 9 dB below the worst design case (−1 dB, 110 dB horn against the loudest 93 dB fan). The 120 dB horn (+9 to +17 dB) sits 19–27 dB above the break point.

  

**Failure mode — matches §18.1/§18.6’s prediction.** All 18 wrong-symbol errors in the stress runs were low-band errors; 0 were high-band errors. E.g. `t` (600 + 1697 Hz) read as `b` (300 + 1697 Hz), `h` (378 + 1697 Hz) read as `b`, `9` (1200 + 4276 Hz) read as `l` / `f` (378/300 + 4276 Hz) — the high tone survived every time, the low tone was pulled onto a blade-pass harmonic. One symbol at −20 dB was missed entirely. This is exactly §18’s claim: the LOW tones (300–1200 Hz) overlap the blade-pass harmonics (233/466/699/932 Hz); the HIGH tones (1347–4276 Hz) sit above them.

  

**Correction caught during the run (kept in the record).** The first pass scaled noise to the whole file’s RMS — which includes ~1 s of silence at each end — and passed everything, even at −1 dB. That was a scaling error, not a result. It was fixed to in-slot bell RMS (RMS over bell-active samples only) and the sweep extended to −20 dB; only then did the −10 dB threshold emerge. The numbers above are from the corrected run.

  

**What this does NOT close.** Synthetic fan spectrum, not a measured one; real fan noise varies in time and has a different spectrum. Only 2 seeds per condition (small sample); the threshold is “~−10 dB”, not a precise figure. No distance, reflection, horn directivity, or microphone placement in the model — all are bench-test variables. The real bench test (horn + mic + running fan) is still the check that would close §18.8. This sim says that test is worth doing, and that the 110 dB horn is probably enough — it does not replace it.
