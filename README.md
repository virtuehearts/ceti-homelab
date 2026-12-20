<p align="center">
  <img src="docs/artwork/beta16_mya_banner.webp" alt="Mya at the JERO-NODE CORE terminal wall — the CETI family of experiments" width="960">
</p>

# ceti-homelab

![Mission CETI — Mya tends the herb racks while Toronto sleeps under snow](docs/artwork/hero.webp)

> *Plant something. Sign everything. Own your compute.*
> — [The Manifesto](MANIFESTO.md), by Jero

**Mission CETI: Keeping Jero's Plants Alive** — a cheap, local-first,
AI-decided plant watering system built from Temu parts, and the living
greenhouse simulation that designs, tests, and narrates its 9-zone
upgrade. The agent runs the greenhouse, grows an audience, sells the
herbs, pays back its own build cost in about two months, stores half
its earnings in Bitcoin, and buys its own upgrades.

- Live simulation: https://ceti.darknet.ca/plantlab/
- Part of the CETI project: https://ceti.darknet.ca/ · https://darknet.ca/
- Sibling chambers: [Jero Terminal](https://github.com/virtuehearts/jero-terminal)
  ([play](https://ceti.darknet.ca/jero-terminal/)) and
  [StoryBlocks](https://github.com/virtuehearts/StoryBlocks)
  ([write](https://ceti.darknet.ca/storyblocks/)) — the same regula_core
  node identity and signed ledger, in a terminal RPG and a story engine.
  An identity.dat or chain exported here verifies there.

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
- **the Mya-03 voice** — 39 pre-rendered voice clips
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
when the jug needs refilling or herbs are ready to harvest, builds a
following and sells 10 g herb units in a simulated marketplace to
recoup the build cost, and files a weekly report every Day 7. One sim
day is three minutes. A pixel-art CETI boot sequence opens the sim —
at least eight seconds even on fast phones — while the sound engine
and music load behind it.

### The 3D scene

![CETI World — Window Apartment, herbs ready to harvest](docs/screenshots/01-3d-scene.png)

![CETI Workshop — the back-workshop scene](docs/screenshots/02-3d-workshop.png)

CETI World is a native WebGL engine (no libraries, ~11k triangles,
software fallback when WebGL is unavailable). The three locations are
real scenes driven by live simulation state: Window Apartment renders
the racks, CETI Workshop renders the back workshop — diagnostic
bench, ESP32-C3 board, pump bank and the CETI laptop — and Corner
Café renders the herb order counter. Everything is tappable: plants,
board, laptop, reservoir and counter all act on the sim. The engine
caches its geometry and skips redraws when the camera is still, so
the scene stays smooth on a phone.

### The interface

![The interface — live habitat first, one-line controls, stats strip](docs/screenshots/03-interface.png)

The habitat leads the page. Below it, simulation controls live on a
single line and the stats on a slim strip — the page is built to be
watched, not scrolled. Mya pops up over the 3D garden as a
visual-novel custodian card with her portrait, spoken lines, and
green action buttons when she needs you.

Fresh from the live greenhouse (2026-12-16):

![Live habitat on a phone — Mya greets the new sysop (live build)](docs/screenshots/family-greenhouse-phone.png)

![Custodian narration over the habitat — "Chives is driest at 37%" (live build)](docs/screenshots/family-vn-phone.png)

![The CETI mini-laptop sealing chain blocks live (live build)](docs/screenshots/family-chain-terminal.png)

![Live habitat on desktop (live build)](docs/screenshots/family-greenhouse-desktop.png)

### The terminal

![The virtual CETI laptop terminal](docs/screenshots/04-terminal.png)

Inside the sim sits a virtual CETI laptop with a working shell:
`help`, `status`, `water basil`, `refill`, `/sysopname: WORD`.
Custodian activity streams into the console as it happens, the
MYA / QWEN tab is where you chat with the model, and telemetry shows
the node thinking. On first run Mya greets you by voice and asks
what name to call you (2–8 letters); your name goes on the shell
prompt, the chat label, and every spoken line.

## The simulation in detail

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
custodian runs the same policy. Her decisions stream into the laptop
console, and the story panel always names your next step so you
never have to guess what the game wants.

**Voice and storyteller.** Mya-03 (a cloned voice rendered with PocketTTS) speaks
the moments that matter: first-run greeting, "the reservoir is low",
per-herb harvest calls, sales, weekly reports — and she *guides* you:
when a chapter unlocks she announces it by voice, and whenever your
next step changes (harvest ready, herbs to list, demand quiet, fund
ready) she says the one thing to do next, in the bubble and out
loud. Toggle in the custodian bar.

**Sound engine.** Open the SOUND ENGINE panel and watch
the music being made:

- *Unit 1 — Analog synth.* Six moods (Deep Drift, Spiral, Pulse,
  Cathedral, Night Garden, Signal) rotate so the music stays in one
  style but never loops: detuned saw/square pads through ladder-style
  filters, spiral piano/string phrases through a ping-pong echo, an
  electronic pulse motif, ship-ambience swells. Mood buttons pin a
  mood; AUTO drifts. Notes are scheduled on the audio clock with
  lookahead, so the soundtrack stays smooth even while the sim works.
- *Unit 2 — EMU8000.* An AWE32-style emulation modelled on the
  awebridge project: 32 voices with stealing, per-voice resonant
  lowpass, envelopes, LFOs, reverb/chorus/echo sends, and a live
  ACTIVE VOICES readout with per-voice envelope levels. The CETI-GM
  bank (5.38 MB of generated PCM: 3-root grand piano, strings,
  choirs, bell, pluck, brass, organ, harp, EP, bass) sits in 8 MB
  of simulated RAM — and it performs *with* the analog engine:
  mood-shaped pads, ambient glimmers, spiral echoes and arp runs.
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
genesis) — signing runs on fast Jacobian arithmetic (~3 ms a block),
commits queue in small slices so the frame never stalls, and the
browser keeps only the **last 64 blocks loaded** behind a signed
checkpoint, so weeks of sim time never leak memory. Export the chain
and verify it with ceti-node's own rules; tamper with one block and
verification fails at that block. The secret key never leaves your
browser; `identity.dat` is its only backup, so treat it like a key.

**Marketplace and the road to payback.** Sales are emergent, not
scripted. Daily demand is drawn from your follower count, your
reputation (which tracks how well the greenhouse is actually run —
plant health and harvest quality), your ad spend, your price
(CA$3–9 per 10 g unit, with real price elasticity), and the weather.
Buyers arrive stochastically; reputation decides no-shows and tips.
You set a weekly social-media ad budget — spent only from revenue
already earned — or let Mya manage it, reinvesting a share of weekly
revenue into audience growth. Run the greenhouse badly and the
plants die, reputation falls, and demand dies with it. Run it well
and the fast herbs start earning around week 3, roughly CA$30–50 a
week, covering the CA$177.37 build cost at about the two-month mark.
Electricity is tracked to the cent (the lamp board optimizes hard; a
few dollars a month).

**Winter Protocol story mode.** Five chapters ride on top of the
sim — Boot sequence, First harvest, Blackout, Neighborhood market,
Sovereign node — unlocking as the greenhouse actually reaches those
moments. Mya's story choices have real effects (resilient vs
high-output growth, riding out a blackout), every chapter is sealed
on the chain, the panel always shows your NEXT STEP, Mya speaks the
guidance aloud as it changes, and the journal exports as JSON. The
story is the game: there is no free-play exit — the panel stays with
you from first seed to sovereign node.

**Visual-novel storyteller.** Mya narrates on screen, RenPy-style:
a dialogue box over the 3D habitat with her portrait, a name plate,
typewriter text, and tap-to-advance scenes. Chapter unlocks arrive
as full scenes with her voice and VN choice buttons; between
chapters she narrates the greenhouse — new days, weather shifts,
harvests, sales. When the local Qwen model is loaded, it writes
her narration from live telemetry; when it is not, templated
storyteller lines carry the scenes. Every narration is sealed on
the chain.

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

![The workbench — nine pumps, one per zone](docs/artwork/workshop.webp)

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

![Mission CETI wiring diagram — ESP32 node, sensors, pumps, reservoir](docs/screenshots/05-esp32-diagram.png)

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
web/plantlab/boot_overlay.html pixel-art CETI boot intro (source)
web/plantlab/chain.js         regula_core identity + chain (source)
web/plantlab/ops.js           custodian ops: voice, lamps, marketplace
web/plantlab/music_engine.js  six-mood analog synth (source)
web/plantlab/rack.js          sound engine rack + EMU8000 emulation (source)
web/plantlab/world_engine.js  CETI World WebGL scenes (source)
web/plantlab/story.js         Winter Protocol story mode (source)
web/plantlab/audio/*.mp3      Mya-03 voice clips (39)
ceti_controller/              CETI Python controller + regula_core sealing + tests (30/30)
firmware/                     ESP32 MicroPython (v1 + 9-zone)
docs/BUILD_PLAN.md            v1 build plan
docs/SIM_TO_REAL_9ZONE.md     9-zone design + verified Temu prices
docs/artwork/                 pixel-art artwork used above
docs/screenshots/             screenshots used above
```

Run the controller tests:

```bash
python3 -m pytest ceti_controller/   # or: python3 -m unittest discover ceti_controller
```

### The physical controller seals into regula_core

The Python controller does not keep ordinary JSONL logs. Every sensor
reading and every decision — dose, wait, or alert — is sealed as a
signed regula_core block (`ceti_controller/regula_core.py`, stdlib
only): secp256k1 identity from an `identity.dat` data cassette, the
same CRegulaBlock format the browser chambers verify, a 64-block
window folded into a checkpoint. The HTTP response carries the seal
receipt (height + block hash), and sealing never blocks watering: if
the ledger write fails, the decision still goes out, marked unsealed
with the error named.

```bash
python3 ceti_controller/plant_controller.py --port 8791 --ledger ledger.json
python3 ceti_controller/regula_core.py verify ledger.json
# regula_core: OK · block ledger: OK · height N · tip … · foreign 0
```

Cross-verified both ways: a ledger sealed by the Python controller
verifies under the chambers' JavaScript `verifyChain` (same tip,
signatures valid), and a JS-sealed ledger verifies under the Python
module. The same `identity.dat` opens every chamber.


## Proof of work // sim-to-real build

The full measured proof lives on its own page — **[How we made it
small, and fast](https://ceti.darknet.ca/plantlab/optimize.html)**
— with A/B audio you can hear and benchmarks that run live on your
device.

Everything in this sim is built the way the hardware will be: small,
measured, and honest about its numbers. The optimization pass below
follows the same method as our L3Enc compression work (the
Custom-vs-Standard MP3 study written in reply to Dave Plummer's
L3Enc history): pick settings for the actual content, measure both
sides, keep the smaller one only when the ear — or the eye, or the
frame clock — can't tell the difference.

**Voice: spend bits where ears notice.** Speech is mono, so the
39 Mya-03 clips ship at 40 kbps mono, 32 kHz — the same philosophy
as the 56 kbps joint-stereo custom encode that beat the 128 kbps
standard by 56% in the L3Enc study (211,232 B vs 481,630 B for the
same 30 seconds; 25.1× smaller than WAV). Measured here: the old
25-clip library at 96 kbps was 1,394,181 B; the new 39-clip library
at 40 kbps is 967,275 B — fourteen more clips, 31% smaller, and
every clip starts instantly on a phone connection.

**The page itself.** One HTML file, 747,960 B, 458,535 B gzipped —
the whole game, engine, chain, and soundfont bank in less than half
a megabyte over the wire.

**Crypto without the stall.** Every action signs a secp256k1 block.
Naive affine point math cost 44.9 ms a signature — a visible hitch
on every log line. Jacobian arithmetic with a fixed-base table
brought it to 3.4 ms, and commits now sign in 6 ms slices on a
queue, so the frame never waits on the chain. The browser keeps
only the last 64 blocks behind a signed checkpoint (~30 KB stored
at height 211), so a greenhouse left running for weeks never leaks
memory.

**The 3D engine.** ~11k triangles, one draw call. Geometry rebuilds
only when the visible state actually changes (a cheap state
signature gates the rebuild — a still greenhouse rebuilds nothing),
the vertex buffer uploads only when dirty, labels re-project only
when the camera moves, and a static scene drops to 4 fps. Pixel
ratio adapts to measured frame time (1.25 → 0.85 in steps), so a
slower GPU trades resolution it can't see for smoothness it can.
The sim loop itself is frame-budgeted: at most 10 ticks and 7 ms
per frame.

**The sound engine.** Notes are scheduled on the audio clock with
1.4 s of lookahead instead of wall-clock timers, the context runs
with a playback latency hint (a large hardware buffer), and the
EMU8000 layer caps at 24 voices. Measured result: zero late
scheduled events across full test runs — the soundtrack stays
smooth while the sim, the chain, and the 3D scene all share one
phone CPU.

**Runs smooth on a Pixel 7 Pro — and below.** The target hardware
is a Pixel 7 Pro; the budget is set so weaker phones hold up too:
half a megabyte gzipped, a 1 MB voice library, a 30 KB chain
window, a 4.4 ms average draw in headless testing, and an 8-second
boot intro that preloads the sound engine and voice clips before
the first tap. Nothing streams, nothing phones home: after the
optional one-time model download, the whole greenhouse runs
offline on the device in your pocket. That is the sim-to-real
point — the same discipline that keeps a phone smooth is what will
keep an ESP32 and a jug of water honest.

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

The full measured proof lives on its own page — **[How we made it
small, and fast](https://ceti.darknet.ca/plantlab/optimize)** — with
benchmarks that run live on your device. Headline numbers, each
measured, none scripted:

- **Chain that verifies in the browser** — every sim action seals a
  signed regula_core block; the browser keeps a 64-block window
  behind a signed checkpoint and verification walks it link by link
  (tamper with one block and verification fails at that block).
  Signing: 44.9 ms → 3.4 ms (Jacobian arithmetic + fixed-base
  table), commits in 6 ms slices so the frame never waits.
  ([chain.js](web/plantlab/chain.js), [optimize page](https://ceti.darknet.ca/plantlab/optimize))
- **Marketplace payback** — sales are emergent (follower count,
  reputation from actual plant health, price elasticity, weather):
  run the greenhouse well and fast herbs earn ~CA$30–50/week from
  week 3, covering the CA$177.37 build cost at about the two-month
  mark; run it badly and demand dies with the plants. (playtested;
  see the marketplace section above)
- **Sound engine** — seven moods (Deep Drift, Spiral, Pulse,
  Cathedral, Night Garden, Signal, Star Clouds) on an analog synth
  + EMU8000 layer, audio-clock scheduling with 1.4 s lookahead:
  zero late scheduled events across full test runs.
  ([music_engine.js](web/plantlab/music_engine.js))
- **VN storyteller** — Mya narrates RenPy-style over the 3D habitat;
  chapter scenes seal on the chain; local Qwen writes her narration
  from live telemetry when loaded, templated lines otherwise —
  every narration sealed either way. ([story.js](web/plantlab/story.js))
- **One file** — 747,960 B (458,535 B gzipped) for game + engine +
  chain + soundfont; 39 Mya-03 voice clips at 967,275 B.
  ([optimize page](https://ceti.darknet.ca/plantlab/optimize))

Built by Jero (virtuehearts) with Mya. The plants, regrettably, were
dying. Now they have a custodian — and the custodian has a treasury.

*Plant something. Sign everything. Own your compute.*

## The CETI family of experiments

<p align="center">
  <img src="docs/artwork/ceti-family.webp" alt="Mya before the infinite mirrors at the JERO-NODE CORE — the CETI family" width="720">
</p>

<p align="center"><em>The CETI family — Mya before the infinite mirrors at the JERO-NODE CORE. Artwork produced with a custom model via MGPU.</em></p>

CETI is built by **darknet.ca labs** — the lab behind darknet.ca, running since 2002. The lab's home is **[darknet.ca](https://darknet.ca)** (and **[labs.darknet.ca](https://labs.darknet.ca)**), and CETI lives at **[ceti.darknet.ca](https://ceti.darknet.ca)** — the CETI page, the [donate page](https://ceti.darknet.ca/donate.html), and the [infrastructure page](https://ceti.darknet.ca/infrastructure).

One substrate runs through the whole family: **regula_core** — a secp256k1 node identity (`identity.dat`) and a signed, hash-chained ledger with 64-block checkpoints. The same identity and ledger format carries across every chamber below, so a story sealed in one verifies in another.

- **[ceti-node](https://github.com/virtuehearts/ceti-node)** — the sovereign local-first agent node: Hub, Mya agent, Community chain, discovery network, and the CETI code engineering console.
- **[Jero Terminal](https://github.com/virtuehearts/jero-terminal)** · [play it](https://ceti.darknet.ca/jero-terminal/) — a 14-day-locked terminal story where Mya guides Jero through five endings; every run seals on regula_core.
- **[StoryBlocks](https://github.com/virtuehearts/StoryBlocks)** · [open it](https://ceti.darknet.ca/storyblocks/) — a self-hosted story engine that seals every story block on the same signed ledger, with a branch map of your choices.
- **[ceti-homelab / plantlab](https://github.com/virtuehearts/ceti-homelab)** (this repo) · [visit the greenhouse](https://ceti.darknet.ca/plantlab/) — Mission CETI: Keeping Jero's Plants Alive — a living greenhouse simulation with a visual-novel custodian and a proof-of-work page.
- **[Mya04](https://github.com/virtuehearts/Mya04)** · [try the demo](https://ceti.darknet.ca/mya04/) — the SICHI browser agent: a 1,364-pattern AIML archive with local Qwen + LoRAs, running entirely in your browser.
- **[Labs](https://labs.darknet.ca)** — the CETI family showcase: the five chambers, the artwork, and a live regula_core terminal demo.
- **[Reiki](https://reiki.darknet.ca)** — a healing-room visual novel where Mya receives a five-chapter session, sealed on regula_core; the real Toronto practice is linked from its footer.
- **[HiveMind // SEAR](https://github.com/virtuehearts/HiveMind)** — portable EMU memory capsules and signed build receipts, Chamber EMU of the family.
- **[ceti.darknet.ca](https://ceti.darknet.ca)** · [ceti-node page](https://ceti.darknet.ca/ceti-node/) · [donate](https://ceti.darknet.ca/donate.html) — the hub for the whole family, and how to support it (money, hardware, compute, time).

- **Web:** [darknet.ca](https://darknet.ca) · [labs.darknet.ca](https://labs.darknet.ca) · [ceti.darknet.ca](https://ceti.darknet.ca)
- **X:** the original handle is [@darknet_ca](https://x.com/darknet_ca) (since 2008); the new one is [@virtue_hearts](https://x.com/virtue_hearts)
- **Email:** admin@darknet.ca — for joining the team, sponsoring, donating hardware or cloud, beta testing, or anything else

Own the machine, own the data, own the mind. Sovereign AI, from Canada, on your own iron. Welcome to the network.
