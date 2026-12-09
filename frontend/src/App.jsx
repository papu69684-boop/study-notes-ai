import { useState } from "react";
import "./App.css";

export default function App() {
  const [notes, setNotes] = useState("");
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSummarize(e) {
    e.preventDefault();
    setError("");
    setSummary(null);

    if (notes.trim().length < 10) {
      setError("Please enter at least 10 characters of study notes.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("http://127.0.0.1:8000/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes }),
      });

      if (!res.ok) {
        throw new Error(`Server error: ${res.status}`);
      }

      const data = await res.json();
      setSummary(data);
    } catch (err) {
      setError(err.message || "Could not connect to FastAPI backend.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="container">
      <header className="header">
        <h1>Study Notes AI</h1>
        <p>React Frontend + FastAPI + Gemini</p>
      </header>

      <form onSubmit={handleSummarize} className="card">
        <label htmlFor="notes">Paste your study notes</label>
        <textarea
          id="notes"
          rows={5}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Paste a paragraph from your textbook or lecture..."
        />
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={loading}>
          {loading ? "Summarizing..." : "Summarize Notes"}
        </button>
      </form>

      {summary && (
        <section className="card result">
          <span className="badge">Topic</span>
          <h2>{summary.topic}</h2>

          <h3>Key Points</h3>
          <ul>
            {summary.key_points.map((point, index) => (
              <li key={index}>{point}</li>
            ))}
          </ul>

          <div className="quiz-box">
            <strong>Quick Quiz:</strong> {summary.quiz_question}
          </div>
        </section>
      )}
    </main>
  );
}