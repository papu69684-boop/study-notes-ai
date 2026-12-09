import base64
import io
import sqlite3
import chromadb
from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from google import genai
from google.genai import types
from pydantic import BaseModel, Field
from pypdf import PdfReader

load_dotenv()
client = genai.Client()

app = FastAPI(title="Gemini Clone API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_PATH = "study.db"


def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS study_logs (
                subject TEXT PRIMARY KEY,
                hours REAL NOT NULL DEFAULT 0
            )
            """
        )


init_db()

chroma = chromadb.Client()
COLLECTION_NAME = "pdf_docs"


def get_embedding(text: str) -> list[float]:
    res = client.models.embed_content(
        model="gemini-embedding-001",
        contents=text,
    )
    return res.embeddings[0].values


def chunk_text(text: str, size: int = 500, overlap: int = 50) -> list[str]:
    chunks = []
    start = 0
    while start < len(text):
        chunks.append(text[start : start + size])
        start += size - overlap
    return [c.strip() for c in chunks if c.strip()]


class ChatMessage(BaseModel):
    role: str
    text: str


class StreamChatRequest(BaseModel):
    messages: list[ChatMessage]
    model: str = "gemini-3.5-flash-lite"
    use_pdf: bool = False
    image_base64: str | None = None
    image_mime: str | None = None


class AgentRequest(BaseModel):
    prompt: str = Field(min_length=2)


@app.get("/")
def health_check():
    return {"status": "API is running"}


@app.post("/upload-pdf")
async def upload_pdf(file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Please upload a PDF file.")

    try:
        chroma.delete_collection(name=COLLECTION_NAME)
    except Exception:
        pass
    collection = chroma.create_collection(name=COLLECTION_NAME)

    pdf_bytes = await file.read()
    reader = PdfReader(io.BytesIO(pdf_bytes))

    chunk_id = 0
    for page_num, page in enumerate(reader.pages, start=1):
        text = page.extract_text() or ""
        for chunk in chunk_text(text):
            collection.add(
                ids=[f"chunk_{chunk_id}"],
                embeddings=[get_embedding(chunk)],
                documents=[chunk],
                metadatas=[{"page": page_num}],
            )
            chunk_id += 1

    if chunk_id == 0:
        raise HTTPException(status_code=400, detail="No readable text found in PDF.")

    return {"filename": file.filename, "chunks_indexed": chunk_id}


@app.post("/chat/stream")
def chat_stream(request: StreamChatRequest):
    if not request.messages:
        raise HTTPException(status_code=400, detail="No messages provided.")

    latest_question = request.messages[-1].text

    # Build conversation history context
    history_lines = []
    for m in request.messages[:-1][-8:]:
        speaker = "User" if m.role == "user" else "Assistant"
        history_lines.append(f"{speaker}: {m.text}")
    history_block = "\n".join(history_lines)

    # Optional RAG context from uploaded PDF
    pdf_context = ""
    if request.use_pdf:
        try:
            collection = chroma.get_collection(name=COLLECTION_NAME)
            query_vec = get_embedding(latest_question)
            results = collection.query(query_embeddings=[query_vec], n_results=3)
            docs = results["documents"][0]
            metas = results["metadatas"][0]
            pdf_context = "\n\n".join(
                f"[Page {m['page']}] {d}" for d, m in zip(docs, metas)
            )
        except Exception:
            pdf_context = ""

    prompt_parts = []
    if history_block:
        prompt_parts.append(f"Conversation so far:\n{history_block}")
    if pdf_context:
        prompt_parts.append(
            f"Use this PDF context when answering and cite page numbers:\n{pdf_context}"
        )
    prompt_parts.append(f"User: {latest_question}")
    full_prompt = "\n\n".join(prompt_parts)

    contents: list = [full_prompt]
    if request.image_base64 and request.image_mime:
        img_bytes = base64.b64decode(request.image_base64)
        contents.append(
            types.Part.from_bytes(data=img_bytes, mime_type=request.image_mime)
        )

    def token_generator():
        stream = client.models.generate_content_stream(
            model=request.model,
            contents=contents,
        )
        for chunk in stream:
            if chunk.text:
                yield chunk.text

    return StreamingResponse(token_generator(), media_type="text/plain")


@app.post("/agent")
def run_agent(request: AgentRequest):
    tools_used: list[str] = []

    def get_all_study_logs() -> str:
        """List all subjects and total hours studied from the database."""
        tools_used.append("get_all_study_logs")
        with sqlite3.connect(DB_PATH) as conn:
            rows = conn.execute(
                "SELECT subject, hours FROM study_logs ORDER BY hours DESC"
            ).fetchall()
        if not rows:
            return "No study hours logged yet."
        return ", ".join(f"{subj}: {hrs} hrs" for subj, hrs in rows)

    def add_study_hours(subject: str, hours: float) -> str:
        """Add study hours to a subject in the database and return the new total."""
        tools_used.append(f"add_study_hours({subject}, {hours})")
        clean_subj = subject.strip().title()
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                """
                INSERT INTO study_logs (subject, hours) VALUES (?, ?)
                ON CONFLICT(subject) DO UPDATE SET hours = hours + excluded.hours
                """,
                (clean_subj, hours),
            )
            row = conn.execute(
                "SELECT hours FROM study_logs WHERE subject = ?", (clean_subj,)
            ).fetchone()
        return f"Updated {clean_subj} to {row[0]} total hours."

    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=request.prompt,
        config=types.GenerateContentConfig(
            tools=[get_all_study_logs, add_study_hours],
            temperature=0,
        ),
    )
    return {"answer": response.text, "tools_used": tools_used}