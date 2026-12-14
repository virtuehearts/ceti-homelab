# CETI Plant Watering Unit — cheap Temu build

Date: 2026-12-13
Owner: Jero (Toronto)
Site (confirmed by Jero 2026-12-13 17:49): **indoor, near a window, power supply available, 6-outlet GFCI.** Design for 1-4 pots until pot count is confirmed.
Goal: Stop plants dying from inconsistent watering. Local-first, CETI decides, ESP32 only senses + pumps. No Temu/Tuya cloud app.

Site implications:
- GFCI outlet is the right protection for anything mains-powered near water — use it for the 5V adapter. Still keep only 5V low-voltage wiring at the jug/pots; mains stays at the outlet/adapter, electronics box above waterline.
- Near-window in December Toronto still means short, weak daylight. CETI's BH1750 will measure real lux for a week before any grow-light purchase is considered — measure first, spend later.
- Keep leaves off cold window glass and pots out of direct radiator/vent airflow; rotate pots a quarter turn every few days.
- Jug placement: floor or low shelf beside the pots, waterline below soil level (anti-siphon), tubing rising to emitters.

## Immediate rescue (before parts arrive — Temu shipping takes days)

Toronto in December: low light + heated dry air + cold windows. Most indoor deaths now are overwatering in low light, then root rot — not thirst.

10-minute triage tonight:
1. Finger test: push a finger 2 inches (5 cm) into soil. Wet/soggy = do NOT water. Dry and crumbly = water slowly until a little drains, then empty the saucer.
2. Drainage: every pot must have holes. If water sits in a decorative outer pot, pour it out. Roots sitting in water rot.
3. Lift the pot: heavy = wet, light = dry. Learn the weight — this is what the moisture sensor will replace.
4. Roots/leaves check: yellow mushy stems + sour soil smell = rot. Brown crispy edges + dry soil = underwater / dry air. Drooping with wet soil = rot, drooping with dry soil = thirst. They look similar, treatment is opposite.
5. Light: move to the brightest spot that is not touching cold glass. Rotate a quarter turn every few days. In December, "bright" is scarce — a plant 2 m from a window is in low light.
6. Air: keep off radiators / heat vents, and not pressed against a cold windowpane.
7. Do not fertilize a struggling plant in winter, do not repot unless roots are rotting, do not water on a fixed schedule.

If soil is soggy and stems are mushy: stop watering, improve airflow, remove dead leaves. If soil is bone dry and plant is drooping: water thoroughly once, then leave it to recover for a day before judging.

## Architecture (CETI-powered, local)

```
[Capacitive moisture] --analog--> ESP32 --WiFi LAN--> CETI (laptop/node, Python)
[AHT20 temp/humidity] --I2C----->   ^                     |
[BH1750 light lux] ----I2C------>   |                     | decision: dose / wait / alert
[Float switch in jug] ---------->   |                     v
                                    +---- pump command <--+
[5V pump in jug] <--MOSFET/relay-- ESP32
        |
   silicone tube -> tee -> drip emitters -> pots
```

- ESP32 firmware is dumb on purpose: read sensors every 5-15 min, publish to CETI (MQTT or simple HTTP POST on LAN), obey a bounded pump command, enforce hard safety limits locally even if CETI is offline.
- CETI does the thinking in Python (Jero's rule: math in Python, never the LLM): soil drying rate per pot, light integral for the day, humidity/temp trend, time of day, last dose + soak time. Small pulse doses (e.g. 5-10 s pump, wait 10 min, re-read) instead of one big flood.
- CETI logs every reading and decision with provenance, learns each pot's dry-down curve, and alerts on low jug, sensor fault, or moisture not rising after a dose (blocked emitter / empty jug / pump fault).
- No cloud, no Temu app, no account. If WiFi/CETI is down, ESP32 holds last safe state and does not water blindly beyond its local cap.

### Hard safety limits (in ESP32 firmware, not just CETI)
- Max pump run: 30 s continuous, max total per pot per day (set after calibration).
- Float switch low = pump disabled, alert. Never run the pump dry.
- Moisture sensor reading stuck / out of range = no watering, alert.
- Anti-siphon: keep jug water level below pot soil level, or loop tubing above jug waterline with a check valve, so gravity cannot drain the jug into a pot.
- 5V USB power only near water. No mains in the watering unit. Electronics box above waterline, drip loop in cables.

## Parts (Temu only — live prices pending browser check)

Core (1-4 pots, one jug):
1. ESP32-C3 SuperMini (USB-C) or ESP32 WROOM-32 DevKit V1 — WiFi brain node. C3 is cheaper/smaller; DevKit has more pins for expansion.
2. Capacitive soil moisture sensor v1.2 (analog) — one per pot. Capacitive only; resistive forks corrode.
3. AHT20 temperature + humidity module (I2C) — DHT22/AM2302 as fallback.
4. BH1750 light sensor module (I2C, lux).
5. 5V mini submersible pump (3-5V) — sits in the jug.
6. Pump driver: IRF520 MOSFET module (silent, pulse dosing) or 1-channel 5V relay module (simple, isolated). Either works; MOSFET preferred for CETI pulse control.
7. Silicone tubing + drip kit: tube, tees, adjustable drip emitters/stakes, end caps.
8. Float switch (water level) — low-jug cutoff.
9. Dupont jumper wires (female-female) + mini breadboard for prototyping.
10. Waterproof IP65 project box — keep ESP32/drivers dry.

Assumed already owned / $0: water jug (4L+ with lid), USB 5V 2A phone charger + cable, pots with drainage, soil. Say so if a charger/cable must be added to the Temu order.

Optional, cheap, useful:
- 0.96" OLED SSD1306 (I2C) — local moisture/lux readout, good CETI demo surface.
- Extra capacitive moisture sensors (~$2-3 each) — one per additional pot is the real scaling cost.
- Check valve — anti-siphon insurance.

Scaling: 1 pump + manifold waters all pots together in v1. Per-pot control later = one moisture sensor per pot + either timed emitter tuning (cheap) or solenoid valves (adds cost/power, defer).

## Wiring sketch (ESP32-C3 SuperMini)

- AHT20: 3.3V, GND, SDA=GPIO8, SCL=GPIO9 (I2C)
- BH1750: same I2C bus, 3.3V, GND, SDA=GPIO8, SCL=GPIO9 (different address, shares bus)
- Moisture sensor 1: 3.3V, GND, AOUT=GPIO3 (ADC). Extra pots: GPIO4, GPIO5...
- Float switch: GPIO10 to GND, internal pull-up (closed = water OK, tune to switch type)
- MOSFET/relay IN: GPIO6. Pump: 5V (USB VBUS / separate 5V rail) -> pump -> MOSFET -> GND. Common ground ESP32 + pump supply. Flyback protection: relay modules include it; MOSFET modules for motors usually include a diode — verify on the listing, add a diode across the pump if not.
- Power ESP32 + pump from one 5V 2A USB supply for v1; if the ESP32 resets when the pump starts, split supplies or add a bulk capacitor — pump inrush is the usual culprit.

Calibration (do once, CETI stores it):
- Moisture: record ADC in air (dry), in dry soil, in freshly watered soil, in water (wet). Map to 0-100% per sensor/soil. Raw factory % is meaningless.
- Pump: time how many mL the pump delivers in 10 s through the actual tubing/emitters. CETI doses in mL, not seconds.
- Light: BH1750 lux is good enough for trend/DLI estimation indoors.

## CETI decision logic v1 (Python)

Every 10 min:
1. Read moisture (median of 5 samples), temp, humidity, lux, jug level.
2. If jug low or sensor fault: alert, no watering.
3. If moisture < plant low threshold AND last dose was >60 min ago AND daily cap not reached: dose 50-100 mL (tuned per pot size), log it, schedule a re-read in 10 min.
4. If moisture did not rise after a dose: alert (blocked emitter / pump / empty jug), stop dosing that pot.
5. Track dry-down rate: if a pot dries much faster than usual, CETI notes heat/light change rather than just watering more.
6. Night rule: prefer morning watering; avoid late-evening doses unless critically dry (wet soil overnight invites rot/fungus gnats).

Plant profiles: start with one generic profile (water at ~30% calibrated moisture, target ~60%), then split per plant type once Jero names the plants.

## Temu candidates found (2026-12-13, preliminary — product-page verification pending)

The signed-out Temu search identified strong candidates for all 9 slots before the Google sign-in card lapsed (~19:51 ET) and the browser task ended. Prices below are candidate prices from the search, **not yet verified on each product page** for final price/stock/image. Restarting the Temu sign-in completes verification.

| Slot | Candidate | Price (CAD, preliminary) |
|---|---|---|
| ESP32 board | ESP32-C3 SuperMini (Type-C) | $3.25 |
| Soil moisture | Capacitive sensor 4-pack ($2.03 each, covers 4 pots) | $8.13 |
| Temp/humidity | DHT22 5-pack ($1.47 each; spares included) | $7.34 |
| Light | BH1750 module | $2.25 |
| Pump + driver | Pump + MOSFET driver kit (combined slot) | $9.83 |
| Drip | Drip irrigation kit | $6.93 |
| Jug level | Float switch | $2.65 |
| Wiring | Dupont jumper wires | $1.94 |
| Housing | Waterproof enclosure (candidate found, price to verify) | TBD |

Priced subtotal: **CA$42.32** + enclosure. Packs push the total up but cover multi-pot expansion; a single-pot trim (single sensor/DHT) could land lower at verification time.

## Temu search terms (fallback if sign-in is skipped)

Prices below are typical Temu Canada ranges from general market knowledge, **unverified** — live checked prices replace them once Temu sign-in clears. Search each term in the Temu app/CA site, sort by price, check the listing matches the spec notes.

| # | Search term (Temu) | Spec to match | Typical range (CAD, unverified) |
|---|---|---|---|
| 1 | ESP32-C3 SuperMini development board | USB-C, WiFi, bare board | $4-7 |
| 2 | capacitive soil moisture sensor | v1.2 analog, capacitive (not resistive fork) | $2-4 each |
| 3 | AHT20 temperature humidity sensor module | I2C | $2-4 |
| 4 | BH1750 light sensor module GY-302 | I2C lux | $2-4 |
| 5 | mini submersible water pump 5V | 3-5V DC, for jug | $3-6 |
| 6 | IRF520 MOSFET driver module (or 5V relay module 1 channel) | pump driver | $2-4 |
| 7 | drip irrigation kit adjustable emitters | tubing + tees + drip stakes | $5-10 |
| 8 | float switch water level sensor | small vertical float | $1.50-3 |
| 9 | dupont jumper wires female female 20cm | 40-pin pack | $2-3 |
| 10 | waterproof plastic project box IP65 | ~100x68x50mm | $3-5 |

Estimated core total: roughly CA$28-45 before any Temu coupons/shipping threshold. A 5V 2A USB adapter + USB-C cable adds ~$4-7 if Jero's power supply is not already a 5V USB source.

## Code drafted (2026-12-13)

- CETI controller: `ceti_controller/plant_controller.py` — stdlib-only HTTP service (`POST /plant/reading`), decision logic with calibration, soak recheck (30 min), daily cap, failed-dose alert, JSONL logging with provenance. Tests: `ceti_controller/test_plant_controller.py` — **9/9 passing**, plus a live endpoint smoke test (dry reading → 75 mL dose, 6.25 s pump).
- ESP32 firmware: `firmware/main.py` — MicroPython for ESP32-C3 SuperMini; AHT20 + BH1750 I2C drivers, median-of-5 moisture reads, float-switch cutoff, hard caps (30 s max pump, 4 doses/day), fail-safe pump-off on any error, no autonomous watering offline in v1. Syntax-checked; needs on-hardware test once parts arrive.
- Before first run: set WiFi + CETI LAN URL in firmware, calibrate moisture ADC dry/wet per pot, measure pump mL/s, set pot profiles in the controller.

## Open questions for Jero
- How many pots, what plants, pot sizes? (indoor + near window confirmed 2026-12-13)
- Symptoms now: yellow, drooping, crispy, mold, fungus gnats, leaf drop? Soil wet or dry on the finger test?
- Jug size on hand (4L+ with lid preferred)?
- Is the power supply a 5V USB adapter, or a bench supply? (GFCI outlet confirmed)
- Temu sign-in route for live price verification (pending since 2026-12-13 17:49)
