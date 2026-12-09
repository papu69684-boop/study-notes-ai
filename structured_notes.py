from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

load_dotenv()
client = genai.Client()


class StudySummary(BaseModel):
    topic: str = Field(description="Main topic name")
    key_points: list[str] = Field(description="3 short bullet points")
    quiz_question: str = Field(description="One quick practice question")


notes = """
FastAPI is a modern Python web framework for building APIs.
It uses Pydantic for automatic data validation and supports async/await
for handling fast concurrent requests, making it ideal for AI backends.
"""

response = client.models.generate_content(
    model="gemini-3.5-flash-lite",
    contents=f"Summarize these notes:\n{notes}",
    config=types.GenerateContentConfig(
        response_mime_type="application/json",
        response_schema=StudySummary,
    ),
)

result: StudySummary = response.parsed
print("Topic:", result.topic)
print("Key Points:")
for point in result.key_points:
    print("-", point)
print("Quiz:", result.quiz_question)