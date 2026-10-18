
from pathlib import Path

from langchain_community.document_loaders import (
    PyPDFLoader,
    Docx2txtLoader,
    TextLoader,
    UnstructuredPowerPointLoader,
)

BASE_DIR = Path(__file__).resolve().parent
DOCS_DIR = BASE_DIR / "documents"
OUTPUT_DIR = BASE_DIR / "outputs" / "extracted_documents"

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

for file_path in DOCS_DIR.iterdir():
    suffix = file_path.suffix.lower()

    try:
        if suffix == ".pdf":
            loader = PyPDFLoader(str(file_path))
        elif suffix == ".docx":
            loader = Docx2txtLoader(str(file_path))
        elif suffix == ".txt":
            loader = TextLoader(str(file_path), encoding="utf-8")
        elif suffix == ".pptx":
            loader = UnstructuredPowerPointLoader(str(file_path))
        else:
            continue

        documents = loader.load()
        extracted_text = "\n\n".join(
            document.page_content for document in documents
        )

        output_file = OUTPUT_DIR / f"{file_path.stem}_{suffix[1:]}_extracted.txt"
        output_file.write_text(extracted_text, encoding="utf-8")

        print(f"Success: {file_path.name} -> {output_file.name}")

    except Exception as error:
        print(f"Error reading {file_path.name}: {error}")
