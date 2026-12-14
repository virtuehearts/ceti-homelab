# Mission CETI — Sim-to-Real 9-Zone Herb Lab (Temu build)

Turns the Window Herb Lab V3 simulation (ceti.darknet.ca/plantlab) into
real hardware: 3 tiers × 3 herbs, 9 soil sensors on a 16:1 multiplexer,
one mini 12V pump per zone (9 pumps in the jug) on a GPIO expander, CETI
deciding locally in Python. Site: indoor near window, GFCI outlet,
low voltage only near water.

**Architecture decision (Jero, 2026-12-13): per-zone mini pumps, not
solenoid valves.** Temu Canada's verified water-rated 12V valve costs
CA$41.70 each (CA$375.30 for nine); mini pumps do the same job for an
estimated CA$5–8 each with simpler hydraulics.

## Parts list (Temu only)

Prices marked (v1) are preliminary candidates from 2026-12-13.
Prices marked (verified) were checked on Temu Canada product pages
2026-12-13. Prices marked (search) are Temu search/quick-look prices
not yet verified on the product page (sign-in gate). Nothing ordered.

### Reused from the v1 core list
| Part | Qty | Temu search | Price |
|---|---|---|---|
| ESP32-C3 SuperMini | 1 | `ESP32-C3 SuperMini` | CA$3.25 (v1) |
| Capacitive soil moisture sensor | 9 | `capacitive soil moisture sensor 10 pack` | **CA$8.41 / 10-pack (verified)** |
| AHT20 temp/humidity (I2C) — DHT22 5-pack also works | 1 | `AHT20 module I2C` | CA$7.34/5-pack DHT22 (v1) |
| BH1750 light sensor | 1 | `BH1750 light sensor module` | CA$2.25 (v1) |
| Float switch (jug low) | 1–2 | `float switch water level` | CA$2.65 (v1) |
| Dupont jumper wires | 1 set | `dupont jumper wires` | CA$1.94 (v1) |
| Waterproof enclosure | 1 | `waterproof project box` | TBD (v1) |

### New for 9 zones (the sim's "driver hardware + expander")
| Part | Qty | Temu search | Price |
|---|---|---|---|
| CD74HC4067 16:1 analog multiplexer module | 1 | `CD74HC4067 multiplexer module` | **CA$1.57 / 2-pack (verified)** |
| PCF8575 16-bit I2C expander module (MCP23017 not sold on Temu Canada) | 1 | `PCF8575 module` | **CA$4.14 / 2-pack (verified)** |
| 12V mini brushless submersible pump, 240 L/H, 3 m head | 9 (single-unit listing; no cheaper pack found) | `12V mini submersible pump` | **CA$6.24 each = CA$56.16 (verified)** |
| MOSFET driver modules, dual, 6pcs = 12 channels | 1 set | `MOSFET trigger module` | **CA$4.02 (verified)** |
| ~~12V main pump~~ | — | replaced by per-zone pumps | — |
| 12V 5A DC adapter | 1 | `12V 5A power adapter` | **CA$22.39 (verified)** |
| LM2596 buck converter (12V→5V for ESP32) | 1 | `LM2596 buck converter` | **CA$2.34 / 2-pack (verified)** |
| Soft tubing 9 m + check valves 10-pack | 1 set | `aquarium tubing` / `check valve` | **CA$7.12 + CA$3.06 (verified; check valves are aquarium air type — anti-siphon loops stay primary)** |
| LED grow light bars, 4-pack USB with timer | 1 pack | `LED grow light strip` | **CA$15.75 (verified)** |
| Tiered plant stand (Black-Tiered Shelf, ~106 cm) | 1 | `3 tier plant stand indoor` | **CA$34.98 (verified; the CA$19.64 search price was the flat Linear model)** |
| Drip trays | 3–9 | `plant drip tray` | CA$8–12 (est.) |
| Reservoir jug 10–20 L (or use a jug on hand) | 1 | `water storage container 20L` | CA$8–12 (est.) |

**The valve problem (verified 2026-12-13):** Temu Canada has no cheap
water-rated 12V solenoid multi-pack. The verified AGASHE 12V NC valve is
CA$41.70 each → CA$375.30 for nine. Cheaper miniature valves on Temu are
rated for air/vacuum only. A JunGong 2W160-15 at CA$31.52 (search price)
is still unverified behind the sign-in gate.

**Totals (pump architecture, verified 2026-12-13):** 9-zone parts
**CA$159.94** (mux 1.57 + expander 4.14 + 9 pumps 56.16 + MOSFETs 4.02
+ adapter 22.39 + buck 2.34 + LED bars 15.75 + stand 34.98 + sensors
8.41 + check valves 3.06 + tubing 7.12). Add the v1 core still at
preliminary prices (ESP32 CA$3.25, DHT22 5-pack CA$7.34, BH1750
CA$2.25, float CA$2.65, wires CA$1.94 = CA$17.43) → **≈ CA$177.37 +
enclosure**. Skip the stand and LED bars if the window light suffices:
≈ CA$126.64 + enclosure. (The rejected valve architecture: ≈ CA$488.)

## Wiring (matches firmware/main_9zone.py)

- **Mux**: CD74HC4067 SIG→GPIO3, S0→GPIO4, S1→GPIO5, S2→GPIO6, S3→GPIO7,
  EN→GND, VCC→3.3V. Soil sensors on C0–C8 = zones 1–9.
- **I2C** (SDA GPIO8, SCL GPIO9): AHT20 0x38, BH1750 0x23, MCP23017 0x20.
- **Pumps**: PCF8575 P0–P8 → low-trigger MOSFET modules → 9 mini 12V
  pumps in the jug, one line each to its pot. PCF8575 outputs power up
  high; low-trigger modules read high as OFF, so pumps stay off at boot.
- **LEDs**: MOSFET ← GPIO2. GPIO1 spare.
- **Float switch**: GPIO10 → GND, internal pull-up.
- **Power**: 12V 5A adapter on the GFCI outlet → valves/pump/LEDs;
  LM2596 buck 12V→5V → ESP32. All grounds common. Mains stays at the
  wall; only 12V/5V/3.3V near water.

### Power budget (12V rail, worst case)
One pump at a time ~4 W + 3 LED strips ~24 W + ESP32 via buck ~2 W
≈ **30 W** → a 12V 5A (60 W) adapter has comfortable headroom.

## Water path

Jug (floor level, beside the rack — never above the pots, so gravity
cannot siphon) → 9 mini pumps submerged in the jug → one line per pump
up to its pot → emitter stake. Anti-siphon: loop each line above the
jug waterline before it descends to the pot (or fit a check valve per
line), so a stopped pump cannot let the pot drain back into the jug.

## Code (done, tested)

- `ceti_controller/plant_controller.py --zones`: 9 zone profiles
  (herb/tropical/succulent/fern presets per zone), driest-zone-first,
  one dose per cycle, per-zone daily caps, soak verification per zone,
  sensor-fault alert, LED decision (on 07:00–21:00 Toronto when
  lux < 3000). 18/18 tests pass (9 original + 9 new in test_9zone.py).
- `firmware/main_9zone.py`: mux scanning with settle + median,
  PCF8575 pump control (active-low, pumps off at boot), one-pump
  interlock, per-zone rolling 24 h
  cap (4 doses), 30 s pump hard cap, float cutoff, all valves closed
  on boot and on any error. Needs on-hardware test.
- Live smoke test 2026-12-13: zone-5 at 17% → dose 75 mL, valve 4,
  LEDs on. ✓

## Build order (bench first, plants last)

1. Bench: ESP32 + mux + 1 sensor → verify channel switching reads.
2. Bench: PCF8575 + MOSFET modules + 1 pump → on/off test, boot-state
   check (pump must stay off from power-on).
3. Wet bench: all 9 pumps in a bucket → leak test, measure mL/s per
   zone (top tier delivers less; per-zone calibration goes in the
   controller's PUMP_ML_PER_SEC_BY_ZONE).
4. Sensor calibration per pot (dry/wet ADC), set zone presets to the
   real herbs.
5. Live: rack by the window, jug low, trays under pots. First week:
   CETI logs everything; tune thresholds from the log, not from vibes.

## Safety rules (unchanged from v1, extended per zone)

- Pumps off = no water flow; anti-siphon loops stop back-drain.
- Firmware caps are independent of CETI: CETI down or WiFi down = no
  watering, never blind watering.
- One pump at a time; all pumps forced off on any error or boot.
- Per-zone soak check: if moisture doesn't rise ≥5% after a dose, CETI
  alerts (clogged emitter / stuck valve / empty jug) instead of dosing more.
- December Toronto rule: herbs die of overwatering, not thirst. Presets
  stay conservative until the log says otherwise.
