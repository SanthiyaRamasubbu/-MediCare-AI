
"""SQLite database setup for the AI-Health Care Assistant."""

import sqlite3
from pathlib import Path


# ============================================================
# DATABASE LOCATION
# ============================================================

DATABASE_PATH = Path(__file__).resolve().parent / "patients.sqlite3"


# ============================================================
# DATABASE CONNECTION
# ============================================================

def get_connection():
    """
    Open the SQLite database and return rows as named columns.
    """

    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)

    connection = sqlite3.connect(DATABASE_PATH)

    # Allows:
    # row["id"]
    # row["email"]
    # row["first_name"]
    connection.row_factory = sqlite3.Row

    # Enable foreign-key relationships.
    connection.execute("PRAGMA foreign_keys = ON")

    return connection


# ============================================================
# DATABASE INITIALIZATION
# ============================================================

def init_db():
    """
    Create all required tables and indexes.

    This function is SAFE to run repeatedly.
    Existing patient data, conversations, messages,
    documents and reminders are not deleted.
    """

    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)

    with get_connection() as connection:

        # ====================================================
        # PATIENTS
        # ====================================================

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS patients (
                id INTEGER PRIMARY KEY AUTOINCREMENT,

                first_name TEXT NOT NULL,

                last_name TEXT NOT NULL,

                email TEXT NOT NULL
                    COLLATE NOCASE UNIQUE,

                gender TEXT NOT NULL
                    CHECK (gender IN ('male', 'female', 'other')),

                medical_condition TEXT,

                password_hash TEXT NOT NULL,

                created_at TEXT NOT NULL
                    DEFAULT (datetime('now'))
            )
            """
        )

        # Faster email lookup during login.
        connection.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_patients_email
            ON patients(email)
            """
        )

        # ====================================================
        # CONVERSATIONS
        # ====================================================

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS conversations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,

                patient_id INTEGER NOT NULL,

                title TEXT NOT NULL
                    DEFAULT 'New chat',

                is_pinned INTEGER NOT NULL
                    DEFAULT 0
                    CHECK (is_pinned IN (0, 1)),

                created_at TEXT NOT NULL
                    DEFAULT (datetime('now')),

                updated_at TEXT NOT NULL
                    DEFAULT (datetime('now')),

                FOREIGN KEY (patient_id)
                    REFERENCES patients(id)
                    ON DELETE CASCADE
            )
            """
        )

        # ----------------------------------------------------
        # Migration:
        # Older databases may not have is_pinned.
        # ----------------------------------------------------

        conversation_columns = {
            row["name"]
            for row in connection.execute(
                "PRAGMA table_info(conversations)"
            ).fetchall()
        }

        if "is_pinned" not in conversation_columns:
            connection.execute(
                """
                ALTER TABLE conversations
                ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0
                """
            )

        # Normal conversation ordering.
        connection.execute(
            """
            CREATE INDEX IF NOT EXISTS
            idx_conversations_patient_updated
            ON conversations(
                patient_id,
                updated_at DESC,
                id DESC
            )
            """
        )

        # Pinned conversations appear first.
        connection.execute(
            """
            CREATE INDEX IF NOT EXISTS
            idx_conversations_patient_pinned_updated
            ON conversations(
                patient_id,
                is_pinned DESC,
                updated_at DESC,
                id DESC
            )
            """
        )

        # ====================================================
        # MESSAGES
        # ====================================================

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,

                conversation_id INTEGER NOT NULL,

                role TEXT NOT NULL
                    CHECK (role IN ('user', 'assistant')),

                content TEXT NOT NULL,

                created_at TEXT NOT NULL
                    DEFAULT (datetime('now')),

                FOREIGN KEY (conversation_id)
                    REFERENCES conversations(id)
                    ON DELETE CASCADE
            )
            """
        )

        connection.execute(
            """
            CREATE INDEX IF NOT EXISTS
            idx_messages_conversation_id
            ON messages(conversation_id, id)
            """
        )

        # ====================================================
        # DOCUMENTS / PRESCRIPTIONS / UPLOADED FILES
        # ====================================================

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS documents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,

                patient_id INTEGER NOT NULL,

                conversation_id INTEGER,

                original_name TEXT NOT NULL,

                stored_path TEXT NOT NULL,

                content_type TEXT NOT NULL,

                extension TEXT NOT NULL,

                size_bytes INTEGER NOT NULL
                    DEFAULT 0,

                extracted_text TEXT NOT NULL
                    DEFAULT '',

                summary TEXT NOT NULL
                    DEFAULT '',

                processing_status TEXT NOT NULL
                    DEFAULT 'pending'
                    CHECK (
                        processing_status IN (
                            'pending',
                            'processing',
                            'completed',
                            'partial',
                            'failed'
                        )
                    ),

                processing_error TEXT NOT NULL
                    DEFAULT '',

                processing_language TEXT NOT NULL
                    DEFAULT 'en',

                processed_at TEXT,

                created_at TEXT NOT NULL
                    DEFAULT (datetime('now')),

                FOREIGN KEY (patient_id)
                    REFERENCES patients(id)
                    ON DELETE CASCADE,

                FOREIGN KEY (conversation_id)
                    REFERENCES conversations(id)
                    ON DELETE SET NULL
            )
            """
        )

        # ----------------------------------------------------
        # Migration for older document tables
        # ----------------------------------------------------

        document_columns = {
            row["name"]
            for row in connection.execute(
                "PRAGMA table_info(documents)"
            ).fetchall()
        }

        migration_columns = {
            "summary":
                "TEXT NOT NULL DEFAULT ''",

            "processing_status":
                "TEXT NOT NULL DEFAULT 'pending'",

            "processing_error":
                "TEXT NOT NULL DEFAULT ''",

            "processing_language":
                "TEXT NOT NULL DEFAULT 'en'",

            "processed_at":
                "TEXT",
        }

        for column_name, column_definition in migration_columns.items():

            if column_name not in document_columns:

                connection.execute(
                    f"""
                    ALTER TABLE documents
                    ADD COLUMN {column_name}
                    {column_definition}
                    """
                )

        # Faster document listing.
        connection.execute(
            """
            CREATE INDEX IF NOT EXISTS
            idx_documents_patient_created
            ON documents(
                patient_id,
                created_at DESC,
                id DESC
            )
            """
        )

        # Faster background-processing polling.
        connection.execute(
            """
            CREATE INDEX IF NOT EXISTS
            idx_documents_processing_status
            ON documents(
                processing_status,
                id
            )
            """
        )

        # ====================================================
        # REMINDERS
        # ====================================================

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS reminders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,

                patient_id INTEGER NOT NULL,

                title TEXT NOT NULL,

                notes TEXT NOT NULL
                    DEFAULT '',

                due_at TEXT NOT NULL,

                is_done INTEGER NOT NULL
                    DEFAULT 0
                    CHECK (is_done IN (0, 1)),

                created_at TEXT NOT NULL
                    DEFAULT (datetime('now')),

                FOREIGN KEY (patient_id)
                    REFERENCES patients(id)
                    ON DELETE CASCADE
            )
            """
        )

        connection.execute(
            """
            CREATE INDEX IF NOT EXISTS
            idx_reminders_patient_due
            ON reminders(
                patient_id,
                due_at,
                id
            )
            """
        )

    print("Database initialized successfully.")

    print(
        "Tables ready: "
        "patients, conversations, messages, "
        "documents (with background-processing metadata), "
        "reminders."
    )

    print(f"Database location: {DATABASE_PATH}")


# ============================================================
# RUN DATABASE INITIALIZATION DIRECTLY
# ============================================================

if __name__ == "__main__":
    init_db()