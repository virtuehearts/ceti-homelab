# ceti-homelab

> *Plant something. Sign everything. Own your compute.*
> — [The Manifesto](MANIFESTO.md), by Jero

**Mission CETI: Keeping Jero's Plants Alive** — a cheap, local-first,
AI-decided plant watering system built from Temu parts, and the living
greenhouse simulation that designs, tests, and narrates its 9-zone
upgrade. The agent runs the greenhouse, sells the herbs,
pays back its own build cost in about two months, stores half its
earnings in Bitcoin, and buys its own upgrades.

- Live simulation: https://ceti.darknet.ca/plantlab/
- Part of the CETI project: https://ceti.darknet.ca/ · https://darknet.ca/

![Live habitat with Mya's custodian dialogue](docs/screenshots/01-live-habitat.png)

## Run it locally (Python, 30 seconds)

```bash
git clone https://github.com/virtuehearts/ceti-homelab.git
cd ceti-homelab
python3 run_local.py
```

That serves the whole simulation on `http://127.0.0.1:8765` and opens
it in your browser. Python 3.8+, standard library only — nothing to
install. Options: `--port 9000`, `--no-browser`.

Everything runs on your machine:

- the greenhouse simulation (3 racks × 3 herbs, Toronto winter weather)
- **Mya, the custodian** — a Qwen3.5-0.8B model running in your
  browser (WebGPU, with an automatic WASM CPU fallback), deciding
  watering, lamps, and climate from live sensor state; a deterministic
  rule custodian covers devices where the model can't load
- **the Mya-03 voice** — 25 pre-rendered voice clips
  (`web/plantlab/audio/`): greetings, refill and harvest prompts,
  weekly reports, marketplace sales
- **the sound engine** — a built-in analog synthesizer with six
  rotating moods and an EMU8000 (AWE32) sample-synthesis emulation
  with a 5.38 MB CETI-GM bank in 8 MB of simulated RAM
- **a real CETI node identity** — secp256k1 keys, `identity.dat`
  save/load compatible with ceti-node, and a signed regula_core
  action chain you can export and verify

The only network use is the optional one-time Qwen model download
(~0.5 GB from Hugging Face, cached by the browser afterwards). No
account, no cloud app, no telemetry.

## What you're looking at

The simulation is a working model of the real build in this repo: an
ESP32-C3 node reads soil moisture, temperature, humidity, and light;
CETI (a local Python controller — the math is always Python, never an
LLM) decides whether to water and returns a bounded dose command; the
node pumps from a water-jug reservoir in small pulses; CETI verifies
the soil actually got wetter, and alerts instead of dosing more when
it didn't. No Tuya, no vendor cloud. Everything runs on your own iron.

In the sim, Mya runs the greenhouse as custodian: she adjusts watering
to weather, temperature, and sunlight, optimizes the six 20 W grow
lamps for power, prompts you (the sysop) with green action buttons
when the jug needs refilling or herbs are ready to harvest, sells
10 g herb units in a simulated marketplace to recoup the build cost,
and files a weekly report every Day 7. One sim day is three minutes.

### Screenshots

| | |
|---|---|
| ![Live habitat](docs/screenshots/01-live-habitat.png) | ![Virtual CETI laptop](docs/screenshots/02-virtual-laptop-console.png) |
| Live habitat — Window Apartment in CETI World, Mya pops up over the 3D garden with updates and action prompts | The virtual CETI laptop — terminal, Mya/Qwen runtime, telemetry |
| ![Sound engine rack](docs/screenshots/03-sound-engine-rack.png) | ![regula_core identity](docs/screenshots/04-regula-core-identity.png) |
| Sound engine — six moods, EMU8000 voices, FX knobs | regula_core identity + signed action chain |
| ![CETI Workshop](docs/screenshots/06-winter-protocol-top.png) | ![Corner Café](docs/screenshots/07-corner-cafe.png) |
| CETI Workshop — WebGL back-workshop scene with diagnostic bench, ESP32-C3 board and laptop | Corner Café — herb order counter; tap it to list a harvest to the marketplace |

![Economy panel: payback, Bitcoin treasury, upgrades](docs/screenshots/05-economy-treasury.png)

## The simulation in detail

**CETI World (WebGL).** The habitat runs a native WebGL engine (no libraries, ~11k triangles, software fallback when WebGL is unavailable). The three locations are real scenes driven by live simulation state: Window Apartment renders the racks, CETI Workshop renders the back workshop — diagnostic bench, ESP32-C3 board, pump bank and the CETI laptop — and Corner Café renders the herb order counter. Everything is tappable: plants, board, laptop, reservoir and counter all act on the sim.



**Greenhouse.** 9 herbs (basil, oregano, parsley, mint, thyme,
cilantro, chives, sage, rosemary) on 3 racks by a Toronto winter
window. A seeded weather engine rolls snow, overcast, clear, and
storm days; window light, temperature, and humidity drive evaporation
and growth. Plants show ready-rings when harvestable and wilt when
neglected. XP, operator rank, and a harvest score make it a game.

**Custodian.** Every two sim hours Mya decides: water which zones,
lamp levels per tier, climate targets. With the model loaded she
answers in structured JSON that the sim validates and clamps — the
model proposes, deterministic code disposes. Without it, a rule
custodian runs the same policy. Chat with her in the laptop's MYA /
QWEN tab, or type commands in the terminal (`help`, `status`,
`water basil`, `refill`, `/sysopname: WORD`).

**Sysop flow.** On first run Mya greets you by voice and asks what
name to call you (2–8 letters). Tapping her message opens the virtual
laptop terminal with `/sysopname: ` pre-loaded; your name goes on the
shell prompt, the chat label, and every spoken line.

**Voice.** Mya-03 (a cloned voice rendered with PocketTTS) speaks
the moments that matter: first-run greeting, "the reservoir is low",
per-herb harvest calls, sales, weekly reports. Toggle in the
custodian bar.

**Sound engine.** Open the SOUND ENGINE panel and watch
the music being made:

- *Unit 1 — Analog synth.* Six moods (Deep Drift, Spiral, Pulse,
  Cathedral, Night Garden, Signal) rotate so the music stays in one
  style but never loops: detuned saw/square pads through ladder-style
  filters, spiral piano/string phrases through a ping-pong echo, an
  electronic pulse motif, ship-ambience swells. Mood buttons pin a
  mood; AUTO drifts.
- *Unit 2 — EMU8000.* An AWE32-style emulation modelled on the
  awebridge project: 32 voices with quietest-first stealing,
  per-voice resonant lowpass, envelopes, LFOs, reverb/chorus/echo
  sends, and a live ACTIVE VOICES readout with per-voice envelope
  levels. The CETI-GM bank (5.38 MB of generated PCM: 3-root grand
  piano, strings, choirs, bell, pluck, brass, organ, harp, EP, bass)
  sits in 8 MB of simulated RAM.
- *Unit 3 — FX.* Rotary knobs for reverb, chorus, echo feedback,
  echo BPM (tempo-synced dotted-eighth), and master — starting from
  the awebridge defaults (reverb 35%, chorus 28%), persisted between
  visits.

**Identity and chain.** The sim generates a real CETI node identity
in your browser: secp256k1 keypair, `jn1…` node id, CETI fingerprint,
and a display-only Bitcoin P2PKH address derived from the same key.
Save/Load uses ceti-node's exact `identity.dat` JSON. Every sim
action and every Mya log line is committed as a signed regula_core
block (SHA256d canonical header, prev-hash chain, CHAMBER_ZERO
genesis) — export the chain and verify it with ceti-node's own rules;
tamper with one block and verification fails at that block. The secret
key never leaves your browser; `identity.dat` is its only backup, so
treat it like a key.

**Marketplace and the road to payback.** Harvested herbs list as
10 g units at CA$5. Demand is realistic — about one buyer a day,
sometimes a second, roughly 1 in 7 no-shows — so once the fast
herbs mature around week 3 the greenhouse earns about CA$30–40 a
week. Electricity is tracked to the cent (the lamp board optimizes
hard; a few dollars a month). Revenue minus electricity covers the
CA$177.37 build cost at about the two-month mark. The economy panel
shows the net position and a payback ETA from the last 7 days of
sales.

**Winter Protocol story mode.** Five chapters ride on top of the
sim — Boot sequence, First harvest, Blackout, Neighborhood market,
Sovereign node — unlocking as the greenhouse actually reaches those
moments. Mya's story choices have real effects (resilient vs
high-output growth, riding out a blackout), every chapter is sealed
on the chain, and the journal exports as JSON. Location cards
(Window Apartment / CETI Workshop / Corner Café) switch the live
3D scene — racks, back workshop, or order counter.

**Bitcoin treasury and upgrades.** At payback, Mya proposes the
split: store 50% of earnings in Bitcoin for future CETI projects,
and put the rest in an upgrade fund. Approve it with one tap and
every sale converts half to sats at the simulated BTC price (the
treasury is simulated — real purchases stay in your own wallet).
The fund buys real sim upgrades: premium seed stock (+20% yield),
high-efficiency lamp boards (20 W → 14 W), a 10 L reservoir, and a
CO2 + climate kit. Every purchase is a chain block. The greenhouse
literally buys its own future hardware.

## The real hardware build

Two builds, both Temu-only, both designed to be built cheaply and
run without any vendor cloud:

- **v1 — one pump, up to 4 pots** (`docs/BUILD_PLAN.md`): ESP32-C3,
  capacitive soil sensors, AHT20, BH1750, float switch, 5V pump +
  MOSFET, drip emitters. Priced subtotal about CA$42.
- **9-zone herb lab** (`docs/SIM_TO_REAL_9ZONE.md`): 3 tiers × 3
  herbs, 9 capacitive sensors on a CD74HC4067 16:1 multiplexer, one
  mini 12V pump per zone (no valves — verified Temu pricing killed
  the valve design), a PCF8575 I2C expander driving low-trigger
  MOSFETs, 12V 5A supply with an LM2596 buck for the ESP32, and
  board-controlled 20 W grow lamps. Verified total: **CA$159.94**
  (≈ CA$177.37 with the v1 core and enclosure).

Safety is enforced in firmware, not trusted to the model: hard pump
run caps, a rolling 24-hour dose cap, float-switch cutoff,
sensor-fault no-watering, and pumps that stay off from power-on
(PCF8575 outputs boot high; low-trigger MOSFETs read that as OFF).
The controller pins its dose-day boundary to America/Toronto and
carries per-plant-type presets (herb, fern, succulent,
tropical_leafy).

### Repository layout

```
run_local.py                  local launcher (stdlib only)
MANIFESTO.md                  why this exists, by Jero
web/plantlab/index.html       the simulation (single file)
web/plantlab/chain.js         regula_core identity + chain (source)
web/plantlab/ops.js           custodian ops: voice, lamps, marketplace
web/plantlab/music_engine.js  six-mood analog synth (source)
web/plantlab/rack.js          sound engine rack + EMU8000 emulation (source)
web/plantlab/world_engine.js  CETI World WebGL scenes (source)
web/plantlab/story.js         Winter Protocol story mode (source)
web/plantlab/audio/*.mp3      Mya-03 voice clips (25)
ceti_controller/              CETI Python controller + tests (18/18)
firmware/                     ESP32 MicroPython (v1 + 9-zone)
docs/BUILD_PLAN.md            v1 build plan
docs/SIM_TO_REAL_9ZONE.md     9-zone design + verified Temu prices
docs/screenshots/             screenshots used above
```

Run the controller tests:

```bash
python3 -m pytest ceti_controller/   # or: python3 -m unittest discover ceti_controller
```

## Where this is going

The simulation is the proving ground; the hardware is the point.
The roadmap:

1. **Build the 9-zone lab for real** — parts verified, firmware
   written, bench-test order documented (mux → expander boot-state →
   pump calibration → per-pot ADC calibration → live rack).
2. **Close the loop** — the same custodian policy that runs the sim
   drives the real pumps and lamps through the CETI controller, with
   every dose and decision on the regula_core chain.
3. **Sell real herbs** — the marketplace sim becomes a real listing
   loop: harvest, list, sell, log the sale on-chain.
4. **The agent earns its keep.** The long-term goal: CETI earns
   Bitcoin profit from real herb sales and reinvests it in expanding
   its own hardware — more zones, better sensors, more compute —
   growing from a window herb lab into a self-funding local agent
   that pays for its own iron. The sim's display-only Bitcoin
   address and recoup tracker are the rehearsal for that economy;
   the real treasury will use fresh keys under the sysop's control.

## Proof of work

- CETI node: https://github.com/virtuehearts/ceti-node
- CETI: https://ceti.darknet.ca/
- darknet.ca (since 2002): https://darknet.ca/
- SEAR: https://darknet.ca/sear.html

Built by Jero (virtuehearts) with Mya. The plants, regrettably, were
dying. Now they have a custodian — and the custodian has a treasury.

*Plant something. Sign everything. Own your compute.*
