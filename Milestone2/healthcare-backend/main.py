
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr
import sqlite3
import hashlib
import secrets
import os
from dotenv import load_dotenv
from google import genai
load_dotenv()

api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    raise RuntimeError("GEMINI_API_KEY not found. Check your .env file.")

client = genai.Client(api_key=api_key)

app = FastAPI(title="MediCareAI Healthcare API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATABASE = "healthcare.db"


def get_connection():
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    return connection


def hash_password(password: str, salt: bytes = None):
    if salt is None:
        salt = secrets.token_bytes(16)

    hashed = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        200000,
    )
    return salt.hex() + ":" + hashed.hex()


def verify_password(password: str, stored_hash: str):
    try:
        salt_hex, expected_hash = stored_hash.split(":")
        actual_hash = hash_password(password, bytes.fromhex(salt_hex))
        return secrets.compare_digest(
            actual_hash.split(":")[1],
            expected_hash,
        )
    except (ValueError, TypeError):
        return False


def initialize_database():
    with get_connection() as connection:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS patients (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                first_name TEXT NOT NULL,
                last_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                gender TEXT NOT NULL,
                medical_condition TEXT DEFAULT '',
                preferred_language TEXT DEFAULT 'English',
                password_hash TEXT NOT NULL
            )
        """)


initialize_database()


class RegisterRequest(BaseModel):
    first_name: str
    last_name: str
    email: EmailStr
    gender: str
    medical_condition: str = ""
    preferred_language: str = "English"
    password: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


def patient_response(row):
    return {
        "id": row["id"],
        "first_name": row["first_name"],
        "last_name": row["last_name"],
        "email": row["email"],
        "gender": row["gender"],
        "medical_condition": row["medical_condition"],
        "preferred_language": row["preferred_language"],
    }


@app.get("/")
def home():
    return {"message": "MediCareAI API is running"}


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.post("/register")
def register(data: RegisterRequest):
    if len(data.password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Password must contain at least 8 characters.",
        )

    if not any(c.isupper() for c in data.password):
        raise HTTPException(
            status_code=400,
            detail="Password must contain an uppercase letter.",
        )

    if not any(c.isdigit() for c in data.password):
        raise HTTPException(
            status_code=400,
            detail="Password must contain a number.",
        )

    if not any(not c.isalnum() for c in data.password):
        raise HTTPException(
            status_code=400,
            detail="Password must contain a special symbol.",
        )

    try:
        with get_connection() as connection:
            cursor = connection.execute("""
                INSERT INTO patients (
                    first_name,
                    last_name,
                    email,
                    gender,
                    medical_condition,
                    preferred_language,
                    password_hash
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (
                data.first_name.strip(),
                data.last_name.strip(),
                str(data.email).lower(),
                data.gender,
                data.medical_condition,
                data.preferred_language,
                hash_password(data.password),
            ))

            patient_id = cursor.lastrowid

            row = connection.execute(
                "SELECT * FROM patients WHERE id = ?",
                (patient_id,),
            ).fetchone()

            return {
                "message": "Account created successfully",
                "patient": patient_response(row),
            }

    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists.",
        )


@app.post("/login")
def login(data: LoginRequest):
    with get_connection() as connection:
        row = connection.execute(
            "SELECT * FROM patients WHERE email = ?",
            (str(data.email).lower(),),
        ).fetchone()

    if row is None or not verify_password(
        data.password,
        row["password_hash"],
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password.",
        )

    return {
        "message": "Login successful",
        "patient": patient_response(row),
    }         
class ChatRequest(BaseModel):
    message: str
    language: str = "English"
@app.post("/chat")
def chat(data: ChatRequest):
    message = data.message.strip()

    if not message:
        raise HTTPException(
            status_code=400,
            detail="Please enter a message."
        )

    prompt = f"""
    You are MediCareAI, a friendly healthcare assistant.

    User's preferred language: {data.language}
    User's question: {message}

    Instructions:
    1. Reply in the user's preferred language.
    2. Use simple, clear language.
    3. Provide general health information only.
    4. Do not diagnose diseases or prescribe medicines.
    5. Recommend consulting a qualified doctor.
    6. For emergency symptoms, advise immediate medical help.
    """

    try:
        response = client.models.generate_content(
            model="gemini-3.8-flash",
            contents=prompt
        )

        if not response.text:
            raise HTTPException(
                status_code=502,
                detail="AI returned an empty response. Please try again."
            )

        return {
            "reply": response.text,
            "language": data.language
        }
    except HTTPException:
        raise

    except Exception as e:
        print("GEMINI ERROR:", repr(e))
        raise HTTPException(
            status_code=502,
            detail=str(e)
        )