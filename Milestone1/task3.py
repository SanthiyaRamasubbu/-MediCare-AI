
from pathlib import Path
import json
import mimetypes
import os

from dotenv import load_dotenv
from google import genai
from google.genai import types

# STEP 1: Set up folders and load the Google API key

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

api_key = os.getenv("GOOGLE_API_KEY")

if not api_key:
    raise ValueError(
        "GOOGLE_API_KEY is missing from your .env file."
    )

client = genai.Client(api_key=api_key)

INPUT_DIR = BASE_DIR / "prescriptions"
OUTPUT_DIR = BASE_DIR / "outputs"
OUTPUT_DIR.mkdir(exist_ok=True)

# STEP 2: Select the prescription image

image_path = INPUT_DIR / "prescription1.png.jpg"

if not image_path.exists():
    raise FileNotFoundError(
        f"Image not found: {image_path}"
    )

print("Prescription image found!")

# STEP 3: Read the image

mime_type = (
    mimetypes.guess_type(image_path.name)[0]
    or "image/jpeg"
)

image_bytes = image_path.read_bytes()

image_part = types.Part.from_bytes(
    data=image_bytes,
    mime_type=mime_type
)

# STEP 4: Ask Gemini to extract and translate

prompt = """
Read the attached medical prescription image carefully.

Return one valid JSON object with exactly these keys:
"english", "tamil", "hindi".

Each value must contain the complete prescription in this format:

MEDICAL PRESCRIPTION

DOCTOR & CLINIC
Doctor:
Clinic:

PATIENT
Name:
Age:
Gender:
Date:

HEALTH PROBLEM
Complaints:
Diagnosis:

TESTS ADVISED

MEDICINES
For each medicine include:
Name:
Strength:
Dose:
When to take:
Duration:
Instructions:

ADVICE & FOLLOW-UP
Advice:
Next visit:

OTHER DETAILS

Rules:
- Extract only information supported by the image.
- Use "Not mentioned" for missing information.
- Use "Unclear in image" when text cannot be read.
- Never guess medicine names, doses, diagnoses, or instructions.
- Preserve numbers, dates, and units carefully.
- Keep medicine names in their original spelling where appropriate.
- Write the English version in English.
- Translate the headings and explanatory text into Tamil
  for the Tamil version.
- Translate the headings and explanatory text into Hindi
  for the Hindi version.
- Preserve the original meaning in both translations.
- Do not add medical advice that is not in the image.
- Return only valid JSON, without Markdown code fences.
"""

print("Sending prescription to Google Gemini...")

# STEP 5: Generate the structured result

response = client.models.generate_content(
    model="gemini-3.1-flash-lite",
    contents=[prompt, image_part],
    config=types.GenerateContentConfig(
        response_mime_type="application/json",
        temperature=0
    )
)

if not response.text:
    raise RuntimeError("Gemini returned an empty response.")

result = json.loads(response.text)

# STEP 6: Save all three language versions

output_files = {
    "english": "prescription_english.txt",
    "tamil": "prescription_tamil.txt",
    "hindi": "prescription_hindi.txt"
}

for language, filename in output_files.items():
    extracted_text = result.get(language)

    if not isinstance(extracted_text, str):
        print(f"Warning: {language} result is missing.")
        continue

    output_path = OUTPUT_DIR / filename

    output_path.write_text(
        extracted_text,
        encoding="utf-8"
    )

    print(f"Saved: {filename}")

print("\nTask 3 completed!")
print(f"Check the output folder: {OUTPUT_DIR}")
