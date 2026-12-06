# Hair Health app (hackathon demo)

Expo (React Native, TypeScript, Expo Router) app plus a small Node server (`../server`) for the
"Tell us in your own words" cross-check. **Not a medical device: it does not diagnose or give advice.**

## Run it

You need Node 22.18 or newer.

**1. The cross-check server** (the only part that talks to Claude; the API key never goes in the app)

```bash
cd server
npm install
cp .env.example .env        # then put ANTHROPIC_API_KEY=... in server/.env (gitignored)
npm start                   # http://localhost:8787  (cross-check, engine, evaluation; see below)
```

**2. The app**

```bash
cd app
npm install
npm run web                 # easiest: opens in the browser; voice works in Chrome and Safari
npm start                   # Expo Go on a phone: everything works except voice (typing instead)
npx expo run:ios            # development build: needed for voice on a phone (also run:android)
```

On a phone, the app finds the server by itself when Expo runs in LAN mode (`npx expo start`, phone on the same Wi-Fi): it uses the computer Expo runs on, port 8787. With `--tunnel`, set the address yourself: `EXPO_PUBLIC_CROSSCHECK_URL=http://<your-computer-ip>:8787 npx expo start --tunnel`. If the server wasn't running when she finished, her answers are kept: "Try again" on the results screen, or "Get my results" on the timeline, runs the analysis later.

**Sharing one key with the team (shared server)**

Only the teammate who has the Claude API key runs the cross-check server; everyone else's app uses it.
The key stays in that one laptop's `server/.env` and is never committed or sent around.

1. **Key holder:** put `ANTHROPIC_API_KEY=...` in `server/.env`, then `cd server && npm start`. The startup log
   should say `Mode: Claude`. Keep this terminal open during the demo.
2. **Key holder:** find the laptop's address on the Wi-Fi: System Settings → Wi-Fi → Details → IP address
   (for example `192.168.1.23`), or run `ipconfig getifaddr en0`. If macOS asks whether Node may accept incoming
   connections, choose Allow.
3. **Everyone else, on the same Wi-Fi:**
   ```bash
   cd app
   EXPO_PUBLIC_CROSSCHECK_URL=http://192.168.1.23:8787 npm run web   # use the key holder's address
   ```
   (or `npm start` for a phone). Check the connection first: open `http://192.168.1.23:8787/health` in a browser;
   it should show `"mode":"claude"`.

Things to know:

- Everyone's cross-check requests go to Claude on the key holder's account (each check is one request, a few
  cents). The server logs one line per request saying which engine ran; it never logs the key or what was said.
- If the key holder's laptop is off or on another network, the app shows "We couldn't reach the cross-check
  service"; the survey still works. Anyone can run their own server without a key to get the keyword fallback.
- The server has no login and allows about 20 checks per minute per device. Use it only on a network you trust
  (not public conference Wi-Fi), and only with demo data.
- `server/.env` is gitignored. Never put the key in `server/.env.example`, the app, or a commit; if it is ever
  committed, delete the key in the Claude Console and make a new one.

**Tests**

```bash
cd app && npm test          # survey renders every question; SAN-005 answers round-trip
cd server && npm test       # cross-check rules with a fake model (no API calls)
cd server && npm run test:live   # real Claude calls (2 requests, a few cents); needs the key
cd server && npm run compare     # one sentence through the keyword fallback and Claude, side by side
```

## What's in it

| Screen | What it does |
| --- | --- |
| Sign-up | Name, email, role. Mock auth: stored on the device (AsyncStorage), no backend. |
| Consumer (sign-up choice: "Woman Tracking My Health") | "Start assessment", "My timeline" (assessments saved on the device), "Sharing", "My signal profile". Lab files and lab values are reached from the assessment's labs step. |
| Assessment (modal) | Rendered from `data_layer/intake/questionnaire.json`: one step per section, skip logic from `show_if` (questions her answers already settle are hidden, e.g. "I have periods" skips "a period in the past 12 months?", the menopause follow-ups and the post-menopausal bleeding check; based on her periods, never on age alone, since periods stopping before 40 is a safety flag), "Other" boxes, follow-ups when triggered, symptom severity and top-3 ranking, a labs step, red-flag section always shown. A completion ring (one segment per section plus labs; "About you" is not in it) fills as sections are answered; tap a segment to jump there. Finish needs the red flags answered. Then "Tell us in your own words", then results. |
| Labs step (in the assessment) | Ferritin, TSH, free T4, TPO and Tg antibodies: value, unit ("Not sure" allowed, recorded as unit_unclear) and optional date. Lists the files saved on "My lab results" and links there; their names go into the answers file. Nothing is read from the files. "Connect with MyChart (coming soon)" is shown disabled. "Try with a sample record (demo)" reads a synthetic sample health record (FHIR, `src/lib/fhir.ts`): results are matched by LOINC code, only final, dated, plain-number results are used, an unknown unit becomes "Not sure", and anything skipped is listed with the reason. It fills in her latest results (marked "From your health record"; editing one makes it hers) and sends the earlier ones as `lab_history`. Signing in to a real patient portal (SMART on FHIR) is not built yet. |
| My lab results (opened from the labs step) | Take a photo (phone only), choose a photo or choose a PDF of her own lab reports. Copies are kept in the app's documents folder on the device (data: URIs in browser storage on the web) and listed with Open and Remove. The app does not read the values. Sign-out deletes them. |
| My signal profile | The engine's output for her latest assessment: safety flags first, signals with confidence, rationale and "how sure" notes, her labs compared with women her age (NHANES), questions to ask, where to seek care, what's missing or unclear, and the cited evidence marked **DRAFT**, plus the disclaimer. Without a result it offers an example (synthetic SAN-005, labelled as an example). |
| Healthcare provider | Synthetic patients SAN-001 to SAN-005; tapping one opens the clinical brief: presenting concern, safety flags, findings with basis and tests to consider, labs against the age-matched reference, missing data, considerations for follow-up, routing, a literature briefing (one swipeable card per paper cited for this patient: title, journal, year, link, what it was cited for, a 1-minute summary read aloud on the device with `expo-speech`, and a "Draft – not yet verified" badge until a clinician verifies it) and the record's timeline. Live from the engine, or the saved output (labelled) when the server is down. "Research evaluation" compares conditions A–D. |
| Stylist | Clients who connected and consented; per client: check-in chat, today's visit (area × finding checklist and a note), photos with her consent each time, past visits. See "Sharing, consent and the stylist side" below. |

**Answers file.** On finish, the app builds `{"record_id", "answers"}` in exactly the format
`data_layer/intake/answers_to_record.py` expects (results screen → "Show answers file"). Questions hidden by
`show_if` and unanswered questions are left out.

**Voice.** Uses [`expo-speech-recognition`](https://github.com/jamsch/expo-speech-recognition). On the web it
uses the browser's speech recognition (Chrome, Safari; not Firefox). On iOS/Android it needs a development
build; Expo Go doesn't include the native module, so the app falls back to a text box.

**Cross-check.** The app sends her own words, her "Other" answers and her current answers to
`POST /cross-check`. The server reads `concepts.csv`, `synonyms.csv` and `questionnaire.json` from
`data_layer/` itself. With `ANTHROPIC_API_KEY` in `server/.env` it asks Claude (`claude-opus-5-5`, structured
output); without one it uses a **keyword fallback** (`match_terms` plus `synonyms.csv`, whole words, skipping
"not tired" style negations), and the app tags those suggestions "Keyword match". `CROSSCHECK_MODE=keyword`
or `claude` in `server/.env` forces a mode; restart the server after changing `.env`. The server logs which
engine ran for each request (never the key or her words). Either way, every suggestion is checked before
it is returned:

- the concept exists, has a questionnaire answer, and isn't already answered (labs, reproductive answers and
  duration are never suggested);
- the quoted words really appear in the transcript;
- the confirm question contains no numbers, diagnosis, causes or advice (otherwise it's replaced by a neutral
  "You said "…". Should we add "…" to your answers?");
- red-flag concepts come first and are asked in the questionnaire's own red-flag wording.

Each suggestion shows "Yes, add it" / "No, leave it out"; nothing is added unless she taps yes. The server also
turns on Claude's server-side fallback (if the model declines a request on safety grounds, the API retries it
on another model).

## How to run the integrated demo

No API key is needed: the engine is rule-based. The server needs **python3 with pandas** (it runs
`data_layer/intake/answers_to_record.py` on her answers).

```bash
cd server && npm start              # terminal 1: http://localhost:8787
cd app && npm run web               # terminal 2: opens the app in the browser
```

1. **Woman:** sign up as "Woman Tracking My Health" → "Start assessment" → answer (at least the red-flag
   questions) → "Finish". Her answers are saved on the device and sent to `POST /engine/intake`, which converts
   them to a standardized record and runs the engine. "See my signal profile" opens the result; it is also on the
   home screen under "My signal profile".
2. **Clinician:** sign out, sign up as "Healthcare Provider" → tap **SAN-005** → the clinical brief
   (`GET /engine/case/SAN-005`) with the timeline.
3. **Without the server:** the brief shows the saved engine output for SAN-001…005 (labelled "Saved engine
   output"); after an assessment, the app says it couldn't reach the analysis service, keeps her answers, and
   offers the example profile.

Server routes:

| Route | What it does |
| --- | --- |
| `POST /engine/intake` | Body: the answers JSON (results → "Show answers file"). Returns `{record, output, fabrication}`. Converter errors → 400; no python3/pandas → 503. |
| `GET /engine/case/SAN-005` | Engine output for a development patient (`?condition=A`, `B` or `C`, default C). Held-out and unknown IDs → 404. `?condition=D` without a key → 503 `{"error": "engine needs API key"}`. |
| `POST /cross-check`, `GET /evaluation/latest`, `POST /evaluation/run`, `GET /health` | As described above and in `server/evaluation/README.md`. |

`fabrication` lists any lab value or citation in the output that isn't in the record or `evidence.csv`; it is
always empty for the engine (tested).

## Data

`npm run sync-data` copies `questionnaire.json`, the SAN-005 example answers, the synthetic SAN-* records from
`data_layer/` and the saved engine outputs from `server/engine_outputs/` into `assets/data/` (Metro can't import
files outside `app/`). Tests fail if the copies drift. CDC records are real survey data and are not copied into
the app. After changing the engine, rules or evidence: `cd server && npm run save-outputs`, then
`cd app && npm run sync-data`.

## Paper summaries for new papers

Any paper added to `drafts/rules_evidence/evidence.csv` gets a card in the literature briefing as soon as the
engine cites it (title, journal, year and link come from the citation). Its summary:

1. `cd server && npm run save-outputs` adds the new evidence rows to `paper_summaries.csv` (empty draft, or the
   paper's existing summary if another row already cites the same paper), then `cd app && npm run sync-data`.
2. `cd server && npm run draft-summaries` (dry run, free): lists papers without a summary and whether their full
   text is open (Europe PMC / PubMed Central). Papers without open full text are never summarised from the abstract.
   Add `-- --source db` for the evidence database named in `evidence_db/CURRENT` (e.g. `evidence_db/v0.1.2`), whose
   summaries go to `data_layer/evidence/paper_summaries_<version>.csv`; web pages such as NICE guidance are listed,
   not fetched. Full texts are checked 4 papers at a time (`--concurrency N`, up to 8); the 55 v0.1.1 papers took
   about 3 minutes. Drafting with Claude is always one paper at a time.
3. `npm run draft-summaries -- --run` (paid Claude calls, needs the key in `server/.env`; drafts one paper unless
   `--limit N`): Claude drafts from the full text and quotes the paper for each statement; code checks every quote
   is word-for-word in the paper, every number is quoted, nothing is copied (6+ words) and there's no treatment or
   dose wording; a second Claude call checks every statement against the paper. Failures go back to the writer
   (2 rounds); a draft is written only if all checks pass, as `draft`. Token counts are printed and an audit file
   per paper is saved to `server/summary_runs/` (gitignored). Then repeat step 1's commands.
4. A clinician reads the paper and the draft, then sets `status=verified` and `verified_by`.

## Sharing, consent and the stylist side

- **She decides who sees what.** On *Sharing* she connects with a stylist or provider (after a plain-language consent step), then turns each item on separately: survey answers, lab results, signal profile, timeline, stylist observations, photos. Nothing is shared by default. Withdrawing hides everything at once, even on a screen the other person already has open. Every decision goes into a consent log she can read.
- **One door.** Every stylist and provider screen reads client data only through `src/lib/access.ts` (`clientsFor`, `clientView`, and the actions). A test fails if one of those screens imports a store directly.
- **Stylists are not medical.** They record what they see (area × finding checklist, a note) and chat with her. Messages and notes go through `src/lib/boundary.ts` and get a warning before sending if they sound like a diagnosis, a reading of lab results, or a medicine or supplement suggestion. The engine's patterns there are an exact copy of `server/src/engine/checks.ts` (between the BEGIN/END markers; a test checks that they match). To add areas or findings, edit `AREAS` and `FINDINGS` in `src/lib/salon.ts`.
- **Photos** need *photos* shared, plus her yes on the stylist's phone each time (logged, including a no). They use `expo-image-picker`, already installed.
- **Demo on one device.** Sign out keeps her data; *Delete my data* on Sharing erases it. To see the other side, sign up as `rosa.stylist@example.com` (stylist) or `dr.lee@example.com` (provider). SAN-001…005 are synthetic patients with labelled demo consents.

## Lab requests and "Which specialist might help"

- **Request labs** (her side) shows on the signal profile and the labs screen when a lab is missing or unclear in her latest output (or she has no lab results). It asks a connected provider to talk about whether testing makes sense; the provider decides which tests. "Tests you might ask about" are the engine's `tests_to_ask`, unchanged. The request (her name, the date, her note) is always shared with that provider; anything else uses the same sharing switches and consent log as *Sharing*, off by default. Her side shows Sent, then Accepted or Declined with the provider's message.
- **Provider inbox** (*Lab requests* on the provider home) lists pending requests from connected patients with only what each shares (`requestsFor` and `respondToRequest` in `src/lib/access.ts`). Accepting pre-fills the agreed message; every reply is checked for diagnosis, medicine, dose or treatment wording first (`checkProviderText`). *Book a time* is a placeholder. Requests appear in the patient's clinician brief.
- **Which specialist might help** turns the engine's specialty values into plain words (`src/lib/care.ts`). Anything it can't map is shown as the engine wrote it; a test checks that every specialty in `rules.csv` maps.
- **Safety first:** when the output has a safety flag, "Contact a clinician promptly" appears above the request and the specialist card, and the request becomes a secondary button.

## Still drafts

- Rules and evidence are DRAFT (`drafts/rules_evidence/REVIEW_NOTES.md`); the app marks evidence "DRAFT".
- Paper summaries (`data_layer/evidence/paper_summaries.csv`) are drafts: 10 of 18 papers have one, each checked
  statement by statement against the full text by a second reader; the other 8 have no open-access full text and
  show "Summary not written yet". A clinician should verify each before setting `status` to `verified`.
- Red-flag wording is the questionnaire's DRAFT, not reviewed by a clinician.
- Stylist wording warnings (`src/lib/boundary.ts`) are regex-based and only warn; consent wording is not yet reviewed by a clinician or privacy lead.

## Demo limits

No real auth, no encryption at rest, no server auth (a simple per-IP rate limit only), CORS open for local
development. Don't use with real patient data.
