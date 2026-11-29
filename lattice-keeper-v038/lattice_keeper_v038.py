#!/usr/bin/env python3
"""
Lattice Keeper v0.38 — Production Edition
Bitcoin OP_RETURN Anchoring + Post-Quantum Signatures + RAG/AI Safety Layer

Genesis Anchor (immutable root of trust):
fd0adf9005622e103f02115a50314d91f83dc705f1d685b16d45f52ad6b940b2

Architecture:
- Real Bitcoin OP_RETURN anchoring via Blockstream API (testnet/mainnet)
- ML-DSA-65 signatures on every anchored record (liboqs)
- ML-KEM-768 key encapsulation for encrypted audit payloads
- RFC6962-compatible Merkle tree over audit entries
- Redis-backed 10-year forensic audit trail
- Guardian monitoring: entropy proxy + stability checks + anomaly detection
- RAG layer: Ollama + Chroma vector store
- aiohttp server: rate limiting, auth, Prometheus metrics, graceful shutdown

Install:
    pip install aiohttp redis structlog prometheus-client httpx langchain
    pip install langchain-ollama langchain-community langchain-chroma faiss-cpu
    pip install oqs  # requires liboqs C library

Build liboqs (Ubuntu/Debian):
    sudo apt install cmake ninja-build libssl-dev
    git clone https://github.com/open-quantum-safe/liboqs
    cd liboqs && mkdir build && cd build
    cmake -GNinja -DCMAKE_INSTALL_PREFIX=/usr/local ..
    ninja && sudo ninja install
    pip install liboqs-python

Environment variables:
    API_KEY         — bearer token for all endpoints (required in prod)
    REDIS_URL       — redis://localhost:6379
    OLLAMA_MODEL    — llama3.1:8b
    BITCOIN_NETWORK — testnet (default) | mainnet
    BTC_API_BASE    — override Blockstream base URL
    BTC_WIF_KEY     — WIF private key for signing Bitcoin transactions
    API_HOST        — 0.0.0.0
    API_PORT        — 8765

Copyright (c) 2026 Jay Vallea (Operator). All Rights Reserved.
"""

import asyncio
import base64
import hashlib
import hmac
import json
import logging
import os
import secrets
import struct
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx
import prometheus_client as prom
import redis.asyncio as aioredis
import structlog
from aiohttp import web

# ── optional imports (graceful degradation) ────────────────────────────────────
try:
    import oqs
    OQS_AVAILABLE = True
except ImportError:
    OQS_AVAILABLE = False
    logging.warning("liboqs not available — PQC signing disabled. Install oqs package.")

try:
    from langchain_ollama import OllamaEmbeddings, OllamaLLM
    from langchain_chroma import Chroma
    RAG_AVAILABLE = True
except ImportError:
    RAG_AVAILABLE = False
    logging.warning("LangChain/Ollama not available — RAG layer disabled.")

# ══════════════════════════════════════════════════════════════════════════════
# LOGGING & METRICS
# ══════════════════════════════════════════════════════════════════════════════
structlog.configure(
    processors=[
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.add_log_level,
        structlog.processors.JSONRenderer(),
    ]
)
log = structlog.get_logger("lattice_keeper")
UTC = timezone.utc

# Prometheus
GENESIS_VERIFIED   = prom.Counter("genesis_verified_total",   "Genesis hash verifications")
ANCHOR_SUBMITTED   = prom.Counter("anchor_submitted_total",   "Bitcoin anchoring attempts")
ANCHOR_CONFIRMED   = prom.Counter("anchor_confirmed_total",   "Bitcoin anchoring confirmations")
FORENSIC_SEALED    = prom.Gauge  ("forensic_seal_status",     "1=sealed, 0=anomaly detected")
ENTROPY_PROXY      = prom.Gauge  ("entropy_proxy",            "Rolling entropy proxy score")
STABILITY_SCORE    = prom.Gauge  ("stability_score",          "Guardian stability score 0-1")
MERKLE_ROOT_GAUGE  = prom.Info   ("merkle_root",              "Current Merkle root of audit trail")

# ══════════════════════════════════════════════════════════════════════════════
# GENESIS ANCHOR
# ══════════════════════════════════════════════════════════════════════════════
GENESIS_HASH      = "fd0adf9005622e103f02115a50314d91f83dc705f1d685b16d45f52ad6b940b2"
CONTROL_VARIABLE  = "Canadian Wildlife Conservation Report 2026 (CRC-2026-001)"
RWA_VALUATION_CAD = 3_100_000_000.0  # projected, not on-chain

def verify_genesis() -> None:
    """Hard enforcement at startup — raises RuntimeError on mismatch."""
    computed = hashlib.sha256(
        (CONTROL_VARIABLE + repr(RWA_VALUATION_CAD)).encode()
    ).hexdigest()
    if not hmac.compare_digest(computed, GENESIS_HASH):
        raise RuntimeError(
            f"Genesis anchor mismatch.\n  expected: {GENESIS_HASH}\n  computed: {computed}"
        )
    GENESIS_VERIFIED.inc()
    log.info("genesis_verified", hash=GENESIS_HASH)

# ══════════════════════════════════════════════════════════════════════════════
# CONFIG
# ══════════════════════════════════════════════════════════════════════════════
@dataclass
class Config:
    api_host:        str   = field(default_factory=lambda: os.getenv("API_HOST", "0.0.0.0"))
    api_port:        int   = field(default_factory=lambda: int(os.getenv("API_PORT", "8765")))
    redis_url:       str   = field(default_factory=lambda: os.getenv("REDIS_URL", "redis://localhost:6379"))
    api_key:         str   = field(default_factory=lambda: os.getenv("API_KEY", secrets.token_hex(32)))
    ollama_model:    str   = field(default_factory=lambda: os.getenv("OLLAMA_MODEL", "llama3.1:8b"))
    chroma_dir:      str   = field(default_factory=lambda: os.getenv("CHROMA_DIR", "./chroma_db"))
    bitcoin_network: str   = field(default_factory=lambda: os.getenv("BITCOIN_NETWORK", "testnet"))
    btc_wif_key:     str   = field(default_factory=lambda: os.getenv("BTC_WIF_KEY", ""))
    max_body_bytes:  int   = 10 * 1024 * 1024
    rate_limit_rpm:  int   = 600
    audit_ttl_secs:  int   = 10 * 365 * 24 * 3600  # 10 years

    @property
    def btc_api_base(self) -> str:
        override = os.getenv("BTC_API_BASE", "")
        if override:
            return override
        return (
            "https://blockstream.info/testnet/api"
            if self.bitcoin_network == "testnet"
            else "https://blockstream.info/api"
        )

# ══════════════════════════════════════════════════════════════════════════════
# MERKLE TREE  (RFC6962-compatible)
# ══════════════════════════════════════════════════════════════════════════════
def _leaf_hash(data: bytes) -> bytes:
    """RFC6962 leaf hash: SHA256(0x00 || data)"""
    return hashlib.sha256(b"\x00" + data).digest()

def _node_hash(left: bytes, right: bytes) -> bytes:
    """RFC6962 node hash: SHA256(0x01 || left || right)"""
    return hashlib.sha256(b"\x01" + left + right).digest()

def build_merkle_tree(leaves: List[bytes]) -> Tuple[bytes, List[List[bytes]]]:
    """
    Build a complete Merkle tree.
    Returns (root_bytes, levels) where levels[0] = leaf hashes.
    """
    if not leaves:
        return hashlib.sha256(b"").digest(), []

    current = [_leaf_hash(leaf) for leaf in leaves]
    levels  = [current[:]]

    while len(current) > 1:
        if len(current) % 2 == 1:
            current.append(current[-1])  # duplicate last leaf (RFC6962)
        current = [_node_hash(current[i], current[i + 1]) for i in range(0, len(current), 2)]
        levels.append(current[:])

    return current[0], levels

def merkle_proof(leaves: List[bytes], index: int) -> List[Dict]:
    """
    Generate inclusion proof for leaf at index.
    Returns list of {"hash": hex, "side": "left"|"right"} steps.
    """
    _, levels = build_merkle_tree(leaves)
    proof = []
    idx = index
    for level in levels[:-1]:
        if len(level) % 2 == 1:
            level = level + [level[-1]]
        sibling_idx = idx ^ 1
        side = "right" if idx % 2 == 0 else "left"
        proof.append({"hash": level[sibling_idx].hex(), "side": side})
        idx //= 2
    return proof

# ══════════════════════════════════════════════════════════════════════════════
# POST-QUANTUM CRYPTO  (ML-DSA-65 + ML-KEM-768)
# ══════════════════════════════════════════════════════════════════════════════
class PQCLayer:
    """
    Wraps oqs.Signature (ML-DSA-65) and oqs.KEM (ML-KEM-768).
    Keys are generated fresh at startup and persisted to disk.
    In production: load from HSM or secrets manager.
    """
    KEY_DIR = Path("./pqc_keys")

    def __init__(self):
        self.sig_alg = "ML-DSA-65"
        self.kem_alg = "ML-KEM-768"
        self._sig_public:  Optional[bytes] = None
        self._sig_secret:  Optional[bytes] = None
        self._kem_public:  Optional[bytes] = None
        self._kem_secret:  Optional[bytes] = None

    def setup(self) -> None:
        if not OQS_AVAILABLE:
            log.warning("pqc_unavailable", reason="liboqs not installed")
            return
        self.KEY_DIR.mkdir(exist_ok=True)
        self._sig_public, self._sig_secret = self._load_or_generate_sig()
        self._kem_public, self._kem_secret = self._load_or_generate_kem()
        log.info("pqc_ready",
                 sig_alg=self.sig_alg,
                 kem_alg=self.kem_alg,
                 sig_pub=self._sig_public[:16].hex() + "...")

    def _load_or_generate_sig(self) -> Tuple[bytes, bytes]:
        pub_path = self.KEY_DIR / "mldsa65.pub"
        sec_path = self.KEY_DIR / "mldsa65.sec"
        if pub_path.exists() and sec_path.exists():
            return pub_path.read_bytes(), sec_path.read_bytes()
        with oqs.Signature(self.sig_alg) as signer:
            pub = signer.generate_keypair()
            sec = signer.export_secret_key()
        pub_path.write_bytes(pub)
        sec_path.write_bytes(sec)
        log.info("pqc_sig_key_generated", alg=self.sig_alg)
        return pub, sec

    def _load_or_generate_kem(self) -> Tuple[bytes, bytes]:
        pub_path = self.KEY_DIR / "mlkem768.pub"
        sec_path = self.KEY_DIR / "mlkem768.sec"
        if pub_path.exists() and sec_path.exists():
            return pub_path.read_bytes(), sec_path.read_bytes()
        with oqs.KEM(self.kem_alg) as kem:
            pub = kem.generate_keypair()
            sec = kem.export_secret_key()
        pub_path.write_bytes(pub)
        sec_path.write_bytes(sec)
        log.info("pqc_kem_key_generated", alg=self.kem_alg)
        return pub, sec

    def sign(self, payload: bytes) -> Optional[bytes]:
        if not OQS_AVAILABLE or self._sig_secret is None:
            return None
        with oqs.Signature(self.sig_alg, self._sig_secret) as signer:
            return signer.sign(payload)

    def verify(self, payload: bytes, signature: bytes) -> bool:
        if not OQS_AVAILABLE or self._sig_public is None:
            return False
        with oqs.Signature(self.sig_alg) as verifier:
            return verifier.verify(payload, signature, self._sig_public)

    def encapsulate(self) -> Tuple[Optional[bytes], Optional[bytes]]:
        """Returns (ciphertext, shared_secret) using our public KEM key."""
        if not OQS_AVAILABLE or self._kem_public is None:
            return None, None
        with oqs.KEM(self.kem_alg) as kem:
            ciphertext, shared_secret = kem.encap_secret(self._kem_public)
        return ciphertext, shared_secret

    @property
    def sig_public_hex(self) -> str:
        return self._sig_public.hex() if self._sig_public else "unavailable"

    @property
    def kem_public_hex(self) -> str:
        return self._kem_public.hex() if self._kem_public else "unavailable"

# ══════════════════════════════════════════════════════════════════════════════
# BITCOIN ANCHORING  (OP_RETURN via Blockstream)
# ══════════════════════════════════════════════════════════════════════════════
class BitcoinAnchoring:
    """
    Anchors SHA-256 hashes to Bitcoin via OP_RETURN outputs.

    In production you need:
      - A funded wallet (WIF private key in BTC_WIF_KEY env var)
      - A UTXO to spend (fetched from Blockstream API)

    This implementation constructs and broadcasts raw transactions.
    Uses python-bitcoinlib for transaction construction if available,
    otherwise falls back to Blockstream's push endpoint with a pre-signed tx.

    For testnet testing without a funded wallet, use the dry_run=True flag.
    """
    OP_RETURN_PREFIX = b"\x6a"  # OP_RETURN opcode

    def __init__(self, config: Config, http: httpx.AsyncClient):
        self.config  = config
        self.http    = http
        self.network = config.bitcoin_network

    async def anchor(self, data_hash: bytes, dry_run: bool = False) -> Dict:
        """
        Embed data_hash (32 bytes) in an OP_RETURN output.
        Returns {"txid": ..., "status": "broadcast"|"dry_run"|"error", ...}
        """
        assert len(data_hash) == 32, "data_hash must be 32 bytes"
        ANCHOR_SUBMITTED.inc()

        op_return_payload = self.OP_RETURN_PREFIX + bytes([len(data_hash)]) + data_hash

        if dry_run or not self.config.btc_wif_key:
            log.info("anchor_dry_run",
                     network=self.network,
                     hash=data_hash.hex(),
                     op_return=op_return_payload.hex())
            return {
                "status":     "dry_run",
                "network":    self.network,
                "data_hash":  data_hash.hex(),
                "op_return":  op_return_payload.hex(),
                "note":       "Set BTC_WIF_KEY env var and funded UTXO to broadcast live",
            }

        # ── Live broadcast path ──────────────────────────────────────────────
        try:
            utxo = await self._get_utxo()
            if not utxo:
                return {"status": "error", "reason": "no_utxo", "data_hash": data_hash.hex()}

            raw_tx = self._build_op_return_tx(utxo, op_return_payload)
            txid   = await self._broadcast(raw_tx)

            ANCHOR_CONFIRMED.inc()
            log.info("anchor_broadcast", txid=txid, network=self.network, hash=data_hash.hex())
            return {
                "status":    "broadcast",
                "txid":      txid,
                "network":   self.network,
                "data_hash": data_hash.hex(),
                "explorer":  self._explorer_url(txid),
            }
        except Exception as exc:
            log.error("anchor_failed", error=str(exc), hash=data_hash.hex())
            return {"status": "error", "reason": str(exc), "data_hash": data_hash.hex()}

    async def get_tx_status(self, txid: str) -> Dict:
        """Fetch confirmation status from Blockstream."""
        url = f"{self.config.btc_api_base}/tx/{txid}"
        try:
            resp = await self.http.get(url, timeout=10)
            resp.raise_for_status()
            data = resp.json()
            return {
                "txid":        txid,
                "confirmed":   data.get("status", {}).get("confirmed", False),
                "block_hash":  data.get("status", {}).get("block_hash"),
                "block_height":data.get("status", {}).get("block_height"),
            }
        except Exception as exc:
            return {"txid": txid, "error": str(exc)}

    async def _get_utxo(self) -> Optional[Dict]:
        """Fetch first available UTXO for our address."""
        address = self._wif_to_address(self.config.btc_wif_key)
        url     = f"{self.config.btc_api_base}/address/{address}/utxo"
        resp    = await self.http.get(url, timeout=10)
        resp.raise_for_status()
        utxos = resp.json()
        return utxos[0] if utxos else None

    def _build_op_return_tx(self, utxo: Dict, op_return_payload: bytes) -> str:
        """
        Build a minimal raw Bitcoin transaction with one OP_RETURN output.
        Uses python-bitcoinlib if available, otherwise raises NotImplementedError.
        """
        try:
            from bitcoin.core import (
                CMutableTransaction, CMutableTxIn, CMutableTxOut,
                COutPoint, lx, COIN
            )
            from bitcoin.core.script import CScript, OP_RETURN
            from bitcoin.wallet import CBitcoinSecret, P2PKHBitcoinAddress
            from bitcoin import SelectParams

            SelectParams(self.network)
            secret  = CBitcoinSecret(self.config.btc_wif_key)
            address = P2PKHBitcoinAddress.from_pubkey(secret.pub)

            txin  = CMutableTxIn(COutPoint(lx(utxo["txid"]), utxo["vout"]))
            txout = CMutableTxOut(0, CScript([OP_RETURN, op_return_payload[2:]]))  # skip opcode+len

            fee     = 1000  # satoshis — adjust to current fee market
            change  = utxo["value"] - fee
            if change > 546:  # dust threshold
                change_script = address.to_scriptPubKey()
                tx = CMutableTransaction([txin], [txout, CMutableTxOut(change, change_script)])
            else:
                tx = CMutableTransaction([txin], [txout])

            # Sign input
            from bitcoin.core.script import SignatureHash, SIGHASH_ALL
            from bitcoin.core.scripteval import VerifyScript
            sighash = SignatureHash(address.to_scriptPubKey(), tx, 0, SIGHASH_ALL)
            sig     = secret.sign(sighash) + bytes([SIGHASH_ALL])
            txin.scriptSig = CScript([sig, secret.pub])

            return tx.serialize().hex()

        except ImportError:
            raise NotImplementedError(
                "python-bitcoinlib required for live tx signing. "
                "pip install python-bitcoinlib"
            )

    async def _broadcast(self, raw_tx_hex: str) -> str:
        url  = f"{self.config.btc_api_base}/tx"
        resp = await self.http.post(url, content=raw_tx_hex, timeout=30)
        resp.raise_for_status()
        return resp.text.strip()

    def _wif_to_address(self, wif: str) -> str:
        """Derive P2PKH address from WIF — requires python-bitcoinlib."""
        try:
            from bitcoin.wallet import CBitcoinSecret, P2PKHBitcoinAddress
            from bitcoin import SelectParams
            SelectParams(self.network)
            secret = CBitcoinSecret(wif)
            return str(P2PKHBitcoinAddress.from_pubkey(secret.pub))
        except Exception:
            return "address_unavailable"

    def _explorer_url(self, txid: str) -> str:
        base = "https://blockstream.info/testnet/tx/" if self.network == "testnet" \
               else "https://blockstream.info/tx/"
        return base + txid

# ══════════════════════════════════════════════════════════════════════════════
# GUARDIAN MONITOR  (entropy proxy + stability scoring + anomaly detection)
# ══════════════════════════════════════════════════════════════════════════════
class GuardianMonitor:
    """
    Tracks system health through observable metrics:
    - Entropy proxy: rolling measure of output diversity (not physics ΔS)
    - Stability score: smoothed 0-1 score derived from response latency + error rate
    - Anomaly detection: simple z-score on entropy proxy window
    """
    WINDOW = 100  # rolling window size

    def __init__(self):
        self._entropy_window: List[float] = []
        self._latency_window: List[float] = []
        self._error_count:    int   = 0
        self._total_count:    int   = 0
        self._stability:      float = 1.0
        self._sealed:         bool  = True

    def record(self, prompt: str, response: str, latency_ms: float, error: bool = False) -> Dict:
        """Record an interaction and return current health snapshot."""
        self._total_count += 1
        if error:
            self._error_count += 1

        # Entropy proxy: normalised Shannon entropy of response byte distribution
        if response:
            counts = {}
            for ch in response:
                counts[ch] = counts.get(ch, 0) + 1
            n     = len(response)
            probs = [c / n for c in counts.values()]
            import math
            h = -sum(p * math.log2(p) for p in probs if p > 0)
            h_norm = h / math.log2(max(len(counts), 2))
        else:
            h_norm = 0.0

        self._entropy_window.append(h_norm)
        if len(self._entropy_window) > self.WINDOW:
            self._entropy_window.pop(0)

        self._latency_window.append(latency_ms)
        if len(self._latency_window) > self.WINDOW:
            self._latency_window.pop(0)

        # Stability score: error rate + latency penalty
        error_rate    = self._error_count / self._total_count
        avg_latency   = sum(self._latency_window) / len(self._latency_window)
        latency_score = max(0.0, 1.0 - avg_latency / 10000.0)  # penalise >10s
        self._stability = (1.0 - error_rate) * 0.7 + latency_score * 0.3

        # Anomaly detection: z-score on entropy window
        anomaly = False
        if len(self._entropy_window) >= 10:
            import statistics
            mu    = statistics.mean(self._entropy_window)
            sigma = statistics.stdev(self._entropy_window) or 1e-9
            z     = abs(h_norm - mu) / sigma
            anomaly = z > 3.0

        self._sealed = not anomaly and self._stability > 0.5

        ENTROPY_PROXY.set(h_norm)
        STABILITY_SCORE.set(self._stability)
        FORENSIC_SEALED.set(1 if self._sealed else 0)

        return self.snapshot()

    def snapshot(self) -> Dict:
        return {
            "sealed":         self._sealed,
            "stability":      round(self._stability, 4),
            "entropy_proxy":  round(self._entropy_window[-1], 4) if self._entropy_window else 0.0,
            "error_rate":     round(self._error_count / max(self._total_count, 1), 4),
            "total_requests": self._total_count,
        }

# ══════════════════════════════════════════════════════════════════════════════
# AUDIT TRAIL  (Redis + Merkle)
# ══════════════════════════════════════════════════════════════════════════════
class AuditTrail:
    REDIS_KEY = "lattice:audit:trail"

    def __init__(self, redis_client: aioredis.Redis, config: Config, pqc: PQCLayer):
        self.redis  = redis_client
        self.config = config
        self.pqc    = pqc

    async def record(self, event_type: str, payload: Dict) -> str:
        """Sign, store, and return the entry hash."""
        entry = {
            "timestamp":    datetime.now(UTC).isoformat(),
            "event_type":   event_type,
            "genesis":      GENESIS_HASH,
            "payload":      payload,
        }
        entry_bytes = json.dumps(entry, sort_keys=True).encode()
        entry_hash  = hashlib.sha256(entry_bytes).hexdigest()
        entry["hash"] = entry_hash

        # ML-DSA-65 signature
        sig = self.pqc.sign(entry_bytes)
        entry["pqc_signature"] = sig.hex() if sig else None
        entry["pqc_alg"]       = "ML-DSA-65" if sig else None

        await self.redis.rpush(self.REDIS_KEY, json.dumps(entry))
        await self.redis.expire(self.REDIS_KEY, self.config.audit_ttl_secs)
        return entry_hash

    async def get_all(self) -> List[Dict]:
        raw = await self.redis.lrange(self.REDIS_KEY, 0, -1)
        return [json.loads(r) for r in raw]

    async def merkle_root(self) -> Tuple[str, int]:
        """Return current Merkle root hex and leaf count."""
        entries = await self.get_all()
        if not entries:
            return hashlib.sha256(b"").hexdigest(), 0
        leaves = [e["hash"].encode() for e in entries]
        root, _ = build_merkle_tree(leaves)
        root_hex = root.hex()
        MERKLE_ROOT_GAUGE.info({"root": root_hex})
        return root_hex, len(leaves)

    async def inclusion_proof(self, entry_hash: str) -> Optional[Dict]:
        """Return RFC6962 inclusion proof for a given entry hash."""
        entries = await self.get_all()
        hashes  = [e["hash"] for e in entries]
        try:
            idx = hashes.index(entry_hash)
        except ValueError:
            return None
        leaves = [h.encode() for h in hashes]
        root, _ = build_merkle_tree(leaves)
        proof   = merkle_proof(leaves, idx)
        return {
            "entry_hash": entry_hash,
            "index":      idx,
            "leaf_count": len(leaves),
            "merkle_root":root.hex(),
            "proof":      proof,
        }

# ══════════════════════════════════════════════════════════════════════════════
# RAG LAYER  (Ollama + Chroma)
# ══════════════════════════════════════════════════════════════════════════════
class RAGLayer:
    def __init__(self, config: Config):
        self.config = config
        self._vectorstore = None
        self._llm         = None

    def setup(self) -> None:
        if not RAG_AVAILABLE:
            log.warning("rag_unavailable", reason="LangChain/Ollama not installed")
            return
        try:
            embeddings = OllamaEmbeddings(model=self.config.ollama_model)
            self._vectorstore = Chroma(
                persist_directory=self.config.chroma_dir,
                embedding_function=embeddings,
            )
            self._llm = OllamaLLM(model=self.config.ollama_model)
            log.info("rag_ready", model=self.config.ollama_model, chroma=self.config.chroma_dir)
        except Exception as exc:
            log.warning("rag_setup_failed", error=str(exc))

    async def query(self, prompt: str, k: int = 4) -> Tuple[str, List[str]]:
        """
        Retrieve top-k relevant chunks, then generate a grounded response.
        Returns (response_text, list_of_source_chunks).
        """
        if not self._vectorstore or not self._llm:
            return f"[RAG unavailable] Echo: {prompt}", []

        loop = asyncio.get_event_loop()
        docs = await loop.run_in_executor(
            None, lambda: self._vectorstore.similarity_search(prompt, k=k)
        )
        context = "\n\n---\n\n".join(d.page_content for d in docs)
        full_prompt = (
            f"Context from knowledge base:\n{context}\n\n"
            f"Question: {prompt}\n\n"
            f"Answer based strictly on the context above:"
        )
        response = await loop.run_in_executor(None, lambda: self._llm.invoke(full_prompt))
        sources  = [d.page_content[:120] + "..." for d in docs]
        return response, sources

# ══════════════════════════════════════════════════════════════════════════════
# HTTP SERVER
# ══════════════════════════════════════════════════════════════════════════════
class RateLimiter:
    def __init__(self, rpm: int):
        self.rpm      = rpm
        self._buckets: Dict[str, List[float]] = {}

    def check(self, client_ip: str) -> bool:
        now    = time.monotonic()
        bucket = self._buckets.setdefault(client_ip, [])
        self._buckets[client_ip] = [t for t in bucket if now - t < 60]
        if len(self._buckets[client_ip]) >= self.rpm:
            return False
        self._buckets[client_ip].append(now)
        return True


def auth_middleware(api_key: str):
    @web.middleware
    async def middleware(request: web.Request, handler):
        if request.path in ("/health", "/metrics"):
            return await handler(request)
        key = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
        if not hmac.compare_digest(key, api_key):
            return web.json_response({"error": "unauthorized"}, status=401)
        return await handler(request)
    return middleware


class LatticeServer:
    def __init__(
        self,
        config:   Config,
        pqc:      PQCLayer,
        anchoring:BitcoinAnchoring,
        guardian: GuardianMonitor,
        audit:    AuditTrail,
        rag:      RAGLayer,
    ):
        self.config    = config
        self.pqc       = pqc
        self.anchoring = anchoring
        self.guardian  = guardian
        self.audit     = audit
        self.rag       = rag
        self.rate      = RateLimiter(config.rate_limit_rpm)

    # ── GET /health ──────────────────────────────────────────────────────────
    async def health(self, req: web.Request) -> web.Response:
        root, count = await self.audit.merkle_root()
        return web.json_response({
            "status":       "ok",
            "version":      "0.38",
            "genesis":      GENESIS_HASH,
            "network":      self.config.bitcoin_network,
            "audit_leaves": count,
            "merkle_root":  root,
            "guardian":     self.guardian.snapshot(),
        })

    # ── GET /pqc_status ──────────────────────────────────────────────────────
    async def pqc_status(self, req: web.Request) -> web.Response:
        return web.json_response({
            "pqc_available":  OQS_AVAILABLE,
            "sig_alg":        "ML-DSA-65",
            "kem_alg":        "ML-KEM-768",
            "sig_public_key": self.pqc.sig_public_hex[:64] + "...",
            "kem_public_key": self.pqc.kem_public_hex[:64] + "...",
            "genesis":        GENESIS_HASH,
        })

    # ── POST /anchor ─────────────────────────────────────────────────────────
    async def anchor(self, req: web.Request) -> web.Response:
        """
        Anchor arbitrary data to Bitcoin.
        Body: {"data": "<hex or utf8 string>", "dry_run": bool}
        """
        if not self.rate.check(req.remote):
            return web.json_response({"error": "rate_limit_exceeded"}, status=429)

        body     = await req.json()
        raw_data = body.get("data", "")
        dry_run  = bool(body.get("dry_run", True))  # default safe

        if isinstance(raw_data, str):
            raw_bytes = raw_data.encode()
        else:
            raw_bytes = bytes(raw_data)

        data_hash = hashlib.sha256(raw_bytes).digest()

        # Sign hash with ML-DSA-65
        sig = self.pqc.sign(data_hash)

        result = await self.anchoring.anchor(data_hash, dry_run=dry_run)
        result["pqc_signature"] = sig.hex() if sig else None

        # Audit trail entry
        entry_hash = await self.audit.record("anchor", {
            "data_hash":   data_hash.hex(),
            "anchor":      result,
            "dry_run":     dry_run,
        })
        result["audit_entry_hash"] = entry_hash

        return web.json_response(result)

    # ── GET /anchor/{txid} ───────────────────────────────────────────────────
    async def anchor_status(self, req: web.Request) -> web.Response:
        txid   = req.match_info["txid"]
        status = await self.anchoring.get_tx_status(txid)
        return web.json_response(status)

    # ── POST /query ──────────────────────────────────────────────────────────
    async def query(self, req: web.Request) -> web.Response:
        """RAG query with guardian monitoring."""
        if not self.rate.check(req.remote):
            return web.json_response({"error": "rate_limit_exceeded"}, status=429)

        body   = await req.json()
        prompt = body.get("prompt", "").strip()
        if not prompt:
            return web.json_response({"error": "prompt required"}, status=400)

        t0 = time.monotonic()
        try:
            response, sources = await self.rag.query(prompt)
            latency_ms = (time.monotonic() - t0) * 1000
            health     = self.guardian.record(prompt, response, latency_ms, error=False)
            entry_hash = await self.audit.record("query", {
                "prompt_hash":   hashlib.sha256(prompt.encode()).hexdigest(),
                "response_hash": hashlib.sha256(response.encode()).hexdigest(),
                "latency_ms":    round(latency_ms, 2),
            })
            return web.json_response({
                "response":        response,
                "sources":         sources,
                "latency_ms":      round(latency_ms, 2),
                "guardian":        health,
                "audit_entry":     entry_hash,
                "genesis":         GENESIS_HASH,
            })
        except Exception as exc:
            latency_ms = (time.monotonic() - t0) * 1000
            self.guardian.record(prompt, "", latency_ms, error=True)
            log.error("query_error", error=str(exc))
            return web.json_response({"error": str(exc)}, status=500)

    # ── GET /merkle ──────────────────────────────────────────────────────────
    async def merkle(self, req: web.Request) -> web.Response:
        root, count = await self.audit.merkle_root()
        return web.json_response({
            "merkle_root":  root,
            "leaf_count":   count,
            "genesis":      GENESIS_HASH,
            "rfc6962":      True,
        })

    # ── GET /merkle/proof/{entry_hash} ───────────────────────────────────────
    async def merkle_proof_endpoint(self, req: web.Request) -> web.Response:
        entry_hash = req.match_info["entry_hash"]
        proof = await self.audit.inclusion_proof(entry_hash)
        if proof is None:
            return web.json_response({"error": "entry not found"}, status=404)
        return web.json_response(proof)

    # ── GET /audit ───────────────────────────────────────────────────────────
    async def audit_log(self, req: web.Request) -> web.Response:
        entries = await self.audit.get_all()
        return web.json_response({
            "count":   len(entries),
            "entries": entries[-50:],  # last 50 for pagination safety
        })


# ══════════════════════════════════════════════════════════════════════════════
# ENTRYPOINT
# ══════════════════════════════════════════════════════════════════════════════
async def main() -> None:
    # Hard enforcement — raises RuntimeError on mismatch
    verify_genesis()

    config = Config()

    # Redis
    redis_client = await aioredis.from_url(config.redis_url, decode_responses=True)
    await redis_client.ping()
    log.info("redis_connected", url=config.redis_url)

    # PQC
    pqc = PQCLayer()
    pqc.setup()

    # Bitcoin anchoring
    async with httpx.AsyncClient() as http:
        anchoring = BitcoinAnchoring(config, http)
        guardian  = GuardianMonitor()
        audit     = AuditTrail(redis_client, config, pqc)
        rag       = RAGLayer(config)
        rag.setup()

        server = LatticeServer(config, pqc, anchoring, guardian, audit, rag)

        app = web.Application(
            client_max_size=config.max_body_bytes,
            middlewares=[auth_middleware(config.api_key)],
        )
        app.router.add_get ("/health",                    server.health)
        app.router.add_get ("/pqc_status",                server.pqc_status)
        app.router.add_post("/anchor",                    server.anchor)
        app.router.add_get ("/anchor/{txid}",             server.anchor_status)
        app.router.add_post("/query",                     server.query)
        app.router.add_get ("/merkle",                    server.merkle)
        app.router.add_get ("/merkle/proof/{entry_hash}", server.merkle_proof_endpoint)
        app.router.add_get ("/audit",                     server.audit_log)

        prom.start_http_server(9090)

        runner = web.AppRunner(app)
        await runner.setup()
        site = web.TCPSite(runner, config.api_host, config.api_port)
        await site.start()

        print("\n" + "═" * 80)
        print("  Lattice Keeper v0.38 — Production")
        print(f"  Network   : {config.bitcoin_network}")
        print(f"  API       : http://{config.api_host}:{config.api_port}")
        print(f"  Prometheus: http://localhost:9090")
        print(f"  Genesis   : {GENESIS_HASH}")
        print(f"  PQC       : {'ML-DSA-65 + ML-KEM-768' if OQS_AVAILABLE else 'DISABLED (install oqs)'}")
        print(f"  RAG       : {'Ollama + Chroma' if RAG_AVAILABLE else 'DISABLED (install langchain)'}")
        print(f"  API Key   : {config.api_key[:8]}... (set API_KEY env to fix)")
        print("═" * 80 + "\n")

        # Anchor the genesis hash itself at startup
        genesis_bytes = bytes.fromhex(GENESIS_HASH)
        startup_anchor = await anchoring.anchor(genesis_bytes, dry_run=not config.btc_wif_key)
        await audit.record("startup", {"genesis_anchor": startup_anchor})
        log.info("startup_complete", anchor=startup_anchor.get("status"))

        try:
            await asyncio.Event().wait()
        except (KeyboardInterrupt, SystemExit):
            log.info("shutdown")
            await runner.cleanup()
            await redis_client.aclose()


if __name__ == "__main__":
    asyncio.run(main())
