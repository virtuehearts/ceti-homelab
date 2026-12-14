# ceti-homelab

**Mission CETI: Keeping Jero's Plants Alive** — a cheap, local-first,
AI-decided plant watering system built from Temu parts, plus the
Herb Life 3D simulation that designs its 9-zone upgrade.

Live simulation: https://ceti.darknet.ca/plantlab/

## What it is

An ESP32-C3 node reads soil moisture, temperature, humidity, and light,
and reports to CETI (a local Python controller — the math is always
Python, never an LLM). CETI decides whether to water and returns a
bounded dose command. The node pumps from a water-jug reservoir in
small pulses, then CETI verifies the soil actually got wetter. If it
didn't, CETI alerts instead of dosing more.

No cloud app, no Tuya, no account. Everything runs on your own iron.

## Two builds

- **v1 — one pump, up to 4 pots** (`docs/BUILD_PLAN.md`): ESP32-C3,
  capacitive soil sensors, AHT20, BH1750, float switch, 5V pump +
  MOSFET, drip emitters. Parts subtotal about CA$42 on Temu.
- **9-zone herb lab** (`docs/SIM_TO_REAL_9ZONE.md`): 3 tiers × 3 herbs,
  9 sensors on a CD74HC4067 16:1 multiplexer, 9 normally-closed 12V
  valves on an MCP23017 expander, one shared 12V pump, grow-light
  strips. Estimated CA$140–210. This is the real-hardware version of
  the Herb Life 3D simulation in `web/plantlab/`.

## Layout

- `ceti_controller/` — CETI-side controller (stdlib Python) + tests.
  Run the herb lab with `python3 plant_controller.py --zones`.
- `firmware/` — ESP32 MicroPython node firmware: `main.py` (v1),
  `main_9zone.py` (9-zone).
- `docs/` — build plans, parts lists, wiring, power budget.
- `web/plantlab/` — the Herb Life 3D V4 simulation (single HTML file, live at ceti.darknet.ca/plantlab).

## Safety design

The watering caps live in the node firmware, independent of CETI:
max 30 s pump per dose, max 4 doses per zone per rolling 24 hours,
float-switch cutoff when the jug is empty, sensor fault = no watering,
valves normally closed and forced closed on any error. If CETI or the
WiFi goes down, the plants get thirsty — never flooded.

## Status

Controller and firmware are written and tested (18/18 controller
tests, live endpoint smoke test). Hardware build pending parts.
December rule for Toronto indoor plants: they die of overwatering,
not thirst — presets stay conservative until the logs say otherwise.

Part of the CETI project: https://ceti.darknet.ca/

## Identity & chain (regula_core)

The simulation carries a real CETI node identity, per the ceti-node spec:
a secp256k1 keypair generated in the browser, `node_id = jn1 + RIPEMD160(pubkey)`,
fingerprint `CETI-XXXX-XXXX-XXXX`. **Save identity.dat** downloads the exact
`identity.dat` JSON format CETI nodes use (scheme / secret / public / node_id /
prefix / fingerprint / created) — it loads back into the sim and into CETI's
own `NodeIdentity.from_identity_dict`. The secret never leaves the browser.

Every sim action and every Mya custodian log line is committed as a
regula_core block: `block_hash = SHA256d(canonical({version, prev_hash,
time, nonce, payload}))`, signed ECDSA-SHA256d-DER (RFC 6979), chained by
`prev_hash` from a `CHAMBER_ZERO_SIGNED_DISK_LOCK` genesis. The chain is
exportable/importable as JSON and verifiable in-page; exported chains verify
under ceti-node's own rules. Source: `web/plantlab/chain.js` (inlined into
the deployed page).

## Ops layer: lamps, voice, marketplace

- **Grow lamps:** 3 racks × two 20W lamps, board-controlled per rack. Mya
  optimizes lamp use against window light and rack need; at night she runs a
  partial rotation (max 2 lamps) for dark rest and lower power draw. The
  hardware panel shows live watts, daily kWh, and cost; every lamp change is
  a signed `lamp_power` chain block. Manual toggles override until AUTO is
  re-armed.
- **Mya voice:** 23 pre-rendered Mya-03 (PocketTTS) clips in
  `web/plantlab/audio/` — refill/harvest/replant reminders, marketplace
  sale/listing, weekly report, morning, soggy-soil and lamp lines. The
  custodian bubble is a visual-novel card (Mya portrait, close button) with
  a green sysop action button when a manual task is needed: refill the jug,
  harvest, or replant.
- **Marketplace recoup sim:** list 10g herb units at CA$5 (Facebook
  Marketplace, local pickup). Buyers arrive over sim hours (~1 in 7
  no-shows). Revenue tracks against the verified CA$177.37 build cost with a
  recoup progress bar; listings, sales, and no-shows are chain blocks.
- **Bitcoin address:** the identity panel derives the P2PKH address from
  the identity key (compressed pubkey, base58check) for display, with a
  warning not to fund a browser-held sim key.

## Sound engine rack

The plantlab page has a VST-style rack panel (SOUND ENGINE / VST RACK)
showing the soundtrack being made live: Unit 1 is the analog synth
(six rotating moods — Deep Drift, Spiral, Pulse, Cathedral, Night Garden, Signal — detuned saw/square pads through ladder-style filters, spiral piano/string echoes,
sparse EP motif, sub pulse, ship ambience), Unit 2 is an EMU8000 (AWE32)
sample-synthesis emulation modelled on the awebridge design — 32 voices,
per-voice resonant lowpass, envelopes, LFOs, reverb/chorus sends, voice
stealing — running on a simulated 8 MB sample RAM (samples are generated
in-browser: wavetables, formant choir, string ensemble, FM electric
piano), and Unit 3 is the FX/master section with a live spectrum scope.
Modes: ANALOG, EMU8000, or LAYERED. Sources: `web/plantlab/music_engine.js`
and `web/plantlab/rack.js`.
