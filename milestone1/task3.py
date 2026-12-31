# ============================================================
# TASK 3: MULTILINGUAL MEDICAL PRESCRIPTION OCR
# Languages: English, Hindi and Odia
# Reuses the image-reading function from milestone1/task2.py
# Saves one formatted .txt file per image and target language in
# the project-root folder: All-other-language/
# ============================================================

import os
import re
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv
from pydantic import BaseModel, Field
from langchain_openai import ChatOpenAI
from langchain_google_genai import ChatGoogleGenerativeAI


TASK_DIR = Path(__file__).resolve().parent
ROOT = TASK_DIR.parent
load_dotenv(ROOT / ".env")

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY")
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite")

# Task 2 must expose these names and read_prescription(client, image_path).
from task2 import (
    IMAGE_EXTENSIONS,
    IMAGES_DIR,
    MODEL_NAME as OCR_MODEL,
    read_prescription,
)

OUTPUT_DIR = ROOT / "All-other-language"
LANGUAGES = ("English", "Hindi", "Odia")


# ------------------------------------------------------------
# 2. Structured output schema
# ------------------------------------------------------------

class Medicine(BaseModel):
    name: str = Field(description="Medicine name written in the target language/script")
    name_original: str = Field(description="Original medicine name from the OCR text; internal reference only")
    strength: str = Field(description="Medicine strength or quantity, including units")
    dose: str = Field(description="Dose taken each time")
    when_to_take: str = Field(description="When/how often to take it, in plain language")
    duration: str = Field(description="How long to take the medicine")
    instructions: str = Field(description="Other written instructions")


class Prescription(BaseModel):
    doctor: str = Field(description="Doctor name, title and qualifications")
    clinic: str = Field(description="Clinic/hospital name and address")
    patient_name: str = Field(description="Patient name")
    patient_age: str = Field(description="Patient age")
    patient_gender: str = Field(description="Patient gender")
    date: str = Field(description="Prescription date")
    complaints: str = Field(description="Written complaints/symptoms only")
    diagnosis: str = Field(description="Diagnosis written on the prescription, if any")
    tests: list[str] = Field(description="Tests/investigations written on the prescription")
    medicines: list[Medicine] = Field(description="All medicines and their details")
    advice: str = Field(description="Written advice")
    follow_up: str = Field(description="Next visit/follow-up details")
    other_details: list[str] = Field(description="Other details such as OPD, registration, lot, expiry, manufacturer and form numbers")


# ------------------------------------------------------------
# 3. Labels used in the final text files
# ------------------------------------------------------------

LABELS = {
    "English": {
        "title": "MEDICAL PRESCRIPTION",
        "doctor_section": "DOCTOR & CLINIC", "doctor": "Doctor", "clinic": "Clinic / Address",
        "patient_section": "PATIENT", "name": "Name", "age": "Age", "gender": "Gender", "date": "Date",
        "condition_section": "HEALTH PROBLEM", "complaints": "Complaints", "diagnosis": "Diagnosis",
        "tests_section": "TESTS ADVISED", "medicines_section": "MEDICINES",
        "strength": "Strength", "dose": "Dose", "when_to_take": "When to take",
        "duration": "Duration", "instructions": "Instructions",
        "advice_section": "ADVICE & FOLLOW-UP", "advice": "Advice", "follow_up": "Next visit",
        "other_section": "OTHER DETAILS", "missing_section": "MISSING DETAILS SUMMARY",
        "missing": "Not mentioned", "none": "None",
    },
    "Hindi": {
        "title": "चिकित्सा पर्ची",
        "doctor_section": "डॉक्टर और अस्पताल", "doctor": "डॉक्टर", "clinic": "अस्पताल / क्लिनिक / पता",
        "patient_section": "मरीज का विवरण", "name": "नाम", "age": "उम्र", "gender": "लिंग", "date": "तारीख",
        "condition_section": "स्वास्थ्य समस्या", "complaints": "शिकायतें / लक्षण", "diagnosis": "बीमारी / निदान",
        "tests_section": "सलाह दिए गए परीक्षण", "medicines_section": "दवाइयाँ",
        "strength": "शक्ति / मात्रा", "dose": "खुराक", "when_to_take": "कब और कितनी बार लें",
        "duration": "अवधि", "instructions": "निर्देश",
        "advice_section": "सलाह और आगे की देखभाल", "advice": "सलाह", "follow_up": "अगली मुलाकात",
        "other_section": "अन्य विवरण", "missing_section": "अनुपलब्ध जानकारी का सारांश",
        "missing": "उल्लेख नहीं है", "none": "कोई नहीं",
    },
    "Odia": {
        "title": "ଚିକିତ୍ସା ପରାମର୍ଶ ପତ୍ର",
        "doctor_section": "ଡାକ୍ତର ଓ ହସ୍ପିଟାଲ୍", "doctor": "ଡାକ୍ତର", "clinic": "ହସ୍ପିଟାଲ୍ / କ୍ଲିନିକ୍ / ଠିକଣା",
        "patient_section": "ରୋଗୀଙ୍କ ବିବରଣୀ", "name": "ନାମ", "age": "ବୟସ", "gender": "ଲିଙ୍ଗ", "date": "ତାରିଖ",
        "condition_section": "ସ୍ୱାସ୍ଥ୍ୟ ସମସ୍ୟା", "complaints": "ଅଭିଯୋଗ / ଲକ୍ଷଣ", "diagnosis": "ରୋଗ / ରୋଗ ନିର୍ଣ୍ଣୟ",
        "tests_section": "ପରାମର୍ଶ ଦିଆଯାଇଥିବା ପରୀକ୍ଷା", "medicines_section": "ଔଷଧ",
        "strength": "ଶକ୍ତି / ପରିମାଣ", "dose": "ଔଷଧ ମାତ୍ରା", "when_to_take": "କେବେ ଓ କେତେଥର ନେବେ",
        "duration": "ଅବଧି", "instructions": "ନିର୍ଦ୍ଦେଶ",
        "advice_section": "ପରାମର୍ଶ ଓ ପରବର୍ତ୍ତୀ ସାକ୍ଷାତ", "advice": "ପରାମର୍ଶ", "follow_up": "ପରବର୍ତ୍ତୀ ସାକ୍ଷାତ",
        "other_section": "ଅନ୍ୟାନ୍ୟ ବିବରଣୀ", "missing_section": "ଉଲ୍ଲେଖ ନଥିବା ବିବରଣୀର ସାରାଂଶ",
        "missing": "ଉଲ୍ଲେଖ ନାହିଁ", "none": "କିଛି ନାହିଁ",
    },
}

MISSING_MARKERS = {
    "", "none", "not mentioned", "not specified", "not provided", "not available", "unknown", "n/a", "na",
    "ଉଲ୍ଲେଖ ନାହିଁ", "ଉପଲବ୍ଧ ନାହିଁ", "ଉଲ୍ଲେଖ କରାଯାଇନାହିଁ",
    "उल्लेख नहीं है", "निर्दिष्ट नहीं", "उपलब्ध नहीं",
}

# Codes combining uppercase letters and digits are preserved exactly
# (examples: P39K106, A-77363, 0102-LF-012-6201). Ordinary words
# like "Dengue", "After Meal", "Female" and "years" are not exempt.
IDENTIFIER_RE = re.compile(
    r"\b(?=[A-Z0-9/-]*[A-Z])(?=[A-Z0-9/-]*\d)[A-Z0-9]+(?:[-/][A-Z0-9]+)*\b"
)


# ------------------------------------------------------------
# 4. Translation prompts
# ------------------------------------------------------------

TRANSLATE_PROMPT = """
You are a careful multilingual medical-prescription translator.
Translate the source OCR text into {language} and return a valid
structured Prescription object matching the supplied schema.

STRICT LANGUAGE RULES:

ENGLISH:
- Every human-readable value must be English, written in Latin script.
- Use English digits 0123456789.
- Never write Devanagari, Odia, Gujarati or any other non-Latin script.

HINDI:
- Every human-readable value must be Hindi and written in Devanagari.
- Transliterate doctor names, clinic/hospital names, place names and
  patient names phonetically into Devanagari.
- Translate age units, gender, dates/month names, symptoms, diagnoses,
  test names, medicine instructions, advice, address labels, OPD labels,
  manufacturer labels and other readable text into Hindi.
- Write numbers in Devanagari digits where appropriate.
- Do not leave ordinary English words in Latin letters.

ODIA:
- Every human-readable value must be Odia and written in Odia script.
- Transliterate doctor names, clinic/hospital names, place names and
  patient names phonetically into Odia script.
- Translate age units, gender, dates/month names, symptoms, diagnoses,
  test names, medicine instructions, advice, address labels, OPD labels,
  manufacturer labels and other readable text into Odia.
- Write numbers in Odia digits where appropriate.
- Do not leave ordinary English words in Latin letters.

RULES FOR ALL LANGUAGES:
- Translate field values as well as headings; do not only translate labels.
- Keep medical meaning and source facts. Never invent details, diagnoses,
  symptoms, medicine names, frequencies, durations or doses.
- If handwriting is genuinely unreadable, write [UNCLEAR].
- If a value is absent, use the exact missing marker: {missing_marker}.
- Use empty lists if no tests or medicines are listed.
- Put the translated medicine name in `name`; put the exact medicine
  spelling from the OCR in `name_original` for internal reference only.
- For Hindi/Odia output, do not add the original Latin medicine name
  in parentheses to the translated medicine name.
- Preserve official mixed letter-number identifiers exactly when required
  for traceability, but translate their labels and all surrounding words.
- Prescription shorthand must be expanded into plain {language} when its
  meaning is clear. Do not guess an unclear shorthand.

SOURCE OCR TEXT:
-----------------------------
{source_text}
-----------------------------
"""

REPAIR_PROMPT = """
Your previous prescription translation contains values in the wrong
language/script. Correct the complete structured Prescription object.

TARGET LANGUAGE: {language}

For English: every readable value must be in English/Latin script.
For Hindi: every readable value must be in Hindi/Devanagari script.
For Odia: every readable value must be in Odia/Odia script.

For Hindi/Odia, transliterate names of doctors, patients, hospitals,
clinics and places into the target script. Translate readable words such
as age units, gender, dates/months, symptoms, diagnosis, tests, medicines,
medicine instructions, after meal/empty stomach, duration, advice, follow-up,
address details, OPD labels and manufacturer labels. Do not leave ordinary
English words in Latin letters. Translate all words, not only headings.
Use the target language's digits for ordinary numbers. Preserve only exact
official identifiers that need their letter-number spelling for traceability.
Do not invent missing medical details. Use {missing_marker} for missing
string values and [UNCLEAR] for unreadable source text.

ORIGINAL SOURCE OCR:
-----------------------------
{source_text}
-----------------------------

CURRENT TRANSLATION TO CORRECT:
-----------------------------
{current_data}
-----------------------------
Return only a valid Prescription object.
"""


# ------------------------------------------------------------
# 5. Helpers to validate values and language scripts
# ------------------------------------------------------------

def is_missing(value):
    if value is None:
        return True
    return str(value).strip().casefold() in MISSING_MARKERS


def display_value(value, language):
    if is_missing(value):
        return LABELS[language]["missing"]
    return str(value).strip()


def all_translatable_values(rx):
    # Only fields printed in the body are checked; original medicine names
    # are excluded because they are stored for internal reference only.
    values = [
        rx.doctor, rx.clinic, rx.patient_name, rx.patient_age,
        rx.patient_gender, rx.date, rx.complaints, rx.diagnosis,
        rx.advice, rx.follow_up,
    ]
    values.extend(rx.tests or [])
    values.extend(rx.other_details or [])
    for med in rx.medicines or []:
        values.extend([
            med.name, med.strength, med.dose, med.when_to_take,
            med.duration, med.instructions,
        ])
    return [str(v).strip() for v in values if v is not None and not is_missing(v)]


def remove_identifiers(value):
    # Exempt only recognizable uppercase mixed letter-number codes.
    return IDENTIFIER_RE.sub("", value)


def has_wrong_script(rx, language):
    values = all_translatable_values(rx)

    if language == "English":
        # Reject Hindi, Odia, Gujarati, Bengali, Telugu, Tamil, Kannada
        # and Malayalam script in an English translation.
        other_scripts = re.compile(
            r"[\u0900-\u097F\u0A80-\u0AFF\u0B00-\u0B7F"
            r"\u0980-\u09FF\u0C00-\u0C7F\u0B80-\u0BFF\u0C80-\u0CFF]"
        )
        return any(other_scripts.search(value) for value in values)

    for raw_value in values:
        value = remove_identifiers(raw_value)

        if language == "Hindi":
            # Hindi values must not contain Odia or other Indian scripts.
            if re.search(r"[\u0B00-\u0B7F\u0980-\u09FF\u0C00-\u0C7F\u0B80-\u0BFF\u0C80-\u0CFF]", value):
                return True
        elif language == "Odia":
            # Odia values must not contain Devanagari or other Indian scripts.
            if re.search(r"[\u0900-\u097F\u0980-\u09FF\u0C00-\u0C7F\u0B80-\u0BFF\u0C80-\u0CFF]", value):
                return True

        # The user requested full translation: ordinary Latin words are
        # considered untranslated. Exact alphanumeric identifiers above
        # are the only exception.
        if re.search(r"[A-Za-z]", value):
            return True

    return False


# ------------------------------------------------------------
# 6. Connect to OpenAI or Gemini and require structured output
# ------------------------------------------------------------

def get_structured_model(provider):
    if provider == "openai":
        if not OPENAI_API_KEY:
            raise RuntimeError("OPENAI_API_KEY is missing from .env")
        llm = ChatOpenAI(
            model=OPENAI_MODEL,
            api_key=OPENAI_API_KEY,
            temperature=0,
        )
        return llm.with_structured_output(Prescription, method="function_calling")

    if provider == "gemini":
        if not GOOGLE_API_KEY:
            raise RuntimeError("GOOGLE_API_KEY is missing from .env")
        llm = ChatGoogleGenerativeAI(
            model=GEMINI_MODEL,
            google_api_key=GOOGLE_API_KEY,
            temperature=0,
        )
        return llm.with_structured_output(Prescription)

    raise ValueError(f"Unknown AI provider: {provider}")


def invoke_structured(prompt, preferred_provider="gemini"):
    # Run the preferred provider first, and fall back if it errors.
    providers = [preferred_provider]
    other = "openai" if preferred_provider == "gemini" else "gemini"
    providers.append(other)
    errors = []

    for provider in providers:
        if provider == "openai" and not OPENAI_API_KEY:
            continue
        if provider == "gemini" and not GOOGLE_API_KEY:
            continue
        try:
            model = get_structured_model(provider)
            result = model.invoke(prompt)
            if isinstance(result, dict):
                result = Prescription(**result)
            if not isinstance(result, Prescription):
                raise TypeError("The AI did not return a valid Prescription object.")
            label = f"ChatGPT ({OPENAI_MODEL})" if provider == "openai" else f"Gemini ({GEMINI_MODEL})"
            return label, provider, result
        except Exception as exc:
            errors.append(f"{provider}: {type(exc).__name__}: {exc}")
            print(f"{provider.capitalize()} request failed: {type(exc).__name__}: {exc}")

    raise RuntimeError("All configured providers failed:\n" + "\n".join(errors))


# ------------------------------------------------------------
# 7. Translate and retry with the OTHER provider if script is wrong
# ------------------------------------------------------------

def translate(source_text, language):
    prompt = TRANSLATE_PROMPT.format(
        language=language,
        missing_marker=LABELS[language]["missing"],
        source_text=source_text,
    )

    # English: prefer OpenAI. Hindi/Odia: prefer Gemini.
    preferred = "openai" if language == "English" else "gemini"
    translated_label, provider, rx = invoke_structured(prompt, preferred)

    # Up to three correction attempts. Try the other provider first
    # when a language/script problem is detected.
    for attempt in range(1, 4):
        if not has_wrong_script(rx, language):
            break

        print(f"Wrong/untranslated script in {language}; correction {attempt}/3...")
        repair_prompt = REPAIR_PROMPT.format(
            language=language,
            missing_marker=LABELS[language]["missing"],
            source_text=source_text,
            current_data=rx.model_dump_json(indent=2),
        )

        correction_provider = "openai" if provider == "gemini" else "gemini"
        try:
            new_label, new_provider, corrected_rx = invoke_structured(
                repair_prompt,
                preferred_provider=correction_provider,
            )
            translated_label = new_label
            provider = new_provider
            rx = corrected_rx
        except Exception as exc:
            print(f"Correction failed: {type(exc).__name__}: {exc}")
            break

    if has_wrong_script(rx, language):
        print(
            f"REVIEW REQUIRED: some {language} values still contain text "
            "in another script. Please verify the generated file."
        )

    return translated_label, rx


# ------------------------------------------------------------
# 8. Translate digits while preserving exact official identifiers
# ------------------------------------------------------------

def localize_digits(text, language):
    if language == "English":
        return text

    digit_map = {
        "Hindi": str.maketrans("0123456789", "०१२३४५६७८९"),
        "Odia": str.maketrans("0123456789", "୦୧୨୩୪୫୬୭୮୯"),
    }[language]

    # Protect identifiers such as P39K106 before translating digits.
    protected = []

    def protect(match):
        protected.append(match.group(0))
        return f"§CODE{chr(65 + len(protected) - 1)}§"

    text = IDENTIFIER_RE.sub(protect, text)
    text = text.translate(digit_map)

    # Restore original IDs with their exact letters and digits.
    for index, code in reversed(list(enumerate(protected))):
        text = text.replace(f"§CODE{chr(65 + index)}§", code)

    return text


# ------------------------------------------------------------
# 9. Format a translation as a readable plain-text prescription
# ------------------------------------------------------------

def render(image_path, language, read_label, translated_label, rx):
    L = LABELS[language]
    divider = "=" * 70
    rule = "-" * 70

    def field(key, value):
        return f"  {L[key]}: {display_value(value, language)}"

    def section(title, lines):
        return [rule, title, rule, *lines, ""]

    header = [
        divider,
        f"  {L['title']}",
        divider,
        f"  Image     : {image_path.name}",
        f"  Language  : {language}",
        f"  Read by   : {read_label}",
        f"  Translated: {translated_label}",
        f"  Generated : {datetime.now():%Y-%m-%d %H:%M:%S}",
        divider,
        "",
    ]

    body = []
    body += section(L["doctor_section"], [field("doctor", rx.doctor), field("clinic", rx.clinic)])
    body += section(L["patient_section"], [
        field("name", rx.patient_name), field("age", rx.patient_age),
        field("gender", rx.patient_gender), field("date", rx.date),
    ])
    body += section(L["condition_section"], [
        field("complaints", rx.complaints), field("diagnosis", rx.diagnosis),
    ])

    tests = [str(v).strip() for v in (rx.tests or []) if str(v).strip() and not is_missing(v)]
    body += section(L["tests_section"], [f"  - {v}" for v in tests] if tests else [f"  {L['none']}"])

    medicine_lines = []
    for index, med in enumerate(rx.medicines or [], start=1):
        med_name = display_value(med.name, language)

        # For English, use the original readable brand name where possible.
        # For Hindi/Odia, do not append the original English name.
        if language == "English":
            original = str(med.name_original or "").strip()
            if original and not is_missing(original) and not re.search(r"[\u0900-\u097F\u0B00-\u0B7F]", original):
                med_name = original

        medicine_lines.extend([
            f"  {index}. {med_name}",
            f"     {L['strength']}: {display_value(med.strength, language)}",
            f"     {L['dose']}: {display_value(med.dose, language)}",
            f"     {L['when_to_take']}: {display_value(med.when_to_take, language)}",
            f"     {L['duration']}: {display_value(med.duration, language)}",
            f"     {L['instructions']}: {display_value(med.instructions, language)}",
            "",
        ])
    body += section(L["medicines_section"], medicine_lines if medicine_lines else [f"  {L['none']}"])

    body += section(L["advice_section"], [field("advice", rx.advice), field("follow_up", rx.follow_up)])

    other = [str(v).strip() for v in (rx.other_details or []) if str(v).strip() and not is_missing(v)]
    body += section(L["other_section"], [f"  - {v}" for v in other] if other else [f"  {L['none']}"])

    # List all missing fields in the appropriate target-language labels.
    missing = []
    required_fields = [
        ("doctor_section", "doctor", rx.doctor),
        ("doctor_section", "clinic", rx.clinic),
        ("patient_section", "name", rx.patient_name),
        ("patient_section", "age", rx.patient_age),
        ("patient_section", "gender", rx.patient_gender),
        ("patient_section", "date", rx.date),
        ("condition_section", "complaints", rx.complaints),
        ("condition_section", "diagnosis", rx.diagnosis),
        ("advice_section", "advice", rx.advice),
        ("advice_section", "follow_up", rx.follow_up),
    ]
    for section_key, field_key, value in required_fields:
        if is_missing(value):
            missing.append(f"  - {L[section_key]} — {L[field_key]}")

    for med in rx.medicines or []:
        name = display_value(med.name, language)
        for key in ("strength", "dose", "when_to_take", "duration", "instructions"):
            if is_missing(getattr(med, key, None)):
                missing.append(f"  - {L['medicines_section']} — {name} — {L[key]}")

    if not tests:
        missing.append(f"  - {L['tests_section']}")

    body += section(L["missing_section"], missing if missing else [f"  {L['none']}"])

    # Translate digits in the prescription body only. Header metadata
    # remains readable and consistent across all generated documents.
    localized_body = localize_digits("\n".join(body).strip(), language)
    return "\n".join(header) + localized_body + "\n"


# ------------------------------------------------------------
# 10. Save output files in All-other-language/
# ------------------------------------------------------------

def save_translation(image_path, language, document):
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    relative = image_path.relative_to(IMAGES_DIR)
    base_name = "__".join(relative.with_suffix("").parts)
    output_path = OUTPUT_DIR / f"{base_name}_{language.lower()}.txt"
    output_path.write_text(document, encoding="utf-8")
    print(f"Saved: {output_path}")


# ------------------------------------------------------------
# 11. Automatically process all images in the images/ directory
# ------------------------------------------------------------

def main():
    if not GOOGLE_API_KEY:
        print("ERROR: GOOGLE_API_KEY is missing from the project-root .env file.")
        return

    if not IMAGES_DIR.is_dir():
        print(f"ERROR: Images folder not found: {IMAGES_DIR}")
        return

    images = sorted(
        [p for p in IMAGES_DIR.rglob("*") if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS],
        key=lambda p: str(p.relative_to(IMAGES_DIR)).lower(),
    )
    if not images:
        print(f"No supported images found in: {IMAGES_DIR}")
        return

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    # Task 2's reader accepts the Gemini client and image path.
    from google import genai
    gemini_client = genai.Client(api_key=GOOGLE_API_KEY)

    successful = 0
    failed = 0

    print("\n" + "=" * 70)
    print("TASK 3: MULTILINGUAL MEDICAL PRESCRIPTION")
    print("=" * 70)
    print(f"OCR model     : Gemini ({OCR_MODEL})")
    print(f"OpenAI model  : {OPENAI_MODEL}")
    print(f"Gemini model  : {GEMINI_MODEL}")
    print(f"Languages     : {', '.join(LANGUAGES)}")
    print(f"Images found  : {len(images)}")
    print(f"Output folder : {OUTPUT_DIR}")
    print("=" * 70)

    for image_no, image_path in enumerate(images, start=1):
        print(f"\n[{image_no}/{len(images)}] Reading: {image_path.name}")

        try:
            extracted_text = read_prescription(gemini_client, image_path)
            read_label = f"Gemini ({OCR_MODEL})"
            if not isinstance(extracted_text, str) or not extracted_text.strip():
                raise ValueError("OCR returned empty text.")
        except Exception as exc:
            print(f"OCR failed: {type(exc).__name__}: {exc}")
            failed += len(LANGUAGES)
            continue

        for language in LANGUAGES:
            print(f"Translating to {language}...")
            try:
                translated_label, rx = translate(extracted_text, language)
                document = render(image_path, language, read_label, translated_label, rx)
                save_translation(image_path, language, document)
                successful += 1
                if has_wrong_script(rx, language):
                    print(f"REVIEW REQUIRED: Check {language} values in the saved file.")
            except Exception as exc:
                print(f"Translation failed for {language}: {type(exc).__name__}: {exc}")
                failed += 1

    print("\n" + "=" * 70)
    print("TASK 3 FINISHED")
    print("=" * 70)
    print(f"Images discovered : {len(images)}")
    print(f"Successful outputs: {successful}")
    print(f"Failed operations : {failed}")
    print(f"Output folder     : {OUTPUT_DIR}")
    print("=" * 70)


if __name__ == "__main__":
    main()