
from pathlib import Path
from PIL import Image
import pytesseract

pytesseract.pytesseract.tesseract_cmd = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
# Find the project folder
BASE_DIR = Path(__file__).resolve().parent

# Input and output folders
INPUT_DIR = BASE_DIR / "prescriptions"
OUTPUT_DIR = BASE_DIR / "outputs"

# Create outputs folder if it doesn't exist
OUTPUT_DIR.mkdir(exist_ok=True)

# Check these names match your actual image filenames
image_files = [
    "prescription1.png.jpg",
    "prescription2.jpg.png"
]

for filename in image_files:
    image_path = INPUT_DIR / filename

    if not image_path.exists():
        print(f"Image not found: {filename}")
        continue

    try:
        # Open the prescription image
        image = Image.open(image_path)

        # Extract text using OCR
        text = pytesseract.image_to_string(image)

        # Save extracted text
        output_file = OUTPUT_DIR / f"{image_path.stem}.txt"
        output_file.write_text(text, encoding="utf-8")

        print(f"\nProcessed: {filename}")
        print(text)
        print(f"Saved to: {output_file}")

    except Exception as error:
        print(f"Error processing {filename}: {error}")

print("\nPrescription processing completed.")
