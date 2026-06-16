Frontend (React + Vite)

Quick start
- cd frontend
- npm install
- npm run dev

Config
- API base URL via `VITE_API_BASE` (default: `http://localhost:8000/api`).
- GPT page URL via `VITE_GPT_URL` (default: `https://chat.openai.com/`).

Pages
- Home: simple mockup with a link to Languages Entries.
- Languages Entries (`/notebooks`): Word Wizard flow: enter an English word, click “Process with GPT” (copies a JSON prompt and opens GPT), paste the JSON response and click “Process JSON” to send it to the backend.

Backend CORS
- Backend allows `localhost:5173` by default (Vite).

