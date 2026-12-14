"""CETI plantlab 9-zone node firmware — MicroPython, ESP32-C3 SuperMini.

Sim-to-real build of the Window Herb Lab: 3 tiers x 3 herbs, one mini
12V pump per zone (9 pumps in the jug — chosen 2026-12-13 after Temu
water-rated solenoid valves verified at CA$41.70 each), nine capacitive
soil sensors read through a 16:1 analog multiplexer. CETI decides; this
node senses and obeys bounded commands. Hard caps live HERE: max 30 s
pump per dose, max 4 doses/zone per rolling 24 h, one pump at a time,
float-switch cutoff, sensor fault = no watering, all pumps off on any
error or boot.

Wiring (ESP32-C3 SuperMini):
  CD74HC4067 mux : SIG=GPIO3 (ADC), S0=GPIO4, S1=GPIO5, S2=GPIO6,
                   S3=GPIO7, EN=GND, VCC=3.3V. Sensors on C0..C8 (zones 1-9).
  I2C bus        : SDA=GPIO8, SCL=GPIO9 — AHT20 (0x38), BH1750 (0x23),
                   PCF8575 expander (0x20).
  PCF8575        : P0..P8 = pumps 0..8 (16-bit I2C expander).
                   Outputs feed low-trigger MOSFET modules; each pump
                   sits in the jug with its own line to its pot.
                   Anti-siphon: loop each line above the jug waterline
                   (or fit a check valve) so pots cannot drain back.
  Tier LED MOSFET IN: GPIO2 (optional). GPIO1 spare.
  Float switch   : GPIO10 -> GND, internal pull-up.
  Power          : 12V adapter -> pumps/LEDs; LM2596 buck 12V->5V
                   -> ESP32 5V pin. All grounds common. Mains adapter on
                   the GFCI outlet; only low voltage near water.

Setup: fill WIFI_SSID/WIFI_PASS/CETI_URL, copy to board as main.py.
Run the controller with:  python3 plant_controller.py --zones
"""

import json
import time

import network
import urequests
from machine import ADC, I2C, Pin

WIFI_SSID = "CHANGE_ME"
WIFI_PASS = "CHANGE_ME"
CETI_URL = "http://192.168.1.50:8791/plant/reading"
NODE_ID = "plantlab-01"

READ_INTERVAL_S = 600
MAX_PUMP_SECONDS = 30
MAX_DOSES_PER_ZONE_24H = 4
FLOAT_OK_LEVEL = 1
ZONES = ["zone-%d" % i for i in range(1, 10)]  # mux channels 0..8

leds = Pin(2, Pin.OUT, value=0)
float_pin = Pin(10, Pin.IN, Pin.PULL_UP)
i2c = I2C(0, sda=Pin(8), scl=Pin(9), freq=100_000)
mux_sig = ADC(Pin(3))
mux_sig.atten(ADC.ATTN_11DB)
mux_sel = [Pin(p, Pin.OUT, value=0) for p in (4, 5, 6, 7)]  # S0..S3

EXPANDER = 0x20  # PCF8575 (MCP23017 not sold on Temu Canada; verified 2026-12-13)
# PCF8575 outputs power up HIGH. With low-trigger MOSFET modules high = OFF,
# so pumps stay off from power-on. Keep PUMP_ACTIVE_LOW=True and buy
# low-trigger driver modules; set False only for high-trigger boards.
PUMP_ACTIVE_LOW = True

dose_times = {z: [] for z in ZONES}  # per-zone rolling 24 h history


# ------------------------------------------------------------------ expander
def _expander_write(bits):
    i2c.writeto(EXPANDER, bytes([bits & 0xFF, (bits >> 8) & 0xFF]))


def expander_init():
    pumps_all_off()


def pumps_all_off():
    _expander_write(0xFFFF if PUMP_ACTIVE_LOW else 0x0000)


def pump_on(pump_id):
    """Run exactly one pump (0..8); all others stay off."""
    if PUMP_ACTIVE_LOW:
        _expander_write(0xFFFF & ~(1 << pump_id))
    else:
        _expander_write(1 << pump_id)


# ------------------------------------------------------------------- sensors
def read_mux_channel(channel):
    for bit, pin in enumerate(mux_sel):
        pin.value((channel >> bit) & 1)
    time.sleep_ms(50)          # let the mux + sensor settle
    mux_sig.read()             # discard first sample after switching
    samples = sorted(mux_sig.read() for _ in range(5))
    median = samples[2]
    if median <= 0 or median >= 4095:
        return None            # disconnected / shorted sensor
    return median


def read_bh1750_lux():
    try:
        i2c.writeto(0x23, b"\x10")
        time.sleep_ms(180)
        raw = i2c.readfrom(0x23, 2)
        return ((raw[0] << 8) | raw[1]) / 1.2
    except OSError:
        return None


def read_aht20():
    try:
        i2c.writeto(0x38, b"\xac\x33\x00")
        time.sleep_ms(80)
        d = i2c.readfrom(0x38, 6)
        humidity = ((d[1] << 12) | (d[2] << 4) | (d[3] >> 4)) / 1048576 * 100
        temp = (((d[3] & 0x0F) << 16) | (d[4] << 8) | d[5]) / 1048576 * 200 - 50
        return temp, humidity
    except OSError:
        return None, None


def jug_low():
    return float_pin.value() != FLOAT_OK_LEVEL


# --------------------------------------------------------------------- dosing
def run_zone(zone_id, pump_id, seconds):
    """Dose one zone with every hard cap enforced. True if it ran."""
    now = time.time()
    hist = [t for t in dose_times[zone_id] if now - t < 24 * 3600]
    dose_times[zone_id] = hist
    if jug_low() or len(hist) >= MAX_DOSES_PER_ZONE_24H:
        return False
    if not (0 <= pump_id <= 8):
        return False
    seconds = max(0.0, min(float(seconds), MAX_PUMP_SECONDS))
    if seconds <= 0:
        return False
    try:
        pump_on(pump_id)
        time.sleep(seconds)
    finally:
        pumps_all_off()        # fail-safe: never leave a pump running
    dose_times[zone_id].append(now)
    return True


# ---------------------------------------------------------------------- main
def connect_wifi():
    wlan = network.WLAN(network.STA_IF)
    wlan.active(True)
    if not wlan.isconnected():
        wlan.connect(WIFI_SSID, WIFI_PASS)
        for _ in range(30):
            if wlan.isconnected():
                break
            time.sleep(1)
    return wlan.isconnected()


def cycle():
    pots, faults = [], []
    for channel, zone_id in enumerate(ZONES):
        value = read_mux_channel(channel)
        if value is None:
            faults.append(zone_id)
        else:
            pots.append({"pot_id": zone_id, "moisture_adc": value})
    temp, humidity = read_aht20()
    payload = {"node_id": NODE_ID, "ts": time.time(), "pots": pots,
               "faults": faults, "temp_c": temp, "humidity_pct": humidity,
               "lux": read_bh1750_lux(), "jug_low": jug_low()}
    if not connect_wifi():
        return  # offline: hold safe state, no autonomous watering
    try:
        resp = urequests.post(CETI_URL, json=payload)
        decision = resp.json()
        resp.close()
    except Exception:
        return
    leds.value(1 if decision.get("leds") else 0)
    if decision.get("action") == "dose" and not faults:
        run_zone(decision.get("zone_id"),
                 decision.get("pump_id", decision.get("valve_id", -1)),
                 decision.get("pump_seconds", 0))


expander_init()  # pumps off before anything else can run
while True:
    try:
        cycle()
    except Exception:
        try:
            pumps_all_off()
        except Exception:
            pass
    time.sleep(READ_INTERVAL_S)
