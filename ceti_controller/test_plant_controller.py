#!/usr/bin/env python3
"""Tests for the CETI plant controller decision logic (stdlib unittest)."""

import unittest

from plant_controller import Controller, moisture_pct

CAL = {"dry_adc": 3000, "wet_adc": 1200}
PROFILES = {"pot-1": (CAL, 30.0, 60.0, 75)}
T0 = 1734110000.0


def reading(adc, ts=T0, jug_low=False):
    return {"ts": ts, "jug_low": jug_low,
            "pots": [{"pot_id": "pot-1", "moisture_adc": adc}],
            "temp_c": 21.5, "humidity_pct": 38.0, "lux": 4200}


class TestMoisture(unittest.TestCase):
    def test_endpoints_and_midpoint(self):
        self.assertEqual(moisture_pct(3000, CAL), 0.0)
        self.assertEqual(moisture_pct(1200, CAL), 100.0)
        self.assertAlmostEqual(moisture_pct(2100, CAL), 50.0)

    def test_clamps_out_of_range(self):
        self.assertEqual(moisture_pct(4000, CAL), 0.0)
        self.assertEqual(moisture_pct(100, CAL), 100.0)


class TestDecide(unittest.TestCase):
    def setUp(self):
        self.c = Controller(profiles=PROFILES, now_fn=lambda: T0)

    def test_wet_soil_waits(self):
        d = self.c.decide(reading(1500))  # ~83%
        self.assertEqual(d["action"], "wait")

    def test_dry_soil_doses_with_pump_seconds(self):
        d = self.c.decide(reading(2700))  # ~17%
        self.assertEqual(d["action"], "dose")
        self.assertEqual(d["dose_ml"], 75)
        self.assertAlmostEqual(d["pump_seconds"], 6.25)

    def test_jug_low_alerts_and_never_doses(self):
        d = self.c.decide(reading(2900, jug_low=True))
        self.assertEqual(d["action"], "alert")

    def test_no_repeat_dose_during_soak_window(self):
        self.c.decide(reading(2700))
        d = self.c.decide(reading(2700, ts=T0 + 600))
        self.assertEqual(d["action"], "wait")

    def test_failed_dose_alerts_after_soak_check(self):
        self.c.decide(reading(2700))  # dose, pre ~17%
        # 61 min later moisture barely moved -> alert, not another blind dose
        d = self.c.decide(reading(2650, ts=T0 + 3660))
        self.assertEqual(d["action"], "alert")
        self.assertIn("check", d["reason"])

    def test_daily_cap_alerts(self):
        # Four successful doses spaced >60 min apart, moisture rising each time
        t = T0
        for adc_after in (2400, 2300, 2200, 2100):
            d = self.c.decide(reading(2700, ts=t))
            self.assertEqual(d["action"], "dose")
            t += 3660
            self.c.decide(reading(adc_after, ts=t))  # soak check passes
            t += 3660
        d = self.c.decide(reading(2700, ts=t))
        self.assertEqual(d["action"], "alert")
        self.assertIn("daily dose cap", d["reason"])

    def test_unknown_pot_alerts(self):
        bad = reading(2000)
        bad["pots"] = [{"pot_id": "pot-99", "moisture_adc": 2000}]
        self.assertEqual(self.c.decide(bad)["action"], "alert")


if __name__ == "__main__":
    unittest.main()
