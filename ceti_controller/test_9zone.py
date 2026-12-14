#!/usr/bin/env python3
"""9-zone herb lab tests for the CETI plant controller (stdlib unittest)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import plant_controller as pc

NOW = 1765660000  # 2026-12-13 ~19:46 Toronto


def adc_for_pct(pct):
    return int(3000 - pct / 100 * 1800)


def zone_reading(pcts, ts=NOW, **kw):
    r = {"node_id": "plantlab-01", "ts": ts,
         "pots": [{"pot_id": z, "moisture_adc": adc_for_pct(p)}
                  for z, p in pcts.items()],
         "temp_c": 21.0, "humidity_pct": 40.0, "lux": 4200,
         "jug_low": False}
    r.update(kw)
    return r


ALL_WET = {f"zone-{i}": 60 for i in range(1, 10)}


class TestNineZone(unittest.TestCase):
    def setUp(self):
        self.c = pc.Controller(profiles=pc.zone_profiles(),
                               valves=pc.ZONE_VALVES)

    def test_driest_zone_dosed_first_with_valve(self):
        pcts = dict(ALL_WET, **{"zone-2": 25, "zone-5": 18})
        d = self.c.decide(zone_reading(pcts))
        self.assertEqual(d["action"], "dose")
        self.assertEqual(d["zone_id"], "zone-5")
        self.assertEqual(d["pump_id"], 4)

    def test_one_dose_per_cycle(self):
        pcts = dict(ALL_WET, **{"zone-1": 20, "zone-3": 22})
        d = self.c.decide(zone_reading(pcts))
        self.assertEqual(d["action"], "dose")
        # second cycle 10 min later: zone-1 soaking, zone-3 now driest eligible
        d2 = self.c.decide(zone_reading(pcts, ts=NOW + 600))
        self.assertEqual(d2["action"], "dose")
        self.assertEqual(d2["zone_id"], "zone-3")

    def test_succulent_zone_waits_when_herb_would_dose(self):
        pcts = dict(ALL_WET, **{"zone-7": 17})  # succulent preset low=12
        d = self.c.decide(zone_reading(pcts))
        self.assertEqual(d["action"], "wait")

    def _dose_zone1_four_times(self):
        """Dose zone-1 to its daily cap, with realistic moisture recovery
        after each dose so the soak check passes."""
        dry = dict(ALL_WET, **{"zone-1": 10})
        wet = dict(ALL_WET, **{"zone-1": 45})  # dose worked: +35%
        t = NOW
        for _ in range(4):
            d = self.c.decide(zone_reading(dry, ts=t))
            self.assertEqual(d["action"], "dose", d)
            self.assertEqual(d["zone_id"], "zone-1")
            self.c.decide(zone_reading(wet, ts=t + 1900))  # soak check passes
            t += 4000
        return t

    def test_per_zone_cap_is_independent(self):
        t = self._dose_zone1_four_times()
        # zone-1 capped and dry again; zone-2 dry can still dose
        pcts = dict(ALL_WET, **{"zone-1": 10, "zone-2": 15})
        d = self.c.decide(zone_reading(pcts, ts=t))
        self.assertEqual(d["action"], "dose", d)
        self.assertEqual(d["zone_id"], "zone-2")

    def test_capped_only_dry_zone_alerts(self):
        t = self._dose_zone1_four_times()
        pcts = dict(ALL_WET, **{"zone-1": 10})
        d = self.c.decide(zone_reading(pcts, ts=t))
        self.assertEqual(d["action"], "alert")
        self.assertIn("zone-1", d["reason"])

    def test_sensor_fault_blocks_all_watering(self):
        pcts = dict(ALL_WET, **{"zone-3": 10})
        d = self.c.decide(zone_reading(pcts, faults=["zone-4"]))
        self.assertEqual(d["action"], "alert")
        self.assertIn("zone-4", d["reason"])

    def test_failed_soak_check_alerts_zone(self):
        pcts = dict(ALL_WET, **{"zone-8": 20})
        d = self.c.decide(zone_reading(pcts))
        self.assertEqual(d["action"], "dose")
        # 31 min later moisture barely moved: valve/emitter fault
        pcts2 = dict(pcts, **{"zone-8": 21})
        d2 = self.c.decide(zone_reading(pcts2, ts=NOW + 31 * 60))
        self.assertEqual(d2["action"], "alert")
        self.assertIn("zone-8", d2["reason"])

    def test_leds_on_dim_daytime_off_at_night(self):
        self.assertTrue(pc.leds_wanted(NOW, 800))       # 19:46 Toronto, dim
        self.assertFalse(pc.leds_wanted(NOW, 9000))     # bright window
        self.assertFalse(pc.leds_wanted(NOW + 5 * 3600, 800))  # 00:46 night

    def test_nine_zones_nine_valves(self):
        self.assertEqual(len(pc.ZONE_VALVES), 9)
        self.assertEqual(sorted(pc.ZONE_VALVES.values()), list(range(9)))


if __name__ == "__main__":
    unittest.main(verbosity=2)
