import os
from pathlib import Path

from dotenv import load_dotenv
from openai import OpenAI
from google import genai
from langchain_openai import ChatOpenAI
from langchain_google_genai import ChatGoogleGenerativeAI


# Load API keys from the .env file in the project root.
PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")


def get_openai_models():
    """Return likely text/chat models available to the configured OpenAI account."""
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise ValueError("OPENAI_API_KEY is missing from .env")

    client = OpenAI(api_key=api_key)
    models = client.models.list()

    # Exclude models mainly intended for audio, images, embeddings, or other tasks.
    # This is a practical filter, not a guarantee that every result supports chat.
    excluded = (
        "audio", "tts", "transcribe", "realtime",
        "image", "embedding", "moderation", "whisper",
        "deep-research", "codex",
    )

    return sorted(
        model.id
        for model in models.data
        if model.id.startswith(("gpt-", "chatgpt-", "o1", "o3", "o4"))
        and not any(word in model.id.lower() for word in excluded)
    )


def get_gemini_models():
    """Return Gemini models that report support for content generation."""
    api_key = os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise ValueError("GOOGLE_API_KEY is missing from .env")

    client = genai.Client(api_key=api_key)
    models = client.models.list()

    # Exclude models mainly designed for media generation or non-chat tasks.
    excluded = (
        "tts", "image", "transcribe", "embedding",
        "audio", "computer-use", "robotics",
        "nano-banana", "veo",
    )

    return sorted(
        model.name.removeprefix("models/")
        for model in models
        if "generateContent" in (getattr(model, "supported_actions", None) or [])
        and not any(word in model.name.lower() for word in excluded)
    )


def choose_model(provider, models):
    """Show the available models and return the user's selected model name."""
    if not models:
        print(f"No suitable {provider} models found.")
        return None

    print(f"\n===== AVAILABLE {provider} MODELS =====")
    for number, model in enumerate(models, start=1):
        print(f"{number}. {model}")

    while True:
        choice = input("\nSelect model number (or q to quit): ").strip()

        if choice.lower() == "q":
            return None

        # Menu numbers start at 1, but Python list positions start at 0.
        if choice.isdigit() and 1 <= int(choice) <= len(models):
            return models[int(choice) - 1]

        print("Invalid selection. Enter a number from the list.")


def print_response(content):
    """Print text returned in the common response formats."""
    if isinstance(content, str):
        print(content)
    elif isinstance(content, list):
        for item in content:
            if isinstance(item, dict) and item.get("text"):
                print(item["text"])
            else:
                print(item)
    else:
        print(content)


def main():
    print("\n===== AI QUESTION ASSISTANT =====")
    print("1. OpenAI")
    print("2. Gemini")
    provider_choice = input("\nChoose provider: ").strip()

    try:
        if provider_choice == "1":
            provider = "OpenAI"
            models = get_openai_models()
            selected_model = choose_model(provider, models)
            if selected_model is None:
                return

            llm = ChatOpenAI(
                model=selected_model,
                api_key=os.getenv("OPENAI_API_KEY"),
            )

        elif provider_choice == "2":
            provider = "Gemini"
            models = get_gemini_models()
            selected_model = choose_model(provider, models)
            if selected_model is None:
                return

            llm = ChatGoogleGenerativeAI(
                model=selected_model,
                google_api_key=os.getenv("GOOGLE_API_KEY"),
            )

        else:
            print("Please enter 1 or 2.")
            return

        print(f"\nProvider: {provider}")
        print(f"Selected model: {selected_model}")
        print("\nAsk your questions. Type 'exit' to quit.")

        while True:
            question = input("\nYour question: ").strip()

            if question.lower() in ("exit", "quit"):
                print("Goodbye!")
                break

            if not question:
                print("Please enter a question.")
                continue

            try:
                response = llm.invoke(question)
                print("\n========== AI RESPONSE ==========")
                print_response(response.content)
            except Exception as error:
                # A failed request should not end the interactive question loop.
                print(f"\nRequest failed: {error}")
                print("Check model access, API quota, and billing settings.")

    except Exception as error:
        # Catch setup issues such as API-key, model-listing, or connection errors.
        print(f"\nSetup failed: {error}")


if __name__ == "__main__":
    main()