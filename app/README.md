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
npm start                   # http://localhost:8787  (POST /cross-check, GET /health)
```

**2. The app**

```bash
cd app
npm install
npm run web                 # easiest: opens in the browser; voice works in Chrome and Safari
npm start                   # Expo Go on a phone: everything works except voice (typing instead)
npx expo run:ios            # development build: needed for voice on a phone (also run:android)
```

On a phone, point the app at your computer's server: `EXPO_PUBLIC_CROSSCHECK_URL=http://<your-computer-ip>:8787 npm start`.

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
| Consumer (sign-up choice: "Woman tracking my hair health") | "Start assessment", "My timeline" (assessments saved on the device), "My lab results", "My signal profile" (placeholder). |
| Assessment (modal) | Rendered from `data_layer/intake/questionnaire.json`: one step per section, skip logic from `show_if`, "Other" boxes, follow-ups when triggered, symptom severity and top-3 ranking, a labs step, red-flag section always shown. A completion ring (one segment per section plus labs; "About you" is not in it) fills as sections are answered; tap a segment to jump there. Finish needs the red flags answered. Then "Tell us in your own words", then results. |
| Labs step (in the assessment, or "Type in my lab values" on the consumer home) | Ferritin, TSH, free T4, TPO and Tg antibodies: value, unit ("Not sure" allowed, recorded as unit_unclear) and optional date. Lists the files saved on "My lab results" and links there; their names go into the answers file. Nothing is read from the files. |
| My lab results | Take a photo (phone only), choose a photo or choose a PDF of her own lab reports. Copies are kept in the app's documents folder on the device (data: URIs in browser storage on the web) and listed with Open and Remove. The app does not read the values. Sign-out deletes them. |
| Healthcare provider | Synthetic patients SAN-001 to SAN-005; tapping one opens a placeholder clinical brief (reported fields and data-completeness lines). |
| Stylist / aesthetic counselor | "Coming soon: salon observation and consented care connection." Nothing else. |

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

## Data

`npm run sync-data` copies `questionnaire.json`, the SAN-005 example answers and the synthetic SAN-* records
from `data_layer/` into `assets/data/` (Metro can't import files outside `app/`). A test fails if the copies
drift. CDC records are real survey data and are not copied into the app.

## Placeholders waiting for the engine

- **My signal profile** (consumer home): "Coming soon" card.
- **Clinical brief** (provider): shows the record's reported fields and data-completeness lines, labelled as a
  placeholder.
- **Results** after an assessment: thanks and the answers file only; no analysis.
- Assessments are stored only on the device; nothing calls `answers_to_record.py` or the engine yet.
- Red-flag wording is the questionnaire's DRAFT, pending clinician confirmation.

## Demo limits

No real auth, no encryption at rest, no server auth (a simple per-IP rate limit only), CORS open for local
development. Don't use with real patient data.
