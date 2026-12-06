# Project: Women's Health Hackathon MVP

## Team Git & Workflow Rules
- **Never commit directly to `main`:** Always create a short-lived branch before writing code (`feat/<feature-name>` or `fix/<bug-name>`).
- **One task per branch:** Keep branches small and focused so PRs are fast to review during the hackathon.
- **Pull Requests:** Use `gh pr create` to open a PR when a feature is ready, and delete the branch after merging.
- **Safety:** Never commit `.env` files, API keys, or patient/health datasets. Ask before adding heavy dependencies.

## Commands
- Data layer (Python + pandas only), see `data_layer/README.md`:
  - `python data_layer/build.py`: rebuild records/, bundles/, answer_key/ from `inputs/` (never edit `inputs/`)
  - `python -m unittest discover -s data_layer/tests -v`: run data layer tests
  - `SCORING_ANSWER_KEY=1 python data_layer/score_cdc.py engine_output.csv`: score engine output on the CDC gold standard (the scorer is the only code allowed to read `answer_key/`, and only with that setting)
  - `python data_layer/make_fill_sheet.py`: make the clinicians' answer-key fill sheet (`answer_key/fill_sheet.csv`/`.xlsx`; refuses to overwrite without `--force`)
  - `cd server && npm run export-scoring`, then `SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py`: score conditions A-D on the synthetic cases' expected considerations and urgent flags (only when the team decides to score; `-- --d-from <run.json>` adds condition D)
  - `python data_layer/intake/build_questionnaire.py`: regenerate the intake questionnaire
  - `python data_layer/intake/answers_to_record.py answers.json`: convert intake answers to a record
- App (Expo) and cross-check server (Node), see `app/README.md`:
  - `cd server && npm start`: cross-check server on :8787 (needs `ANTHROPIC_API_KEY` in `server/.env`)
  - `cd server && npm test`: server tests with a fake model; `npm run test:live` makes real Claude calls
  - `cd server && npm run compare`: test sentence through the keyword fallback and Claude, side by side
  - `cd app && npm run web`: run the app in the browser; `npm test`: app tests
  - `cd app && npm run sync-data`: re-copy questionnaire, synthetic records and saved engine outputs
  - `cd server && npm run save-outputs`: re-save the engine's output for SAN-001…005 after changing the engine, rules or evidence (first runs `data_layer/evidence/sync_summaries.py`, which adds a summary row for each new evidence row)
  - `cd server && npm run draft-summaries`: dry run, lists papers without a summary and whether their full text is open (no Claude calls). `-- --run [--limit N]` drafts them with Claude: paid calls, needs the key, run only with the user's OK. `-- --source db` works on the evidence database named in `evidence_db/CURRENT` (summaries in `paper_summaries_<version>.csv`; matched to the current file by DOI, never by evidence ID)
- Held-out safeguards: the engine never reads `answer_key/` (no setting unlocks it); `ENGINE_HELD_OUT=1` lets the engine load `held_out/` records (final evaluation only); never set `SCORING_ANSWER_KEY` for the engine
