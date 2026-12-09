# Study Notes AI (Full-Stack GenAI Workspace)

A full-stack **Gemini-inspired AI assistant** built with **React**, **FastAPI**, **Google Gemini API**, **ChromaDB**, and **SQLite**. Designed to run smoothly on a standard laptop without a dedicated GPU.

## Key Features

- **Real-Time Streaming Chat:** Word-by-word `StreamingResponse` from FastAPI with Markdown & syntax-highlighted code blocks (including one-click Copy).
- **PDF Q&A (RAG):** Upload PDFs (`pypdf`), chunk and embed text (`gemini-embedding-001`), index locally in **ChromaDB**, and answer questions grounded in retrieved context with page references.
- **Multimodal Vision:** Attach images in chat so Gemini can analyze diagrams, screenshots, and handwritten notes.
- **Tool-Calling Study Agent (SQLite):** Natural language agent powered by Gemini function calling that logs and queries real study hours in a local `study.db` SQLite database.
- **Voice Input & Output:** Built-in browser Speech-to-Text (`🎤`) and Text-to-Speech (`🔊`) using the Web Speech API.
- **Gemini-Style UI:** Collapsible sidebar, `localStorage` chat history, Dark/Light theme toggle, and prompt starter cards.

## Tech Stack

- **Frontend:** React (Vite), `lucide-react`, `react-markdown`, CSS3
- **Backend:** Python, FastAPI, Uvicorn, Pydantic
- **AI & Data:** Google GenAI SDK (`gemini-3.5-flash-lite`, `gemini-embedding-001`), ChromaDB, `pypdf`, SQLite

## Run Locally

### 1. Backend (FastAPI)

```bash
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt