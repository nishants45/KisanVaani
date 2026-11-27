# KisanVaani 🌾
**Your farm. Your voice. Your records.**

A voice-first multilingual farm companion prototype. Farmers can speak or type farm activities, record income/expenses, create reminders, and view a simple farm timeline. Optional Gemini integration understands natural-language messages and classifies them into farm records or farming questions.

## Current capabilities
- Browser speech recognition and speech synthesis where supported.
- Language selector: Hindi, English, Punjabi, Bengali, Marathi, Gujarati, Tamil, Telugu, Kannada and Malayalam.
- Typed fallback when microphone recognition is unavailable.
- Optional server-side Gemini AI for multilingual intent understanding.
- AI can identify diary activities, income/expenses, reminders, farm-record questions and general farming questions.
- Confirmation is required before an AI-generated activity, transaction or reminder is saved.
- Multiple crop support and crop-specific farm diary entries.
- Persistent JSON-backed API for activities, reminders, transactions and language profile.
- Responsive dashboard, Docker and Docker Compose setup.

## Run locally (Windows)
1. Install Node.js 20+ from https://nodejs.org/
2. Extract the project ZIP.
3. Open the extracted folder in VS Code.
4. Open Terminal → New Terminal.
5. Run `node --version` (should show v20 or newer).
6. Copy `.env.example` and name the copy `.env`.
7. Open `.env` and replace the placeholder with your Google AI Studio API key:
   ```
   GEMINI_API_KEY=your_real_key_here
   GEMINI_MODEL=gemini-3.7-flash
   ```
8. Save `.env`. Do not share it, upload it, or paste the key into frontend files.
9. Run `npm start`.
10. Open http://localhost:8080

The app uses Node.js built-in modules and the Gemini REST endpoint; no `npm install` is required. The key stays on the server. If you do not configure a key, the earlier basic keyword parser remains available.

## Get a Gemini API key
Create a key in Google AI Studio: https://aistudio.google.com/apikey

Keep the key private. If it is ever committed to GitHub or shared publicly, revoke it and create a new one. Check your Google AI Studio usage and applicable quotas before demos.

## Test Gemini mode
With the server running and `.env` configured, refresh the app. The status indicator should show **GEMINI AI READY**.
Try typing or speaking:
- `Kal maine gehun ke khet mein paani lagaya tha`
- `Diesel ke 800 rupaye kharch hue`
- `Sabzi bechkar 2500 rupaye mile`
- `Parson sarson ke khet mein nirai karne ki yaad dilana`
- `Mere record ke hisaab se kitna kharch hua?`
- `Dhan ke patton par peele daag hain, mujhe kya check karna chahiye?`

The AI classifies the request. It should not save a record for a general question. Review the confirmation dialog before saving any record.

## Run with Docker
Install Docker Desktop and enable the WSL 2 backend. Ensure `.env` exists in the project folder (Docker Compose reads it for variable substitution). Then run:
```powershell
docker compose up --build
```
Open http://localhost:8080. Stop with `Ctrl+C`, or run `docker compose down`.
Data is stored in a Docker named volume.

## Browser voice support
Use a current Chrome or Edge browser and allow microphone access. Speech recognition availability and language quality vary by browser, operating system and language. If voice recognition is unsupported, use the text input. Browser speech recognition may use the browser vendor's online service; do not enter sensitive personal information.

## Safety and limitations
KisanVaani is a hackathon prototype, not an agronomist or verified crop-disease diagnostic system. Gemini can make mistakes and may not know local conditions. Never rely on it alone for pesticide selection, dosage, fertilizer dosage, disease diagnosis, harvest decisions or safety-critical advice. Verify such decisions with a qualified local agricultural expert, KVK or official product label. AI responses are not live mandi prices or official advisories.

## Privacy and security
- The Gemini key is read only by the Node.js server and must remain in `.env`.
- `.env` is ignored by Git.
- Messages sent in Gemini mode are sent to Google's Gemini API. Do not submit personal, financial-account or other sensitive information.
- Add authentication, consent, retention controls, encrypted storage, backups, stronger rate limiting and audit logs before a real-world pilot.

## API
- `GET /api/health`
- `GET /api/state`
- `POST /api/ai-command`
- `POST /api/activities`
- `POST /api/transactions`
- `POST /api/reminders`
- `PATCH /api/reminders/:id`
- `PATCH /api/profile`

## Before a real-world pilot
Add authenticated farmer accounts, consent and privacy controls, backups, server-side validation, verified agricultural content sources, expert escalation, offline sync, and field testing with farmers. This is a hackathon prototype, not a production agricultural advisory service.
