
from pathlib import Path
import streamlit as st

BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "outputs"
AUDIO_DIR = BASE_DIR / "audio_outputs"

st.set_page_config(
    page_title="AI Healthcare Project",
    page_icon="🏥",
    layout="centered"
)

st.title("🏥 AI Healthcare Project")
st.subheader("Multilingual Prescription Reader")
st.write(
    "Read prescription text in English, Tamil, and Hindi, "
    "and listen to the generated speech."
)

language_files = {
    "English": (
        OUTPUT_DIR / "prescription_english.txt",
        AUDIO_DIR / "prescription_english.wav"
    ),
    "Tamil": (
        OUTPUT_DIR / "prescription_tamil.txt",
        AUDIO_DIR / "prescription_tamil.wav"
    ),
    "Hindi": (
        OUTPUT_DIR / "prescription_hindi.txt",
        AUDIO_DIR / "prescription_hindi.wav"
    )
}

language = st.selectbox(
    "Choose a language",
    list(language_files.keys())
)

text_path, audio_path = language_files[language]

st.header(f"Prescription Text - {language}")

if text_path.exists():
    prescription_text = text_path.read_text(encoding="utf-8")
    st.text_area(
        "Extracted and translated text",
        value=prescription_text,
        height=300
    )
else:
    st.warning(f"Text file not found: {text_path.name}")

st.header("Text-to-Speech Audio")

if audio_path.exists():
    st.audio(str(audio_path))
    st.download_button(
        label="Download Audio",
        data=audio_path.read_bytes(),
        file_name=audio_path.name,
        mime="audio/wav"
    )
else:
    st.warning(
        f"Audio file not found: {audio_path.name}. "
        "Run Task 4 first."
    )

st.caption(
    "Educational demonstration only. Always verify prescription "
    "details with a qualified healthcare professional."
)
