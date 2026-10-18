
import os
from dotenv import load_dotenv
from openai import OpenAI
from google import genai

from langchain_core.prompts import ChatPromptTemplate
from langchain_openai import ChatOpenAI
from langchain_google_genai import ChatGoogleGenerativeAI

# Load API keys from .env
load_dotenv()

openai_key = os.getenv("OPENAI_API_KEY")
google_key = os.getenv("GOOGLE_API_KEY")

if not openai_key or not google_key:
    raise ValueError("Please add both API keys to your .env file")

# List OpenAI models
print("\n--- OpenAI Models ---")

openai_client = OpenAI(api_key=openai_key)

try:
    for model in openai_client.models.list().data:
        print(model.id)
except Exception as error:
    print("OpenAI model listing failed:", error)

# List Gemini models
print("\n--- Gemini Models ---")

google_client = genai.Client(api_key=google_key)

try:
    for model in google_client.models.list():
        print(model.name)
except Exception as error:
    print("Gemini model listing failed:", error)

# Create the prompt
prompt = ChatPromptTemplate.from_template(
    "Explain this topic in simple language: {query}"
)

query = (
    "Why is it important to understand the dosage "
    "and instructions written on a medical prescription?"
)

# Ask ChatGPT using LangChain
print("\n--- ChatGPT Response ---")

try:
    chatgpt = ChatOpenAI(
        model="gpt-4o-mini",
        api_key=openai_key,
        temperature=0
    )

    chain = prompt | chatgpt
    result = chain.invoke({"query": query})
    print(result.content)

except Exception as error:
    print("ChatGPT request failed:", error)

# Ask Gemini using LangChain
print("\n--- Gemini Response ---")

try:
    gemini = ChatGoogleGenerativeAI(
        model="gemini-3.1-flash-lite",
        google_api_key=google_key,
        temperature=0
    )

    chain = prompt | gemini
    result = chain.invoke({"query": query})
    print(result.content)

except Exception as error:
    print("Gemini request failed:", error)
