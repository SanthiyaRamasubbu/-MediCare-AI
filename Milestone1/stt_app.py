
import os
from pathlib import Path

import streamlit as st
from dotenv import load_dotenv
from sarvamai import SarvamAI

# Project configuration
BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

st.set_page_config(
    page_title="Speech to Text",
    page_icon="🎙️",
    layout="centered",
)

st.title("🎙️ Speech to Text")
st.write(
    "Upload an audio recording in English, Hindi, Tamil, "
    "Telugu, or another supported language. Sarvam AI "
    "will convert the speech into text."
)

# Audio upload
audio_file = st.file_uploader(
    "Audio file",
    type=["wav", "mp3", "aac", "flac", "ogg", "m4a"],
)

# Language selection
languages = {
    "Auto-detect": "unknown",
    "English": "en-IN",
    "Hindi": "hi-IN",
    "Tamil": "ta-IN",
    "Telugu": "te-IN",
    "Kannada": "kn-IN",
    "Malayalam": "ml-IN",
    "Bengali": "bn-IN",
    "Marathi": "mr-IN",
    "Gujarati": "gu-IN",
    "Punjabi": "pa-IN",
}

spoken_language = st.selectbox(
    "Spoken language",
    list(languages.keys()),
)

if audio_file:
    st.audio(audio_file)

if st.button("Convert to text", type="primary", use_container_width=True):
    if audio_file is None:
        st.warning("Please upload an audio file first.")
    else:
        api_key = os.getenv("SARVAM_API_KEY")

        if not api_key:
            st.error("SARVAM_API_KEY was not found in your .env file.")
        else:
            try:
                client = SarvamAI(api_subscription_key=api_key)

                with st.spinner("Converting speech to text..."):
                    response = client.speech_to_text.transcribe(
                        file=audio_file,
                        model="saaras:v4",
                        mode="transcribe",
                        language_code=languages[spoken_language],
                    )

                transcript = response.transcript
                detected_language = response.language_code

                st.success("Transcription completed successfully!")
                st.write(
                    f"**Detected language:** "
                    f"{detected_language or 'Not detected'}"
                )
                st.text_area(
                    "Transcript",
                    value=transcript or "",
                    height=220,
                )

                st.download_button(
                    "Download Transcript",
                    data=transcript or "",
                    file_name="speech_transcript.txt",
                    mime="text/plain",
                )

            except Exception as error:
                st.error(
                    "Transcription failed. Check your audio file, "
                    "API access, and connection."
                )
                st.caption(str(error))

st.caption(
    "REST API supports short audio clips up to 30 seconds. "
    "Use your existing batch transcription workflow for longer audio."
)
