import { useRef, useState } from "react";
import "./App.css";

const API_BASE = "http://127.0.0.1:8000";

export default function App() {
  const [mode, setMode] = useState("rag"); // "rag" or "summarize"
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const [pdfName, setPdfName] = useState("");
  const [chunksCount, setChunksCount] = useState(0);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  async function handlePdfUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);
    setUploading(true);

    try {
      const res = await fetch(`${API_BASE}/upload-pdf`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Upload failed");

      setPdfName(data.filename);
      setChunksCount(data.chunks_indexed);
      setMode("rag");
      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text: `Indexed "${data.filename}" (${data.chunks_indexed} chunks). Ask me anything about this PDF!`,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "ai", text: `Upload error: ${err.message}`, isError: true },
      ]);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleSend(e, overrideText = null) {
    if (e) e.preventDefault();
    const text = (overrideText ?? input).trim();
    if (!text || loading) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", text }]);
    setLoading(true);

    try {
      if (mode === "summarize") {
        if (text.length < 10) {
          throw new Error("Please enter at least 10 characters to summarize.");
        }
        const res = await fetch(`${API_BASE}/summarize`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notes: text }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Summarization failed");

        setMessages((prev) => [...prev, { role: "ai", summary: data }]);
      } else {
        const res = await fetch(`${API_BASE}/ask`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: text }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Upload a PDF first using the + button.");

        setMessages((prev) => [
          ...prev,
          { role: "ai", text: data.answer, pages: data.pages },
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "ai", text: err.message, isError: true },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app-shell">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <span className="sparkle">✦</span>
          <span>Study Notes AI</span>
        </div>

        <button
          type="button"
          className="new-chat-btn"
          onClick={() => setMessages([])}
        >
          + New Chat
        </button>

        <div className="nav-section">
          <p className="nav-label">Mode</p>
          <button
            type="button"
            className={mode === "rag" ? "nav-item active" : "nav-item"}
            onClick={() => setMode("rag")}
          >
            📄 PDF Q&amp;A (RAG)
          </button>
          <button
            type="button"
            className={mode === "summarize" ? "nav-item active" : "nav-item"}
            onClick={() => setMode("summarize")}
          >
            ✨ Summarize Notes
          </button>
        </div>

        {pdfName && (
          <div className="pdf-status">
            <span className="pdf-dot" />
            <div>
              <div className="pdf-title">{pdfName}</div>
              <div className="pdf-sub">{chunksCount} chunks indexed</div>
            </div>
          </div>
        )}
      </aside>

      {/* Main Chat Area */}
      <section className="chat-main">
        <div className="chat-scroll">
          {messages.length === 0 ? (
            <div className="welcome">
              <h1>
                <span className="gradient-text">Hello, Study Partner</span>
              </h1>
              <p>
                {mode === "rag"
                  ? "Click + below to upload a PDF, then ask any question about it."
                  : "Paste any study paragraph below to get key points and a quick quiz."}
              </p>
              <div className="chips">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                >
                  + Upload a PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("summarize");
                    handleSend(
                      null,
                      "Transformers use self-attention to process words in parallel, making Large Language Models fast and accurate."
                    );
                  }}
                >
                  Try Summarizer Example
                </button>
              </div>
            </div>
          ) : (
            <div className="message-list">
              {messages.map((msg, idx) => (
                <div key={idx} className={`msg-row ${msg.role}`}>
                  {msg.role === "ai" && <div className="ai-avatar">✦</div>}
                  <div className={`msg-bubble ${msg.isError ? "error-bubble" : ""}`}>
                    {msg.summary ? (
                      <div className="summary-card">
                        <span className="topic-pill">{msg.summary.topic}</span>
                        <ul>
                          {msg.summary.key_points.map((pt, i) => (
                            <li key={i}>{pt}</li>
                          ))}
                        </ul>
                        <div className="quiz-line">
                          <strong>Quiz:</strong> {msg.summary.quiz_question}
                        </div>
                      </div>
                    ) : (
                      <>
                        <p>{msg.text}</p>
                        {msg.pages && msg.pages.length > 0 && (
                          <div className="source-pills">
                            {msg.pages.map((p) => (
                              <span key={p} className="source-pill">
                                Page {p}
                              </span>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="msg-row ai">
                  <div className="ai-avatar">✦</div>
                  <div className="msg-bubble thinking">Thinking...</div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Floating Gemini-style Prompt Bar */}
        <div className="composer-wrap">
          <form className="composer" onSubmit={handleSend}>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf"
              hidden
              onChange={handlePdfUpload}
            />
            <button
              type="button"
              className="attach-btn"
              title="Upload PDF"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? "…" : "+"}
            </button>
            <input
              type="text"
              className="prompt-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                mode === "rag"
                  ? "Ask a question about your PDF..."
                  : "Paste study notes to summarize..."
              }
            />
            <button
              type="submit"
              className="send-btn"
              disabled={loading || !input.trim()}
            >
              ↑
            </button>
          </form>
          <p className="disclaimer">
            Powered by FastAPI + Gemini + ChromaDB
          </p>
        </div>
      </section>
    </div>
  );
}