import chromadb
from dotenv import load_dotenv
from google import genai

load_dotenv()
ai = genai.Client()

# 1. Create an in-memory ChromaDB collection
chroma = chromadb.Client()
collection = chroma.create_collection(name="study_notes")


def get_embedding(text: str) -> list[float]:
    res = ai.models.embed_content(
        model="gemini-embedding-001",
        contents=text,
    )
    return res.embeddings[0].values


# 2. Sample chunks (next step: we'll load these from a real PDF!)
chunks = [
    "FastAPI uses Pydantic to validate incoming request JSON automatically.",
    "ChromaDB stores vector embeddings locally for fast semantic similarity search.",
    "RAG reduces AI hallucinations by grounding answers in retrieved documents.",
]

for i, chunk in enumerate(chunks):
    collection.add(
        ids=[f"chunk_{i}"],
        embeddings=[get_embedding(chunk)],
        documents=[chunk],
        metadatas=[{"source": f"page_{i + 1}"}],
    )

# 3. Ask a question (notice it doesn't use the exact word 'Pydantic'!)
question = "How does FastAPI check if user input data is valid?"
query_vector = get_embedding(question)

results = collection.query(query_embeddings=[query_vector], n_results=2)
retrieved_docs = results["documents"][0]
sources = results["metadatas"][0]

# 4. Send retrieved context + question to Gemini
context = "\n".join(retrieved_docs)
prompt = f"""Answer the question using ONLY the context below.
If the answer is not in the context, say "I don't know."

Context:
{context}

Question: {question}"""

answer = ai.models.generate_content(
    model="gemini-3.5-flash-lite",
    contents=prompt,
)

print("Retrieved:", retrieved_docs)
print("Sources:", sources)
print("\nAnswer:", answer.text)