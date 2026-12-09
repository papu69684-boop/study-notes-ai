import io
import chromadb
from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel, Field
from pypdf import PdfReader

load_dotenv()
client = genai.Client()

app = FastAPI(title="Study Notes AI API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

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
        end = start + size
        chunks.append(text[start:end])
        start += size - overlap
    return [c.strip() for c in chunks if c.strip()]


class NotesRequest(BaseModel):
    notes: str = Field(min_length=10)


class StudySummary(BaseModel):
    topic: str
    key_points: list[str]
    quiz_question: str


class AskRequest(BaseModel):
    question: str = Field(min_length=3)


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


@app.post("/upload-pdf")
async def upload_pdf(file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Please upload a PDF file.")

    # Reset collection so each uploaded PDF is searched cleanly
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


@app.post("/ask")
def ask_pdf(request: AskRequest):
    try:
        collection = chroma.get_collection(name=COLLECTION_NAME)
    except Exception:
        raise HTTPException(status_code=400, detail="Upload a PDF first.")

    query_vec = get_embedding(request.question)
    results = collection.query(query_embeddings=[query_vec], n_results=3)

    docs = results["documents"][0]
    metas = results["metadatas"][0]
    context = "\n\n".join(
        f"[Page {m['page']}] {d}" for d, m in zip(docs, metas)
    )

    prompt = f"""Answer the question using ONLY the PDF context below.
If the answer is not in the context, say "I couldn't find that in the uploaded PDF."

Context:
{context}

Question: {request.question}"""

    answer = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt,
    )

    pages = sorted({m["page"] for m in metas})
    return {"answer": answer.text, "pages": pages}