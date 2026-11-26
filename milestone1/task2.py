"""Task 2: Extract prescription text from every supported image in images/.

Uses Gemini 3.1 Flash-Lite and saves one readable .txt file per image in output/.
"""

import os
import re
import time
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv
from google import genai
from google.genai import types


# Resolve paths from the project structure so the script works from any directory.
TASK_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = TASK_DIR.parent
load_dotenv(PROJECT_ROOT / ".env")

IMAGES_DIR = PROJECT_ROOT / "images"
OUTPUT_DIR = PROJECT_ROOT / "output"
MODEL_NAME = "gemini-3.1-flash-lite"
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


PROMPT = """
You are a prescription document transcription assistant.

Carefully examine the supplied prescription image.

Transcribe all readable text, including:
- Prescription and form headings
- Doctor and clinic details
- Patient details and dates
- Complaints and observations
- Investigations and diagnosis
- Medicine names and quantities
- Dosage, frequency and duration
- Instructions, remarks and follow-up details
- Prescription numbers and other visible text

Organize the output into readable sections when appropriate.

IMPORTANT:
- Transcribe the image; do not invent missing information.
- Mark unreadable text as [UNCLEAR].
- Never guess medicine names, dosage or frequency.
- Preserve the original wording wherever possible.
- Do not provide medical advice or recommend treatment.

FORMATTING:
- Return plain text, not Markdown.
- Do not use ** for bold text or headings.
- Do not use asterisks as bullets.
- Use simple headings and hyphen bullets.
- Leave a blank line between major sections.
- Keep related information together.
- Do not use Markdown tables.

Return only the extracted prescription text.
"""


def clean_text(text):
    """Remove formatting artifacts and add spacing around major sections."""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"(?m)^\s{0,3}#{1,6}\s+", "", text)
    text = re.sub(r"\*\*(.*?)\*\*", r"\1", text)
    text = re.sub(
        r"(?<!\*)\*([^*\n]+)\*(?!\*)",
        r"\1",
        text,
    )
    text = re.sub(
        r"(?m)^[ \t]*[*+][ \t]+",
        "- ",
        text,
    )
    text = re.sub(r"`([^`\n]+)`", r"\1", text)
    text = re.sub(r"[ \t]+$", "", text, flags=re.MULTILINE)

    # These labels are used to recognize where a new section should begin.
    section_starts = (
        "DD FORM",
        "DOD PRESCRIPTION",
        "MEDICAL FACILITY",
        "DATE",
        "R (SUPERSCRIPTION)",
        "(INSCRIPTION)",
        "(SUBSCRIPTION)",
        "(SIGNA)",
        "MFGR:",
        "LOT NO:",
        "EXP DATE:",
        "FILLED BY:",
        "SIGNATURE RANK AND DEGREE",
        "R NUMBER",
        "EDITION OF",
        "QUEST CARE MEDICAL CLINIC",
        "DOCTOR AND CLINIC",
        "DOCTOR / CLINIC:",
        "PATIENT:",
        "PATIENT DETAILS",
        "PATIENT NAME",
        "COMPLAINT:",
        "COMPLAINTS AND OBSERVATIONS",
        "OBSERVATIONS:",
        "INVESTIGATIONS SUGGESTED:",
        "INVESTIGATIONS",
        "DIAGNOSIS:",
        "DIAGNOSIS",
        "RX",
        "MEDICINES AND INSTRUCTIONS",
        "REMARKS:",
        "REMARKS AND FOLLOW-UP",
        "NEXT FOLLOW-UP DATE:",
        "STRUCTURED PRESCRIPTION",
    )

    formatted_lines = []
    for line in text.split("\n"):
        upper = line.strip().upper()
        is_section = any(upper.startswith(section) for section in section_starts)

        if (
            is_section
            and formatted_lines
            and formatted_lines[-1].strip() != ""
        ):
            formatted_lines.append("")

        formatted_lines.append(line.rstrip())

    result = "\n".join(formatted_lines)
    result = re.sub(r"\n{3,}", "\n\n", result)
    return result.strip()


def get_mime_type(image_path):
    """Return the MIME type required by Gemini for the image format."""
    mime_types = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
    }

    extension = image_path.suffix.lower()
    if extension not in mime_types:
        raise ValueError(f"Unsupported image format: {extension}")

    return mime_types[extension]


def find_images():
    """Find supported images recursively, including images in subfolders."""
    if not IMAGES_DIR.is_dir():
        raise FileNotFoundError(f"Images folder not found: {IMAGES_DIR}")

    image_paths = [
        path
        for path in IMAGES_DIR.rglob("*")
        if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS
    ]

    # Sorting makes the processing order consistent between runs.
    return sorted(
        image_paths,
        key=lambda path: str(path.relative_to(IMAGES_DIR)).lower(),
    )


def read_prescription(client, image_path):
    """Send one image to Gemini and return its cleaned transcription."""
    image_bytes = image_path.read_bytes()
    image_part = types.Part.from_bytes(
        data=image_bytes,
        mime_type=get_mime_type(image_path),
    )

    # Retry temporary service errors such as 503 UNAVAILABLE and 429 rate limits.
    # Retries cannot fix a persistent outage or exhausted account quota.
    max_attempts = 4
    for attempt in range(1, max_attempts + 1):
        try:
            response = client.models.generate_content(
                model=MODEL_NAME,
                contents=[image_part, PROMPT],
            )
            break
        except Exception as error:
            message = str(error).upper()
            status_code = getattr(error, "code", None)
            if status_code is None:
                status_code = getattr(error, "status_code", None)

            retryable = (
                status_code in (429, 500, 502, 503, 504)
                or any(
                    marker in message
                    for marker in (
                        "429",
                        "500 INTERNAL",
                        "502",
                        "503",
                        "504",
                        "UNAVAILABLE",
                        "RESOURCE_EXHAUSTED",
                        "TOO MANY REQUESTS",
                        "INTERNAL SERVER ERROR",
                    )
                )
            )

            if not retryable or attempt == max_attempts:
                raise

            delay = 2 ** attempt  # Wait 2, 4, then 8 seconds.
            print(
                f"Gemini temporarily unavailable for {image_path.name}. "
                f"Retrying in {delay} seconds "
                f"(attempt {attempt + 1}/{max_attempts})..."
            )
            time.sleep(delay)

    if not response.text or not response.text.strip():
        raise ValueError("Gemini returned an empty response.")

    return clean_text(response.text)


def get_output_path(image_path):
    """Build a .txt path while preventing same-named images from colliding."""
    # Including subfolder names prevents output files from overwriting each other.
    relative_path = image_path.relative_to(IMAGES_DIR)
    relative_parts = list(relative_path.with_suffix("").parts)
    output_name = "__".join(relative_parts) + ".txt"
    return OUTPUT_DIR / output_name


def save_output(image_path, extracted_text):
    """Save the extracted text with its source image and generation time."""
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    output_path = get_output_path(image_path)

    file_content = (
        f"Prescription Image : "
        f"{image_path.relative_to(IMAGES_DIR)}\n"
        f"AI Model           : Gemini ({MODEL_NAME})\n"
        f"Generated          : "
        f"{datetime.now():%Y-%m-%d %H:%M:%S}\n"
        f"{'=' * 70}\n\n"
        f"{extracted_text}\n"
    )

    output_path.write_text(file_content, encoding="utf-8")
    print(f"Saved output: {output_path}")


def main():
    api_key = os.getenv("GOOGLE_API_KEY")
    if not api_key:
        print("ERROR: GOOGLE_API_KEY is missing from .env.")
        return

    try:
        image_paths = find_images()
    except Exception as error:
        print(f"ERROR finding images: {error}")
        return

    if not image_paths:
        print(f"No supported images found in: {IMAGES_DIR}")
        return

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    print("\n==========================================")
    print("     AUTOMATIC PRESCRIPTION PROCESSOR")
    print("==========================================")
    print(f"Model         : {MODEL_NAME}")
    print(f"Images found  : {len(image_paths)}")
    print(f"Input folder  : {IMAGES_DIR}")
    print(f"Output folder : {OUTPUT_DIR}")
    print("==========================================")

    client = genai.Client(api_key=api_key)
    successful = 0
    failed = 0

    for number, image_path in enumerate(image_paths, start=1):
        print(
            f"\n[{number}/{len(image_paths)}] "
            f"Processing: {image_path.relative_to(IMAGES_DIR)}"
        )

        try:
            extracted_text = read_prescription(client, image_path)
            print("\n========== EXTRACTED TEXT ==========")
            print(extracted_text)
            save_output(image_path, extracted_text)
            successful += 1
        except Exception as error:
            # Continue with the remaining images if one image fails.
            print(f"ERROR processing {image_path.name}: {error}")
            failed += 1

    print("\n==========================================")
    print("              FINAL SUMMARY")
    print("==========================================")
    print(f"Images discovered : {len(image_paths)}")
    print(f"Successfully read : {successful}")
    print(f"Failed            : {failed}")
    print(f"Output folder     : {OUTPUT_DIR}")
    print("==========================================")


if __name__ == "__main__":
    main()