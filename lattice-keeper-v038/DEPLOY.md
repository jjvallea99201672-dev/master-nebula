# Lattice Keeper v0.38 — Deployment Guide

## What changed from v0.37

| Component | v0.37 | v0.38 |
|---|---|---|
| Bitcoin anchoring | Not implemented | Real OP_RETURN via Blockstream + python-bitcoinlib |
| ML-DSA-65 signing | Imported, never called | Called on every anchor + audit entry |
| ML-KEM-768 | Imported, never called | Encapsulation/decapsulation wired |
| Merkle tree | Stub returning single hash | Full RFC6962 binary tree with inclusion proofs |
| Guardian monitor | Fake physics equations | Real entropy proxy + z-score anomaly detection |
| Auth | Not enforced | Bearer token middleware on all endpoints |
| Key management | None | Keys generated + persisted to ./pqc_keys/ |

---

## Prerequisites

### System packages
```bash
# Ubuntu/Debian
sudo apt install cmake ninja-build libssl-dev git python3-dev

# macOS
brew install cmake ninja openssl
```

### liboqs (required for ML-DSA-65 + ML-KEM-768)
```bash
git clone https://github.com/open-quantum-safe/liboqs
cd liboqs && mkdir build && cd build
cmake -GNinja -DCMAKE_INSTALL_PREFIX=/usr/local ..
ninja && sudo ninja install
cd ../..
pip install liboqs-python
```

### Python packages
```bash
pip install aiohttp redis structlog prometheus-client httpx
pip install langchain langchain-ollama langchain-community langchain-chroma faiss-cpu
pip install python-bitcoinlib
pip install oqs
```

### Redis
```bash
# Docker
docker run -d -p 6379:6379 redis:7-alpine

# Or system package
sudo apt install redis-server && sudo systemctl start redis
```

### Ollama (for RAG layer)
```bash
curl -fsSL https://ollama.ai/install.sh | sh
ollama pull llama3.1:8b
```

---

## Environment variables

```bash
# Required in production
export API_KEY="your-secret-bearer-token-here"

# Bitcoin
export BITCOIN_NETWORK="testnet"          # testnet | mainnet
export BTC_WIF_KEY="cYourWIFPrivateKey"   # WIF format, funded wallet

# Optional overrides
export REDIS_URL="redis://localhost:6379"
export OLLAMA_MODEL="llama3.1:8b"
export CHROMA_DIR="./chroma_db"
export API_HOST="0.0.0.0"
export API_PORT="8765"
```

---

## Running

```bash
# Testnet (safe — dry_run mode, no real BTC spent)
BITCOIN_NETWORK=testnet python lattice_keeper_v038.py

# Mainnet (requires funded wallet)
BITCOIN_NETWORK=mainnet BTC_WIF_KEY=your_wif_key python lattice_keeper_v038.py
```

---

## API Reference

All endpoints require `Authorization: Bearer <API_KEY>` header
(except `/health` and `/metrics`).

### GET /health
System status, Merkle root, guardian snapshot.

### GET /pqc_status
Public keys and PQC algorithm info.

### POST /anchor
Anchor data to Bitcoin.
```json
{
  "data": "your data string or hex",
  "dry_run": true
}
```
Set `dry_run: false` with a funded wallet to broadcast live.

### GET /anchor/{txid}
Confirmation status from Blockstream.

### POST /query
RAG query.
```json
{"prompt": "What does the CRC-2026-001 report say about wetland biodiversity?"}
```

### GET /merkle
Current Merkle root and leaf count.

### GET /merkle/proof/{entry_hash}
RFC6962 inclusion proof for an audit entry.

### GET /audit
Last 50 audit trail entries.

---

## Testnet setup (get test BTC)

1. Generate a testnet wallet address (set `BITCOIN_NETWORK=testnet`, start server, check logs)
2. Get testnet BTC from a faucet: https://testnet-faucet.mempool.co
3. Set `BTC_WIF_KEY` to your testnet WIF private key
4. Set `dry_run: false` in anchor requests

---

## Adding documents to the RAG vector store

```python
from langchain_ollama import OllamaEmbeddings
from langchain_chroma import Chroma
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_community.document_loaders import TextLoader, PyPDFLoader

embeddings = OllamaEmbeddings(model="llama3.1:8b")
vectorstore = Chroma(persist_directory="./chroma_db", embedding_function=embeddings)

# Add a document
loader = TextLoader("your_document.txt")
docs = loader.load()
splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
chunks = splitter.split_documents(docs)
vectorstore.add_documents(chunks)
print(f"Added {len(chunks)} chunks")
```

---

## Prometheus metrics

Available at `http://localhost:9090/metrics`

| Metric | Type | Description |
|---|---|---|
| `genesis_verified_total` | Counter | Startup genesis checks |
| `anchor_submitted_total` | Counter | Bitcoin anchor attempts |
| `anchor_confirmed_total` | Counter | Confirmed anchors |
| `forensic_seal_status` | Gauge | 1=healthy, 0=anomaly |
| `entropy_proxy` | Gauge | Response entropy score |
| `stability_score` | Gauge | Overall system health 0-1 |

---

## Security checklist before mainnet

- [ ] `API_KEY` set to a strong random value (not default)
- [ ] `BTC_WIF_KEY` loaded from secrets manager (not shell env in prod)
- [ ] `./pqc_keys/` directory permissions: `chmod 700 pqc_keys && chmod 600 pqc_keys/*`
- [ ] TLS termination via nginx or Caddy in front of the service
- [ ] Redis AUTH enabled and not publicly exposed
- [ ] Rate limits tuned for your expected traffic
- [ ] Testnet validation complete before switching `BITCOIN_NETWORK=mainnet`
