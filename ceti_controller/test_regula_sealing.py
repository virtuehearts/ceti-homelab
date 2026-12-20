#!/usr/bin/env python3
"""regula_core sealing tests for the physical plant controller.

Proves: cassette naming matches the chambers (known test vectors),
records seal and verify, tampering is caught, the 64-block window
folds into a checkpoint that still verifies, identity and ledger
persist across restarts, canonical JSON matches the JS chambers, and
the HTTP handler seals dose/wait/alert records end to end.
"""

import json
import os
import sys
import tempfile
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import regula_core as rc  # noqa: E402
import plant_controller as pc  # noqa: E402


class CassetteVectors(unittest.TestCase):
    def test_secret_one_vectors(self):
        ident = rc.Identity((1).to_bytes(32, "big"))
        self.assertEqual(
            ident.node_id,
            "jn1ac1b5a5b4e5e5f63f8ad789927bd11f20d303130")
        self.assertEqual(ident.fingerprint, "CETI-AC1B-5A5B-4E5E")
        self.assertEqual(ident.hive_id, "node-0f715baf5d4c")
        self.assertEqual(ident.btc_address(),
                         "1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH")

    def test_cassette_forms_agree(self):
        ident = rc.Identity((7).to_bytes(32, "big"))
        raw = rc.identity_from_cassette(ident.secret)
        hexed = rc.identity_from_cassette(ident.secret.hex().encode())
        js = rc.identity_from_cassette(
            json.dumps(ident.cassette_dict()).encode())
        for other in (raw, hexed, js):
            self.assertEqual(other.node_id, ident.node_id)
            self.assertEqual(other.hive_id, ident.hive_id)

    def test_tampered_cassette_rejected(self):
        ident = rc.Identity((7).to_bytes(32, "big"))
        d = ident.cassette_dict()
        d["node_id"] = "jn1" + "00" * 20
        with self.assertRaises(ValueError):
            rc.identity_from_cassette(json.dumps(d).encode())

    def test_ripemd160_fallback_matches(self):
        self.assertEqual(rc._ripemd160_pure(b"abc").hex(),
                         "8eb208f7e05d987a9b044a8e98c6b087f15a0bfc")


class CanonicalParity(unittest.TestCase):
    def test_numbers_match_js(self):
        self.assertEqual(rc.canonical({"a": 38.0}), '{"a":38}')
        self.assertEqual(rc.canonical({"a": 21.5}), '{"a":21.5}')
        self.assertEqual(rc.canonical({"b": [1, True, None]}),
                         '{"b":[1,true,null]}')

    def test_key_order_and_escaping(self):
        self.assertEqual(rc.canonical({"b": 1, "a": "é"}),
                         '{"a":"\\u00e9","b":1}')


class LedgerSealing(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.id_path = os.path.join(self.dir, "identity.dat")
        self.ledger_path = os.path.join(self.dir, "ledger.json")
        self.ident = rc.load_or_create_identity(self.id_path)
        self.ledger = rc.Ledger(self.ledger_path, self.ident)

    def test_genesis_and_seal_verify(self):
        self.assertEqual(self.ledger.height, 1)  # genesis
        r1 = self.ledger.seal({"kind": "plant_reading", "n": 1})
        r2 = self.ledger.seal({"kind": "plant_reading", "n": 2})
        self.assertEqual((r1["height"], r2["height"]), (2, 3))
        res = self.ledger.verify()
        self.assertTrue(res["ok"], res)
        self.assertEqual(res["tip"], r2["block_hash"])

    def test_tampered_payload_caught(self):
        self.ledger.seal({"kind": "plant_reading", "dose_ml": 75})
        self.ledger.blocks[-1]["payload"]["dose_ml"] = 7500
        res = self.ledger.verify()
        self.assertFalse(res["ok"])
        self.assertEqual(res["reason"], "block hash mismatch")

    def test_tampered_signature_caught(self):
        self.ledger.seal({"kind": "plant_reading", "n": 1})
        blk = self.ledger.blocks[-1]
        # Re-sign the same canonical block with a different key: hash
        # still matches, signature must fail.
        other = rc.Identity((9).to_bytes(32, "big"))
        blk["sysop_sig"] = rc.ecdsa_sign(
            other.secret, rc.sha256d(rc._canonical_block(blk))).hex()
        res = self.ledger.verify()
        self.assertFalse(res["ok"])
        self.assertEqual(res["reason"], "sysop signature invalid")

    def test_window_folds_and_verifies(self):
        for i in range(70):
            self.ledger.seal({"kind": "plant_reading", "n": i})
        self.assertEqual(len(self.ledger.blocks), rc.CHAIN_WINDOW)
        self.assertEqual(self.ledger.checkpoint["height"], 71 - 64)
        self.assertEqual(self.ledger.height, 71)
        res = self.ledger.verify()
        self.assertTrue(res["ok"], res)

    def test_persistence_across_restart(self):
        self.ledger.seal({"kind": "plant_reading", "n": 1})
        ident2 = rc.load_or_create_identity(self.id_path)
        self.assertEqual(ident2.node_id, self.ident.node_id)
        ledger2 = rc.Ledger(self.ledger_path, ident2)
        self.assertEqual(ledger2.height, 2)  # no second genesis
        self.assertTrue(ledger2.verify()["ok"])
        r = ledger2.seal({"kind": "plant_reading", "n": 2})
        self.assertEqual(r["height"], 3)
        self.assertTrue(ledger2.verify()["ok"])


class HandlerSealing(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        ident = rc.load_or_create_identity(
            os.path.join(self.dir, "identity.dat"))
        self.ledger = rc.Ledger(
            os.path.join(self.dir, "ledger.json"), ident)
        self.server = ThreadingHTTPServer(
            ("127.0.0.1", 0),
            pc.make_handler(pc.Controller(), self.ledger))
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(
            target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()

    def post(self, payload):
        req = urllib.request.Request(
            f"http://127.0.0.1:{self.port}/plant/reading",
            data=json.dumps(payload).encode(),
            headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read())

    def test_dose_wait_alert_all_seal(self):
        base = {"node_id": "plant-01", "ts": 1734110000,
                "temp_c": 21.5, "humidity_pct": 38.0, "lux": 4200,
                "jug_low": False}
        dry = dict(base, pots=[{"pot_id": "pot-1", "moisture_adc": 2900}])
        r = self.post(dry)
        self.assertEqual(r["action"], "dose")
        self.assertEqual(r["sealed"]["height"], 2)

        wet = dict(base, ts=1734113600,
                   pots=[{"pot_id": "pot-1", "moisture_adc": 1400}])
        r = self.post(wet)
        self.assertEqual(r["action"], "wait")
        self.assertEqual(r["sealed"]["height"], 3)

        low = dict(base, ts=1734117200, jug_low=True,
                   pots=[{"pot_id": "pot-1", "moisture_adc": 1400}])
        r = self.post(low)
        self.assertEqual(r["action"], "alert")
        self.assertEqual(r["sealed"]["height"], 4)

        res = self.ledger.verify()
        self.assertTrue(res["ok"], res)
        kinds = [b["payload"].get("kind") for b in self.ledger.blocks]
        self.assertEqual(kinds, ["genesis", "plant_reading",
                                 "plant_reading", "plant_reading"])
        actions = [b["payload"]["decision"]["action"]
                   for b in self.ledger.blocks[1:]]
        self.assertEqual(actions, ["dose", "wait", "alert"])


if __name__ == "__main__":
    unittest.main()
