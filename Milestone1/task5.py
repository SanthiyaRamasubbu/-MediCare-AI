
import os
import json
import time
from pathlib import Path
from dotenv import load_dotenv
from sarvamai import SarvamAI

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

api_key = os.getenv("SARVAM_API_KEY")

if not api_key:
    raise SystemExit("SARVAM_API_KEY not found in .env")

client = SarvamAI(api_subscription_key=api_key)

audio_file = BASE_DIR / "audio_outputs" / "prescription_english.wav"
output_dir = BASE_DIR / "outputs"
batch_dir = output_dir / "task5_batch"
output_dir.mkdir(exist_ok=True)
batch_dir.mkdir(exist_ok=True)

if not audio_file.exists():
    raise SystemExit(f"Audio file not found: {audio_file}")

print("Creating batch transcription job...")

job = client.speech_to_text_job.create_job(
    model="saaras:v4",
    mode="transcribe",
    language_code="en-IN"
)

print("Uploading audio...")
job.upload_files(file_paths=[str(audio_file)])

print("Starting transcription...")
start_result = client.speech_to_text_job.start(
    job_id=job.job_id
)
print("Start response:", start_result)
print("Status immediately after start:", job.get_status().job_state)
print("Waiting for Sarvam AI to finish...")
print("Job ID:", job.job_id)

deadline = time.time() + 180

while time.time() < deadline:
    status = client.speech_to_text_job.get_status(
        job_id=job.job_id
    )

    print("Sarvam status:", status.job_state)

    if status.job_state in ("Completed", "Failed"):
        break

    time.sleep(10)
else:
    raise SystemExit(
        f"Still processing. Job ID: {job.job_id}"
    )

if status.job_state == "Failed":
    print("Error:", status.error_message)
    raise SystemExit("Transcription failed")

results = job.get_file_results()

if not results["successful"]:
    print("Transcription failed:", results["failed"])
    raise SystemExit

job.download_outputs(output_dir=str(batch_dir))

transcript = None

for file_path in batch_dir.glob("*.json"):
    with open(file_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    if "transcript" in data:
        transcript = data["transcript"]
        break

if transcript is None:
    raise SystemExit(
        f"Job finished, but transcript was not found. "
        f"Check the files in {batch_dir}"
    )

output_file = output_dir / "task5_english_transcript.txt"
output_file.write_text(transcript, encoding="utf-8")

print("Speech-to-text completed!")
print("Transcript saved to:", output_file)
print(transcript)
