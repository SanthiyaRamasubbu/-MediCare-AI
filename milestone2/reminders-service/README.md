# Medication Reminders Real-Time Service (Node.js)

Dedicated microservice for **Medication Reminders**, recurring schedules, WebSockets, and browser notifications in the **AI-Healthcare Assistant**.

## Architecture & Responsibilities

- **Flask Backend** (`http://localhost:5000`): Runs unchanged. Manages user authentication, sessions, conversational AI chat, OCR vision processing, Sarvam AI speech synthesis/transcription, emergency geo-locator, and document vault.
- **Node.js Reminders Service** (`http://localhost:5001`): Handles all Medication Reminder CRUD, status toggling, schedule calculations, reminder instance logging (take, skip, undo, snooze), recurring schedules, and real-time WebSockets.
- **Frontend** (`http://localhost:3000`): React 19 + Vite web application with bidirectional WebSocket connection for instant zero-reload updates, browser notifications, and in-app alert toasts.

## Key Features

1. **Reminder Types**: Medicine, Appointment, Test, and Other with category-specific icons and dynamic labels.
2. **Recurring Reminders**: One-time, every day, and specific days of the week (e.g. Mon, Wed, Fri).
3. **Multiple Times & Presets**: Multiple dosage times per reminder with quick-add chips (`+ Morning 08:00 AM`, `+ Afternoon 01:00 PM`, `+ Evening 06:00 PM`, `+ Night 09:00 PM`).
4. **Duration Control**: Start date and optional end date.
5. **Real-time WebSockets (`ws://localhost:5001/ws`)**:
   - `REMINDER_CREATED`, `REMINDER_UPDATED`, `REMINDER_DELETED`
   - `REMINDER_TAKEN`, `REMINDER_SKIPPED`, `REMINDER_UNDO`
   - `REMINDER_SNOOZED`
   - `REMINDER_DUE`: Triggers immediate in-app bottom-right alert popup, gentle web audio chime, and native browser notification.
6. **Actions**: Mark as taken, Skip, Undo, Snooze (10 minutes).
7. **Automatic Completion**: One-time reminders automatically complete upon being marked as taken or skipped.
8. **Shared Database & Single Sign-On**:
   - Directly operates on SQLite database `patients.sqlite3`.
   - Reuses existing Flask authentication session without requiring a second login.

## Quick Start

### 1. Start Flask Backend
```bash
source .venv/bin/activate
python milestone2/backend/app.py
```

### 2. Start Node.js Reminders Service
```bash
cd milestone2/reminders-service
npm install
node server.js
```

### 3. Start Frontend Client
```bash
cd milestone2/frontend
npm run dev
# Opens on http://localhost:3000
```
