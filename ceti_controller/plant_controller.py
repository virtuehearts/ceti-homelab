#!/usr/bin/env python3
"""CETI plant watering controller — stdlib only.

CETI side of the watering unit. The ESP32 node sends sensor readings here;
CETI decides (math in Python, never the LLM) and returns a bounded dose
command. Every reading and decision is sealed into regula_core — a
signed, hash-linked ledger (ledger.json) under the controller's
identity.dat data cassette, the same format the CETI chambers verify.
The response carries the seal receipt (height + block hash). An
optional --log mirrors records to JSONL for debugging; the ledger is
the record.

Run:  python3 plant_controller.py --port 8791 --ledger ledger.json
Node POSTs JSON to /plant/reading, e.g.:
  {"node_id": "plant-01", "ts": 1734110000, "pots": [
      {"pot_id": "pot-1", "moisture_adc": 2400}],
   "temp_c": 21.5, "humidity_pct": 38.0, "lux": 4200, "jug_low": false}
Response:
  {"action": "dose", "pot_id": "pot-1", "dose_ml": 75, "reason": "..."}
  {"action": "wait", "reason": "..."}
  {"action": "alert", "reason": "..."}
"""

import argparse
import json
import os
import sys
import time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import regula_core  # noqa: E402

try:
    from zoneinfo import ZoneInfo

    # The daily dose cap resets at midnight in Jero's timezone, never in
    # whatever timezone the host happens to run (this box runs UTC, which
    # would reset the cap at 19:00 Toronto time and allow 8 doses across
    # the boundary). Pin it explicitly.
    DAY_TZ = ZoneInfo("America/Toronto")
except Exception:  # tzdata missing: fall back to host local time
    DAY_TZ = None


def _day_string(now):
    if DAY_TZ is not None:
        return datetime.fromtimestamp(now, DAY_TZ).strftime("%Y-%m-%d")
    return time.strftime("%Y-%m-%d", time.localtime(now))

# ---------------------------------------------------------------- calibration
# Per-pot moisture calibration: ADC readings captured during setup.
# dry_adc = sensor in dry soil, wet_adc = sensor in freshly watered soil.
# Capacitive sensors read LOWER when wet. Fill these in per pot after install.
DEFAULT_CALIBRATION = {"dry_adc": 3000, "wet_adc": 1200}

POT_PROFILES = {
    # pot_id: (calibration, low_pct = water below this, target_pct, dose_ml)
    "pot-1": (DEFAULT_CALIBRATION, 30.0, 60.0, 75),
}

# Starting-point profiles by plant type: (low_pct, target_pct, dose_ml).
# Conservative on purpose — December indoor plants in Toronto die from
# overwatering far more than thirst. Tune per pot from the logged
# readings once real data exists; these only seed the first week.
PROFILE_PRESETS = {
    "tropical_leafy": (30.0, 60.0, 75),    # pothos, philodendron, monstera
    "fern": (40.0, 65.0, 50),              # likes steady moisture, small doses
    "succulent": (12.0, 35.0, 30),         # water rarely, never soggy
    "herb": (35.0, 60.0, 50),              # basil etc., thirstier
    "unknown": (28.0, 55.0, 50),           # safe default until identified
}


def profiles_for(pot_types):
    """Build POT_PROFILES from {pot_id: preset_name}."""
    out = {}
    for pot_id, preset in pot_types.items():
        low, target, dose = PROFILE_PRESETS.get(
            preset, PROFILE_PRESETS["unknown"])
        out[pot_id] = (dict(DEFAULT_CALIBRATION), low, target, dose)
    return out


# ------------------------------------------------------------ 9-zone herb lab
# Sim-to-real layout (Window Herb Lab): 3 tiers x 3 herbs. Each zone has
# its own soil sensor (via the 16:1 multiplexer) and its own valve
# (via the MCP23017 expander). One shared pump: only one valve opens at
# a time, so the controller doses the single driest eligible zone per
# cycle and lets the next cycle handle the next zone.
ZONE_PRESETS = {
    # zone_id: (valve_id, tier, preset_name)
    "zone-1": (0, 1, "herb"),        # basil
    "zone-2": (1, 1, "herb"),        # cilantro
    "zone-3": (2, 1, "herb"),        # parsley
    "zone-4": (3, 2, "herb"),        # mint (own pot: mint spreads)
    "zone-5": (4, 2, "tropical_leafy"),
    "zone-6": (5, 2, "herb"),        # thyme
    "zone-7": (6, 3, "succulent"),   # top tier: driest, rare doses
    "zone-8": (7, 3, "herb"),        # rosemary
    "zone-9": (8, 3, "fern"),
}

ZONE_VALVES = {z: v for z, (v, _tier, _preset) in ZONE_PRESETS.items()}


def zone_profiles():
    """POT_PROFILES for the 9-zone herb lab."""
    return profiles_for({z: preset for z, (_v, _t, preset)
                         in ZONE_PRESETS.items()})


def leds_wanted(now, lux):
    """Tier grow LEDs: on in Toronto daytime when window light is weak."""
    if lux is None or lux >= 3000:
        return False
    if DAY_TZ is not None:
        hour = datetime.fromtimestamp(now, DAY_TZ).hour
    else:
        hour = time.localtime(now).tm_hour
    return 7 <= hour < 21

# Pump calibration: mL delivered per second through the real tubing/emitters.
# Measure once (10 s run into a measuring cup) and set this.
PUMP_ML_PER_SEC = 12.0

# 9-zone per-pump flow calibration (mL/s per zone). Defaults to
# PUMP_ML_PER_SEC; fill in after the bench measure (10 s run per zone
# into a measuring cup). Top tiers will read lower.
PUMP_ML_PER_SEC_BY_ZONE = {}

MAX_DOSES_PER_POT_PER_DAY = 4
MIN_MINUTES_BETWEEN_DOSES = 60
SOAK_RECHECK_MINUTES = 30  # soil needs time to absorb before judging a dose
MOISTURE_RISE_MIN_PCT = 5.0  # after a dose, moisture must rise at least this


def moisture_pct(adc, calibration):
    dry, wet = calibration["dry_adc"], calibration["wet_adc"]
    if dry == wet:
        return None
    pct = (dry - adc) / (dry - wet) * 100.0
    return max(0.0, min(100.0, pct))


class Controller:
    def __init__(self, profiles=None, now_fn=time.time, valves=None):
        self.profiles = profiles or POT_PROFILES
        self.now_fn = now_fn
        self.valves = valves or {}  # pot_id -> valve_id (9-zone builds)
        self.state = {}  # pot_id -> dict(last_dose_ts, doses_today, day, pending)

    def _pot_state(self, pot_id, now):
        day = _day_string(now)
        st = self.state.setdefault(
            pot_id, {"last_dose_ts": 0.0, "doses_today": 0, "day": day,
                     "pending_check_ts": None, "pending_pre_pct": None})
        if st["day"] != day:
            st.update(doses_today=0, day=day)
        return st

    def decide(self, reading):
        """Return a decision dict for one reading. Pure logic, no I/O.

        Multi-zone rule: evaluate every zone, then dose only the single
        driest eligible zone. One shared pump and one open valve at a
        time; the next cycle handles the next zone.
        """
        now = reading.get("ts") or self.now_fn()
        leds = leds_wanted(now, reading.get("lux"))
        if reading.get("jug_low"):
            return {"action": "alert", "leds": leds,
                    "reason": "jug low (float switch) — refill reservoir"}
        faults = reading.get("faults") or []
        if faults:
            return {"action": "alert", "leds": leds,
                    "reason": f"sensor fault in {', '.join(faults)} — "
                              "no watering until fixed"}

        pots = reading.get("pots") or []
        if not pots:
            return {"action": "alert", "leds": leds,
                    "reason": "no pot readings in payload"}

        evaluated = []   # (pct, pot_id, low_pct, target_pct, dose_ml, st)
        capped_dry = []  # (pct, pot_id) dry but at daily cap
        soaking = []     # pot_ids dosed too recently to dose again
        for pot in pots:
            pot_id = pot.get("pot_id", "pot-1")
            adc = pot.get("moisture_adc")
            profile = self.profiles.get(pot_id)
            if profile is None or adc is None:
                return {"action": "alert", "leds": leds,
                        "reason": f"unknown pot or missing moisture: {pot_id}"}
            calibration, low_pct, target_pct, dose_ml = profile
            pct = moisture_pct(adc, calibration)
            if pct is None:
                return {"action": "alert", "leds": leds,
                        "reason": f"bad calibration for {pot_id}"}
            st = self._pot_state(pot_id, now)

            # Post-dose soak check: did the last dose actually wet the soil?
            if st["pending_check_ts"] is not None and now >= st["pending_check_ts"]:
                pre = st["pending_pre_pct"]
                st["pending_check_ts"] = None
                st["pending_pre_pct"] = None
                if pct - pre < MOISTURE_RISE_MIN_PCT:
                    return {"action": "alert", "leds": leds,
                            "reason": (f"{pot_id} moisture rose only "
                                       f"{pct - pre:.1f}% after dose — check "
                                       "valve, emitter, tubing, pump, jug")}

            if pct >= low_pct:
                continue
            if st["doses_today"] >= MAX_DOSES_PER_POT_PER_DAY:
                capped_dry.append((pct, pot_id))
                continue
            if now - st["last_dose_ts"] < MIN_MINUTES_BETWEEN_DOSES * 60:
                soaking.append(pot_id)
                continue
            evaluated.append((pct, pot_id, low_pct, target_pct, dose_ml, st))

        if evaluated:
            evaluated.sort(key=lambda e: e[0])  # driest zone first
            pct, pot_id, low_pct, target_pct, dose_ml, st = evaluated[0]
            # Per-zone pump calibration: top-tier pumps lift higher and
            # deliver less per second. Measure each zone at build time.
            ml_per_sec = PUMP_ML_PER_SEC_BY_ZONE.get(pot_id, PUMP_ML_PER_SEC)
            pump_seconds = dose_ml / ml_per_sec
            st["last_dose_ts"] = now
            st["doses_today"] += 1
            st["pending_check_ts"] = now + SOAK_RECHECK_MINUTES * 60
            st["pending_pre_pct"] = pct
            decision = {"action": "dose", "pot_id": pot_id,
                        "dose_ml": dose_ml, "leds": leds,
                        "pump_seconds": round(pump_seconds, 2),
                        "reason": (f"{pot_id} moisture {pct:.0f}% < "
                                   f"{low_pct:.0f}% threshold "
                                   f"(target {target_pct:.0f}%)")}
            if pot_id in self.valves:
                # 9-zone builds drive one mini pump per zone (2026-12-13
                # decision: Temu water valves cost CA$41.70 each).
                # valve_id kept as an alias for older firmware.
                decision["pump_id"] = self.valves[pot_id]
                decision["valve_id"] = self.valves[pot_id]
                decision["zone_id"] = pot_id
            return decision

        if capped_dry:
            pct, pot_id = min(capped_dry)
            return {"action": "alert", "leds": leds,
                    "reason": f"{pot_id} at daily dose cap, still dry "
                              f"({pct:.0f}%) — check sensor placement"}
        if soaking:
            return {"action": "wait", "leds": leds,
                    "reason": f"{soaking[0]} dosed recently, soaking"}
        return {"action": "wait", "leds": leds,
                "reason": "all pots above low threshold"}


# ------------------------------------------------------------------- HTTP I/O
def make_handler(controller, ledger=None, mirror_jsonl=None):
    """HTTP handler: decide, seal the record into regula_core, reply.

    Sealing never blocks watering safety: if the ledger write fails the
    decision still goes out, marked sealed=None with the error named.
    """
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):  # keep console quiet
            pass

        def do_POST(self):
            if self.path != "/plant/reading":
                self.send_response(404)
                self.end_headers()
                return
            length = int(self.headers.get("Content-Length", 0))
            try:
                reading = json.loads(self.rfile.read(length) or b"{}")
            except json.JSONDecodeError:
                self.send_response(400)
                self.end_headers()
                return
            decision = controller.decide(reading)
            record = {"kind": "plant_reading", "ts": time.time(),
                      "reading": reading, "decision": decision,
                      "source": "ceti-plant-controller"}
            response = dict(decision)
            if ledger is not None:
                try:
                    response["sealed"] = ledger.seal(record)
                except Exception as exc:  # seal loudly, water anyway
                    response["sealed"] = None
                    response["seal_error"] = f"{type(exc).__name__}: {exc}"
            if mirror_jsonl:
                try:
                    with open(mirror_jsonl, "a", encoding="utf-8") as fh:
                        fh.write(json.dumps(record) + "\n")
                except OSError:
                    pass
            body = json.dumps(response).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    return Handler


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8791)
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--ledger", default="ledger.json",
                        help="regula_core ledger file (the record)")
    parser.add_argument("--identity", default=None,
                        help="identity.dat cassette "
                             "(default: beside the ledger)")
    parser.add_argument("--log", default=None,
                        help="optional JSONL mirror for debugging")
    parser.add_argument("--zones", action="store_true",
                        help="9-zone herb lab profiles + valve map")
    args = parser.parse_args()
    if args.zones:
        controller = Controller(profiles=zone_profiles(), valves=ZONE_VALVES)
    else:
        controller = Controller()
    identity_path = args.identity or os.path.join(
        os.path.dirname(os.path.abspath(args.ledger)), "identity.dat")
    ident = regula_core.load_or_create_identity(identity_path)
    ledger = regula_core.Ledger(args.ledger, ident)
    check = ledger.verify()
    if not check["ok"]:
        print(f"WARNING: ledger verify failed at block "
              f"{check['failed_at']} ({check['reason']}) — "
              "sealing continues on the existing tip")
    ledger.seal({"kind": "controller_start", "ts": time.time(),
                 "zones": bool(args.zones),
                 "pots": sorted(controller.profiles),
                 "node_id": ident.node_id})
    server = ThreadingHTTPServer(
        (args.host, args.port),
        make_handler(controller, ledger, args.log))
    print(f"CETI plant controller on {args.host}:{args.port} "
          f"(POST /plant/reading, ledger={args.ledger}, "
          f"node={ident.node_id}, height={ledger.height})")
    server.serve_forever()


if __name__ == "__main__":
    main()
