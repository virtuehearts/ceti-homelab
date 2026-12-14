"""CETI plant node firmware — MicroPython for ESP32-C3 SuperMini.

Dumb node on purpose: read sensors, POST to CETI, obey a bounded dose
command. Hard safety caps live HERE so a CETI/WiFi outage can never flood
a pot: max 30 s continuous pump, max 4 doses/day, float-switch cutoff,
sensor-fault = no watering.

Wiring (ESP32-C3 SuperMini):
  AHT20 + BH1750 : 3.3V, GND, SDA=GPIO8, SCL=GPIO9 (shared I2C)
  Moisture pot-1 : 3.3V, GND, AOUT=GPIO3 (ADC)   pot-2: GPIO4, pot-3: GPIO5
  Float switch   : GPIO10 -> GND, internal pull-up (tune FLOAT_OK_LEVEL)
  MOSFET/relay IN: GPIO6. Pump on 5V rail through MOSFET/relay, common GND.

Setup: fill WIFI_SSID/WIFI_PASS/CETI_URL below, copy to board as main.py.
CETI_URL is your CETI machine on the LAN, e.g. http://192.168.1.50:8791/plant/reading
"""

import json
import time

import network
import urequests
from machine import ADC, I2C, Pin

WIFI_SSID = "CHANGE_ME"
WIFI_PASS = "CHANGE_ME"
CETI_URL = "http://192.168.1.50:8791/plant/reading"
NODE_ID = "plant-01"

READ_INTERVAL_S = 600          # 10 min
MAX_PUMP_SECONDS = 30          # hard cap per dose
MAX_DOSES_PER_DAY = 4          # hard cap, mirrors CETI
FLOAT_OK_LEVEL = 1             # pin level when jug has water (flip if inverted)
MOISTURE_PINS = {"pot-1": 3}   # add "pot-2": 4, "pot-3": 5 as pots are added

pump = Pin(6, Pin.OUT, value=0)
float_pin = Pin(10, Pin.IN, Pin.PULL_UP)
i2c = I2C(0, sda=Pin(8), scl=Pin(9), freq=100_000)
adcs = {pot: ADC(Pin(pin)) for pot, pin in MOISTURE_PINS.items()}
for adc in adcs.values():
    adc.atten(ADC.ATTN_11DB)

# dose history lives in dose_times (rolling 24 h cap, see run_pump)


# ------------------------------------------------------------------- sensors
def read_bh1750_lux():
    """BH1750 (0x23) continuous high-res mode. Returns lux or None."""
    try:
        i2c.writeto(0x23, b"\x10")
        time.sleep_ms(180)
        raw = i2c.readfrom(0x23, 2)
        return ((raw[0] << 8) | raw[1]) / 1.2
    except OSError:
        return None


def read_aht20():
    """AHT20 (0x38). Returns (temp_c, humidity_pct) or (None, None)."""
    try:
        i2c.writeto(0x38, b"\xac\x33\x00")
        time.sleep_ms(80)
        d = i2c.readfrom(0x38, 6)
        humidity = ((d[1] << 12) | (d[2] << 4) | (d[3] >> 4)) / 1048576 * 100
        temp = (((d[3] & 0x0F) << 16) | (d[4] << 8) | d[5]) / 1048576 * 200 - 50
        return temp, humidity
    except OSError:
        return None, None


def read_moisture_adc(adc):
    """Median of 5 samples; None if the sensor looks disconnected."""
    samples = sorted(adc.read() for _ in range(5))
    median = samples[2]
    if median <= 0 or median >= 4095:
        return None
    return median


def jug_low():
    return float_pin.value() != FLOAT_OK_LEVEL


# --------------------------------------------------------------------- pump
dose_times = []  # epoch seconds of recent doses (rolling 24 h cap)


def run_pump(seconds):
    """Run the pump with every hard cap enforced. Returns True if it ran.

    The daily cap is a rolling 24-hour window, not a calendar day: the
    ESP32 clock is UTC from NTP, so a calendar-day reset would land at
    19:00 Toronto time and allow 8 doses across the boundary.
    """
    global dose_times
    now = time.time()
    dose_times = [t for t in dose_times if now - t < 24 * 3600]
    if jug_low():
        return False
    if len(dose_times) >= MAX_DOSES_PER_DAY:
        return False
    seconds = max(0.0, min(float(seconds), MAX_PUMP_SECONDS))
    if seconds <= 0:
        return False
    pump.value(1)
    try:
        time.sleep(seconds)
    finally:
        pump.value(0)
    dose_times.append(now)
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
    pots = []
    for pot_id, adc in adcs.items():
        value = read_moisture_adc(adc)
        if value is None:
            return  # sensor fault: never water blind
        pots.append({"pot_id": pot_id, "moisture_adc": value})
    temp, humidity = read_aht20()
    payload = {"node_id": NODE_ID, "ts": time.time(), "pots": pots,
               "temp_c": temp, "humidity_pct": humidity,
               "lux": read_bh1750_lux(), "jug_low": jug_low()}
    if not connect_wifi():
        return  # offline: hold safe state, no autonomous watering in v1
    try:
        resp = urequests.post(CETI_URL, json=payload)
        decision = resp.json()
        resp.close()
    except Exception:
        return
    if decision.get("action") == "dose":
        run_pump(decision.get("pump_seconds", 0))


while True:
    try:
        cycle()
    except Exception:
        pump.value(0)  # fail safe: pump off on any error
    time.sleep(READ_INTERVAL_S)
