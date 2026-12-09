from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()
client = genai.Client()

# Simple in-memory tracker (next step: we'll connect a real SQL database!)
study_log = {
    "Python": 6.5,
    "FastAPI": 4.0,
    "RAG": 2.0,
}


def get_study_hours(subject: str) -> str:
    """Get total hours studied for a given subject."""
    print(f"[TOOL CALLED] get_study_hours(subject={subject!r})")
    hours = study_log.get(subject, 0.0)
    return f"{subject}: {hours} hours"


def add_study_log(subject: str, hours: float) -> str:
    """Add new study hours to a subject and return the updated total."""
    print(f"[TOOL CALLED] add_study_log(subject={subject!r}, hours={hours})")
    study_log[subject] = study_log.get(subject, 0.0) + hours
    return f"Updated {subject} to {study_log[subject]} hours"


prompt = "Check my Python study hours, and also add 1.5 hours to RAG."

response = client.models.generate_content(
    model="gemini-3.5-flash-lite",
    contents=prompt,
    config=types.GenerateContentConfig(
        tools=[get_study_hours, add_study_log],
        temperature=0,
    ),
)

print("\nAI Response:")
print(response.text)