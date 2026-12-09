from dotenv import load_dotenv
from google import genai

# .env file se GEMINI_API_KEY load karta hai
load_dotenv()

client = genai.Client()

response = client.models.generate_content(
    model="gemini-3.5-flash-lite",
    contents="Explain RAG in 2 simple Hinglish lines for a B.Tech student."
)

print(response.text)