from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

load_dotenv()
client = genai.Client()

app = FastAPI(title="Study Notes AI API")

# Allows a React frontend (on another port) to call this backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class NotesRequest(BaseModel):
    notes: str = Field(min_length=10, description="Study notes to summarize")


class StudySummary(BaseModel):
    topic: str = Field(description="Main topic name")
    key_points: list[str] = Field(description="3 short bullet points")
    quiz_question: str = Field(description="One quick practice question")


@app.get("/")
def health_check():
    return {"status": "API is running"}


@app.post("/summarize", response_model=StudySummary)
def summarize_notes(request: NotesRequest):
    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=f"Summarize these notes:\n{request.notes}",
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=StudySummary,
        ),
    )
    return response.parsed