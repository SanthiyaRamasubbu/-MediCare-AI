# AI Healthcare Assistance — Node.js + WebSocket Reminders

## Architecture
- Flask remains the backend for every existing feature and owns patient login/session cookies.
- Node.js/Express owns only the `/api/reminders` REST endpoints.
- WebSocket (`/ws/reminders`) pushes reminder changes to connected clients.
- Both services use the existing SQLite database at `milestone2/Database/patients.sqlite3`.
- Flask issues a short-lived (5-minute) HMAC-signed ticket to the logged-in patient. Node verifies it using the same `REMINDERS_AUTH_SECRET`. No second login is needed.
- The existing Flask reminder endpoints remain available for backwards compatibility and chat-created reminders.

## Setup (macOS / VS Code)

### 1. Configure the shared secret
Generate a secure secret in Terminal:
```bash
openssl rand -hex 32
```
Copy the output. Add this same value to **both**:
- `milestone2/backend/.env`
- `milestone2/reminders-server/.env` (create this file)

In backend `.env`, add:
```env
REMINDERS_AUTH_SECRET=PASTE_THE_GENERATED_SECRET
```

In `reminders-server/.env`, add:
```env
REMINDERS_AUTH_SECRET=PASTE_THE_SAME_GENERATED_SECRET
REMINDERS_PORT=5001
```
Do not commit either `.env` file.

### 2. Install and start the Node reminders service
```bash
cd "AI-Healthcare Assistance/milestone2/reminders-server"
npm install
npm start
```
Keep this terminal running. It should say `Reminders Node server running at http://localhost:5001`.

### 3. Start Flask as usual
In a second terminal, use your existing Flask startup command from `milestone2/backend`. For example:
```bash
cd "AI-Healthcare Assistance/milestone2/backend"
source ../../.venv/bin/activate
python app.py
```
Use your existing virtual environment path if it differs.

### 4. Start React as usual
In another terminal:
```bash
cd "AI-Healthcare Assistance/milestone2/frontend"
npm run dev
```
Open the Vite URL (usually `http://localhost:5173`), log in once, and open Reminders.

## Security / deployment notes
- The ticket expires after 5 minutes; the frontend obtains a fresh ticket for reminder API requests and WebSocket connection.
- Node binds to `127.0.0.1` for local development. For deployment, use HTTPS/WSS, secure cookies, environment-managed secrets, and a private network/reverse proxy.
- Never expose the SQLite database file publicly.
