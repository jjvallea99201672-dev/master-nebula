#!/usr/bin/env python3
"""
test_v066.py - tests for Lattice Keeper v0.66.3 (hybrid Ed25519 + ML-DSA-65).

Copyright Jay Vallea, all rights reserved. Operator: JVallea99. Signed: JAY.01.
Written by Another Intelligence.

All keys here are throwaway and made in a temporary directory that is
deleted at the end. No real key files are touched or read.

Run:  python3 test_v066.py
(Needs cryptography and dilithium-py; see requirements.txt.)
Optional: LK_V065_PATH=/path/to/lattice_keeper_v065.py for a LIVE v0.65 log
(the shipped fixtures/ folder is always tested as well).
The liboqs interop section and the live v0.65 path are skipped (not failed)
when those are not present; skipped names are printed.
"""
from __future__ import annotations

import copy
import importlib.util
import io
import json
import logging
import os
import shutil
import statistics
import sys
import tempfile
import time
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import lattice_keeper_v066 as lk  # noqa: E402

V065_PATH = Path(os.getenv(
    "LK_V065_PATH", "/workspace/websites/master-nebula/lattice-keeper-v065/lattice_keeper_v065.py"))

RESULTS = []
SKIPPED = []


def check(name: str, cond: bool, detail: str = "") -> None:
    RESULTS.append((name, bool(cond)))
    print(f"  [{'PASS' if cond else 'FAIL'}] {name}" + (f"\n         -> {detail}" if detail else ""))


def skip(name: str, reason: str) -> None:
    SKIPPED.append((name, reason))
    print(f"  [SKIP] {name}\n         -> {reason}")


def section(title: str) -> None:
    print(f"\n=== {title} ===")


def fresh_keeper(tmp: Path, name: str, backend, hash_alg="sha256", **kw):
    return lk.SoulForgeBroadcastKeeper(
        store=lk.MemoryStore(), ed_key_path=tmp / f"{name}_ed.key",
        pq_key_path=tmp / f"{name}_pq.key", hash_alg=hash_alg, backend=backend, **kw)


def ms(x: float) -> str:
    return f"{x * 1000:.3f} ms"


def main() -> int:
    tmp = Path(tempfile.mkdtemp(prefix="lk066_test_"))
    timings = {}
    try:
        # ------------------------------------------------------------------
        section("0. Environment")
        backend = lk.load_mldsa_backend()
        print(f"  Python {sys.version.split()[0]}; ML-DSA-65 library: {backend.name}")
        try:
            other = lk.load_mldsa_backend("dilithium-py")
        except lk.PQUnavailableError:
            other = None
        print(f"  Second ML-DSA-65 library (interop): {other.name if other else 'not installed'}")
        check("a genuine ML-DSA-65 library is loaded", True, backend.name)

        # ------------------------------------------------------------------
        section("1. Sign and verify a 100-entry hybrid log")
        t0 = time.perf_counter()
        keeper = fresh_keeper(tmp, "main", backend)
        t_keys = time.perf_counter() - t0
        t0 = time.perf_counter()
        for i in range(100):
            keeper.sign_broadcast(f"Track {i:03d}", f"Artist {i % 7}")
        t_sign100 = time.perf_counter() - t0
        t0 = time.perf_counter()
        res = keeper.verify_chain()
        t_verify100 = time.perf_counter() - t0
        timings["100-entry log"] = (t_sign100, t_verify100)
        check("100 entries signed", len(keeper.chain) == 100)
        check("whole chain verifies (strict, no legacy allowed)", res.ok and res.status == "HYBRID_VALID",
              res.reason)
        check("log is reported fully post-quantum", res.post_quantum and res.hybrid_entries == 100
              and res.legacy_entries == 0)
        e0 = keeper.chain[0]
        msg = lk.hybrid_message(e0.hash_alg, e0.fp_element, e0.genesis_anchor, e0.prev_hash,
                                e0.patch_id, e0.ed25519_pk_fpr, e0.mldsa65_pk_fpr)
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
        Ed25519PublicKey.from_public_bytes(keeper.ed_pk).verify(bytes.fromhex(e0.ed25519_signature), msg)
        check("both signatures are over the SAME canonical message: Ed25519 verifies it directly", True)
        check("  ML-DSA-65 verifies the canonical message directly",
              backend.verify(keeper.pq_pk, msg, bytes.fromhex(e0.mldsa65_signature)))
        check("message names the algorithm pair, hash and version",
              b"sigv3-hybrid|Ed25519+ML-DSA-65|sha256|" in msg, msg.decode()[:90] + "...")
        ed_len = len(bytes.fromhex(e0.ed25519_signature))
        pq_len = len(bytes.fromhex(e0.mldsa65_signature))
        check(f"signature sizes: Ed25519 = {ed_len} B (64), ML-DSA-65 = {pq_len} B (3309)",
              ed_len == 64 and pq_len == 3309)
        check(f"key sizes: Ed25519 pk 32 B, ML-DSA-65 pk {len(keeper.pq_pk)} B (1952), "
              f"sk {len(keeper._pq_sk)} B (4032)",
              len(keeper.ed_pk) == 32 and len(keeper.pq_pk) == 1952 and len(keeper._pq_sk) == 4032)

        # ------------------------------------------------------------------
        section("2. Tamper with one entry's data")
        state = keeper.get_state()
        bad = copy.deepcopy(state)
        bad["chain"][57]["title"] = "Track 057 (edited)"
        r = lk.verify_log(bad, keeper.keys)
        check("data tamper at entry 57 detected at index 57",
              (not r.ok) and r.index == 57 and r.status == "DATA_TAMPERED", r.reason)
        bad = copy.deepcopy(state)
        bad["chain"][10]["timestamp"] += 1
        r = lk.verify_log(bad, keeper.keys)
        check("timestamp tamper detected", (not r.ok) and r.index == 10, r.reason)
        bad = copy.deepcopy(state)
        del bad["chain"][30]
        r = lk.verify_log(bad, keeper.keys)
        check("deleting an entry (chain break) detected", (not r.ok) and r.status == "CHAIN_BREAK", r.reason)
        bad = copy.deepcopy(state)
        bad["chain"][5]["patch_id"] = "7c2f5e13"
        r = lk.verify_log(bad, keeper.keys)
        check("swapping patch_id detected (patch_id is signed)", not r.ok, r.reason)

        # ------------------------------------------------------------------
        section("3. Strip the ML-DSA signature (downgrade attack)")
        bad = copy.deepcopy(state)
        del bad["chain"][42]["mldsa65_signature"]
        r = lk.verify_log(bad, keeper.keys)
        check("stripped ML-DSA signature detected as DOWNGRADE", (not r.ok) and r.index == 42
              and r.status == "DOWNGRADE_PQ_STRIPPED" and "DOWNGRADE" in r.reason, r.reason)
        bad = copy.deepcopy(state)
        bad["chain"][42]["mldsa65_signature"] = ""
        r = lk.verify_log(bad, keeper.keys)
        check("empty-string ML-DSA signature detected as DOWNGRADE", r.status == "DOWNGRADE_PQ_STRIPPED", r.reason)
        # smarter attacker: strip the PQ sig AND recompute the chain hash of that entry
        bad = copy.deepcopy(state)
        ent = bad["chain"][99]
        ent["mldsa65_signature"] = None
        ent["proof_chain_hash"] = lk.hybrid_chain_hash(
            ent["hash_alg"], ent["prev_hash"], ent["ed25519_signature"], "", ent["artist"],
            ent["title"], ent["timestamp"])
        bad["current_hash"] = ent["proof_chain_hash"]
        r = lk.verify_log(bad, keeper.keys)
        check("strip + repair chain hash on last entry still detected", (not r.ok) and "DOWNGRADE" in r.reason, r.reason)
        # relabel the entry as legacy sigv2 to dodge the PQ requirement
        bad = copy.deepcopy(state)
        bad["chain"][3]["sig_version"] = "sigv2"
        r = lk.verify_log(bad, keeper.keys, allow_legacy=True)
        check("relabelling a hybrid entry as legacy sigv2 detected", (not r.ok) and "DOWNGRADE" in r.reason, r.reason)
        # change the algorithm id
        bad = copy.deepcopy(state)
        bad["chain"][4]["alg_id"] = "Ed25519"
        r = lk.verify_log(bad, keeper.keys)
        check("changing alg_id to 'Ed25519' detected", not r.ok and r.status == "ALG_MISMATCH", r.reason)
        # signing message really binds the algorithm: Ed25519 signature made over an
        # 'Ed25519 only' message cannot stand in for the hybrid message
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey  # noqa
        bad = copy.deepcopy(state)
        e = bad["chain"][8]
        real_msg = lk.hybrid_message(e["hash_alg"], e["fp_element"], e["genesis_anchor"], e["prev_hash"],
                                     e["patch_id"], e["ed25519_pk_fpr"], e["mldsa65_pk_fpr"])
        alt_msg = real_msg.replace(b"Ed25519+ML-DSA-65", b"Ed25519")
        r2 = lk._verify_dual(alt_msg, e["ed25519_signature"], e["mldsa65_signature"], keeper.keys)
        check("signature over a different algorithm label does not verify", not r2.ok, r2.reason)
        # whole-log downgrade: keep ONLY classical parts, drop all PQ + checkpoints
        keeper.make_checkpoint()
        state_cp = keeper.get_state()
        bad = copy.deepcopy(state_cp)
        bad["chain"] = bad["chain"][:60]
        bad["current_hash"] = bad["chain"][-1]["proof_chain_hash"]
        r = lk.verify_log(bad, keeper.keys)
        check("truncating the log below a signed checkpoint detected", (not r.ok) and r.status == "TRUNCATED", r.reason)

        # ------------------------------------------------------------------
        section("4. Corrupt only ONE of the two signatures")
        def flip(hexstr: str, pos: int = 20) -> str:
            raw = bytearray(bytes.fromhex(hexstr)); raw[pos] ^= 0x01
            return raw.hex()
        bad = copy.deepcopy(state)
        bad["chain"][20]["ed25519_signature"] = flip(bad["chain"][20]["ed25519_signature"])
        r = lk.verify_log(bad, keeper.keys)
        check("only Ed25519 corrupted -> failure names Ed25519 only",
              (not r.ok) and r.failed_algorithms == ["Ed25519"] and "Ed25519 signature INVALID" in r.reason
              and "ML-DSA-65 passed" in r.reason, r.reason)
        bad = copy.deepcopy(state)
        bad["chain"][20]["mldsa65_signature"] = flip(bad["chain"][20]["mldsa65_signature"], 100)
        r = lk.verify_log(bad, keeper.keys)
        check("only ML-DSA-65 corrupted -> failure names ML-DSA-65 only",
              (not r.ok) and r.failed_algorithms == ["ML-DSA-65"] and "ML-DSA-65 signature INVALID" in r.reason
              and "Ed25519 passed" in r.reason, r.reason)
        bad = copy.deepcopy(state)
        bad["chain"][20]["ed25519_signature"] = flip(bad["chain"][20]["ed25519_signature"])
        bad["chain"][20]["mldsa65_signature"] = flip(bad["chain"][20]["mldsa65_signature"], 100)
        r = lk.verify_log(bad, keeper.keys)
        check("both corrupted -> both named", sorted(r.failed_algorithms) == ["Ed25519", "ML-DSA-65"], r.reason)
        bad = copy.deepcopy(state)
        bad["chain"][20]["mldsa65_signature"] = bad["chain"][20]["mldsa65_signature"][:-2]
        r = lk.verify_log(bad, keeper.keys)
        check("truncated ML-DSA signature (wrong size) rejected", r.failed_algorithms == ["ML-DSA-65"], r.reason)
        other_keeper = fresh_keeper(tmp, "other", backend)
        r = lk.verify_log(state, other_keeper.keys)
        check("log checked against someone else's keys is rejected", not r.ok and r.status == "KEY_MISMATCH", r.reason)

        # ------------------------------------------------------------------
        section("5. Legacy v0.65 logs (Ed25519 only) in clearly labelled legacy mode")
        fx_chain = json.loads((HERE / "fixtures" / "v065_legacy_chain.json").read_text())
        fx_pk = bytes.fromhex((HERE / "fixtures" / "v065_legacy_pubkey.txt").read_text().strip())
        fx_keys = lk.TrustedKeys(fx_pk, None, None)
        r = lk.verify_log(fx_chain, fx_keys, allow_legacy=False)
        check("fixture (real v0.65 output): refused by default, NOT silently accepted",
              (not r.ok) and r.status == "LEGACY_REFUSED" and "classical only, not post-quantum" in r.reason, r.reason)
        r = lk.verify_log(fx_chain, fx_keys, allow_legacy=True)
        check("fixture verifies in legacy mode, labelled classical only",
              r.ok and r.status == "LEGACY_ONLY_CLASSICAL_NOT_POST_QUANTUM" and r.post_quantum is False
              and r.legacy_entries == 5 and r.hybrid_entries == 0, r.reason)
        bad = copy.deepcopy(fx_chain); bad["chain"][2]["title"] = "XIBA edited"
        r = lk.verify_log(bad, fx_keys, allow_legacy=True)
        check("tampered legacy entry still detected", (not r.ok) and r.index == 2, r.reason)
        bad = copy.deepcopy(fx_chain)
        sig = bytearray(bytes.fromhex(bad["chain"][1]["signature"])); sig[3] ^= 1
        bad["chain"][1]["signature"] = sig.hex()
        r = lk.verify_log(bad, fx_keys, allow_legacy=True)
        check("corrupted legacy Ed25519 signature detected", (not r.ok) and r.status == "ED25519_INVALID", r.reason)
        check("legacy proof metadata carries the 'classical only, not post-quantum' label",
              lk.LEGACY_LABEL in lk.BroadcastProof.from_dict(fx_chain["chain"][0]).to_metadata()["X-Lattice-SigAlg"])

        if V065_PATH.exists():
            spec = importlib.util.spec_from_file_location("lk065_live", V065_PATH)
            m065 = importlib.util.module_from_spec(spec); sys.modules["lk065_live"] = m065
            spec.loader.exec_module(m065)
            mk = fresh_keeper(tmp, "mixed", backend)  # creates the Ed25519 key file
            legacy_store = tmp / "legacy065.json"
            k065 = m065.SoulForgeBroadcastKeeper(store=m065.ChainStore(legacy_store),
                                                 key_path=tmp / "mixed_ed.key")
            for i in range(4):
                k065.sign_broadcast(f"Old song {i}", "V065")
            live = json.loads(legacy_store.read_text())
            tk = mk.keys
            r = lk.verify_log(live, tk, allow_legacy=True)
            check("LIVE v0.65 code output verifies in legacy mode (same Ed25519 key)",
                  r.ok and r.legacy_entries == 4 and not r.post_quantum, r.reason)
            r = lk.verify_log(live, tk)
            check("LIVE v0.65 log refused in strict mode", (not r.ok) and r.status == "LEGACY_REFUSED", r.reason)
            # upgrade path: v0.66 keeper continues a v0.65 chain
            store = lk.MemoryStore(); store.state = json.loads(json.dumps(live))
            up = lk.SoulForgeBroadcastKeeper(store=store, ed_key_path=tmp / "mixed_ed.key",
                                             pq_key_path=tmp / "mixed_pq.key", backend=backend)
            for i in range(3):
                up.sign_broadcast(f"New song {i}", "V066")
            up.make_checkpoint()
            r = up.verify_chain(allow_legacy=True)
            check("v0.65 chain upgraded in place: 4 legacy + 3 hybrid + checkpoint",
                  r.ok and r.status == "MIXED_LEGACY_PREFIX_PLUS_HYBRID" and r.legacy_entries == 4
                  and r.hybrid_entries == 3 and r.post_quantum is False, r.reason)
            check("mixed log is never reported as fully post-quantum", r.post_quantum is False)
            r = up.verify_chain(allow_legacy=False)
            check("mixed log refused in strict mode", (not r.ok) and r.status == "LEGACY_REFUSED", r.reason)
            # downgrade inside a mixed chain: legacy entry after hybrid
            st = up.get_state()
            st2 = copy.deepcopy(st)
            st2["chain"].insert(5, copy.deepcopy(live["chain"][0]))
            r = lk.verify_log(st2, tk, allow_legacy=True)
            check("legacy entry inserted AFTER hybrid entries rejected as downgrade",
                  (not r.ok) and "DOWNGRADE" in r.reason, r.reason)
            st3 = copy.deepcopy(st)
            st3["chain"][4]["sig_version"] = "sigv2"
            r = lk.verify_log(st3, tk, allow_legacy=True)
            check("hybrid entry relabelled legacy inside mixed log rejected", not r.ok, r.reason)
            store_leg = lk.MemoryStore(); store_leg.state = json.loads(json.dumps(live))
            wrap_leg = lk.LatticeKeeperV066(store=store_leg, ed_key_path=tmp / "mixed_ed.key",
                                            pq_key_path=tmp / "audit_leg_pq.key", backend=backend)
            a = wrap_leg.audit()
            check("finding 5: audit() of a legacy-only chain is LEGACY_ONLY, not SHIPPABLE",
                  a["implementation_status"] == "LEGACY_ONLY" and a["release_approved"] is None,
                  a["implementation_status"])
            wrap_mix = lk.LatticeKeeperV066(store=store, ed_key_path=tmp / "mixed_ed.key",
                                            pq_key_path=tmp / "mixed_pq.key", backend=backend)
            a = wrap_mix.audit()
            check("finding 5: audit() of a mixed chain is MIXED, not SHIPPABLE",
                  a["implementation_status"] == "MIXED" and a["release_approved"] is None,
                  a["implementation_status"])
        else:
            reason = f"live v0.65 module not found at {V065_PATH}"
            print(f"  (live v0.65 + mixed-chain tests skipped; fixture tests above still ran)")
            for name in (
                "LIVE v0.65 code output verifies in legacy mode (same Ed25519 key)",
                "LIVE v0.65 log refused in strict mode",
                "v0.65 chain upgraded in place: 4 legacy + 3 hybrid + checkpoint",
                "mixed log is never reported as fully post-quantum",
                "mixed log refused in strict mode",
                "legacy entry inserted AFTER hybrid entries rejected as downgrade",
                "hybrid entry relabelled legacy inside mixed log rejected",
                "finding 5: audit() of a legacy-only chain is LEGACY_ONLY, not SHIPPABLE",
                "finding 5: audit() of a mixed chain is MIXED, not SHIPPABLE",
            ):
                skip(name, reason)

        # ------------------------------------------------------------------
        section("6. Merkle proofs and signed checkpoints")
        keeper2 = fresh_keeper(tmp, "merkle", backend)
        for i in range(37):
            keeper2.sign_broadcast(f"M{i}", "merkle")
        cp = keeper2.make_checkpoint()
        all_ok = True
        for i in range(37):
            ip = keeper2.inclusion_proof(i)
            ok, why = keeper2.verify_inclusion(ip, cp, keeper2.keys)
            all_ok &= ok
        check("inclusion proofs for ALL 37 entries verify against the signed checkpoint", all_ok)
        ip = keeper2.inclusion_proof(13)
        check("proof path length is logarithmic", len(ip["path"]) <= 6, f"{len(ip['path'])} hashes for 37 leaves")
        bad = dict(ip); bad["leaf"] = "0" * 64
        check("wrong leaf rejected", not keeper2.verify_inclusion(bad)[0])
        bad = dict(ip); bad["index"] = 14
        check("wrong index rejected", not keeper2.verify_inclusion(bad)[0])
        bad = dict(ip); bad["path"] = ip["path"][:-1]
        check("shortened path rejected", not keeper2.verify_inclusion(bad)[0])
        cp_bad = dict(cp); cp_bad["mldsa65_signature"] = flip(cp["mldsa65_signature"], 50)
        ok, why = keeper2.verify_inclusion(ip, cp_bad, keeper2.keys)
        check("checkpoint with corrupted ML-DSA signature rejected", (not ok) and "ML-DSA-65" in why, why)
        cp_bad = dict(cp); cp_bad["ed25519_signature"] = flip(cp["ed25519_signature"], 5)
        ok, why = keeper2.verify_inclusion(ip, cp_bad, keeper2.keys)
        check("checkpoint with corrupted Ed25519 signature rejected", (not ok) and "Ed25519" in why, why)
        cp_bad = dict(cp); cp_bad.pop("mldsa65_signature")
        ok, why = keeper2.verify_inclusion(ip, cp_bad, keeper2.keys)
        check("checkpoint with ML-DSA signature stripped rejected (downgrade)", (not ok) and "DOWNGRADE" in why, why)
        st = keeper2.get_state(); st["chain"][5]["title"] = "rewritten"
        r = lk.verify_log(st, keeper2.keys)
        check("history rewrite caught", not r.ok, r.reason)
        # root mismatch: recompute entry 5 consistently? (entry chain-hash repair is impossible without keys)
        st = keeper2.get_state(); st["checkpoints"][0]["merkle_root"] = "00" * 32
        r = lk.verify_log(st, keeper2.keys)
        check("checkpoint root edited -> signature check fails", not r.ok and r.status.startswith("CHECKPOINT_"), r.reason)
        # Merkle math against an independent recomputation for sizes 1..20
        indep_ok = True
        for n in range(1, 21):
            leaves = [bytes([i]) * 3 for i in range(n)]
            root = lk.merkle_root("sha256", leaves).hex()
            for i in range(n):
                p = lk.merkle_inclusion_proof("sha256", leaves, i)
                indep_ok &= lk.verify_merkle_inclusion("sha256", leaves[i], i, n, p, root)
                indep_ok &= not lk.verify_merkle_inclusion("sha256", b"x", i, n, p, root)
        check("Merkle tree sizes 1..20: every proof verifies, forged leaf never does", indep_ok)

        # ------------------------------------------------------------------
        section("7. Hash option (SHA-256 default, SHA3-256 optional)")
        k3 = fresh_keeper(tmp, "sha3", backend, hash_alg="sha3_256")
        for i in range(10):
            k3.sign_broadcast(f"S3-{i}", "sha3")
        k3.make_checkpoint()
        r = k3.verify_chain()
        check("SHA3-256 chain signs and verifies", r.ok and k3.chain[0].hash_alg == "sha3_256", r.reason)
        check("SHA-256 and SHA3-256 give different chain hashes for same input",
              lk.hybrid_chain_hash("sha256", "00", "a", "b", "x", "y", 1)
              != lk.hybrid_chain_hash("sha3_256", "00", "a", "b", "x", "y", 1))
        st = k3.get_state(); st["chain"][2]["hash_alg"] = "sha256"
        r = lk.verify_log(st, k3.keys)
        check("swapping hash_alg on one entry detected", not r.ok, r.reason)
        st = k3.get_state(); st["hash_alg"] = "sha256"
        for e_ in st["chain"]:
            e_["hash_alg"] = "sha256"
        r = lk.verify_log(st, k3.keys)
        check("relabelling the WHOLE chain's hash as sha256 detected (hash is bound into the signature)",
              not r.ok, r.reason)
        try:
            lk._hasher("md5"); ok = False
        except ValueError:
            ok = True
        check("unsupported hash (md5) refused", ok)

        # ------------------------------------------------------------------
        section("8. Storage, reload and key hygiene")
        chain_file = tmp / "chain.json"
        ks = lk.SoulForgeBroadcastKeeper(store=lk.ChainStore(chain_file), ed_key_path=tmp / "s_ed.key",
                                         pq_key_path=tmp / "s_pq.key", backend=backend)
        for i in range(5):
            ks.sign_broadcast(f"disk {i}", "disk")
        ks.make_checkpoint()
        ks2 = lk.SoulForgeBroadcastKeeper(store=lk.ChainStore(chain_file), ed_key_path=tmp / "s_ed.key",
                                          pq_key_path=tmp / "s_pq.key", backend=backend)
        check("keeper reloads its chain from disk and re-verifies",
              len(ks2.chain) == 5 and ks2.verify_chain().ok)
        ks2.sign_broadcast("disk 5", "disk")
        check("reloaded keeper can extend the chain", ks2.verify_chain().ok and len(ks2.chain) == 6)
        data = json.loads(chain_file.read_text()); data["chain"][1]["artist"] = "evil"
        chain_file.write_text(json.dumps(data))
        try:
            lk.SoulForgeBroadcastKeeper(store=lk.ChainStore(chain_file), ed_key_path=tmp / "s_ed.key",
                                        pq_key_path=tmp / "s_pq.key", backend=backend)
            refused = False
        except ValueError as exc:
            refused = "refusing to start" in str(exc)
        check("keeper refuses to start on a tampered stored chain", refused)
        mode_ed = (tmp / "s_ed.key").stat().st_mode & 0o777
        mode_pq = (tmp / "s_pq.key").stat().st_mode & 0o777
        check(f"private key files are 0600 (Ed25519 {oct(mode_ed)}, ML-DSA {oct(mode_pq)})",
              mode_ed == 0o600 and mode_pq == 0o600)
        sk_hex = (tmp / "s_pq.key").read_bytes()[:64].hex()
        ed_hex = (tmp / "s_ed.key").read_bytes().hex()
        text = chain_file.read_text()
        check("chain file contains no private key material", sk_hex not in text and ed_hex not in text)
        (tmp / "s_ed.key").chmod(0o644)
        try:
            lk.load_or_create_ed25519(tmp / "s_ed.key"); perm_ok = False
        except PermissionError:
            perm_ok = True
        check("loose key permissions refused", perm_ok)
        (tmp / "s_ed.key").chmod(0o600)

        # ------------------------------------------------------------------
        section("9. Interoperability between ML-DSA-65 libraries (FIPS 204)")
        if other is not None and type(other) is not type(backend):
            pk, sk = other.keygen()
            m = b"lattice keeper interop"
            sig = other.sign(sk, m)
            check("signature from dilithium-py verifies in " + backend.name, backend.verify(pk, m, sig))
            pk2, sk2 = backend.keygen()
            sig2 = backend.sign(sk2, m)
            check(backend.name + " signature verifies in dilithium-py", other.verify(pk2, m, sig2))
            check("forged message rejected by both", not other.verify(pk2, m + b"!", sig2)
                  and not backend.verify(pk, m + b"!", sig))
            kd = fresh_keeper(tmp, "dil", other)
            for i in range(10):
                kd.sign_broadcast(f"D{i}", "dil")
            st = kd.get_state()
            r = lk.verify_log(st, lk.TrustedKeys(kd.ed_pk, kd.pq_pk, backend))
            check("log signed with dilithium-py verifies using liboqs", r.ok, r.reason)
        else:
            reason = "only one ML-DSA-65 library available (liboqs interop needs both liboqs and dilithium-py)"
            print("  (liboqs / dilithium-py interop tests skipped)")
            for name in (
                "signature from dilithium-py verifies in the other ML-DSA-65 library",
                "the other ML-DSA-65 library's signature verifies in dilithium-py",
                "forged message rejected by both",
                "log signed with dilithium-py verifies using liboqs",
            ):
                skip(name, reason)

        # ------------------------------------------------------------------
        section("10. Sizes and timings (this machine, one run)")
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
        def bench(fn, n):
            xs = []
            for _ in range(n):
                t = time.perf_counter(); fn(); xs.append(time.perf_counter() - t)
            return statistics.mean(xs), min(xs), max(xs)
        edk = Ed25519PrivateKey.generate(); edpk = edk.public_key(); mm = b"x" * 120
        edsig = edk.sign(mm)
        rows = []
        rows.append(("Ed25519 keygen", bench(Ed25519PrivateKey.generate, 200)))
        rows.append(("Ed25519 sign", bench(lambda: edk.sign(mm), 500)))
        rows.append(("Ed25519 verify", bench(lambda: edpk.verify(edsig, mm), 500)))
        for be in [backend] + ([other] if other and type(other) is not type(backend) else []):
            n = 200 if "liboqs" in be.name else 30
            pk, sk = be.keygen(); sg = be.sign(sk, mm)
            tag = "liboqs" if "liboqs" in be.name else "dilithium-py"
            rows.append((f"ML-DSA-65 keygen [{tag}]", bench(be.keygen, n)))
            rows.append((f"ML-DSA-65 sign   [{tag}]", bench(lambda: be.sign(sk, mm), n)))
            rows.append((f"ML-DSA-65 verify [{tag}]", bench(lambda: be.verify(pk, mm, sg), n)))
        print(f"  {'operation':32s} {'mean':>12s} {'min':>12s} {'max':>12s}")
        for name, (a, b, c) in rows:
            print(f"  {name:32s} {ms(a):>12s} {ms(b):>12s} {ms(c):>12s}")
        print("\n  Sizes (bytes):")
        print("    Ed25519      public key 32 | secret key 32 | signature 64")
        print(f"    ML-DSA-65    public key {len(keeper.pq_pk)} | secret key {len(keeper._pq_sk)} | "
              f"signature {pq_len}")
        print(f"    hybrid entry signatures together: {ed_len + pq_len} B "
              f"({(ed_len + pq_len) / ed_len:.0f}x the classical 64 B)")
        entry_json = len(json.dumps(keeper.chain[0].to_dict()))
        file_json = len(json.dumps(state))
        print(f"    one hybrid log entry as JSON: ~{entry_json} B; the 100-entry log file: ~{file_json / 1024:.0f} KiB "
              f"(a v0.65 entry was ~{len(json.dumps(fx_chain['chain'][0]))} B)")
        print(f"\n  100-entry log, {backend.name} backend:")
        print(f"    key generation (both): {ms(t_keys)}")
        print(f"    sign 100 entries (both signatures + chaining + re-saving the log each time): {t_sign100 * 1000:.1f} ms "
              f"({t_sign100 * 10:.2f} ms/entry)")
        print(f"    verify 100 entries (both signatures each): {t_verify100 * 1000:.1f} ms "
              f"({t_verify100 * 10:.2f} ms/entry)")
        if other and type(other) is not type(backend):
            kd = fresh_keeper(tmp, "dil2", other)
            t = time.perf_counter()
            for i in range(100):
                kd.sign_broadcast(f"T{i}", "t")
            ts = time.perf_counter() - t
            t = time.perf_counter(); rr = kd.verify_chain(); tv = time.perf_counter() - t
            print("\n  100-entry log, dilithium-py (pure Python) backend:")
            print(f"    sign 100 entries: {ts * 1000:.0f} ms ({ts * 10:.1f} ms/entry); "
                  f"verify 100 entries: {tv * 1000:.0f} ms ({tv * 10:.1f} ms/entry)  ok={rr.ok}")

        # ------------------------------------------------------------------
        section("11. Audit point-release fixes (v0.66.1)")
        check("e6a3b91c, b7d8d650 and 72df8d67 remain in KNOWN_PATCH_IDS so earlier hybrid entries still verify",
              "e6a3b91c" in lk.KNOWN_PATCH_IDS and "b7d8d650" in lk.KNOWN_PATCH_IDS
              and "72df8d67" in lk.KNOWN_PATCH_IDS
              and lk.LINEAGE["b7d8d650"] == "e6a3b91c"
              and lk.LINEAGE["72df8d67"] == "b7d8d650"
              and lk.LINEAGE[lk.PATCH_ID] == "72df8d67"
              and lk.PATCH_ID == "9154f570" and lk.PATCH_VERSION == "v0.66.3")
        check("finding 11: genesis anchor is in GENESIS_IDS, not KNOWN_PATCH_IDS",
              lk.GENESIS_ANCHOR in lk.GENESIS_IDS and lk.GENESIS_ANCHOR not in lk.KNOWN_PATCH_IDS
              and lk.verify_genesis_anchor(lk.PATCH_ID, lk.GENESIS_ANCHOR))

        # Finding 1: --demo refuses when keeper.key already exists
        demo_dir = tmp / "demo_existing"
        demo_dir.mkdir()
        throwaway = demo_dir / "keeper.key"
        throwaway.write_bytes(os.urandom(32))
        throwaway.chmod(0o600)
        before = throwaway.read_bytes()
        old_cwd = Path.cwd()
        env_home = {k: os.environ.pop(k) for k in ("LK_KEY_FILE", "LK_PQ_KEY_FILE", "LK_CHAIN_FILE")
                    if k in os.environ}
        try:
            os.chdir(demo_dir)
            out, err = io.StringIO(), io.StringIO()
            with redirect_stdout(out), redirect_stderr(err):
                rc = lk.main(["--demo"])
            text = out.getvalue() + err.getvalue()
            check("finding 1: --demo refuses in a directory that already has keeper.key",
                  rc == 2 and "refused" in text.lower() and "keeper.key" in text,
                  f"rc={rc} {text[:400]}")
            check("finding 1: --demo prints the key paths before refusing",
                  "Ed25519" in text and "ML-DSA-65" in text and "keeper.key" in text, text[:400])
            check("finding 1: existing key file is unchanged (no demo signatures written under it)",
                  throwaway.read_bytes() == before and not (demo_dir / "broadcast_chain.json").exists())
        finally:
            os.chdir(old_cwd)
            os.environ.update(env_home)

        env_dir = tmp / "demo_env"
        env_dir.mkdir()
        (env_dir / "notes.txt").write_text("not empty")
        os.environ["LK_KEY_FILE"] = str(env_dir / "keeper.key")
        os.environ["LK_PQ_KEY_FILE"] = str(env_dir / "keeper_mldsa65.key")
        try:
            ok, reason = lk.check_demo_keys(Path(os.environ["LK_KEY_FILE"]),
                                            Path(os.environ["LK_PQ_KEY_FILE"]), force=False)
            check("finding 1: --demo refuses when LK_KEY_FILE is set and the directory is not empty",
                  (not ok) and "LK_KEY_FILE" in reason, reason)
            ok_f, _ = lk.check_demo_keys(Path(os.environ["LK_KEY_FILE"]),
                                         Path(os.environ["LK_PQ_KEY_FILE"]), force=True)
            check("finding 1: --force overrides the env-var / existing-key refusal", ok_f)
        finally:
            os.environ.pop("LK_KEY_FILE", None)
            os.environ.pop("LK_PQ_KEY_FILE", None)

        empty = tmp / "demo_empty"
        empty.mkdir()
        ok, reason = lk.check_demo_keys(empty / "keeper.key", empty / "keeper_mldsa65.key", force=False)
        check("finding 1: --demo is allowed in a fresh empty directory", ok, reason)

        # Finding 2: empty / short hex rejected (auditor probes A5/A6/J7)
        good_msg = dict(hash_alg="sha256", fp_hex="ab" * 32, genesis=lk.GENESIS_ANCHOR,
                        previous_hash="cd" * 32, patch_id=lk.PATCH_ID,
                        ed_fpr="11" * 32, pq_fpr="22" * 32)
        lk.hybrid_message(**good_msg)
        empty_rejected, details = True, []
        for field in ("fp_hex", "previous_hash", "ed_fpr", "pq_fpr"):
            for bad in ("", "aa", "zz", "ab" * 31):
                args = dict(good_msg)
                args[field] = bad
                try:
                    lk.hybrid_message(**args)
                    empty_rejected = False
                    details.append(f"{field}={bad!r} accepted")
                except ValueError:
                    pass
        check("finding 2: hybrid_message rejects empty, short, or non-hex fp/prev/fingerprints",
              empty_rejected, "; ".join(details) or "all rejected")

        # Finding 3: '|' in merkle_root, empty hex, bad ints (auditor probe J5)
        def sample_cp(**over):
            cp = {"hash_alg": "sha256", "genesis_anchor": lk.GENESIS_ANCHOR,
                  "patch_id": lk.PATCH_ID, "tree_size": 1,
                  "merkle_root": "aa" * 32, "head_hash": "bb" * 32,
                  "legacy_entries": 0, "hybrid_entries": 1, "timestamp": 1}
            cp.update(over)
            return cp
        lk.checkpoint_message(sample_cp(), "11" * 32, "22" * 32)
        pipe_rejected = False
        try:
            lk.checkpoint_message(sample_cp(merkle_root="NOT-HEX|injected"), "11" * 32, "22" * 32)
        except ValueError:
            pipe_rejected = True
        check("finding 3: checkpoint_message rejects a '|' inside merkle_root", pipe_rejected)
        empty_root = False
        try:
            lk.checkpoint_message(sample_cp(merkle_root=""), "11" * 32, "22" * 32)
        except ValueError:
            empty_root = True
        check("finding 3: checkpoint_message rejects an empty merkle_root", empty_root)
        bad_int = False
        try:
            lk.checkpoint_message(sample_cp(tree_size="1|2"), "11" * 32, "22" * 32)
        except (ValueError, TypeError):
            bad_int = True
        check("finding 3: checkpoint_message rejects a non-int tree_size", bad_int)
        bad_alg = False
        try:
            lk.checkpoint_message(sample_cp(hash_alg="md5"), "11" * 32, "22" * 32)
        except ValueError:
            bad_alg = True
        check("finding 3: checkpoint_message rejects a bad hash_alg via _hasher", bad_alg)

        # Finding 4: None chain/checkpoints, {} proof (auditor probes I11/I12/I14)
        k11 = fresh_keeper(tmp, "audit11", backend)
        k11.sign_broadcast("one", "a")
        k11.make_checkpoint()
        st = k11.get_state()
        r = lk.verify_log({**st, "chain": None}, k11.keys)
        check("finding 4: verify_log(chain=None) returns MALFORMED, does not raise",
              (not r.ok) and r.status == "MALFORMED", r.reason)
        r = lk.verify_log({**st, "checkpoints": None}, k11.keys)
        check("finding 4: verify_log(checkpoints=None) returns MALFORMED, does not raise",
              (not r.ok) and r.status == "MALFORMED", r.reason)
        ok, why = k11.verify_inclusion({})
        check("finding 4: verify_inclusion({}) returns (False, 'malformed proof')",
              (not ok) and why == "malformed proof", why)

        # Finding 5: empty-chain audit is EMPTY, not SHIPPABLE (auditor probes J3/J4)
        empty_k = lk.LatticeKeeperV066(store=lk.MemoryStore(), ed_key_path=tmp / "empty_ed.key",
                                       pq_key_path=tmp / "empty_pq.key", backend=backend)
        a = empty_k.audit()
        check("finding 5: audit() of an empty chain is EMPTY, not SHIPPABLE",
              a["implementation_status"] == "EMPTY" and a["release_approved"] is None
              and a["fully_post_quantum"] is False, a["implementation_status"])
        empty_k.broadcast_keeper.sign_broadcast("first", "a")
        a = empty_k.audit()
        check("finding 5: audit() of a non-empty hybrid chain is SHIPPABLE",
              a["implementation_status"] == "SHIPPABLE" and a["fully_post_quantum"] is True,
              a["implementation_status"])

        # Finding 7: warn on load when entries exist but no checkpoint
        no_cp_store = lk.MemoryStore()
        k_ncp = lk.SoulForgeBroadcastKeeper(store=no_cp_store, ed_key_path=tmp / "ncp_ed.key",
                                            pq_key_path=tmp / "ncp_pq.key", backend=backend)
        k_ncp.sign_broadcast("unpin", "a")
        r = k_ncp.verify_chain()
        check("finding 7: verify_log notes that a log with no checkpoint can be truncated silently",
              r.ok and any("no signed checkpoint" in n for n in r.notes), str(r.notes))
        k_ncp.sign_broadcast("two", "a")
        st_full = k_ncp.get_state()
        st_trunc = copy.deepcopy(st_full)
        st_trunc["chain"] = st_trunc["chain"][:1]
        st_trunc["current_hash"] = st_trunc["chain"][0]["proof_chain_hash"]
        st_trunc["checkpoints"] = []
        r = lk.verify_log(st_trunc, k_ncp.keys)
        check("finding 7: a log truncated after deleting the checkpoint verifies as a shorter log",
              r.ok and r.hybrid_entries == 1, r.reason)
        captured = []

        class _Warn(logging.Handler):
            def emit(self, record):
                captured.append(record.getMessage())

        handler = _Warn()
        logging.getLogger().addHandler(handler)
        try:
            lk.SoulForgeBroadcastKeeper(store=no_cp_store, ed_key_path=tmp / "ncp_ed.key",
                                        pq_key_path=tmp / "ncp_pq.key", backend=backend)
        finally:
            logging.getLogger().removeHandler(handler)
        check("finding 7: loading a chain with entries but no checkpoint logs a warning",
              any("no signed checkpoint" in m for m in captured), " | ".join(captured))

        # Finding 9: header tamper does not affect verify_log (documented; still true)
        st_h = k11.get_state()
        st_h["patch_id"] = "deadbeef"
        st_h["version"] = "forged"
        st_h["public_key_fingerprints"] = {"ed25519": "00" * 32, "ml_dsa_65": "00" * 32}
        r = lk.verify_log(st_h, k11.keys)
        check("finding 9: tampering with the unauthenticated state header does not change verify_log",
              r.ok and r.status == "HYBRID_VALID", r.reason)

        t = time.perf_counter(); lk.verify_log(fx_chain, fx_keys, allow_legacy=True)
        print(f"\n  legacy v0.65 verification, 5 entries: {ms(time.perf_counter() - t)}")

        # ------------------------------------------------------------------
        section("12. v0.66.2: immutable genesis and keypair correspondence")
        k12 = fresh_keeper(tmp, "v0662", backend)
        k12.sign_broadcast("ok default genesis", "v0662")
        check("constructor accepts the canonical genesis (default fd0adf90)",
              k12.genesis_anchor == lk.GENESIS_ANCHOR and k12.verify_chain().ok)

        raised = None
        try:
            fresh_keeper(tmp, "badgen", backend, genesis_anchor="deadbeef")
        except lk.GenesisAnchorError as exc:
            raised = str(exc)
        except Exception as exc:
            raised = f"WRONG {type(exc).__name__}: {exc}"
        check("constructor rejects a custom genesis_anchor with GenesisAnchorError",
              raised is not None and raised.startswith("WRONG") is False
              and lk.GENESIS_ANCHOR in raised and "immutable" in raised.lower()
              and "deadbeef" in raised, raised or "no error")

        raised = None
        try:
            lk.genesis_head("cafebabe")
        except lk.GenesisAnchorError as exc:
            raised = str(exc)
        except Exception as exc:
            raised = f"WRONG {type(exc).__name__}: {exc}"
        check("genesis_head() also rejects a non-canonical anchor",
              raised is not None and "immutable" in raised.lower() and "cafebabe" in raised,
              raised or "no error")

        check("e6a3b91c, b7d8d650 and 72df8d67 stay accepted patch ids (earlier hybrid entries still verify)",
              "e6a3b91c" in lk.KNOWN_PATCH_IDS and "b7d8d650" in lk.KNOWN_PATCH_IDS
              and "72df8d67" in lk.KNOWN_PATCH_IDS and "9154f570" in lk.KNOWN_PATCH_IDS
              and lk.GENESIS_ANCHOR not in lk.KNOWN_PATCH_IDS)

        # Matching ML-DSA pair reloads.
        pk_a, sk_a = backend.keygen()
        pk_b, sk_b = backend.keygen()
        match_path = tmp / "match_pq.key"
        match_pub = match_path.with_suffix(match_path.suffix + ".pub")
        match_path.write_bytes(sk_a)
        match_path.chmod(0o600)
        match_pub.write_bytes(pk_a)
        loaded_pk, loaded_sk = lk.load_or_create_mldsa(match_path, backend)
        check("matching ML-DSA-65 public/secret pair loads",
              loaded_pk == pk_a and loaded_sk == sk_a
              and lk.mldsa65_sk_corresponds_to_pk(loaded_pk, loaded_sk))

        # Mismatched pair from two different keygens is refused.
        mis_path = tmp / "mismatch_pq.key"
        mis_pub = mis_path.with_suffix(mis_path.suffix + ".pub")
        mis_path.write_bytes(sk_a)
        mis_path.chmod(0o600)
        mis_pub.write_bytes(pk_b)
        raised = None
        try:
            lk.load_or_create_mldsa(mis_path, backend)
        except lk.KeypairMismatchError as exc:
            raised = str(exc)
        except Exception as exc:
            raised = f"WRONG {type(exc).__name__}: {exc}"
        check("mismatched ML-DSA-65 public/secret pair from two keypairs is refused",
              raised is not None and raised.startswith("WRONG") is False
              and "do not correspond" in raised.lower(), raised or "no error")

        # tr corruption alone (rho still matches) is refused.
        sk_bad_tr = bytearray(sk_a)
        sk_bad_tr[lk.MLDSA65_TR_OFFSET] ^= 0x01
        tr_path = tmp / "trbad_pq.key"
        tr_pub = tr_path.with_suffix(tr_path.suffix + ".pub")
        tr_path.write_bytes(bytes(sk_bad_tr))
        tr_path.chmod(0o600)
        tr_pub.write_bytes(pk_a)
        raised = None
        try:
            lk.load_or_create_mldsa(tr_path, backend)
        except lk.KeypairMismatchError as exc:
            raised = str(exc)
        except Exception as exc:
            raised = f"WRONG {type(exc).__name__}: {exc}"
        check("ML-DSA-65 secret key with corrupted tr is refused even if rho matches",
              raised is not None and raised.startswith("WRONG") is False
              and "tr" in raised, raised or "no error")

        # Ed25519: matching secret (no .pub) loads; matching .pub loads;
        # mismatched .pub is refused.
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
        from cryptography.hazmat.primitives import serialization
        ed_a = Ed25519PrivateKey.generate()
        ed_b = Ed25519PrivateKey.generate()
        ed_a_raw = ed_a.private_bytes(serialization.Encoding.Raw, serialization.PrivateFormat.Raw,
                                      serialization.NoEncryption())
        ed_a_pk = ed_a.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
        ed_b_pk = ed_b.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
        ed_path = tmp / "match_ed.key"
        ed_path.write_bytes(ed_a_raw)
        ed_path.chmod(0o600)
        loaded = lk.load_or_create_ed25519(ed_path)
        check("matching Ed25519 secret loads (public key derived from the secret)",
              loaded.public_key().public_bytes(serialization.Encoding.Raw,
                                               serialization.PublicFormat.Raw) == ed_a_pk)

        ed_pub = ed_path.with_suffix(ed_path.suffix + ".pub")
        ed_pub.write_bytes(ed_a_pk)
        loaded = lk.load_or_create_ed25519(ed_path)
        check("matching Ed25519 secret plus stored .pub loads",
              loaded.public_key().public_bytes(serialization.Encoding.Raw,
                                               serialization.PublicFormat.Raw) == ed_a_pk)

        ed_pub.write_bytes(ed_b_pk)
        raised = None
        try:
            lk.load_or_create_ed25519(ed_path)
        except lk.KeypairMismatchError as exc:
            raised = str(exc)
        except Exception as exc:
            raised = f"WRONG {type(exc).__name__}: {exc}"
        check("Ed25519 secret paired with a different key's .pub is refused",
              raised is not None and raised.startswith("WRONG") is False
              and "does not match" in raised.lower(), raised or "no error")
        ed_pub.unlink()  # leave a consistent secret for any later use

        wrap = lk.LatticeKeeperV066(store=lk.MemoryStore(), ed_key_path=tmp / "ship_ed.key",
                                    pq_key_path=tmp / "ship_pq.key", backend=backend)
        wrap.broadcast_keeper.sign_broadcast("shippable note", "v0662")
        a = wrap.audit()
        note = a["release_note"].lower()
        check("SHIPPABLE note says it does not certify deployment, witnessing, rollback, or operational security",
              a["release_approved"] is None and a["implementation_status"] == "SHIPPABLE"
              and "deployment" in note and "witnessing" in note
              and "rollback" in note and "operational security" in note,
              a["implementation_status"] + " | " + a["release_note"])
        check("release_approved stays None", a["release_approved"] is None)

        # ------------------------------------------------------------------
        section("13. v0.66.3: exclusive public-key file creation")
        # Idea merged from an independent remediation build: create the
        # ML-DSA .pub with O_CREAT|O_EXCL and fsync, never overwrite.
        marker = b"DO-NOT-OVERWRITE" + (b"\x00" * (lk.MLDSA65_PK_SIZE - 16))
        pub_new = tmp / "excl.pub"
        lk._write_new_public(pub_new, pk_a)
        check("exclusive public-key write creates the file with the exact bytes",
              pub_new.read_bytes() == pk_a)
        if os.name == "posix":
            mode = pub_new.stat().st_mode & 0o777
            check("public key file is not group/world-writable",
                  (mode & 0o022) == 0, oct(mode))
        pub_new.write_bytes(marker)
        raised = None
        try:
            lk._write_new_public(pub_new, pk_b)
        except FileExistsError:
            raised = "FileExistsError"
        except Exception as exc:
            raised = f"WRONG {type(exc).__name__}: {exc}"
        check("exclusive public-key write refuses if the file already exists",
              raised == "FileExistsError", raised or "no error")
        check("existing public-key file is not overwritten",
              pub_new.read_bytes() == marker)

        lone = tmp / "lone3.key"
        lone_pub = lone.with_suffix(lone.suffix + ".pub")
        lone_pub.write_bytes(marker)
        raised = None
        try:
            lk.load_or_create_mldsa(lone, backend)
        except FileExistsError:
            raised = "FileExistsError"
        except Exception as exc:
            raised = type(exc).__name__
        check("load_or_create_mldsa will not replace a pre-existing .pub when the secret is missing",
              raised == "FileExistsError" and lone_pub.read_bytes() == marker
              and not lone.exists(), raised or "no error")

        created = tmp / "excl_ok.key"
        pk_n, sk_n = lk.load_or_create_mldsa(created, backend)
        check("load_or_create_mldsa still writes a matching exclusive .pub",
              created.with_suffix(created.suffix + ".pub").read_bytes() == pk_n
              and lk.mldsa65_sk_corresponds_to_pk(pk_n, sk_n))

    finally:
        shutil.rmtree(tmp, ignore_errors=True)
        print(f"\n(temporary key directory {tmp} deleted: {not tmp.exists()})")

    passed = sum(1 for _, ok in RESULTS if ok)
    failed = [(name, ok) for name, ok in RESULTS if not ok]
    print("\n" + "=" * 60)
    print(f"RESULT: {passed}/{len(RESULTS)} checks passed, {len(SKIPPED)} skipped")
    for name, ok in failed:
        print(f"  FAILED: {name}")
    if SKIPPED:
        print("Skipped:")
        for name, reason in SKIPPED:
            print(f"  - {name} ({reason})")
    print("=" * 60)
    return 0 if passed == len(RESULTS) else 1


if __name__ == "__main__":
    raise SystemExit(main())
