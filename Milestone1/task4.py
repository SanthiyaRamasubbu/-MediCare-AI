
from pathlib import Path
import os
import base64
from dotenv import load_dotenv
from sarvamai import SarvamAI

# Set project folders
BASE_DIR = Path(__file__).resolve().parent
INPUT_DIR = BASE_DIR / "outputs"
AUDIO_DIR = BASE_DIR / "audio_outputs"
AUDIO_DIR.mkdir(exist_ok=True)

# Load API key
load_dotenv(BASE_DIR / ".env")
api_key = os.getenv("SARVAM_API_KEY")

if not api_key:
    raise ValueError("SARVAM_API_KEY is missing from .env")

client = SarvamAI(api_subscription_key=api_key)

# Convert the three language files to audio
tasks = [
    ("prescription_english.txt", "en-IN", "prescription_english.wav"),
    ("prescription_tamil.txt", "ta-IN", "prescription_tamil.wav"),
    ("prescription_hindi.txt", "hi-IN", "prescription_hindi.wav"),
]

for input_file, language_code, audio_file in tasks:
    text_path = INPUT_DIR / input_file

    if not text_path.exists():
        print(f"File not found: {input_file}")
        continue

    text = text_path.read_text(encoding="utf-8").strip()

    if not text:
        print(f"File is empty: {input_file}")
        continue

    if len(text) > 2500:
        print(f"{input_file} exceeds 2500 characters.")
        print("Please shorten the text before converting it.")
        continue

    print(f"Converting {input_file} to speech...")

    response = client.text_to_speech.convert(
        text=text,
        language_code=language_code,
        model="bulbul:v3"
    )

    audio_bytes = base64.b64decode(response.audios[0])
    output_path = AUDIO_DIR / audio_file
    output_path.write_bytes(audio_bytes)

    print(f"Saved: {output_path.name}")

print("\nTask 4 finished!")
print(f"Check this folder: {AUDIO_DIR}")
