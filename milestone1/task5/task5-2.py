"""Task 5-2: Upload a document, extract its text with LangChain, and save it."""

import json
import os
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(PROJECT_ROOT / ".env")
HOST, PORT = "127.0.0.1", 8001
MAX_BYTES = 25 * 1024 * 1024
OUTPUT_DIR = PROJECT_ROOT / "File to text"
# Common document types handled by the LangChain loaders below.
SUPPORTED_EXTENSIONS = {
    ".pdf", ".docx", ".doc", ".txt", ".md", ".markdown", ".rtf",
    ".html", ".htm", ".csv", ".tsv", ".json", ".xml", ".yaml", ".yml",
    ".log", ".ini", ".sql", ".ppt", ".pptx", ".xls", ".xlsx", ".odt", ".ods",
}

PAGE = r'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>File to Text | LangChain</title><style>
*{box-sizing:border-box}body{margin:0;padding:32px 16px;background:#f3f5f8;color:#172033;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.card{max-width:850px;margin:22px auto;padding:28px;background:white;border:1px solid #e2e7ef;border-radius:16px;box-shadow:0 8px 28px #14213d0c}
h1{margin:0 0 8px;font-size:1.55rem}.sub{color:#667085;line-height:1.5;margin:0 0 22px}label{display:block;font-weight:600;margin:16px 0 8px}
input[type=file]{width:100%;padding:12px;border:1px solid #ccd4df;border-radius:8px;background:#fff}button{border:0;border-radius:8px;padding:11px 20px;background:#1267c5;color:white;font-size:1rem;cursor:pointer}
button:disabled{background:#98b7dc;cursor:wait}.actions{display:flex;justify-content:flex-end;gap:10px;margin-top:16px}.hint,.meta{font-size:.88rem;color:#667085;margin-top:9px}.message{margin-top:18px;line-height:1.5}.error{color:#b42318}.result{display:none;margin-top:24px;padding-top:20px;border-top:1px solid #e2e7ef}
.output{white-space:pre-wrap;overflow-wrap:anywhere;background:#f7f9fc;border:1px solid #e2e7ef;border-radius:8px;padding:14px;min-height:180px;max-height:550px;overflow:auto;line-height:1.6;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.9rem}
.pill{display:inline-block;background:#edf5ff;color:#1558a6;padding:4px 9px;border-radius:99px;font-size:.82rem}
</style></head><body><main class="card"><h1>📄 File to Text</h1>
<p class="sub">Upload a common document format: PDF, DOC/DOCX, TXT/MD, RTF, HTML, CSV/TSV, JSON, XML, YAML, PPT/PPTX, XLS/XLSX or ODT/ODS. LangChain loaders extract the text without calling an AI model. Text is arranged into readable paragraphs and lines.</p>
<form id="form"><label for="file">Choose a document</label><input id="file" type="file" accept=".pdf,.doc,.docx,.txt,.md,.markdown,.rtf,.html,.htm,.csv,.tsv,.json,.xml,.yaml,.yml,.log,.ini,.sql,.ppt,.pptx,.xls,.xlsx,.odt,.ods" required>
<div class="hint">Maximum file size: 25 MB. The extracted text will be displayed here and saved in your project’s “File to text” folder.</div>
<div class="actions"><button id="submit" type="submit">Extract text</button></div></form>
<div id="message" class="message" role="status"></div><section id="result" class="result"><div id="meta" class="meta"></div><label>Extracted text <span class="pill">LangChain only</span></label>
<div id="output" class="output"></div><div id="saved" class="meta"></div><div class="actions"><button id="download" type="button">Download text</button></div></section>
</main><script>
const form=document.getElementById('form'),fileInput=document.getElementById('file'),button=document.getElementById('submit'),message=document.getElementById('message'),result=document.getElementById('result');let extractedText='';
form.addEventListener('submit',async event=>{event.preventDefault();const file=fileInput.files[0];if(!file)return;if(file.size>25*1024*1024){message.className='message error';message.textContent='Please choose a file smaller than 25 MB.';return;}
button.disabled=true;button.textContent='Extracting…';message.className='message';message.textContent='Reading the document with a LangChain loader…';result.style.display='none';
try{const response=await fetch('/extract',{method:'POST',headers:{'Content-Type':file.type||'application/octet-stream','X-Filename':encodeURIComponent(file.name)},body:file});const data=await response.json();if(!response.ok)throw new Error(data.error||'Text extraction failed.');extractedText=data.text||'';document.getElementById('meta').textContent='Source file: '+data.filename+' · Extracted characters: '+extractedText.length;document.getElementById('output').textContent=extractedText||'(No text was found.)';document.getElementById('saved').textContent='Saved text file: '+data.saved_file;result.style.display='block';message.textContent='Extraction completed successfully.';
}catch(error){message.className='message error';message.textContent=error.message;}finally{button.disabled=false;button.textContent='Extract text';}});
document.getElementById('download').addEventListener('click',()=>{const blob=new Blob([extractedText],{type:'text/plain;charset=utf-8'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='extracted_text.txt';link.click();URL.revokeObjectURL(url);});
</script></body></html>'''


def format_extracted_text(text: str, keep_rows: bool = False) -> str:
    """Clean whitespace and join wrapped lines into readable paragraphs.

    Headings, bullets, numbered items and table-like rows stay on separate lines
    so the extracted text remains easy to follow without changing its meaning.
    """
    import re

    text = text.replace("\r\n", "\n").replace("\r", "\n").replace("\x00", "")
    text = text.replace("\u00a0", " ")
    raw_lines = [re.sub(r"[\t ]+", " ", line).strip() for line in text.split("\n")]

    if keep_rows:
        cleaned = []
        blank_pending = False
        for line in raw_lines:
            if not line:
                blank_pending = True
                continue
            if blank_pending and cleaned:
                cleaned.append("")
            cleaned.append(line)
            blank_pending = False
        return "\n".join(cleaned).strip()

    def is_heading(line: str) -> bool:
        if len(line) > 100:
            return False
        if line.startswith("#") or line.endswith(":"):
            return True
        if re.match(r"^(chapter|section|appendix|part|page)\s+[\w.-]+\b", line, re.I):
            return True
        letters = [ch for ch in line if ch.isalpha()]
        if len(letters) >= 3 and all(ch.isupper() for ch in letters):
            return True
        words = line.split()
        if not (1 <= len(words) <= 8) or line.endswith((".", "!", "?", ";", ",")):
            return False
        small_words = {"and", "or", "the", "of", "to", "in", "for", "on", "with", "a", "an"}
        title_words = [word for word in words if word.lower() not in small_words]
        return bool(title_words) and all(
            word[:1].isupper() and (len(word) == 1 or word[1:].islower())
            for word in title_words
        ) and sum(word[:1].isupper() for word in title_words) >= max(1, len(title_words) - 1)

    def is_list_or_table(line: str) -> bool:
        return bool(
            re.match(r"^(?:[-*•▪◦‣]|\d+[.)]|[A-Za-z][.)])\s+", line)
            or " | " in line
            or "\t" in line
        )

    output = []
    paragraph = []

    def flush_paragraph():
        if paragraph:
            output.append(" ".join(paragraph).strip())
            paragraph.clear()

    for line in raw_lines:
        if not line:
            flush_paragraph()
            if output and output[-1] != "":
                output.append("")
            continue
        if is_heading(line) or is_list_or_table(line):
            flush_paragraph()
            output.append(line)
        else:
            paragraph.append(line)

    flush_paragraph()
    while output and output[-1] == "":
        output.pop()
    return "\n".join(output).strip()


def extract_with_langchain(file_path: Path) -> str:
    """Extract text with LangChain document loaders only; no LLM or model is used."""
    try:
        from langchain_community.document_loaders import (
            BSHTMLLoader,
            Docx2txtLoader,
            PyPDFLoader,
            TextLoader,
            UnstructuredExcelLoader,
            UnstructuredFileLoader,
            UnstructuredPowerPointLoader,
            UnstructuredWordDocumentLoader,
        )
    except ImportError as error:
        raise RuntimeError(
            "LangChain loader packages are missing. Run: python -m pip install -r requirements.txt"
        ) from error

    extension = file_path.suffix.lower()
    if extension == ".pdf":
        loader = PyPDFLoader(str(file_path))
    elif extension == ".docx":
        loader = Docx2txtLoader(str(file_path))
    elif extension == ".doc":
        loader = UnstructuredWordDocumentLoader(str(file_path), mode="elements")
    elif extension in {".txt", ".md", ".markdown", ".csv", ".tsv", ".json", ".xml", ".yaml", ".yml", ".log", ".ini", ".sql"}:
        # TextLoader preserves source rows for data files such as CSV and JSON.
        loader = TextLoader(str(file_path), encoding="utf-8", autodetect_encoding=True)
    elif extension in {".html", ".htm"}:
        loader = BSHTMLLoader(str(file_path), open_encoding="utf-8")
    elif extension in {".ppt", ".pptx"}:
        loader = UnstructuredPowerPointLoader(str(file_path), mode="elements")
    elif extension in {".xls", ".xlsx"}:
        loader = UnstructuredExcelLoader(str(file_path), mode="elements")
    elif extension in {".rtf", ".odt", ".ods"}:
        loader = UnstructuredFileLoader(str(file_path), mode="elements")
    else:
        raise ValueError(f"Unsupported file type: {extension}")

    documents = loader.load()
    sections = []
    row_based_extensions = {".csv", ".tsv", ".json", ".xml", ".yaml", ".yml", ".ini", ".sql"}
    for number, document in enumerate(documents, start=1):
        content = (document.page_content or "").strip()
        if not content:
            continue
        content = format_extracted_text(
            content,
            keep_rows=extension in row_based_extensions,
        )
        if not content:
            continue

        metadata = getattr(document, "metadata", {}) or {}
        page_number = metadata.get("page_number", metadata.get("page"))
        category = metadata.get("category")
        details = []
        if page_number is not None:
            details.append(f"page {page_number}")
        if category:
            details.append(str(category))

        # Add a simple, ordered heading only when the loader returns multiple sections.
        if len(documents) > 1:
            title = f"Section {number}" + (f" ({', '.join(details)})" if details else "")
            sections.append(f"{title}\n{content}")
        else:
            sections.append(content)

    if not sections:
        raise ValueError(
            "No readable text was found. A scanned/image-only PDF may need OCR, which this no-AI text extraction task does not perform."
        )
    return "\n\n".join(sections)


def choose_output_path(filename: str) -> Path:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    stem = Path(filename).stem or "document"
    candidate = OUTPUT_DIR / f"{stem}_extracted.txt"
    index = 2
    while candidate.exists():
        candidate = OUTPUT_DIR / f"{stem}_extracted_{index}.txt"
        index += 1
    return candidate


class Handler(BaseHTTPRequestHandler):
    def send_body(self, status, body, content_type):
        encoded = body.encode("utf-8") if isinstance(body, str) else body
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(encoded)

    def send_json(self, status, data):
        self.send_body(status, json.dumps(data, ensure_ascii=False), "application/json; charset=utf-8")

    def do_GET(self):
        if urlparse(self.path).path == "/":
            self.send_body(200, PAGE, "text/html; charset=utf-8")
        else:
            self.send_body(404, "Not found", "text/plain; charset=utf-8")

    def do_POST(self):
        if urlparse(self.path).path != "/extract":
            self.send_json(404, {"error": "Unknown endpoint."})
            return
        temporary_path = None
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size <= 0:
                self.send_json(400, {"error": "Choose a document first."})
                return
            if size > MAX_BYTES:
                self.send_json(413, {"error": "The document is too large. Maximum size is 25 MB."})
                return

            filename = Path(unquote(self.headers.get("X-Filename", "document.txt"))).name
            extension = Path(filename).suffix.lower()
            if extension not in SUPPORTED_EXTENSIONS:
                self.send_json(415, {"error": "Supported formats: PDF, DOC/DOCX, TXT/MD, RTF, HTML, CSV/TSV, JSON, XML, YAML, PPT/PPTX, XLS/XLSX and ODT/ODS."})
                return
            file_bytes = self.rfile.read(size)
            if not file_bytes:
                self.send_json(400, {"error": "The uploaded file is empty."})
                return

            # Temporary files let LangChain's local document loaders read the upload by path.
            with tempfile.NamedTemporaryFile(prefix="langchain_upload_", suffix=extension, delete=False) as temp_file:
                temporary_path = Path(temp_file.name)
                temp_file.write(file_bytes)

            text = extract_with_langchain(temporary_path)
            output_path = choose_output_path(filename)
            output_path.write_text(
                f"Source file: {filename}\nExtraction method: LangChain document loader (no LLM)\n"
                f"{'=' * 70}\n\n{text}\n",
                encoding="utf-8",
            )
            self.send_json(200, {
                "filename": filename,
                "text": text,
                "saved_file": str(output_path.relative_to(PROJECT_ROOT)),
            })
        except Exception as error:
            message = str(error)
            if "unstructured" in message.lower() or "libreoffice" in message.lower():
                message += " For PPT/PPTX or Excel, check that the unstructured extras and required document tools are installed."
            print(f"Document extraction failed: {message}")
            self.send_json(502, {"error": message})
        finally:
            if temporary_path is not None:
                try:
                    temporary_path.unlink(missing_ok=True)
                except OSError:
                    pass

    def log_message(self, format_string, *args):
        print(f"[{self.log_date_time_string()}] {format_string % args}")


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"LangChain File-to-Text is running at http://{HOST}:{PORT}")
    print(f"Extracted text files will be saved in: {OUTPUT_DIR}")
    print("This app uses document loaders only; it does not call an AI model.")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()