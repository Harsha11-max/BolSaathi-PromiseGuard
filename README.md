# BolSaathi — Bol ke dukaan chalao

A competition-ready, mobile-first, voice-first repair-job and payment ledger prototype for India's neighbourhood mobile repair shops.

## Windows: run it in 2 clicks

1. Extract the ZIP, then open the **BolSaathi** folder.
2. Double-click **start_windows.bat**. The app opens at **http://localhost:5500**.
3. Allow microphone access in Google Chrome. Select **Hinglish** or **हिन्दी** at the bottom.
4. If you don't have Python installed, install Python, or open a terminal in this folder and use `python -m http.server 5500`.

To run manually in PowerShell:

```powershell
cd "C:\path\to\BolSaathi"
py -m http.server 5500
```

Then go to http://localhost:5500 in Chrome. Keep the terminal open while demonstrating.

## Reliable judging demo (no microphone required)

Click the **Quick Demo Utterances** pills; they enter the exact same conversational logic as spoken transcripts.

1. **Friday jobs** — 2 seeded Friday due dates, each with its own status.
2. **New job** — Neha's Samsung M14, charging problem, ₹800 estimated, ₹200 advance, Friday ready. A pending-confirmation card appears; it is NOT saved yet.
3. **Correct advance** — ₹200 → ₹300. **Change estimate** — ₹800 → ₹900. Balance becomes ₹600 in the pending card.
4. **Confirm** — job enters the saved ledger. Check its Trust Trail.
5. **Ready status** — speak or click to mark Neha's job ready, then open the WhatsApp update preview.
6. **Ravi balance** — assistant finds Ravi's outstanding balance and highlights the record.
7. **Missing details** — Rahul's job has no phone model or delivery date. Assistant asks for these ONE AT A TIME. Type or say `Redmi Note 11`, then `Kal ready`, then `Haan save karo`.

You can also speak live by **tapping** the bottom microphone orb once to start and again to stop, or **holding** it while speaking and releasing after ~0.5 seconds. The waveform shows listening state.

## Features implemented

- Hindi / English recognition modes using the browser Web Speech API (`en-IN`, `hi-IN`) and Indian voice synthesis if installed on the device.
- Conversational state machine for **Create**, **Correct**, **Status**, and **Retrieve**.
- Multi-turn slot filling. A missing field is requested through spoken/visible follow-up, never a long repair form.
- Explicit confirmation gate: no new job is saved until the user says `Haan`, `Confirm`, or `Save karo`, or taps confirmation.
- Money validation: if the advance exceeds the estimate, a correction is requested.
- Contextual correction of unsaved draft or last referenced job; automatic balance recalculation.
- Status transitions: Pending → In Repair → Ready → Delivered.
- Voice queries for delivery day, status, and customer balances; matching cards highlighted.
- WhatsApp preview and user-initiated handoff, **not automatic messaging**.
- Trust Trail: per-job timestamped creation, correction, and status events.
- 4 realistic seeded jobs; 2 due Friday. Locally persisted between reloads.
- Responsive desktop/mobile interface, visible voice interaction, clickable Hinglish fallback examples.
- Restore sample data with **Reset demo**.

## Tech stack and structure

- `index.html` — semantic interface and microphone controls
- `styles.css` — responsive high-contrast shop-counter design
- `engine.js` — deterministic conversation parser; slot filling, intents, money and search logic
- `app.js` — browser voice I/O, interactive UI, local ledger and Trust Trail
- `submission.txt` — copy-paste Round 1 idea entry (within 50–500 words)
- `demo_script.txt` — concise live demonstration script
- `tests/engine.test.js` — Node parser tests (`node tests/engine.test.js`)
- `tests/browser_test.py` — Playwright UI integration tests used during development
- `start_windows.bat` — Windows local server launcher

## What the prototype does NOT claim

- **No backend, cloud sync, customer authentication or production-grade recovery.** Records are stored using localStorage in this one browser. Clearing browser storage clears records. Do not use real customers' personal details in the competition demo.
- Browser SpeechRecognition has **limited browser support**. Chrome may send audio to a speech-recognition server. Therefore speech input is **not guaranteed offline or on-device/private**. The demo chips and typed one-line input work without a microphone. Some speech APIs require localhost/HTTPS and microphone permission.
- The Hindi/Hinglish parser uses **rule-based vocabulary and sample flows**, not unlimited natural-language understanding; unfamiliar models, names, slang and noisy recognition may require clarification.
- No WhatsApp messages are sent automatically; the recipient must be selected and the user must tap Send within WhatsApp.
- Trust Trail is a timestamped local change history, **not a cryptographic or externally verified receipt**.
- Delivery dates are weekday labels in the prototype, not a production calendar/scheduling engine.

This makes the demo transparent, testable and reliable without overstating its current capabilities.

## Browser voice documentation

- https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API
- https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition
