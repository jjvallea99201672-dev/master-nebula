#!/usr/bin/env python3
"""
lattice_keeper_v066.py  -  Lattice Keeper v0.66.3 "Hybrid Post-Quantum"

Copyright Jay Vallea, all rights reserved.
Operator: JVallea99
Signed: JAY.01

Patch ID: 9154f570
Genesis Anchor: fd0adf90
Parent: v0.66.2 / 72df8d67
Strict Coherence Guard: Level 3 - Lineage Lock

Written by Another Intelligence at Jay Vallea's direction.

CHANGELOG v0.66.2 -> v0.66.3 (merge from an independent remediation build;
        existing e6a3b91c, b7d8d650 and 72df8d67 entries still verify):
1. FIX: new ML-DSA-65 public-key files are created with O_CREAT|O_EXCL and
        fsync (same exclusive-create idea as secret keys), so a concurrent
        writer cannot silently replace a .pub. If the public write fails
        after a newly created secret, the orphan secret is removed. Credit:
        independent remediation build.

CHANGELOG v0.66.1 -> v0.66.2 (focused audit follow-up; existing e6a3b91c and
        b7d8d650 entries still verify):
1. FIX: genesis is immutable. The constructor and genesis_head() reject any
        anchor other than fd0adf90 with a clear error. Custom genesis was not
        used by tests or --demo, so the safer design (one canonical genesis)
        is used rather than threading a caller-supplied anchor into verifiers.
2. FIX: load_or_create_mldsa() proves the loaded public and secret keys
        belong together: it checks FIPS 204 rho / tr = SHAKE256(pk, 64), then
        signs a domain-separated test message and verifies it with the public
        key. A mismatch raises KeypairMismatchError. load_or_create_ed25519()
        derives the public key from the secret key, compares it with any
        stored .pub file or trusted fingerprint, and runs the same self-test.
3. DOC: audit() SHIPPABLE describes the implementation plus chain state only,
        not deployment, external witnessing, rollback resistance, or
        operational security. release_approved stays None.

CHANGELOG v0.66 -> v0.66.1 (audit point release; existing e6a3b91c entries still verify):
1. FIX (Medium): --demo refuses to run if a key file already exists at the
        resolved path, or if LK_KEY_FILE / LK_PQ_KEY_FILE is set and the
        target directory is not empty, unless --force is passed. The key
        paths are printed before any signing.
2. FIX (Low): hybrid_message requires 64 lowercase hex characters for fp,
        prev_hash and both key fingerprints (_HEX_RE uses +, not *).
3. FIX (Low): checkpoint_message validates merkle_root / head_hash as
        64-hex, hash_alg via _hasher, and tree_size / counts / timestamp
        as non-negative ints, so a "|" cannot be injected into the root.
4. FIX (Low): verify_log returns MALFORMED when chain or checkpoints is
        not a list (including None). verify_inclusion returns
        (False, "malformed proof") on KeyError / TypeError / ValueError.
5. FIX (Low): audit() implementation_status is EMPTY, LEGACY_ONLY, MIXED,
        or SHIPPABLE (SHIPPABLE only when the chain is non-empty and fully
        hybrid and the in-process checks pass). release_approved stays None.
6. DOC: a log with no checkpoint can be truncated silently; the keeper
        warns on load when there are entries but no checkpoint.
7. DOC: the state header (patch_id, version, public_key_fingerprints) is
        not authenticated; verifiers must use the entries and TrustedKeys.
8. COMMENT: PATCH_UNKNOWN / GENESIS_MISMATCH sit after signature checks
        and are signer-side guards, not typcial tamper outcomes.
9. COMMENT: genesis anchor lives in GENESIS_IDS, not KNOWN_PATCH_IDS, so
        fd0adf90 is not a signable patch id. e6a3b91c stays in the set.

CHANGELOG v0.65 -> v0.66 (hybrid post-quantum upgrade; v0.65 history kept):
1. NEW: every log entry AND every Merkle checkpoint carries TWO signatures
        over the SAME canonical message: Ed25519 (classical) and ML-DSA-65
        (NIST FIPS 204, post-quantum). Verification needs BOTH to pass and
        says which one failed.
2. NEW: the signed message is versioned and carries the algorithm id
        ("Ed25519+ML-DSA-65"), the hash algorithm and fingerprints of both
        public keys:
            "LK66|sigv3-hybrid|Ed25519+ML-DSA-65|<hash>|<fp>|<genesis>|
             <prev_hash>|<patch_id>|<ed_pk_fpr>|<mldsa_pk_fpr>"
        Stripping the ML-DSA signature, relabelling an entry as legacy,
        or swapping the algorithm id is detected (see verify code).
3. NEW: v0.65 (sigv2, Ed25519-only) logs still verify, but ONLY when the
        caller passes allow_legacy=True, and they are always labelled
        "classical only, not post-quantum". They are never reported as
        hybrid. Legacy entries may only form a PREFIX of a chain; a legacy
        entry after a hybrid one is a downgrade attack and is rejected.
4. NEW: RFC 6962-style Merkle tree over all entries, inclusion proofs, and
        signed hybrid checkpoints (root + size + head). A checkpoint made
        over a legacy prefix pins its content from that moment on.
5. NEW: hash choice. SHA-256 stays the default; SHA3-256 is selectable
        (hash_alg="sha3_256"). See HASHING NOTE below.
6. FIX: hybrid fp_element hashes a JSON list, not "a|b|c" text, so a "|"
        inside an artist/title can no longer make two entries collide.
7. FIX: key files are created with O_CREAT|O_EXCL and mode 0600 (idea
        carried from the unreleased classical audit follow-up in
        /workspace/code/lattice_keeper/v066), and a stored chain that fails
        verification is refused on start-up instead of being extended.
8. NOT PORTED: the v0.65 Node.js bridge generator is not part of v0.66;
        a Node bridge would need an ML-DSA verifier. Use v0.65's bridge for
        classical-only needs. v0.65 had no Guardian policy filter in this
        file, so none is carried forward here.

v0.65 CHANGELOG (kept for history): patch_id inside the signed message
(sigv2); /api/chain verified before serving; CORS allowlist; explicit
lineage map; strict Fp.from_hex; implementation_status vs release_approved.

HASHING NOTE: SHA-256 is kept. Quantum computers attack hashes only with
Grover's search, which turns 256-bit collision/preimage security into about
128-bit post-quantum security (preimage) - still far beyond reach. So
SHA-256 does NOT need replacing. SHA3-256 (different internal design) is
offered as an option for people who want a second family; it is no stronger
against quantum attack, just different. The chosen hash is written into the
signed message, so it cannot be swapped silently.

WHAT IS STILL CLASSICAL: Ed25519 (half of every hybrid signature) is broken
by a large quantum computer; the hybrid stays safe only because ML-DSA-65
must also pass. Legacy v0.65 entries are Ed25519-only forever. The Pallas
field helpers (Fp) are not cryptographic protection, only a carried format.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import sys
import tempfile
import time
from dataclasses import asdict, dataclass, field, fields
from pathlib import Path
from typing import Callable, Dict, List, Optional, Tuple

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)

# ============================================================================
# Constants and lineage
# ============================================================================

GENESIS_ANCHOR = "fd0adf90"
PATCH_VERSION = "v0.66.3"
PATCH_ID = "9154f570"
PARENT_PATCH = "72df8d67"
PARENT_PATCH_V066 = "e6a3b91c"  # v0.66 hybrid entries remain verifiable
PARENT_PATCH_V0661 = "b7d8d650"  # v0.66.1 entries remain verifiable
PARENT_PATCH_V0662 = "72df8d67"  # v0.66.2 entries remain verifiable

SIG_VERSION_LEGACY = "sigv2"            # v0.65, Ed25519 only
SIG_VERSION_HYBRID = "sigv3-hybrid"     # v0.66, Ed25519 + ML-DSA-65
ALG_ID_HYBRID = "Ed25519+ML-DSA-65"
CHAIN_FORMAT = "lattice-keeper-chain/v0.66"
LEGACY_LABEL = "classical only, not post-quantum"

ED25519_SIG_SIZE = 64
ED25519_PK_SIZE = 32
MLDSA65_PK_SIZE = 1952      # FIPS 204 ML-DSA-65
MLDSA65_SK_SIZE = 4032
MLDSA65_SIG_SIZE = 3309

SUPPORTED_HASHES: Dict[str, Callable[..., "hashlib._Hash"]] = {
    "sha256": hashlib.sha256,
    "sha3_256": hashlib.sha3_256,
}
DEFAULT_HASH = "sha256"

# Finding 11: the genesis anchor is not a signable patch id.
GENESIS_IDS = frozenset({GENESIS_ANCHOR})
KNOWN_PATCH_IDS = {
    "8a61c3b2", "9f4a7e1d", "4b1e9c02", "7c2f5e13",
    "b3d8f407", "e6a3b91c",  # v0.66 hybrid — still accepted
    "b7d8d650",             # v0.66.1 — still accepted
    "72df8d67",             # v0.66.2 — still accepted
    "9154f570",             # v0.66.3
}
LINEAGE: Dict[str, str] = {
    "8a61c3b2": "fd0adf90",
    "9f4a7e1d": "8a61c3b2",
    "4b1e9c02": "9f4a7e1d",
    "7c2f5e13": "4b1e9c02",
    "b3d8f407": "7c2f5e13",
    "e6a3b91c": "b3d8f407",
    "b7d8d650": "e6a3b91c",
    "72df8d67": "b7d8d650",
    "9154f570": "72df8d67",
}

PALLAS_P_LIMBS = (
    0x992D30ED00000001, 0x224698FC094CF91B,
    0x0000000000000000, 0x4000000000000000,
)
PALLAS_P_HEX = (
    "40000000000000000000000000000000"
    "224698fc094cf91b"
    "992d30ed00000001"
)

DEFAULT_CHAIN_FILE = Path(os.getenv("LK_CHAIN_FILE", "./broadcast_chain.json"))
DEFAULT_ED_KEY_FILE = Path(os.getenv("LK_KEY_FILE", "./keeper.key"))
DEFAULT_PQ_KEY_FILE = Path(os.getenv("LK_PQ_KEY_FILE", "./keeper_mldsa65.key"))

_HEX_RE = re.compile(r"^[0-9a-f]+$")  # + : empty strings are invalid
HEX_DIGEST_LEN = 64  # sha256 / sha3_256 hex digest; also Fp and key fingerprints
_FP_HEX_RE = re.compile(r"^(?:0x)?[0-9a-fA-F]{1,64}$")
_PATCH_RE = re.compile(r"^[0-9a-f]{8}$")


def _hasher(hash_alg: str):
    try:
        return SUPPORTED_HASHES[hash_alg]
    except KeyError:
        raise ValueError(f"unsupported hash_alg {hash_alg!r}; "
                         f"choose one of {sorted(SUPPORTED_HASHES)}") from None


def _h(hash_alg: str, data: bytes) -> bytes:
    return _hasher(hash_alg)(data).digest()


class GenesisAnchorError(ValueError):
    """A non-canonical genesis anchor was supplied. Genesis is immutable."""


def require_canonical_genesis(genesis: str) -> str:
    """v0.66.2: only the canonical genesis fd0adf90 is accepted."""
    if genesis != GENESIS_ANCHOR:
        raise GenesisAnchorError(
            f"genesis is immutable in Lattice Keeper {PATCH_VERSION}; "
            f"only the canonical anchor {GENESIS_ANCHOR} is accepted, "
            f"got {genesis!r}"
        )
    return genesis


def genesis_head(genesis: str = GENESIS_ANCHOR) -> str:
    """Chain head before any entry. Always SHA-256 (v0.65 compatible).
    Genesis is immutable; only GENESIS_ANCHOR is accepted."""
    genesis = require_canonical_genesis(genesis)
    return hashlib.sha256(genesis.encode("utf-8")).hexdigest()


# ============================================================================
# ML-DSA-65 backends (real FIPS 204 only; never faked)
# ============================================================================

class PQUnavailableError(RuntimeError):
    """No genuine ML-DSA-65 library could be loaded. Nothing is faked."""


class _OqsBackend:
    """liboqs (C library) through liboqs-python. Preferred: fast."""

    def __init__(self):
        # liboqs-python silently git-clones and builds liboqs on import when it
        # cannot find the shared library. Do not let a signing tool do that:
        # look first, and fall back to dilithium-py instead.
        import ctypes.util
        search = [Path(os.environ.get("OQS_INSTALL_PATH", Path.home() / "_oqs")) / sub
                  for sub in ("lib", "lib64")]
        if not (any(d.is_dir() and any(d.glob("liboqs*")) for d in search)
                or ctypes.util.find_library("oqs")):
            raise PQUnavailableError("liboqs shared library not found (not auto-building)")
        import oqs
        if "ML-DSA-65" not in oqs.get_enabled_sig_mechanisms():
            raise PQUnavailableError("liboqs has no ML-DSA-65 enabled")
        self._oqs = oqs
        self.name = (f"liboqs-python {oqs.oqs_python_version()} "
                     f"(liboqs {oqs.oqs_version()}) ML-DSA-65")

    def keygen(self) -> Tuple[bytes, bytes]:
        with self._oqs.Signature("ML-DSA-65") as signer:
            pk = signer.generate_keypair()
            return bytes(pk), bytes(signer.export_secret_key())

    def sign(self, sk: bytes, message: bytes) -> bytes:
        with self._oqs.Signature("ML-DSA-65", secret_key=sk) as signer:
            return bytes(signer.sign(message))

    def verify(self, pk: bytes, message: bytes, sig: bytes) -> bool:
        try:
            with self._oqs.Signature("ML-DSA-65") as verifier:
                return bool(verifier.verify(message, sig, pk))
        except Exception:
            return False


class _DilithiumPyBackend:
    """dilithium-py (pure Python FIPS 204). Same library Jay's toroidal
    package uses. Slower, but byte-compatible with liboqs."""

    def __init__(self):
        from dilithium_py.ml_dsa import ML_DSA_65
        self._dsa = ML_DSA_65
        self.name = "dilithium-py (pure Python) ML-DSA-65"

    def keygen(self) -> Tuple[bytes, bytes]:
        pk, sk = self._dsa.keygen()
        return bytes(pk), bytes(sk)

    def sign(self, sk: bytes, message: bytes) -> bytes:
        return bytes(self._dsa.sign(sk, message))

    def verify(self, pk: bytes, message: bytes, sig: bytes) -> bool:
        try:
            return bool(self._dsa.verify(pk, message, sig))
        except Exception:
            return False


def load_mldsa_backend(prefer: Optional[str] = None):
    """prefer: 'liboqs' | 'dilithium-py' | None (env LK_PQ_BACKEND, else
    liboqs first then dilithium-py). Raises PQUnavailableError if neither
    works; there is deliberately NO fallback that skips post-quantum."""
    prefer = prefer or os.getenv("LK_PQ_BACKEND") or None
    order = {"liboqs": [_OqsBackend], "dilithium-py": [_DilithiumPyBackend]}.get(
        prefer or "", [_OqsBackend, _DilithiumPyBackend])
    errors = []
    for factory in order:
        try:
            return factory()
        except BaseException as exc:  # oqs may raise RuntimeError/SystemExit
            if isinstance(exc, KeyboardInterrupt):
                raise
            errors.append(f"{factory.__name__}: {type(exc).__name__}: {exc}")
    raise PQUnavailableError(
        "No ML-DSA-65 library available (install liboqs-python with the "
        "liboqs shared library, or `pip install dilithium-py`). " + " | ".join(errors))


# ============================================================================
# Pallas field helper (carried from v0.65, hash is now selectable)
# ============================================================================

def compare_limbs(a, b) -> int:
    for index in range(3, -1, -1):
        if a[index] > b[index]:
            return 1
        if a[index] < b[index]:
            return -1
    return 0


def sub_limbs(a, b):
    borrow = 0
    result = []
    for index in range(4):
        difference = a[index] - b[index] - borrow
        if difference < 0:
            difference += 1 << 64
            borrow = 1
        else:
            borrow = 0
        result.append(difference & 0xFFFFFFFFFFFFFFFF)
    return tuple(result), borrow


@dataclass
class Fp:
    limbs: Tuple[int, int, int, int]

    def __post_init__(self):
        if len(self.limbs) != 4 or not all(0 <= v < (1 << 64) for v in self.limbs):
            raise ValueError("Fp requires four unsigned 64-bit limbs")
        limbs = list(self.limbs)
        while compare_limbs(tuple(limbs), PALLAS_P_LIMBS) >= 0:
            limbs = list(sub_limbs(tuple(limbs), PALLAS_P_LIMBS)[0])
        object.__setattr__(self, "limbs", tuple(limbs))

    def to_hex(self) -> str:
        return "".join(f"{v:016x}" for v in reversed(self.limbs))

    @classmethod
    def from_bytes_hash(cls, data: bytes, hash_alg: str = DEFAULT_HASH) -> "Fp":
        digest = _h(hash_alg, data)
        return cls(tuple(int.from_bytes(digest[i * 8:(i + 1) * 8], "little") for i in range(4)))


def validate_pallas_limbs(limbs) -> bool:
    try:
        return "".join(f"{v:016x}" for v in reversed(tuple(limbs))) == PALLAS_P_HEX
    except (TypeError, ValueError):
        return False


def verify_genesis_anchor(patch_id: str, anchor: str) -> bool:
    return anchor in GENESIS_IDS and patch_id in KNOWN_PATCH_IDS


def verify_lineage(patch_id: str, parent_id: str) -> bool:
    return LINEAGE.get(patch_id) == parent_id


# ============================================================================
# Canonical messages and hashes
# ============================================================================

def _fp_hex_legacy(artist, title, timestamp, genesis, previous_hash) -> str:
    """v0.65 formula (SHA-256, '|'-joined). Legacy verification only."""
    data = f"{artist}|{title}|{timestamp}|{genesis}|{previous_hash}"
    return Fp.from_bytes_hash(data.encode("utf-8"), "sha256").to_hex()


def _fp_hex_hybrid(artist, title, timestamp, genesis, previous_hash, hash_alg) -> str:
    data = json.dumps([artist, title, timestamp, genesis, previous_hash],
                      separators=(",", ":"), ensure_ascii=True)
    return Fp.from_bytes_hash(data.encode("utf-8"), hash_alg).to_hex()


def _legacy_message(fp_hex, genesis, previous_hash, patch_id) -> bytes:
    return f"{SIG_VERSION_LEGACY}|{fp_hex}|{genesis}|{previous_hash}|{patch_id}".encode("utf-8")


def _legacy_chain_hash(previous_hash, signature, artist, title, timestamp) -> str:
    return hashlib.sha256(
        f"{previous_hash}|{signature}|{artist}|{title}|{timestamp}".encode("utf-8")).hexdigest()


def key_fingerprint(public_key: bytes) -> str:
    """SHA-256 of a public key (always SHA-256, whatever hash_alg is)."""
    return hashlib.sha256(public_key).hexdigest()


def hybrid_message(hash_alg, fp_hex, genesis, previous_hash, patch_id,
                   ed_fpr, pq_fpr) -> bytes:
    """The ONE message both Ed25519 and ML-DSA-65 sign for an entry.
    It names the algorithm pair, so removing a signature (a downgrade)
    changes what the remaining signature must have signed."""
    for name, value in (("fp", fp_hex), ("prev", previous_hash),
                        ("ed_fpr", ed_fpr), ("pq_fpr", pq_fpr)):
        if (not isinstance(value, str) or not _HEX_RE.fullmatch(value)
                or len(value) != HEX_DIGEST_LEN):
            raise ValueError(f"invalid {name} in signing message")
    if not _PATCH_RE.fullmatch(patch_id) or not re.fullmatch(r"[0-9a-f]{8}", genesis):
        raise ValueError("invalid patch_id/genesis in signing message")
    _hasher(hash_alg)
    return "|".join(["LK66", SIG_VERSION_HYBRID, ALG_ID_HYBRID, hash_alg, fp_hex,
                     genesis, previous_hash, patch_id, ed_fpr, pq_fpr]).encode("ascii")


def hybrid_chain_hash(hash_alg, previous_hash, ed_sig, pq_sig, artist, title, timestamp) -> str:
    """Chain hash commits to BOTH signatures, so removing either one also
    breaks the link to every later entry."""
    data = json.dumps(["LK66-chain", SIG_VERSION_HYBRID, previous_hash, ed_sig, pq_sig,
                       artist, title, timestamp], separators=(",", ":"), ensure_ascii=True)
    return _h(hash_alg, data.encode("utf-8")).hex()


def _require_hex(name: str, value: object, length: int = HEX_DIGEST_LEN) -> str:
    if not isinstance(value, str) or not _HEX_RE.fullmatch(value) or len(value) != length:
        raise ValueError(f"invalid {name} in signing message")
    return value


def _require_nonneg_int(name: str, value: object) -> int:
    # bool is a subclass of int; reject it.
    if type(value) is not int or value < 0:
        raise ValueError(f"invalid {name} in checkpoint (need a non-negative int)")
    return value


def checkpoint_message(cp: Dict, ed_fpr: str, pq_fpr: str) -> bytes:
    """Canonical checkpoint message. Fields are validated before joining
    so a '|' inside merkle_root or a stringified int cannot shift columns."""
    if not isinstance(cp, dict):
        raise ValueError("checkpoint must be an object")
    _hasher(cp["hash_alg"])
    _require_hex("merkle_root", cp["merkle_root"])
    _require_hex("head_hash", cp["head_hash"])
    _require_hex("ed_fpr", ed_fpr)
    _require_hex("pq_fpr", pq_fpr)
    if not _PATCH_RE.fullmatch(str(cp.get("patch_id", ""))) or not _PATCH_RE.fullmatch(
            str(cp.get("genesis_anchor", ""))):
        raise ValueError("invalid patch_id/genesis in checkpoint")
    _require_nonneg_int("tree_size", cp["tree_size"])
    _require_nonneg_int("legacy_entries", cp["legacy_entries"])
    _require_nonneg_int("hybrid_entries", cp["hybrid_entries"])
    _require_nonneg_int("timestamp", cp["timestamp"])
    return "|".join([
        "LK66", "checkpoint", SIG_VERSION_HYBRID, ALG_ID_HYBRID, cp["hash_alg"],
        cp["genesis_anchor"], cp["patch_id"], str(cp["tree_size"]), cp["merkle_root"],
        cp["head_hash"], str(cp["legacy_entries"]), str(cp["hybrid_entries"]),
        str(cp["timestamp"]), ed_fpr, pq_fpr,
    ]).encode("ascii")


# ============================================================================
# Merkle tree (RFC 6962 / RFC 9162 style, domain-separated)
# ============================================================================

def _leaf_hash(hash_alg: str, data: bytes) -> bytes:
    return _h(hash_alg, b"\x00" + data)


def _node_hash(hash_alg: str, left: bytes, right: bytes) -> bytes:
    return _h(hash_alg, b"\x01" + left + right)


def _split(n: int) -> int:
    k = 1
    while k * 2 < n:
        k *= 2
    return k


def _merkle_from_leafhashes(hash_alg: str, hashes: List[bytes]) -> bytes:
    if not hashes:
        return _h(hash_alg, b"")
    if len(hashes) == 1:
        return hashes[0]
    k = _split(len(hashes))
    return _node_hash(hash_alg, _merkle_from_leafhashes(hash_alg, hashes[:k]),
                      _merkle_from_leafhashes(hash_alg, hashes[k:]))


def merkle_root(hash_alg: str, leaves: List[bytes]) -> bytes:
    return _merkle_from_leafhashes(hash_alg, [_leaf_hash(hash_alg, d) for d in leaves])


def _audit_path(hash_alg: str, index: int, hashes: List[bytes]) -> List[bytes]:
    if len(hashes) == 1:
        return []
    k = _split(len(hashes))
    if index < k:
        return _audit_path(hash_alg, index, hashes[:k]) + [_merkle_from_leafhashes(hash_alg, hashes[k:])]
    return _audit_path(hash_alg, index - k, hashes[k:]) + [_merkle_from_leafhashes(hash_alg, hashes[:k])]


def merkle_inclusion_proof(hash_alg: str, leaves: List[bytes], index: int) -> List[str]:
    if not 0 <= index < len(leaves):
        raise IndexError("leaf index out of range")
    hashes = [_leaf_hash(hash_alg, d) for d in leaves]
    return [p.hex() for p in _audit_path(hash_alg, index, hashes)]


def verify_merkle_inclusion(hash_alg: str, leaf: bytes, index: int, tree_size: int,
                            path: List[str], root_hex: str) -> bool:
    """RFC 9162 section 2.1.3.2 verification."""
    try:
        if index < 0 or index >= tree_size:
            return False
        fn, sn = index, tree_size - 1
        r = _leaf_hash(hash_alg, leaf)
        for p_hex in path:
            p = bytes.fromhex(p_hex)
            if sn == 0:
                return False
            if (fn & 1) or fn == sn:
                r = _node_hash(hash_alg, p, r)
                if not (fn & 1):
                    while not (fn & 1) and fn != 0:
                        fn >>= 1
                        sn >>= 1
            else:
                r = _node_hash(hash_alg, r, p)
            fn >>= 1
            sn >>= 1
        return sn == 0 and r.hex() == root_hex
    except (ValueError, TypeError):
        return False


# ============================================================================
# Key management (private keys: 0600, created exclusively, never logged)
# ============================================================================

def _check_key_permissions(path: Path) -> None:
    if os.name != "posix":
        return
    mode = path.stat().st_mode & 0o777
    if mode & 0o077:
        raise PermissionError(f"{path} has permissions 0o{mode:03o}; private key must not be "
                              f"group/world accessible. Run: chmod 600 {path}")


def _write_new_secret(path: Path, raw: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(str(path), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(raw)
            handle.flush()
            os.fsync(handle.fileno())
    except BaseException:
        try:
            path.unlink()
        except OSError:
            pass
        raise
    if os.name == "posix" and (path.stat().st_mode & 0o077):
        path.unlink()
        raise PermissionError(f"could not create {path} with private permissions")


def _write_new_public(path: Path, raw: bytes) -> None:
    """Write a new public-key file exclusively and fsync it.
    Unlike _write_new_secret, the file may be world-readable (mode 0644);
    it must not silently replace a file another process already created.
    Credit: exclusive-create + fsync idea from an independent remediation build."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(str(path), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(raw)
            handle.flush()
            os.fsync(handle.fileno())
    except BaseException:
        try:
            path.unlink()
        except OSError:
            pass
        raise


# Domain-separated message used only to prove a loaded keypair corresponds.
# Not a log entry, not a chain head.
KEYPAIR_SELFTEST_MSG = b"LK66|keypair-selftest|Ed25519+ML-DSA-65|v0.66.2"

# FIPS 204 ML-DSA-65 secret-key layout:
#   sk = rho (32) || K (32) || tr (64) || s1 || s2 || t0
#   pk = rho (32) || t1
#   tr = SHAKE256(pk, 64)
MLDSA65_RHO_LEN = 32
MLDSA65_K_LEN = 32
MLDSA65_TR_LEN = 64
MLDSA65_TR_OFFSET = MLDSA65_RHO_LEN + MLDSA65_K_LEN  # 64


class KeypairMismatchError(ValueError):
    """Loaded public and secret keys do not belong together."""


def mldsa65_sk_corresponds_to_pk(pk: bytes, sk: bytes) -> bool:
    """True if sk embeds the FIPS 204 rho and tr that belong to pk."""
    if len(pk) != MLDSA65_PK_SIZE or len(sk) != MLDSA65_SK_SIZE:
        return False
    if sk[:MLDSA65_RHO_LEN] != pk[:MLDSA65_RHO_LEN]:
        return False
    tr = sk[MLDSA65_TR_OFFSET:MLDSA65_TR_OFFSET + MLDSA65_TR_LEN]
    return tr == hashlib.shake_256(pk).digest(MLDSA65_TR_LEN)


def assert_mldsa65_keypair(pk: bytes, sk: bytes, backend) -> None:
    """Refuse a public/secret pair that does not correspond.
    Checks rho/tr (derived from the secret-key encoding) and a sign/verify
    self-test over KEYPAIR_SELFTEST_MSG."""
    if not mldsa65_sk_corresponds_to_pk(pk, sk):
        raise KeypairMismatchError(
            "ML-DSA-65 public and secret keys do not correspond "
            "(rho mismatch, or tr != SHAKE256(pk, 64))"
        )
    try:
        sig = backend.sign(sk, KEYPAIR_SELFTEST_MSG)
    except Exception as exc:
        raise KeypairMismatchError(
            "ML-DSA-65 keypair self-test failed: could not sign the "
            "domain-separated test message with the secret key"
        ) from exc
    if not backend.verify(pk, KEYPAIR_SELFTEST_MSG, sig):
        raise KeypairMismatchError(
            "ML-DSA-65 keypair self-test failed: a signature over the "
            "domain-separated test message did not verify with the public key"
        )


def assert_ed25519_keypair(key: Ed25519PrivateKey,
                           stored_pk: Optional[bytes] = None,
                           trusted_fingerprint: Optional[str] = None) -> bytes:
    """Derive the Ed25519 public key from the secret key, compare it with
    any stored public key or trusted fingerprint, and run a sign/verify
    self-test. Returns the derived 32-byte public key."""
    derived = key.public_key().public_bytes(
        serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    if stored_pk is not None and stored_pk != derived:
        raise KeypairMismatchError(
            "Ed25519 stored public key does not match the key derived "
            "from the secret key"
        )
    if trusted_fingerprint is not None and key_fingerprint(derived) != trusted_fingerprint:
        raise KeypairMismatchError(
            "Ed25519 public-key fingerprint does not match the trusted fingerprint"
        )
    try:
        key.public_key().verify(key.sign(KEYPAIR_SELFTEST_MSG), KEYPAIR_SELFTEST_MSG)
    except InvalidSignature as exc:
        raise KeypairMismatchError(
            "Ed25519 keypair self-test failed: a signature over the "
            "domain-separated test message did not verify with the derived public key"
        ) from exc
    return derived


def load_or_create_ed25519(path: Path,
                           trusted_fingerprint: Optional[str] = None) -> Ed25519PrivateKey:
    pub_path = path.with_suffix(path.suffix + ".pub")
    if path.exists():
        _check_key_permissions(path)
        raw = path.read_bytes()
        if len(raw) != 32:
            raise ValueError(f"{path} must contain exactly 32 raw private-key bytes")
        key = Ed25519PrivateKey.from_private_bytes(raw)
        stored_pk = None
        if pub_path.exists():
            stored_pk = pub_path.read_bytes()
            if len(stored_pk) != ED25519_PK_SIZE:
                raise ValueError(f"{pub_path} must be {ED25519_PK_SIZE} bytes")
        assert_ed25519_keypair(key, stored_pk=stored_pk,
                               trusted_fingerprint=trusted_fingerprint)
        return key
    if pub_path.exists():
        raise FileExistsError(f"{pub_path} exists without {path}; refusing to overwrite")
    key = Ed25519PrivateKey.generate()
    _write_new_secret(path, key.private_bytes(
        serialization.Encoding.Raw, serialization.PrivateFormat.Raw, serialization.NoEncryption()))
    assert_ed25519_keypair(key, trusted_fingerprint=trusted_fingerprint)
    logging.info("[Key] Generated new Ed25519 keypair at %s", path)
    return key


def load_or_create_mldsa(path: Path, backend) -> Tuple[bytes, bytes]:
    """Returns (public_key, secret_key). Secret key file is 4032 raw bytes
    (0600); the public key lives beside it as <name>.pub (1952 bytes).
    A loaded pair is refused unless it corresponds (rho/tr + self-test)."""
    pub_path = path.with_suffix(path.suffix + ".pub")
    if path.exists():
        _check_key_permissions(path)
        sk = path.read_bytes()
        if len(sk) != MLDSA65_SK_SIZE:
            raise ValueError(f"{path} must contain exactly {MLDSA65_SK_SIZE} ML-DSA-65 secret-key bytes")
        if not pub_path.exists():
            raise FileNotFoundError(f"{pub_path} is missing (ML-DSA-65 public key)")
        pk = pub_path.read_bytes()
        if len(pk) != MLDSA65_PK_SIZE:
            raise ValueError(f"{pub_path} must be {MLDSA65_PK_SIZE} bytes")
        assert_mldsa65_keypair(pk, sk, backend)
        return pk, sk
    if pub_path.exists():
        raise FileExistsError(f"{pub_path} exists without {path}; refusing to overwrite")
    pk, sk = backend.keygen()
    assert_mldsa65_keypair(pk, sk, backend)
    _write_new_secret(path, sk)
    try:
        _write_new_public(pub_path, pk)
    except BaseException:
        # Do not leave a new secret without its matching public file.
        try:
            path.unlink()
        except OSError:
            pass
        raise
    logging.info("[Key] Generated new ML-DSA-65 keypair at %s", path)
    return pk, sk


# ============================================================================
# Proof entry
# ============================================================================

@dataclass
class BroadcastProof:
    """One log entry. Hybrid (sigv3-hybrid) or legacy (sigv2, v0.65)."""
    title: str
    artist: str
    timestamp: int
    fp_element: str
    prev_hash: str
    proof_chain_hash: str
    genesis_anchor: str
    patch_id: str
    sig_version: str = SIG_VERSION_HYBRID
    # hybrid fields
    alg_id: Optional[str] = ALG_ID_HYBRID
    hash_alg: Optional[str] = DEFAULT_HASH
    ed25519_pk_fpr: Optional[str] = None
    mldsa65_pk_fpr: Optional[str] = None
    ed25519_signature: Optional[str] = None
    mldsa65_signature: Optional[str] = None
    # legacy (v0.65) fields
    signature: Optional[str] = None
    public_key: Optional[str] = None
    sig_alg: Optional[str] = None

    @property
    def is_legacy(self) -> bool:
        return self.sig_version == SIG_VERSION_LEGACY

    def to_dict(self) -> Dict:
        d = asdict(self)
        if self.is_legacy:
            keep = ("title", "artist", "timestamp", "fp_element", "signature", "public_key",
                    "prev_hash", "proof_chain_hash", "genesis_anchor", "patch_id",
                    "sig_version", "sig_alg")
        else:
            keep = tuple(k for k in d if k not in ("signature", "public_key", "sig_alg"))
        return {k: d[k] for k in keep}

    @classmethod
    def from_dict(cls, data: Dict) -> "BroadcastProof":
        if not isinstance(data, dict):
            raise ValueError("entry must be an object")
        known = {f.name for f in fields(cls)}
        extra = set(data) - known
        if extra:
            raise ValueError(f"unknown entry fields: {sorted(extra)}")
        version = data.get("sig_version")
        if version not in (SIG_VERSION_LEGACY, SIG_VERSION_HYBRID):
            raise ValueError(f"unsupported sig_version {version!r}")
        values = dict(data)
        if version == SIG_VERSION_LEGACY:
            values.setdefault("sig_alg", "Ed25519")
            values["alg_id"] = None
            values["hash_alg"] = None
        required = ["title", "artist", "timestamp", "fp_element", "prev_hash",
                    "proof_chain_hash", "genesis_anchor", "patch_id"]
        missing = [k for k in required if k not in values]
        if missing:
            raise ValueError(f"entry missing fields: {missing}")
        return cls(**values)

    def to_metadata(self) -> Dict:
        meta = {"song": f"{self.artist} - {self.title}",
                "X-Lattice-Fp": self.fp_element[:16],
                "X-Lattice-Chain": self.proof_chain_hash[:16],
                "X-Lattice-Genesis": self.genesis_anchor,
                "X-Lattice-Timestamp": str(self.timestamp),
                "X-Lattice-PatchId": self.patch_id,
                "X-Lattice-SigVersion": self.sig_version}
        if self.is_legacy:
            meta.update({"X-Lattice-Signature": self.signature or "",
                         "X-Lattice-PublicKey": self.public_key or "",
                         "X-Lattice-SigAlg": f"Ed25519 ({LEGACY_LABEL})"})
        else:
            meta.update({"X-Lattice-SigAlg": self.alg_id or "",
                         "X-Lattice-HashAlg": self.hash_alg or "",
                         "X-Lattice-EdSig": (self.ed25519_signature or "")[:32],
                         "X-Lattice-PQSig": (self.mldsa65_signature or "")[:32]})
        return meta


# ============================================================================
# Results
# ============================================================================

@dataclass
class VerifyResult:
    ok: bool
    reason: str
    status: str = ""                      # machine-readable label
    index: Optional[int] = None           # failing entry, if any
    failed_algorithms: List[str] = field(default_factory=list)
    hybrid_entries: int = 0
    legacy_entries: int = 0
    post_quantum: bool = False            # True only if EVERY entry is hybrid
    notes: List[str] = field(default_factory=list)

    def __iter__(self):                   # allows: ok, reason = result
        return iter((self.ok, self.reason))

    def __bool__(self):
        return self.ok


class TrustedKeys:
    """Public keys the verifier trusts. Never read from the log itself."""

    def __init__(self, ed25519_pk: bytes, mldsa65_pk: Optional[bytes], backend=None):
        if len(ed25519_pk) != ED25519_PK_SIZE:
            raise ValueError("Ed25519 public key must be 32 bytes")
        if mldsa65_pk is not None and len(mldsa65_pk) != MLDSA65_PK_SIZE:
            raise ValueError(f"ML-DSA-65 public key must be {MLDSA65_PK_SIZE} bytes")
        self.ed25519_pk = ed25519_pk
        self.mldsa65_pk = mldsa65_pk
        self.backend = backend
        self.ed_fpr = key_fingerprint(ed25519_pk)
        self.pq_fpr = key_fingerprint(mldsa65_pk) if mldsa65_pk else ""


def _verify_dual(message: bytes, ed_sig_hex: Optional[str], pq_sig_hex: Optional[str],
                 keys: TrustedKeys) -> VerifyResult:
    """Both signatures must verify over `message`. The result says exactly
    which algorithm failed (or was missing)."""
    failed: List[str] = []
    reasons: List[str] = []

    if not ed_sig_hex and not pq_sig_hex:
        return VerifyResult(False, "both signatures missing", "BOTH_MISSING",
                            failed_algorithms=["Ed25519", "ML-DSA-65"])
    if ed_sig_hex and not pq_sig_hex:
        return VerifyResult(
            False, "DOWNGRADE DETECTED: ML-DSA-65 signature is missing from an entry that "
                   f"declares {ALG_ID_HYBRID}; Ed25519 alone is not accepted as hybrid",
            "DOWNGRADE_PQ_STRIPPED", failed_algorithms=["ML-DSA-65"])
    if pq_sig_hex and not ed_sig_hex:
        return VerifyResult(False, "Ed25519 signature is missing from a hybrid entry",
                            "ED25519_MISSING", failed_algorithms=["Ed25519"])

    # Ed25519
    ed_ok = False
    try:
        raw = bytes.fromhex(ed_sig_hex)
        if len(raw) != ED25519_SIG_SIZE:
            raise ValueError(f"wrong size {len(raw)}")
        Ed25519PublicKey.from_public_bytes(keys.ed25519_pk).verify(raw, message)
        ed_ok = True
    except (ValueError, InvalidSignature) as exc:
        failed.append("Ed25519")
        reasons.append(f"Ed25519 signature INVALID ({type(exc).__name__})")

    # ML-DSA-65
    pq_ok = False
    if keys.mldsa65_pk is None or keys.backend is None:
        failed.append("ML-DSA-65")
        reasons.append("ML-DSA-65 cannot be checked (no public key or library); not accepted")
    else:
        try:
            raw = bytes.fromhex(pq_sig_hex)
        except ValueError:
            raw = b""
        if len(raw) != MLDSA65_SIG_SIZE:
            failed.append("ML-DSA-65")
            reasons.append(f"ML-DSA-65 signature INVALID (size {len(raw)} != {MLDSA65_SIG_SIZE})")
        elif keys.backend.verify(keys.mldsa65_pk, message, raw):
            pq_ok = True
        else:
            failed.append("ML-DSA-65")
            reasons.append("ML-DSA-65 signature INVALID")

    if ed_ok and pq_ok:
        return VerifyResult(True, "both signatures valid (Ed25519 + ML-DSA-65)", "HYBRID_VALID")
    which = " and ".join(failed)
    status = "BOTH_INVALID" if len(failed) == 2 else f"{failed[0].replace('-', '').upper()}_INVALID"
    other = ("ML-DSA-65" if "Ed25519" in failed else "Ed25519")
    suffix = "" if len(failed) == 2 else f"; {other} passed"
    return VerifyResult(False, f"HYBRID FAILED - {which} failed: " + "; ".join(reasons) + suffix,
                        status, failed_algorithms=failed)


# ============================================================================
# Chain store
# ============================================================================

class ChainStore:
    def __init__(self, path: Path = DEFAULT_CHAIN_FILE):
        self.path = Path(path)

    def load(self) -> Dict:
        if not self.path.exists():
            return {}
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
            if not isinstance(data, dict) or not isinstance(data.get("chain", []), list):
                raise ValueError("chain file must be an object with a 'chain' list")
            return data
        except (OSError, ValueError) as exc:
            raise RuntimeError(f"Failed to load chain {self.path}: {exc}") from exc

    def save(self, state: Dict) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(
                mode="w", encoding="utf-8", dir=self.path.parent,
                prefix=f".{self.path.name}.", suffix=".tmp", delete=False) as handle:
            tmp = Path(handle.name)
            json.dump(state, handle, indent=2)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        try:
            os.replace(tmp, self.path)
        finally:
            try:
                tmp.unlink()
            except FileNotFoundError:
                pass


class MemoryStore:
    """In-memory store for tests and benchmarks."""
    def __init__(self):
        self.state: Dict = {}
    def load(self) -> Dict:
        return json.loads(json.dumps(self.state)) if self.state else {}
    def save(self, state: Dict) -> None:
        self.state = json.loads(json.dumps(state))


# ============================================================================
# Verification of a whole log (works on raw dicts; needs only public keys)
# ============================================================================

def verify_entry(entry: BroadcastProof, keys: TrustedKeys, chain_hash_alg: str,
                 allow_legacy: bool = False) -> VerifyResult:
    if entry.is_legacy:
        return _verify_legacy_entry(entry, keys, allow_legacy)

    if entry.alg_id != ALG_ID_HYBRID:
        return VerifyResult(False, f"algorithm id {entry.alg_id!r} is not {ALG_ID_HYBRID!r}",
                            "ALG_MISMATCH")
    if entry.hash_alg not in SUPPORTED_HASHES:
        return VerifyResult(False, f"unsupported hash_alg {entry.hash_alg!r}", "HASH_UNSUPPORTED")
    if entry.hash_alg != chain_hash_alg:
        return VerifyResult(False, f"entry hash_alg {entry.hash_alg!r} differs from the chain's "
                                   f"{chain_hash_alg!r}", "HASH_MISMATCH")
    if entry.ed25519_pk_fpr != keys.ed_fpr or entry.mldsa65_pk_fpr != keys.pq_fpr:
        return VerifyResult(False, "public key fingerprint does not match the trusted keys",
                            "KEY_MISMATCH")
    fp = _fp_hex_hybrid(entry.artist, entry.title, entry.timestamp, entry.genesis_anchor,
                        entry.prev_hash, entry.hash_alg)
    if fp != entry.fp_element:
        return VerifyResult(False, "fp_element mismatch (entry data was changed)", "DATA_TAMPERED")
    try:
        message = hybrid_message(entry.hash_alg, fp, entry.genesis_anchor, entry.prev_hash,
                                 entry.patch_id, entry.ed25519_pk_fpr, entry.mldsa65_pk_fpr)
    except ValueError as exc:
        return VerifyResult(False, f"malformed entry: {exc}", "MALFORMED")
    dual = _verify_dual(message, entry.ed25519_signature, entry.mldsa65_signature, keys)
    if not dual.ok:
        return dual
    expected = hybrid_chain_hash(entry.hash_alg, entry.prev_hash, entry.ed25519_signature,
                                 entry.mldsa65_signature, entry.artist, entry.title, entry.timestamp)
    if expected != entry.proof_chain_hash:
        return VerifyResult(False, "proof_chain_hash mismatch", "CHAIN_HASH_MISMATCH")
    # GENESIS_MISMATCH / PATCH_UNKNOWN sit AFTER signature verification on
    # purpose: an attacker without the keys cannot reach them (tampering
    # first fails the signature or the fp). They are signer-side guards
    # for a buggy or malicious signer, not typical tamper outcomes.
    if entry.genesis_anchor not in GENESIS_IDS:
        return VerifyResult(False, "genesis_anchor mismatch", "GENESIS_MISMATCH")
    if entry.patch_id not in KNOWN_PATCH_IDS:
        return VerifyResult(False, f"unknown patch_id {entry.patch_id}", "PATCH_UNKNOWN")
    return VerifyResult(True, "hybrid entry valid (Ed25519 + ML-DSA-65)", "HYBRID_VALID",
                        hybrid_entries=1, post_quantum=True)


def _verify_legacy_entry(entry: BroadcastProof, keys: TrustedKeys, allow_legacy: bool) -> VerifyResult:
    if entry.ed25519_signature or entry.mldsa65_signature or entry.ed25519_pk_fpr \
            or entry.mldsa65_pk_fpr:
        return VerifyResult(
            False, "DOWNGRADE DETECTED: entry is labelled legacy sigv2 but carries hybrid "
                   "signature fields", "DOWNGRADE_RELABELLED", failed_algorithms=["ML-DSA-65"])
    if not allow_legacy:
        return VerifyResult(
            False, f"legacy v0.65 entry (sigv2, Ed25519 only): {LEGACY_LABEL}. Not accepted as "
                   "hybrid; pass allow_legacy=True to verify it in legacy mode",
            "LEGACY_REFUSED", failed_algorithms=["ML-DSA-65"])
    if entry.sig_alg != "Ed25519":
        return VerifyResult(False, "unsupported legacy signature algorithm", "LEGACY_BAD")
    if not entry.signature or len(entry.signature) != 128 or not entry.public_key \
            or len(entry.public_key) != 64:
        return VerifyResult(False, "legacy entry has malformed signature/public_key", "LEGACY_BAD")
    if entry.public_key != keys.ed25519_pk.hex():
        return VerifyResult(False, "legacy public_key does not match the trusted Ed25519 key",
                            "KEY_MISMATCH")
    fp = _fp_hex_legacy(entry.artist, entry.title, entry.timestamp, entry.genesis_anchor, entry.prev_hash)
    if fp != entry.fp_element:
        return VerifyResult(False, "legacy fp_element mismatch (entry data was changed)", "DATA_TAMPERED")
    try:
        Ed25519PublicKey.from_public_bytes(keys.ed25519_pk).verify(
            bytes.fromhex(entry.signature),
            _legacy_message(fp, entry.genesis_anchor, entry.prev_hash, entry.patch_id))
    except (ValueError, InvalidSignature) as exc:
        return VerifyResult(False, f"legacy Ed25519 signature INVALID ({type(exc).__name__})",
                            "ED25519_INVALID", failed_algorithms=["Ed25519"])
    if _legacy_chain_hash(entry.prev_hash, entry.signature, entry.artist, entry.title,
                          entry.timestamp) != entry.proof_chain_hash:
        return VerifyResult(False, "legacy proof_chain_hash mismatch", "CHAIN_HASH_MISMATCH")
    if entry.genesis_anchor not in GENESIS_IDS or entry.patch_id not in KNOWN_PATCH_IDS:
        return VerifyResult(False, "legacy genesis/patch_id mismatch", "GENESIS_MISMATCH")
    return VerifyResult(True, f"legacy entry valid - {LEGACY_LABEL}", "LEGACY_CLASSICAL_ONLY",
                        legacy_entries=1, post_quantum=False)


def _entry_leaf(entry: BroadcastProof) -> bytes:
    return entry.proof_chain_hash.encode("ascii")


def verify_checkpoint(cp: Dict, keys: TrustedKeys, entries: List[BroadcastProof]) -> VerifyResult:
    """Checkpoint signatures (both) + Merkle root + counts must match the log."""
    try:
        hash_alg = cp["hash_alg"]
        _hasher(hash_alg)
        size = int(cp["tree_size"])
        message = checkpoint_message(cp, keys.ed_fpr, keys.pq_fpr)
    except (KeyError, ValueError, TypeError) as exc:
        return VerifyResult(False, f"malformed checkpoint: {exc}", "CHECKPOINT_MALFORMED")
    if cp.get("sig_version") != SIG_VERSION_HYBRID or cp.get("alg_id") != ALG_ID_HYBRID:
        return VerifyResult(False, "checkpoint is not labelled sigv3-hybrid / Ed25519+ML-DSA-65 "
                                   "(downgrade?)", "CHECKPOINT_DOWNGRADE")
    dual = _verify_dual(message, cp.get("ed25519_signature"), cp.get("mldsa65_signature"), keys)
    if not dual.ok:
        return VerifyResult(False, "checkpoint: " + dual.reason, "CHECKPOINT_" + dual.status,
                            failed_algorithms=dual.failed_algorithms)
    if size > len(entries):
        return VerifyResult(False, f"TRUNCATION DETECTED: checkpoint covers {size} entries but the "
                                   f"log has only {len(entries)}", "TRUNCATED")
    covered = entries[:size]
    root = merkle_root(hash_alg, [_entry_leaf(e) for e in covered]).hex()
    if root != cp["merkle_root"]:
        return VerifyResult(False, "checkpoint Merkle root does not match the log entries "
                                   "(history was altered)", "ROOT_MISMATCH")
    head = covered[-1].proof_chain_hash if covered else genesis_head()
    legacy = sum(1 for e in covered if e.is_legacy)
    if head != cp["head_hash"] or legacy != cp["legacy_entries"] \
            or size - legacy != cp["hybrid_entries"]:
        return VerifyResult(False, "checkpoint head/legacy counts do not match the log "
                                   "(possible downgrade)", "CHECKPOINT_COUNT_MISMATCH")
    return VerifyResult(True, "checkpoint valid (both signatures, Merkle root, counts)",
                        "CHECKPOINT_VALID")


def verify_log(state: Dict, keys: TrustedKeys, allow_legacy: bool = False) -> VerifyResult:
    """Verify a whole log (v0.66 file, or a v0.65 file which has no
    'format' key). Needs only PUBLIC keys. Nothing is accepted silently:
    legacy entries need allow_legacy=True and are always labelled.

    The top-level state header (patch_id, version, public_key_fingerprints)
    is NOT authenticated. Verifiers must use the entries and TrustedKeys,
    never those header fields, to decide what the log says.
    """
    if not isinstance(state, dict):
        return VerifyResult(False, "malformed log: state must be an object", "MALFORMED")
    chain_raw = state.get("chain", [])
    if not isinstance(chain_raw, list):
        return VerifyResult(False, "malformed log: 'chain' must be a list", "MALFORMED")
    checkpoints = state.get("checkpoints", [])
    if not isinstance(checkpoints, list):
        return VerifyResult(False, "malformed log: 'checkpoints' must be a list", "MALFORMED")
    try:
        entries = [BroadcastProof.from_dict(d) for d in chain_raw]
    except ValueError as exc:
        return VerifyResult(False, f"malformed log: {exc}", "MALFORMED")
    is_v065_file = "format" not in state
    chain_hash_alg = state.get("hash_alg", DEFAULT_HASH) if not is_v065_file else DEFAULT_HASH
    if chain_hash_alg not in SUPPORTED_HASHES:
        return VerifyResult(False, f"unsupported chain hash_alg {chain_hash_alg!r}", "HASH_UNSUPPORTED")
    if not is_v065_file and state.get("format") != CHAIN_FORMAT:
        return VerifyResult(False, f"unknown log format {state.get('format')!r}", "FORMAT_UNKNOWN")

    expected_prev = genesis_head()
    seen_hybrid = False
    legacy_n = hybrid_n = 0
    for i, e in enumerate(entries):
        if e.is_legacy and seen_hybrid:
            return VerifyResult(False, f"DOWNGRADE DETECTED at entry {i}: a legacy (Ed25519-only) "
                                       "entry appears after a hybrid entry", "DOWNGRADE_LEGACY_AFTER_HYBRID",
                                index=i, failed_algorithms=["ML-DSA-65"])
        if e.prev_hash != expected_prev:
            return VerifyResult(False, f"chain break at entry {i}: prev_hash mismatch",
                                "CHAIN_BREAK", index=i)
        r = verify_entry(e, keys, chain_hash_alg, allow_legacy)
        if not r.ok:
            return VerifyResult(False, f"entry {i} invalid: {r.reason}", r.status, index=i,
                                failed_algorithms=r.failed_algorithms)
        if e.is_legacy:
            legacy_n += 1
        else:
            hybrid_n += 1
            seen_hybrid = True
        expected_prev = e.proof_chain_hash
    if state.get("current_hash", expected_prev) != expected_prev and entries:
        return VerifyResult(False, "stored current_hash does not match the recomputed head",
                            "HEAD_MISMATCH")

    notes: List[str] = []
    for n, cp in enumerate(checkpoints):
        cr = verify_checkpoint(cp, keys, entries)
        if not cr.ok:
            return VerifyResult(False, f"checkpoint {n} invalid: {cr.reason}", cr.status,
                                failed_algorithms=cr.failed_algorithms)
    if checkpoints:
        notes.append(f"{len(checkpoints)} hybrid-signed checkpoint(s) verified")
    elif entries:
        notes.append("WARNING: this log has entries but no signed checkpoint; "
                     "without a checkpoint the tail can be truncated silently")

    total = legacy_n + hybrid_n
    if legacy_n and not hybrid_n:
        status, post_q = "LEGACY_ONLY_CLASSICAL_NOT_POST_QUANTUM", False
        reason = f"{legacy_n} legacy entries valid - {LEGACY_LABEL}"
    elif legacy_n:
        status, post_q = "MIXED_LEGACY_PREFIX_PLUS_HYBRID", False
        reason = (f"{legacy_n} legacy entries ({LEGACY_LABEL}) + {hybrid_n} hybrid entries "
                  "(post-quantum); the log as a whole is NOT fully post-quantum")
    elif hybrid_n:
        status, post_q = "HYBRID_VALID", True
        reason = f"chain valid ({hybrid_n} hybrid entries, Ed25519 + ML-DSA-65)"
    else:
        status, post_q, reason = "EMPTY", False, "chain is empty"
    if legacy_n:
        notes.append(f"legacy entries are {LEGACY_LABEL}")
    return VerifyResult(True, reason, status, hybrid_entries=hybrid_n, legacy_entries=legacy_n,
                        post_quantum=post_q and total > 0, notes=notes)


# ============================================================================
# The keeper (signs, chains, checkpoints)
# ============================================================================

class SoulForgeBroadcastKeeper:
    """Signs broadcasts with Ed25519 AND ML-DSA-65 (hybrid) and chains them."""

    def __init__(self, genesis_anchor: str = GENESIS_ANCHOR, store=None,
                 ed_key_path: Path = DEFAULT_ED_KEY_FILE,
                 pq_key_path: Path = DEFAULT_PQ_KEY_FILE,
                 hash_alg: str = DEFAULT_HASH, backend=None):
        _hasher(hash_alg)
        self.genesis_anchor = require_canonical_genesis(genesis_anchor)
        self.patch_id = PATCH_ID
        self.version = PATCH_VERSION
        self.hash_alg = hash_alg
        self.backend = backend or load_mldsa_backend()

        self._ed_key = load_or_create_ed25519(Path(ed_key_path))
        self.ed_pk = self._ed_key.public_key().public_bytes(
            serialization.Encoding.Raw, serialization.PublicFormat.Raw)
        self.pq_pk, self._pq_sk = load_or_create_mldsa(Path(pq_key_path), self.backend)
        self.keys = TrustedKeys(self.ed_pk, self.pq_pk, self.backend)

        self.store = store or ChainStore()
        state = self.store.load()
        self.chain: List[BroadcastProof] = []
        self.checkpoints: List[Dict] = []
        if state.get("chain"):
            if "format" in state and state.get("hash_alg") and state["hash_alg"] != hash_alg:
                raise ValueError(f"chain was started with hash_alg {state['hash_alg']!r}; "
                                 f"keeper was asked for {hash_alg!r}")
            result = verify_log(state, self.keys, allow_legacy=True)
            if not result.ok:   # refuse to extend a log that does not verify
                raise ValueError(f"stored chain failed verification, refusing to start: {result.reason}")
            self.chain = [BroadcastProof.from_dict(d) for d in state["chain"]]
            self.checkpoints = list(state.get("checkpoints") or [])
            if self.chain and not self.checkpoints:
                logging.warning(
                    "[BroadcastChain] %d entries but no signed checkpoint; "
                    "a log with no checkpoint can be truncated silently. "
                    "Call make_checkpoint() to pin the length.",
                    len(self.chain),
                )
        self.current_hash = self.chain[-1].proof_chain_hash if self.chain else genesis_head(genesis_anchor)

    # -- signing ------------------------------------------------------------
    def sign_broadcast(self, title: str, artist: str = "SOUL FORGE") -> BroadcastProof:
        timestamp = int(time.time())
        prev = self.current_hash
        fp = _fp_hex_hybrid(artist, title, timestamp, self.genesis_anchor, prev, self.hash_alg)
        ed_fpr, pq_fpr = self.keys.ed_fpr, self.keys.pq_fpr
        message = hybrid_message(self.hash_alg, fp, self.genesis_anchor, prev, self.patch_id,
                                 ed_fpr, pq_fpr)
        ed_sig = self._ed_key.sign(message).hex()                  # same message ...
        pq_sig = self.backend.sign(self._pq_sk, message).hex()     # ... for both
        proof = BroadcastProof(
            title=title, artist=artist, timestamp=timestamp, fp_element=fp, prev_hash=prev,
            proof_chain_hash=hybrid_chain_hash(self.hash_alg, prev, ed_sig, pq_sig, artist, title, timestamp),
            genesis_anchor=self.genesis_anchor, patch_id=self.patch_id,
            sig_version=SIG_VERSION_HYBRID, alg_id=ALG_ID_HYBRID, hash_alg=self.hash_alg,
            ed25519_pk_fpr=ed_fpr, mldsa65_pk_fpr=pq_fpr,
            ed25519_signature=ed_sig, mldsa65_signature=pq_sig)
        self.chain.append(proof)
        self.current_hash = proof.proof_chain_hash
        self._save()
        return proof

    # -- Merkle / checkpoints -------------------------------------------------
    def merkle_root(self) -> str:
        return merkle_root(self.hash_alg, [_entry_leaf(e) for e in self.chain]).hex()

    def make_checkpoint(self) -> Dict:
        """Hybrid-signed snapshot: Merkle root + size + head + legacy count."""
        legacy = sum(1 for e in self.chain if e.is_legacy)
        cp = {"type": "checkpoint", "sig_version": SIG_VERSION_HYBRID, "alg_id": ALG_ID_HYBRID,
              "hash_alg": self.hash_alg, "genesis_anchor": self.genesis_anchor,
              "patch_id": self.patch_id, "tree_size": len(self.chain),
              "merkle_root": self.merkle_root(), "head_hash": self.current_hash,
              "legacy_entries": legacy, "hybrid_entries": len(self.chain) - legacy,
              "timestamp": int(time.time()),
              "ed25519_pk_fpr": self.keys.ed_fpr, "mldsa65_pk_fpr": self.keys.pq_fpr}
        message = checkpoint_message(cp, self.keys.ed_fpr, self.keys.pq_fpr)
        cp["ed25519_signature"] = self._ed_key.sign(message).hex()
        cp["mldsa65_signature"] = self.backend.sign(self._pq_sk, message).hex()
        self.checkpoints.append(cp)
        self._save()
        return cp

    def inclusion_proof(self, index: int) -> Dict:
        leaves = [_entry_leaf(e) for e in self.chain]
        return {"index": index, "tree_size": len(leaves), "hash_alg": self.hash_alg,
                "leaf": leaves[index].decode("ascii"),
                "path": merkle_inclusion_proof(self.hash_alg, leaves, index),
                "root": self.merkle_root()}

    @staticmethod
    def verify_inclusion(proof: Dict, checkpoint: Optional[Dict] = None,
                         keys: Optional[TrustedKeys] = None) -> Tuple[bool, str]:
        """Check an inclusion proof. If a checkpoint and keys are given the
        checkpoint's two signatures must also pass and its root must match."""
        try:
            ok = verify_merkle_inclusion(proof["hash_alg"], proof["leaf"].encode("ascii"),
                                         proof["index"], proof["tree_size"], proof["path"], proof["root"])
            if not ok:
                return False, "Merkle inclusion proof does not reproduce the root"
            if checkpoint is not None:
                if keys is None:
                    return False, "keys are required to check a checkpoint"
                dual = _verify_dual(checkpoint_message(checkpoint, keys.ed_fpr, keys.pq_fpr),
                                    checkpoint.get("ed25519_signature"),
                                    checkpoint.get("mldsa65_signature"), keys)
                if not dual.ok:
                    return False, "checkpoint: " + dual.reason
                if checkpoint["merkle_root"] != proof["root"] or checkpoint["tree_size"] != proof["tree_size"]:
                    return False, "proof root/size differ from the signed checkpoint"
            return True, "inclusion proof valid"
        except (KeyError, TypeError, ValueError):
            return False, "malformed proof"

    # -- verification / state ---------------------------------------------------
    def get_state(self) -> Dict:
        # Header fields (patch_id, version, public_key_fingerprints) are
        # metadata. They are not in any signature. verify_log ignores them
        # and uses the entries + TrustedKeys. Do not trust the header alone.
        state = {"format": CHAIN_FORMAT, "hash_alg": self.hash_alg, "patch_id": self.patch_id,
                 "version": self.version, "alg_id": ALG_ID_HYBRID,
                 "public_key_fingerprints": {"ed25519": self.keys.ed_fpr,
                                             "ml_dsa_65": self.keys.pq_fpr},
                 "current_hash": self.current_hash,
                 "chain": [e.to_dict() for e in self.chain],
                 "checkpoints": self.checkpoints}
        return state

    def _save(self) -> None:
        self.store.save(self.get_state())

    def verify_chain(self, allow_legacy: bool = False) -> VerifyResult:
        return verify_log(self.get_state(), self.keys, allow_legacy=allow_legacy)


class LatticeKeeperV066:
    def __init__(self, **keeper_kwargs):
        self.genesis_anchor = GENESIS_ANCHOR
        self.patch_id = PATCH_ID
        self.parent_patch = PARENT_PATCH
        self.version = PATCH_VERSION
        self.broadcast_keeper = SoulForgeBroadcastKeeper(**keeper_kwargs)

    def audit(self) -> Dict:
        k = self.broadcast_keeper
        result = k.verify_chain(allow_legacy=True)
        checks = [("genesis_anchor_verified", verify_genesis_anchor(self.patch_id, self.genesis_anchor)),
                  ("lineage_verified", verify_lineage(self.patch_id, self.parent_patch)),
                  ("pallas_limbs_validated", validate_pallas_limbs(PALLAS_P_LIMBS)),
                  ("chain_valid", result.ok)]
        # implementation_status describes the in-process implementation plus
        # THIS loaded chain state only (EMPTY / LEGACY_ONLY / MIXED /
        # SHIPPABLE). SHIPPABLE only if the in-process checks pass AND the
        # chain is non-empty and fully hybrid. It does not certify
        # deployment, external witnessing, rollback resistance, or
        # operational security. release_approved stays None.
        if not all(value for _, value in checks):
            impl = "NOT_SHIPPABLE"
        elif result.legacy_entries == 0 and result.hybrid_entries == 0:
            impl = "EMPTY"
        elif result.legacy_entries and not result.hybrid_entries:
            impl = "LEGACY_ONLY"
        elif result.legacy_entries:
            impl = "MIXED"
        elif result.post_quantum and result.hybrid_entries:
            impl = "SHIPPABLE"
        else:
            impl = "NOT_SHIPPABLE"
        return {**dict(checks), "version": self.version, "patch_id": self.patch_id,
                "signature_alg": ALG_ID_HYBRID, "hash_alg": k.hash_alg,
                "pq_library": k.backend.name, "chain_status": result.status,
                "chain_message": result.reason, "hybrid_entries": result.hybrid_entries,
                "legacy_entries": result.legacy_entries,
                "fully_post_quantum": result.post_quantum,
                "implementation_status": impl,
                "release_approved": None,
                "release_note": "implementation_status (EMPTY / LEGACY_ONLY / MIXED / SHIPPABLE) "
                                "describes the in-process implementation plus the loaded chain "
                                "state only. It does not certify deployment, external witnessing, "
                                "rollback resistance, or operational security. release_approved "
                                "stays None; production approval is a separate review."}


def resolve_key_paths(ed_key_path: Optional[Path] = None,
                      pq_key_path: Optional[Path] = None) -> Tuple[Path, Path]:
    """Resolve key paths at call time (env vars may have changed since import)."""
    ed = Path(ed_key_path if ed_key_path is not None else os.getenv("LK_KEY_FILE", "./keeper.key"))
    pq = Path(pq_key_path if pq_key_path is not None else os.getenv("LK_PQ_KEY_FILE", "./keeper_mldsa65.key"))
    return ed, pq


def directory_is_fresh(path: Path) -> bool:
    """True if the directory does not exist or contains no entries."""
    path = Path(path)
    if not path.exists():
        return True
    if not path.is_dir():
        return False
    try:
        next(path.iterdir())
    except StopIteration:
        return True
    return False


def check_demo_keys(ed_path: Path, pq_path: Path, *, force: bool = False) -> Tuple[bool, str]:
    """--demo must not silently sign with an existing (possibly adopted) key.

    Refuses if a key file already exists at the resolved paths, or if
    LK_KEY_FILE / LK_PQ_KEY_FILE is set and the target directory is not
    empty, unless --force is passed. A fresh empty directory is allowed.
    """
    ed_path, pq_path = Path(ed_path), Path(pq_path)
    existing = [p for p in (ed_path, pq_path, pq_path.with_suffix(pq_path.suffix + ".pub"))
                if p.exists()]
    env_set = ("LK_KEY_FILE" in os.environ) or ("LK_PQ_KEY_FILE" in os.environ)
    dirs = {ed_path.resolve().parent, pq_path.resolve().parent}
    fresh = all(directory_is_fresh(d) for d in dirs)
    if force:
        return True, "--force: will sign with the printed key paths"
    if existing:
        return False, (
            f"--demo refused: a key file already exists at {existing[0]}. "
            "Run in a fresh empty directory, or pass --force if you really "
            "intend to sign with this key (this will add demo entries under it)."
        )
    if env_set and not fresh:
        return False, (
            "--demo refused: LK_KEY_FILE or LK_PQ_KEY_FILE is set, and the "
            "target directory is not empty. Unset the variables and run in a "
            "fresh empty directory, or pass --force."
        )
    return True, "ok"


def main(argv: Optional[List[str]] = None) -> int:
    logging.basicConfig(level=logging.INFO, format="[%(asctime)s] %(levelname)s: %(message)s")
    argv = list(sys.argv[1:] if argv is None else argv)
    if "--demo" not in argv:
        print("Lattice Keeper v0.66.3. Run `python3 test_v066.py` for the tests, or pass --demo "
              "(uses LK_CHAIN_FILE / LK_KEY_FILE / LK_PQ_KEY_FILE). --demo refuses if a key "
              "file already exists, unless the directory is empty or you pass --force.")
        return 0
    force = "--force" in argv
    ed_path, pq_path = resolve_key_paths()
    print("--demo key paths:")
    print(f"  Ed25519:   {ed_path.resolve()}")
    print(f"  ML-DSA-65: {pq_path.resolve()}")
    ok, reason = check_demo_keys(ed_path, pq_path, force=force)
    if not ok:
        print(reason, file=sys.stderr)
        return 2
    if force:
        print("WARNING: --force is set; signing with the key paths printed above.")
    keeper = LatticeKeeperV066(ed_key_path=ed_path, pq_key_path=pq_path)
    k = keeper.broadcast_keeper
    print(f"LATTICE KEEPER {PATCH_VERSION} | {ALG_ID_HYBRID} | {k.backend.name}")
    for title, artist in [("TRLY LOOP", "MOYSES"), ("BEMMMM", "BRITTY"), ("XIBA", "MNGOOA")]:
        p = k.sign_broadcast(title, artist)
        print(f"  {p.artist} - {p.title} | ed:{p.ed25519_signature[:12]}... pq:{p.mldsa65_signature[:12]}...")
    k.make_checkpoint()
    print(json.dumps(keeper.audit(), indent=2))
    return 0 if k.verify_chain(allow_legacy=True).ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
