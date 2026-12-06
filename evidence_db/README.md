# Evidence databases

- `CURRENT` names the version the engine loads (one line, e.g. `v0.1.2`). Both `server/src/engine/evidence_db.ts` (condition C) and `server/src/summaries/sources.ts` / `data_layer/evidence/sync_summaries.py` (paper summaries) read it.
- To add a literature round: build a new complete `evidence_db/<version>/` in the same layout, validate it, then change `CURRENT`. No engine change is needed.
- Earlier versions are never overwritten: `v0.1.1/` is kept for history and reproducibility. `v0.1.2-staging/` is the build record for the Round 5 deltas and reviews that went into `v0.1.2/`.
- Every row in every version is a DRAFT awaiting human and clinical approval. The engine uses only rows whose manifest `activation_status` is `available_for_internal_evaluation`, unless the server runs with `EVIDENCE_POOL=provisional_internal_demo` (internal synthetic-case demo only; see `v0.1.2/PROVISIONAL_DEMO_POOL.md`).
