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
  - `python data_layer/score_cdc.py engine_output.csv`: score engine output on the CDC gold standard
  - `python data_layer/intake/build_questionnaire.py`: regenerate the intake questionnaire
  - `python data_layer/intake/answers_to_record.py answers.json`: convert intake answers to a record
- App (Expo) and cross-check server (Node), see `app/README.md`:
  - `cd server && npm start`: cross-check server on :8787 (needs `ANTHROPIC_API_KEY` in `server/.env`)
  - `cd server && npm test`: server tests with a fake model; `npm run test:live` makes real Claude calls
  - `cd server && npm run compare`: test sentence through the keyword fallback and Claude, side by side
  - `cd app && npm run web`: run the app in the browser; `npm test`: app tests
  - `cd app && npm run sync-data`: re-copy questionnaire and synthetic records after rebuilding data_layer
