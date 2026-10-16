"""Task 5-1: Browser-based speech-to-text using Sarvam AI."""

import hashlib
import json
import mimetypes
import os
import threading
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

import requests
from dotenv import load_dotenv

# This script is stored in milestone1/task5, so parents[2] is the project root.
PROJECT_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(PROJECT_ROOT / ".env")

SARVAM_URL = "https://api.sarvam.ai/speech-to-text"
SARVAM_MODEL = "saaras:v3"
MAX_BYTES = 5 * 1024 * 1024
HOST, PORT = "127.0.0.1", 8000
LANGUAGES = {
    "unknown": "Auto-detect",
    "en-IN": "English",
    "hi-IN": "Hindi",
    "od-IN": "Odia",
    "te-IN": "Telugu",
}
LANGUAGE_NAMES = {code: name for code, name in LANGUAGES.items() if code != "unknown"}
OUTPUT_DIR = PROJECT_ROOT / "output" / "speech-to-text"

# Support either audio/ or Audio/ because folder names are case-sensitive on some systems.
AUDIO_DIR = PROJECT_ROOT / "audio"
if not AUDIO_DIR.is_dir() and (PROJECT_ROOT / "Audio").is_dir():
    AUDIO_DIR = PROJECT_ROOT / "Audio"
AUDIO_EXTENSIONS = {".wav", ".mp3", ".aac", ".aiff", ".ogg", ".opus", ".flac", ".m4a", ".mp4", ".amr", ".wma", ".webm", ".pcm"}
_transcript_cache = OrderedDict()
_cache_lock = threading.Lock()

PAGE = r'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sarvam Speech to Text</title>
<style>
*{box-sizing:border-box}body{margin:0;padding:32px 16px;background:#f3f5f8;color:#172033;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.card{max-width:680px;margin:28px auto;padding:28px;background:#fff;border:1px solid #e2e7ef;border-radius:16px;box-shadow:0 8px 28px #14213d0c}
h1{font-size:1.55rem;margin:0 0 8px}.sub{color:#667085;margin:0 0 24px;line-height:1.5}label{display:block;font-weight:600;margin:16px 0 8px}
select,input[type=file]{width:100%;padding:11px;border:1px solid #ccd4df;border-radius:8px;background:#fff;font-size:1rem}
button{display:block;margin:18px 0 0 auto;border:0;border-radius:8px;padding:11px 22px;background:#1267c5;color:white;font-size:1rem;cursor:pointer}button:disabled{background:#98b7dc;cursor:wait}
.hint,.meta{color:#667085;font-size:.88rem;margin-top:8px}.message{margin-top:18px;line-height:1.5}.error{color:#b42318}.result{display:none;margin-top:22px;padding-top:18px;border-top:1px solid #e2e7ef}
.transcript{white-space:pre-wrap;overflow-wrap:anywhere;background:#f7f9fc;border:1px solid #e2e7ef;border-radius:8px;padding:14px;min-height:70px;line-height:1.6}
</style></head><body><main class="card">
<h1>🎙️ Speech to Text</h1><p class="sub">Choose one of the audio samples in your project’s audio/ folder, or upload a recording. Sarvam AI transcribes it and detects the spoken language.</p>
<form id="form"><label for="sample">Sample audio from project folder</label><select id="sample"><option value="">Loading audio samples…</option></select>
<div class="hint">Your existing English, Hindi, and Odia recordings can appear here automatically.</div>
<label for="audio">Or upload an audio file</label><input id="audio" type="file" accept="audio/*,.wav,.mp3,.m4a,.flac,.ogg,.webm,.aac,.opus,.amr,.wma,.aiff,.pcm">
<div class="hint">Maximum size: 5 MB. For the quick-transcription API, use a clear recording shorter than 30 seconds.</div>
<label for="language">Spoken language</label><select id="language"><option value="unknown">Auto-detect</option><option value="en-IN">English</option><option value="hi-IN">Hindi</option><option value="od-IN">Odia</option><option value="te-IN">Telugu</option></select>
<button id="submit" type="submit">Convert to text</button></form>
<div id="message" class="message" role="status"></div><section id="result" class="result"><div id="detected" class="meta"></div>
<label>Transcript</label><div id="transcript" class="transcript"></div><div id="saved" class="meta"></div><button id="download" type="button">Download transcript</button></section>
</main><script>
const form=document.getElementById('form'), fileInput=document.getElementById('audio'), sampleSelect=document.getElementById('sample'), button=document.getElementById('submit');
const message=document.getElementById('message'), result=document.getElementById('result');let transcriptText='';
async function loadSamples(){try{const response=await fetch('/audio-list');const data=await response.json();sampleSelect.replaceChildren(new Option('-- Choose a sample audio file --',''));for(const name of data.files||[])sampleSelect.add(new Option(name,name));if(!(data.files||[]).length)sampleSelect.replaceChildren(new Option('No sample audio files found',''));}catch(e){sampleSelect.replaceChildren(new Option('Could not load sample list',''));}}
loadSamples();
form.addEventListener('submit',async event=>{event.preventDefault();const file=fileInput.files[0],sample=sampleSelect.value;const language=document.getElementById('language').value;if(!file&&!sample){message.className='message error';message.textContent='Choose a sample from the audio folder or upload an audio file.';return;}if(file&&file.size>5*1024*1024){message.className='message error';message.textContent='Please choose an audio file smaller than 5 MB.';return;}
button.disabled=true;button.textContent='Transcribing…';message.className='message';message.textContent='Sending audio to Sarvam AI…';result.style.display='none';
try{let response;if(file){response=await fetch('/transcribe',{method:'POST',headers:{'Content-Type':file.type||'application/octet-stream','X-Filename':encodeURIComponent(file.name),'X-Language-Code':language},body:file});}else{response=await fetch('/transcribe-sample',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({filename:sample,language_code:language})});}
const data=await response.json();if(!response.ok)throw new Error(data.error||'Transcription failed.');transcriptText=data.transcript||'';
document.getElementById('detected').textContent='Detected language: '+data.language;document.getElementById('transcript').textContent=transcriptText||'(No speech was detected.)';document.getElementById('saved').textContent='Saved text file: '+data.saved_file;result.style.display='block';message.textContent='Transcription completed.';
}catch(error){message.className='message error';message.textContent=error.message;}finally{button.disabled=false;button.textContent='Convert to text';}});
document.getElementById('download').addEventListener('click',()=>{const blob=new Blob([transcriptText],{type:'text/plain;charset=utf-8'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='transcript.txt';link.click();URL.revokeObjectURL(url);});
</script></body></html>'''


def find_sample_audio_files():
    if not AUDIO_DIR.is_dir():
        return []
    return sorted(
        (path for path in AUDIO_DIR.rglob("*") if path.is_file() and path.suffix.lower() in AUDIO_EXTENSIONS),
        key=lambda path: str(path.relative_to(AUDIO_DIR)).lower(),
    )


def safe_sample_path(relative_name):
    requested = Path(relative_name)
    if requested.is_absolute() or ".." in requested.parts:
        raise ValueError("Invalid sample audio path.")
    candidate = (AUDIO_DIR / requested).resolve()
    try:
        candidate.relative_to(AUDIO_DIR.resolve())
    except ValueError as error:
        raise ValueError("Invalid sample audio path.") from error
    if not candidate.is_file() or candidate.suffix.lower() not in AUDIO_EXTENSIONS:
        raise FileNotFoundError("That sample audio file was not found in the audio folder.")
    return candidate


def speech_to_text(audio_bytes, filename, language_code):
    """Return the transcript and the language code reported by Sarvam."""
    cache_key = (hashlib.sha256(audio_bytes).hexdigest(), language_code)
    with _cache_lock:
        if cache_key in _transcript_cache:
            _transcript_cache.move_to_end(cache_key)
            return _transcript_cache[cache_key]

    api_key = os.getenv("SARVAM_API_KEY")
    if not api_key:
        raise RuntimeError("SARVAM_API_KEY is missing from the project .env file.")
    mime_type = mimetypes.guess_type(filename)[0] or "application/octet-stream"
    response = requests.post(
        SARVAM_URL,
        headers={"api-subscription-key": api_key},
        files={"file": (Path(filename).name, audio_bytes, mime_type)},
        data={"model": SARVAM_MODEL, "language_code": language_code, "mode": "transcribe"},
        timeout=120,
    )
    if response.status_code != 200:
        raise RuntimeError(f"Sarvam error {response.status_code}: {response.text[:300]}")
    result = response.json()
    transcript = result.get("transcript", "").strip()
    detected_code = result.get("language_code") or language_code
    output = (transcript, detected_code)
    with _cache_lock:
        _transcript_cache[cache_key] = output
        _transcript_cache.move_to_end(cache_key)
        if len(_transcript_cache) > 64:
            _transcript_cache.popitem(last=False)
    return output


def save_transcript(filename, requested_code, detected_code, transcript):
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    safe_name = Path(filename).name
    destination = OUTPUT_DIR / f"{Path(safe_name).stem}_transcript.txt"
    destination.write_text(
        f"Source audio: {safe_name}\nModel: {SARVAM_MODEL}\n"
        f"Requested language: {LANGUAGES.get(requested_code, requested_code)}\n"
        f"Detected language: {LANGUAGE_NAMES.get(detected_code, detected_code or 'Unknown')}\n"
        f"{'=' * 60}\n\n{transcript}\n",
        encoding="utf-8",
    )
    return destination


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
        path = urlparse(self.path).path
        if path == "/":
            self.send_body(200, PAGE, "text/html; charset=utf-8")
        elif path == "/audio-list":
            self.send_json(200, {"files": [p.relative_to(AUDIO_DIR).as_posix() for p in find_sample_audio_files()]})
        else:
            self.send_body(404, "Not found", "text/plain; charset=utf-8")

    def _transcribe(self, audio_bytes, filename, language_code):
        if not audio_bytes:
            self.send_json(400, {"error": "The selected audio file is empty."})
            return
        if len(audio_bytes) > MAX_BYTES:
            self.send_json(413, {"error": "Audio file is too large. Maximum size is 5 MB."})
            return
        if language_code not in LANGUAGES:
            self.send_json(400, {"error": "Unsupported language selection."})
            return
        transcript, detected = speech_to_text(audio_bytes, filename, language_code)
        saved = save_transcript(filename, language_code, detected, transcript)
        self.send_json(200, {
            "transcript": transcript,
            "language": LANGUAGE_NAMES.get(detected, detected or "Unknown"),
            "saved_file": str(saved.relative_to(PROJECT_ROOT)),
        })

    def do_POST(self):
        path = urlparse(self.path).path
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size <= 0:
                self.send_json(400, {"error": "Choose an audio file first."})
                return
            if size > MAX_BYTES + 16384:
                self.send_json(413, {"error": "Request is too large. Maximum audio size is 5 MB."})
                return
            body = self.rfile.read(size)
            if path == "/transcribe-sample":
                request_data = json.loads(body.decode("utf-8"))
                sample_path = safe_sample_path(str(request_data.get("filename", "")))
                audio_bytes = sample_path.read_bytes()
                self._transcribe(audio_bytes, sample_path.name, str(request_data.get("language_code", "unknown")))
            elif path == "/transcribe":
                filename = Path(unquote(self.headers.get("X-Filename", "audio.wav"))).name
                language_code = self.headers.get("X-Language-Code", "unknown")
                self._transcribe(body, filename, language_code)
            else:
                self.send_json(404, {"error": "Unknown endpoint."})
        except Exception as error:
            print(f"Speech-to-text failed: {error}")
            self.send_json(502, {"error": str(error)})

    def log_message(self, format_string, *args):
        print(f"[{self.log_date_time_string()}] {format_string % args}")


def main():
    if not os.getenv("SARVAM_API_KEY"):
        print("ERROR: Add SARVAM_API_KEY=your_key to the project-root .env file.")
        return
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"Sarvam speech-to-text ({SARVAM_MODEL}) is running at http://{HOST}:{PORT}")
    print(f"Sample audio folder: {AUDIO_DIR}")
    print(f"Transcripts will be saved in: {OUTPUT_DIR}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()