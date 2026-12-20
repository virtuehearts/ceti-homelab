#!/usr/bin/env python3
"""regula_core for the physical plant controller — stdlib only.

The same signed-ledger format the CETI chambers use (plantlab chain.js,
Jero Terminal identity.js, HiveMind sear): secp256k1 identity from an
identity.dat data cassette, CRegulaBlock v1 blocks (SHA256d canonical
header+payload, RFC 6979 sysop signature, DER, no low-s flip), a
64-block window folded into a checkpoint. A ledger sealed here verifies
under the same rules as a chamber ledger, and the same identity.dat
opens every chamber.

The controller seals every reading+decision record as a block instead
of appending plain JSONL: the record of what the machine did is signed,
hash-linked, and tamper-evident.

Verify a ledger:
  python3 regula_core.py verify ledger.json [identity.dat]
"""

import hashlib
import hmac
import json
import os
import secrets
import sys
import threading
import time

VERSION = 1
GENESIS_PREV = "00" * 32
GENESIS_TAG = "CHAMBER_ZERO_SIGNED_DISK_LOCK"
CHAIN_WINDOW = 64
SCHEME = "ECDSA-SHA256d-DER-secp256k1"

# ------------------------------------------------------------------ hashes
def sha256d(data: bytes) -> bytes:
    return hashlib.sha256(hashlib.sha256(data).digest()).digest()


def _ripemd160_pure(msg: bytes) -> bytes:
    """Pure-Python RIPEMD-160 (fallback when OpenSSL lacks it)."""
    r1 = [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,7,4,13,1,10,6,15,3,12,0,9,5,2,14,11,8,3,10,14,4,9,15,8,1,2,7,0,6,13,11,5,12,1,9,11,10,0,8,12,4,13,3,7,15,14,5,6,2,4,0,5,9,7,12,2,10,14,1,3,8,11,6,15,13]
    r2 = [5,14,7,0,9,2,11,4,13,6,15,8,1,10,3,12,6,11,3,7,0,13,5,10,14,15,8,12,4,9,1,2,15,5,1,3,7,14,6,9,11,8,12,2,10,0,4,13,8,6,4,1,3,11,15,0,5,12,2,13,9,7,10,14,12,15,10,4,1,5,8,7,6,2,13,14,0,3,9,11]
    s1 = [11,14,15,12,5,8,7,9,11,13,14,15,6,7,9,8,7,6,8,13,11,9,7,15,7,12,15,9,11,7,13,12,11,13,6,7,14,9,13,15,14,8,13,6,5,12,7,5,11,12,14,15,14,15,9,8,9,14,5,6,8,6,5,12,9,15,5,11,6,8,13,12,5,12,13,14,11,8,5,6]
    s2 = [8,9,9,11,13,15,15,5,7,7,8,11,14,14,12,6,9,13,15,7,12,8,9,11,7,7,12,7,6,15,13,11,9,7,15,11,8,6,6,14,12,13,5,14,13,13,7,5,15,5,8,11,14,14,6,14,6,9,12,9,12,5,15,8,8,5,12,9,12,5,14,6,8,13,6,5,15,13,11,11]
    K1 = [0, 0x5A827999, 0x6ED9EBA1, 0x8F1BBCDC, 0xA953FD4E]
    K2 = [0x50A28BE6, 0x5C4DD124, 0x6D703EF3, 0x7A6D76E9, 0]
    M = 0xFFFFFFFF

    def rol(x, n):
        return ((x << n) | (x >> (32 - n))) & M

    def f(j, x, y, z):
        if j < 16:
            return x ^ y ^ z
        if j < 32:
            return (x & y) | (~x & z)
        if j < 48:
            return (x | ~y) ^ z
        if j < 64:
            return (x & z) | (y & ~z)
        return x ^ (y | ~z)

    ml = len(msg)
    pad_len = ((ml + 9 + 63) // 64) * 64
    buf = bytearray(pad_len)
    buf[:ml] = msg
    buf[ml] = 0x80
    bits = ml * 8
    buf[pad_len - 8:pad_len - 4] = (bits & M).to_bytes(4, "little")
    buf[pad_len - 4:] = ((bits >> 32) & M).to_bytes(4, "little")
    h = [0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0]
    for off in range(0, pad_len, 64):
        X = [int.from_bytes(buf[off + 4 * i:off + 4 * i + 4], "little")
             for i in range(16)]
        a1, b1, c1, d1, e1 = h
        a2, b2, c2, d2, e2 = h
        for j in range(80):
            t = (rol((a1 + f(j, b1, c1, d1) + X[r1[j]] + K1[j >> 4]) & M, s1[j]) + e1) & M
            a1, e1, d1, c1, b1 = e1, d1, rol(c1, 10), b1, t
            t = (rol((a2 + f(79 - j, b2, c2, d2) + X[r2[j]] + K2[j >> 4]) & M, s2[j]) + e2) & M
            a2, e2, d2, c2, b2 = e2, d2, rol(c2, 10), b2, t
        t = (h[1] + c1 + d2) & M
        h[1] = (h[2] + d1 + e2) & M
        h[2] = (h[3] + e1 + a2) & M
        h[3] = (h[4] + a1 + b2) & M
        h[4] = (h[0] + b1 + c2) & M
        h[0] = t
    return b"".join(x.to_bytes(4, "little") for x in h)


def ripemd160(data: bytes) -> bytes:
    try:
        return hashlib.new("ripemd160", data).digest()
    except Exception:
        return _ripemd160_pure(data)


def hash160(pubkey: bytes) -> bytes:
    """CETI convention: RIPEMD160(pubkey) directly."""
    return ripemd160(pubkey)

# --------------------------------------------------------------- secp256k1
P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2F
N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141
Gx = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798
Gy = 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8


def _add(p, q):
    if p is None:
        return q
    if q is None:
        return p
    x1, y1 = p
    x2, y2 = q
    if x1 == x2 and (y1 + y2) % P == 0:
        return None
    if p == q:
        lam = (3 * x1 * x1) * pow(2 * y1, -1, P) % P
    else:
        lam = (y2 - y1) * pow(x2 - x1, -1, P) % P
    x3 = (lam * lam - x1 - x2) % P
    return x3, (lam * (x1 - x3) - y1) % P


def _mul(k, point=(Gx, Gy)):
    r = None
    a = point
    while k:
        if k & 1:
            r = _add(r, a)
        a = _add(a, a)
        k >>= 1
    return r


def pub_from_secret(secret: bytes) -> bytes:
    x, y = _mul(int.from_bytes(secret, "big"))
    return b"\x04" + x.to_bytes(32, "big") + y.to_bytes(32, "big")


def _rfc6979(secret: bytes, digest: bytes) -> int:
    bx = (int.from_bytes(secret, "big") % N).to_bytes(32, "big") + \
         (int.from_bytes(digest, "big") % N).to_bytes(32, "big")
    v = b"\x01" * 32
    k = b"\x00" * 32
    k = hmac.new(k, v + b"\x00" + bx, hashlib.sha256).digest()
    v = hmac.new(k, v, hashlib.sha256).digest()
    k = hmac.new(k, v + b"\x01" + bx, hashlib.sha256).digest()
    v = hmac.new(k, v, hashlib.sha256).digest()
    while True:
        v = hmac.new(k, v, hashlib.sha256).digest()
        cand = int.from_bytes(v, "big")
        if 1 <= cand < N:
            return cand
        k = hmac.new(k, v + b"\x00", hashlib.sha256).digest()
        v = hmac.new(k, v, hashlib.sha256).digest()


def _der_int(i: int) -> bytes:
    b = i.to_bytes(32, "big").lstrip(b"\x00") or b"\x00"
    if b[0] & 0x80:
        b = b"\x00" + b
    return b"\x02" + bytes([len(b)]) + b


def ecdsa_sign(secret: bytes, digest: bytes) -> bytes:
    d = int.from_bytes(secret, "big")
    z = int.from_bytes(digest, "big")
    k = _rfc6979(secret, digest)
    r = _mul(k)[0] % N
    s = (pow(k, -1, N) * (z + r * d)) % N  # no low-s flip (matches chambers)
    body = _der_int(r) + _der_int(s)
    return b"\x30" + bytes([len(body)]) + body


def ecdsa_verify(pub: bytes, digest: bytes, sig: bytes) -> bool:
    try:
        if len(pub) != 65 or pub[0] != 4 or not sig or sig[0] != 0x30:
            return False
        q = (int.from_bytes(pub[1:33], "big"),
             int.from_bytes(pub[33:65], "big"))
        pos = 2

        def rd():
            nonlocal pos
            if sig[pos] != 2:
                return None
            pos += 1
            ln = sig[pos]
            pos += 1
            v = int.from_bytes(sig[pos:pos + ln], "big")
            pos += ln
            return v

        r, s = rd(), rd()
        if r is None or s is None or not (1 <= r < N and 1 <= s < N):
            return False
        z = int.from_bytes(digest, "big")
        w = pow(s, -1, N)
        pt = _add(_mul(z * w % N), _mul(r * w % N, q))
        return pt is not None and pt[0] % N == r
    except Exception:
        return False

# ----------------------------------------------------------------- identity
_B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"


def _base58check(payload: bytes) -> str:
    full = payload + sha256d(payload)[:4]
    n = int.from_bytes(full, "big")
    out = ""
    while n:
        n, rem = divmod(n, 58)
        out = _B58[rem] + out
    zeros = len(full) - len(full.lstrip(b"\x00"))
    return "1" * zeros + out


class Identity:
    def __init__(self, secret: bytes, prefix="CETI", created=None):
        if len(secret) != 32 or not (1 <= int.from_bytes(secret, "big") < N):
            raise ValueError("identity.dat: secret must be 32 bytes in range")
        self.secret = secret
        self.public = pub_from_secret(secret)
        self.public_hex = self.public.hex()
        h160 = hash160(self.public).hex()
        pfx = (prefix or "CETI").upper()[:12]
        fp = h160[:12].upper()
        comp = bytes([3 if self.public[64] & 1 else 2]) + self.public[1:33]
        hh = hashlib.sha256(comp).hexdigest()
        self.node_id = "jn1" + h160
        self.prefix = pfx
        self.fingerprint = f"{pfx}-{fp[:4]}-{fp[4:8]}-{fp[8:12]}"
        self.hive_id = "node-" + hh[:12]
        self.hive_fingerprint = "NODE-" + "-".join(
            hh[:16].upper()[i:i + 4] for i in range(0, 16, 4))
        self.created = created or time.strftime(
            "%Y-%m-%dT%H:%M:%SZ", time.gmtime())

    def cassette_dict(self):
        return {"scheme": SCHEME, "secret": self.secret.hex(),
                "public": self.public_hex, "node_id": self.node_id,
                "prefix": self.prefix, "fingerprint": self.fingerprint,
                "hive_id": self.hive_id,
                "hive_fingerprint": self.hive_fingerprint,
                "created": self.created}

    def btc_address(self):
        comp = bytes([3 if self.public[64] & 1 else 2]) + self.public[1:33]
        return _base58check(b"\x00" + ripemd160(hashlib.sha256(comp).digest()))


def identity_from_cassette(raw: bytes) -> Identity:
    """One cassette, every chamber: JSON, raw 32-byte, or 64-char hex."""
    if len(raw) == 32:
        return Identity(raw)
    text = raw.decode("utf-8").strip()
    if len(text) == 64 and all(c in "0123456789abcdefABCDEF" for c in text):
        return Identity(bytes.fromhex(text))
    try:
        d = json.loads(text)
    except Exception:
        raise ValueError("identity.dat: not a cassette "
                         "(expected JSON, raw 32-byte secret, or hex secret)")
    secret = bytes.fromhex(d["secret"])
    ident = Identity(secret, d.get("prefix"), d.get("created"))
    if d.get("public") and d["public"] != ident.public_hex:
        raise ValueError("identity.dat: public key does not match secret")
    if d.get("node_id") and d["node_id"] != ident.node_id:
        raise ValueError("identity.dat: node_id does not match secret")
    if d.get("hive_id") and d["hive_id"] != ident.hive_id:
        raise ValueError("identity.dat: hive_id does not match secret")
    return ident


def load_or_create_identity(path: str) -> Identity:
    if os.path.exists(path):
        with open(path, "rb") as fh:
            return identity_from_cassette(fh.read())
    while True:
        secret = secrets.token_bytes(32)
        if 1 <= int.from_bytes(secret, "big") < N:
            break
    ident = Identity(secret)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(ident.cassette_dict(), fh, indent=2)
    os.chmod(tmp, 0o600)
    os.replace(tmp, path)
    return ident

# ------------------------------------------------------------------- blocks
def canonical(v) -> str:
    """Byte-identical to the chambers' canonical JSON."""
    if isinstance(v, str):
        return json.dumps(v, ensure_ascii=True)
    if v is None or isinstance(v, bool):
        return json.dumps(v)
    if isinstance(v, int):
        return str(v)
    if isinstance(v, float):
        return str(int(v)) if v == int(v) else repr(v)
    if isinstance(v, (list, tuple)):
        return "[" + ",".join(canonical(x) for x in v) + "]"
    if isinstance(v, dict):
        return "{" + ",".join(
            json.dumps(k, ensure_ascii=True) + ":" + canonical(v[k])
            for k in sorted(v)) + "}"
    raise TypeError(f"canonical: unsupported {type(v).__name__}")


def _canonical_block(b) -> bytes:
    return canonical({"version": b["version"], "prev_hash": b["prev_hash"],
                      "time": b["time"], "nonce": b["nonce"],
                      "payload": b["payload"]}).encode("utf-8")


def make_block(ident: Identity, payload, prev_hash: str, now=None) -> dict:
    b = {"version": VERSION, "prev_hash": prev_hash,
         "time": int(now if now is not None else time.time()),
         "nonce": secrets.token_bytes(8).hex(), "payload": payload,
         "node_id": ident.node_id}
    c = _canonical_block(b)
    b["block_hash"] = sha256d(c).hex()
    b["sysop_sig"] = ecdsa_sign(ident.secret, sha256d(c)).hex()
    return {"version": b["version"], "prev_hash": b["prev_hash"],
            "time": b["time"], "nonce": b["nonce"], "payload": b["payload"],
            "node_id": b["node_id"], "sysop_sig": b["sysop_sig"],
            "block_hash": b["block_hash"]}


def verify_chain(blocks, ident=None, base_prev=GENESIS_PREV):
    prev = base_prev
    foreign = 0
    for i, b in enumerate(blocks):
        c = _canonical_block(b)
        if sha256d(c).hex() != b.get("block_hash"):
            return {"ok": False, "height": len(blocks), "failed_at": i,
                    "reason": "block hash mismatch"}
        if b.get("prev_hash") != prev:
            return {"ok": False, "height": len(blocks), "failed_at": i,
                    "reason": "prev_hash link broken"}
        if ident is not None and b.get("node_id") == ident.node_id:
            try:
                sig = bytes.fromhex(b.get("sysop_sig") or "")
            except ValueError:
                sig = b""
            if not ecdsa_verify(ident.public, sha256d(c), sig):
                return {"ok": False, "height": len(blocks), "failed_at": i,
                        "reason": "sysop signature invalid"}
        else:
            foreign += 1
        prev = b["block_hash"]
    return {"ok": True, "height": len(blocks), "tip": prev,
            "foreign": foreign}

# ------------------------------------------------------------------- ledger
class Ledger:
    """A regula_core ledger on disk: {checkpoint:{height,hash}, blocks:[…]}.

    The window keeps the newest 64 blocks; older blocks fold into the
    checkpoint. Verification runs from the checkpoint hash forward.
    """

    def __init__(self, path: str, ident: Identity, sim="ceti-plant-controller"):
        self.path = path
        self.ident = ident
        self.sim = sim
        self.lock = threading.Lock()
        self.checkpoint = {"height": 0, "hash": GENESIS_PREV}
        self.blocks = []
        if os.path.exists(path):
            with open(path, encoding="utf-8") as fh:
                data = json.load(fh)
            self.checkpoint = data.get("checkpoint", self.checkpoint)
            self.blocks = data.get("blocks", [])
        if not self.blocks and self.checkpoint["height"] == 0:
            self._append_locked({"kind": "genesis", "genesis": GENESIS_TAG,
                                 "node_id": ident.node_id,
                                 "fingerprint": ident.fingerprint,
                                 "sim": sim})

    @property
    def height(self):
        return self.checkpoint["height"] + len(self.blocks)

    @property
    def tip(self):
        return self.blocks[-1]["block_hash"] if self.blocks \
            else self.checkpoint["hash"]

    def _save_locked(self):
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump({"checkpoint": self.checkpoint,
                       "blocks": self.blocks}, fh)
        os.replace(tmp, self.path)

    def _append_locked(self, payload):
        block = make_block(self.ident, payload, self.tip)
        self.blocks.append(block)
        while len(self.blocks) > CHAIN_WINDOW:
            old = self.blocks.pop(0)
            self.checkpoint["height"] += 1
            self.checkpoint["hash"] = old["block_hash"]
        self._save_locked()
        return block

    def seal(self, payload):
        """Seal one record; returns {height, block_hash} receipt."""
        with self.lock:
            block = self._append_locked(payload)
            return {"height": self.height, "block_hash": block["block_hash"]}

    def verify(self):
        return verify_chain(self.blocks, self.ident, self.checkpoint["hash"])


def _cli(argv):
    if len(argv) >= 3 and argv[1] == "verify":
        ledger_path = argv[2]
        with open(ledger_path, encoding="utf-8") as fh:
            data = json.load(fh)
        ident = None
        id_path = argv[3] if len(argv) > 3 else os.path.join(
            os.path.dirname(os.path.abspath(ledger_path)), "identity.dat")
        if os.path.exists(id_path):
            with open(id_path, "rb") as fh:
                ident = identity_from_cassette(fh.read())
        cp = data.get("checkpoint", {"height": 0, "hash": GENESIS_PREV})
        res = verify_chain(data.get("blocks", []), ident, cp["hash"])
        total = cp["height"] + len(data.get("blocks", []))
        if res["ok"]:
            print(f"regula_core: OK · block ledger: OK · height {total} "
                  f"· tip {res['tip'][:16]}… · foreign {res['foreign']}")
            return 0
        print(f"regula_core: FAILED at block {res['failed_at']} "
              f"({res['reason']}) · height {total}")
        return 1
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(_cli(sys.argv))
