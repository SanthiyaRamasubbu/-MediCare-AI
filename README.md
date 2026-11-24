<div align="center">

# 🩺 AI-Driven Healthcare Assistance Platform

### Multilingual medical communication support for rural and underserved communities

**Understand your health. In your language. With confidence.**

<p>
  <img src="https://img.shields.io/badge/AI-Healthcare%20Assistant-0D9488?style=for-the-badge" alt="AI Healthcare Assistant">
  <img src="https://img.shields.io/badge/Frontend-React%20%2B%20Vite-2563EB?style=for-the-badge" alt="React and Vite">
  <img src="https://img.shields.io/badge/Backend-Flask%20%7C%20Node.js-475569?style=for-the-badge" alt="Flask and Node.js">
  <img src="https://img.shields.io/badge/Languages-English%20%7C%20Hindi%20%7C%20Odia-F59E0B?style=for-the-badge" alt="English Hindi Odia">
</p>

<p>
  <b>AI • NLP • OCR • Multilingual Translation • Voice Assistance • Medication Reminders</b>
</p>

</div>

---

## 🌍 About the Project

Access to healthcare is not only about reaching a medical facility — it is also about understanding the information provided by healthcare professionals. Prescriptions, diagnostic reports, discharge summaries, and treatment instructions can be difficult to understand, especially when they are written in unfamiliar medical terminology or a language a patient does not speak.

The **AI-Driven Healthcare Assistance Platform** is designed to bridge this communication gap. It brings AI-powered medical document understanding, multilingual assistance, voice interaction, medication reminders, and emergency information together in one web-based platform.

The interface supports **English, Hindi, and Odia**, helping make essential healthcare information easier to access and understand.

> **Project goal:** Make healthcare information more understandable, accessible, and actionable for rural and underserved communities.

## ✨ Key Features

| Feature | What it does |
|---|---|
| 💬 **AI Healthcare Chat** | Lets users ask health-related questions and receive simplified explanations. |
| 📄 **Medical Document Workspace** | Uploads and manages medical documents, with extracted text and AI-generated summaries. |
| 🌐 **Multilingual Interface** | Provides language options for English, Hindi, and Odia. |
| 🔎 **Prescription & OCR Assistance** | Extracts readable information from uploaded prescription and medical-document images. |
| 🔊 **Voice Assistance** | Supports voice-oriented interaction and spoken guidance. |
| ⏰ **Medicine Reminders** | Creates and manages medicine schedules, recurring reminders, and browser notifications. |
| 🚑 **Emergency Support** | Presents emergency helplines and first-aid guidance. |
| 📍 **Nearby Healthcare Facilities** | Helps users explore nearby hospitals, clinics, and pharmacies on a map. |
| 👤 **Patient Profile & Overview** | Displays account information and a summary of documents, reminders, and language settings. |

## 🖥️ Application Screenshots

The screenshots below show the application interface and its main workflows.

### 1. Welcome & multilingual experience

<p align="center">
  <img src="docs/screenshots/04-login-english.jpg" width="49%" alt="English login screen">
  <img src="docs/screenshots/05-login-hindi.jpg" width="49%" alt="Hindi login screen">
</p>
<p align="center">
  <img src="docs/screenshots/06-login-odia.jpg" width="49%" alt="Odia login screen">
  <img src="docs/screenshots/03-dashboard-odia.jpg" width="49%" alt="Odia dashboard">
</p>

### 2. Patient dashboard & AI chat

<p align="center">
  <img src="docs/screenshots/02-dashboard-english.jpg" width="49%" alt="Patient dashboard">
  <img src="docs/screenshots/07-chat-home.jpg" width="49%" alt="AI healthcare chat home">
</p>
<p align="center">
  <img src="docs/screenshots/01-chat-assistant.jpg" width="80%" alt="AI healthcare chat conversation">
</p>

### 3. Medical documents

<p align="center">
  <img src="docs/screenshots/08-medical-documents.jpg" width="49%" alt="Medical documents workspace">
  <img src="docs/screenshots/12-document-details.jpg" width="49%" alt="Medical document details and extracted text">
</p>

### 4. Medication reminders

<p align="center">
  <img src="docs/screenshots/09-reminders.jpg" width="80%" alt="Medicine reminders dashboard">
</p>

### 5. Emergency assistance & nearby facilities

<p align="center">
  <img src="docs/screenshots/10-emergency-support.jpg" width="49%" alt="Emergency support and helplines">
  <img src="docs/screenshots/11-nearby-health-facilities.jpg" width="49%" alt="Nearby healthcare facilities">
</p>
<p align="center">
  <img src="docs/screenshots/13-first-aid-guidance.jpg" width="80%" alt="First aid guidance">
</p>

### 6. Patient profile & overview

<p align="center">
  <img src="docs/screenshots/14-profile-dashboard.jpg" width="80%" alt="Patient profile and health overview">
</p>

## 🧠 How It Works

The intended healthcare-document assistance workflow is:

```text
Patient uploads a prescription or medical document
                       │
                       ▼
           Medical information extraction
                       │
                       ▼
              AI translation engine
                       │
                       ▼
          Medical terminology simplification
                       │
                       ▼
             Local-language conversion
                       │
                       ▼
              Voice guidance generation
                       │
                       ▼
            Patient receives explanation
                       │
                       ▼
             Medication schedule creation
                       │
                       ▼
                Reminder notifications
                       │
                       ▼
             Ongoing health assistance
```

## 🧰 Technology Stack

The following technologies are used in the current project implementation:

| Layer | Technologies |
|---|---|
| Frontend | React.js, Vite, JavaScript, HTML, CSS |
| Main application backend | Python, Flask |
| Reminders service | Node.js, Express.js, WebSocket |
| Database | SQLite |
| AI & language workflows | LangChain, OpenAI API, Google Gemini API |
| Document processing | OCR and AI-assisted text extraction |
| Maps | Leaflet / OpenStreetMap |
| Development tools | Visual Studio Code, Git, GitHub, npm, Python virtual environment |

*The repository's implementation is the source of truth for the exact package versions and configuration.*

## 🏗️ Architecture Overview

- **React + Vite frontend:** Provides the patient-facing web interface and dashboard.
- **Flask backend:** Handles the main healthcare application features.
- **Node.js reminders service:** Handles the Reminders module using WebSocket communication.
- **SQLite:** Stores application data locally.
- **AI model integrations:** Support document understanding, text simplification, and multilingual assistance.
- **Browser notifications:** Notify users about scheduled reminders while the application is open and notification permission is enabled.

The Reminders module is separated into a Node.js/WebSocket service while the other application features continue to use Flask.

## 🚀 Getting Started

### Prerequisites

Install the following before running the project:

- Python 3
- Node.js and npm
- Git
- An OpenAI API key and/or Google Gemini API key for the AI-powered features

### 1. Clone the repository

```bash
git clone git@github.com:Springboard-Internship-2026/AI-Driven-Healthcare-Assistance-Platform-For-Rural-Communit-With-Multilingual-Medi-Comm-S-OCT-2026.git
cd AI-Driven-Healthcare-Assistance-Platform-For-Rural-Communit-With-Multilingual-Medi-Comm-S-OCT-2026
```

### 2. Configure environment variables

Create or update the environment file using the example configuration:

```bash
cp .env.example .env
```

Add your own API keys and required model/service settings to `.env`.

**Never commit `.env` or expose API keys in screenshots, source code, or GitHub.**

### 3. Set up the Python environment

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 4. Install frontend dependencies

```bash
cd milestone2/frontend
npm install
cd ../..
```

### 5. Install Reminders service dependencies

```bash
cd milestone2/reminders-service
npm install
cd ../..
```

### 6. Start the application

The repository includes a startup helper:

```bash
./milestone2/start-all.sh
```

If the helper script is not executable, run:

```bash
chmod +x milestone2/start-all.sh
./milestone2/start-all.sh
```

Follow the terminal output for the local frontend and backend addresses. If your local setup uses separate terminals, follow the service-specific instructions in `milestone2/REMINDERS_NODE_SETUP.md` and `milestone2/reminders-service/README.md`.

## 🔐 Privacy & Safety

- Keep API keys and `.env` files private.
- Do not upload real patient records, prescriptions, or personally identifiable health information to a public repository.
- Use synthetic or anonymized data for demonstrations and screenshots.
- AI-generated explanations are informational support and may contain errors.
- This platform is **not a substitute for a qualified healthcare professional, diagnosis, or emergency medical services**. In an emergency, contact the appropriate local emergency service.

## 🛣️ Project Scope & Future Enhancements

The broader project vision includes continued development of:

- Patient and healthcare-worker workflows
- Expanded Indian-language coverage
- More robust speech-to-text and text-to-speech support
- Caregiver notifications and missed-dose workflows
- Health education and preventive-care content
- Analytics and administrative capabilities
- Mobile application support
- Deployment, testing, and documentation improvements

These are project-scope goals; they should not be interpreted as already completed unless implemented in the repository.

## 👨‍💻 Author

**Lalatendu Bal**

AI-Driven Healthcare Assistance Platform for Rural Communities with Multilingual Medical Communication Support.

---

<div align="center">

### ❤️ Building technology that makes healthcare easier to understand.

**If you find this project interesting, consider giving the repository a star.**

</div>
