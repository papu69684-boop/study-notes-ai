import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  ArrowUp,
  Bot,
  Check,
  Code2,
  Copy,
  FileText,
  Image as ImageIcon,
  Menu,
  Mic,
  Moon,
  Plus,
  RotateCcw,
  Sparkles,
  SquarePen,
  Sun,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import "./App.css";

// const API_BASE = "http://127.0.0.1:8000";
// const HISTORY_KEY = "gemini_clone_history_v1";
const API_BASE = import.meta.env.VITE_API_BASE || "[http://127.0.0.1:8000](http://127.0.0.1:8000)";

function newSession() {
  return { id: Date.now().toString(), title: "New chat", messages: [] };
}

function CodeBlock({ className, children }) {
  const [copied, setCopied] = useState(false);
  const codeText = String(children).replace(/\n$/, "");
  const isBlock = Boolean(className) || codeText.includes("\n");

  if (!isBlock) {
    return <code className="inline-code">{children}</code>;
  }

  const lang = (className || "").replace("language-", "") || "code";
  return (
    <div className="code-wrap">
      <div className="code-header">
        <span>{lang}</span>
        <button
          type="button"
          className="copy-code-btn"
          onClick={() => {
            navigator.clipboard.writeText(codeText);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre>
        <code>{codeText}</code>
      </pre>
    </div>
  );
}

export default function App() {
  const [sessions, setSessions] = useState(() => {
    try {
      const saved = localStorage.getItem(HISTORY_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [newSession()];
  });

  const [activeId, setActiveId] = useState(() => sessions[0].id);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [theme, setTheme] = useState("dark");
  const [mode, setMode] = useState("chat"); // "chat" | "agent"
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);

  // Attachments
  const [pdfName, setPdfName] = useState("");
  const [imagePreview, setImagePreview] = useState(null);
  const pdfInputRef = useRef(null);
  const imgInputRef = useRef(null);
  const chatEndRef = useRef(null);

  // Voice
  const [listening, setListening] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const recRef = useRef(null);

  const activeSession =
    sessions.find((s) => s.id === activeId) || sessions[0];
  const messages = activeSession?.messages || [];

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(sessions));
    } catch {}
  }, [sessions]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  function updateSession(updater) {
    setSessions((prev) =>
      prev.map((s) => (s.id === activeSession.id ? updater(s) : s))
    );
  }

  function speak(text) {
    if (!("speechSynthesis" in window) || !text) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.02;
    window.speechSynthesis.speak(u);
  }

  function handleNewChat() {
    const fresh = newSession();
    setSessions((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setImagePreview(null);
  }

  function handleDeleteChat(id, e) {
    e.stopPropagation();
    setSessions((prev) => {
      const rest = prev.filter((s) => s.id !== id);
      if (rest.length === 0) {
        const fresh = newSession();
        setActiveId(fresh.id);
        return [fresh];
      }
      if (id === activeSession.id) setActiveId(rest[0].id);
      return rest;
    });
  }

  function handleImageSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      const base64 = String(dataUrl).split(",")[1];
      setImagePreview({ url: dataUrl, base64, mime: file.type, name: file.name });
    };
    reader.readAsDataURL(file);
    setPlusMenuOpen(false);
    e.target.value = "";
  }

  async function handlePdfUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPlusMenuOpen(false);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch(`${API_BASE}/upload-pdf`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Upload failed");
      setPdfName(data.filename);
      setMode("chat");
      updateSession((s) => ({
        ...s,
        messages: [
          ...s.messages,
          {
            role: "ai",
            text: `Indexed **${data.filename}** (${data.chunks_indexed} chunks). Ask me anything from this PDF!`,
          },
        ],
      }));
    } catch (err) {
      updateSession((s) => ({
        ...s,
        messages: [...s.messages, { role: "ai", text: err.message, isError: true }],
      }));
    }
    e.target.value = "";
  }

  function toggleMic() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (ev) => {
      const text = ev.results[0][0].transcript;
      setInput(text);
      sendMessage(null, text);
    };
    recRef.current = rec;
    rec.start();
  }

  async function sendMessage(e, overrideText = null) {
    if (e) e.preventDefault();
    const text = (overrideText ?? input).trim();
    if (!text || streaming) return;

    const attachedImg = imagePreview;
    setInput("");
    setImagePreview(null);
    setStreaming(true);

    const userMsg = {
      role: "user",
      text,
      imageUrl: attachedImg?.url || null,
    };

    const nextMessages = [...messages, userMsg];
    updateSession((s) => ({
      ...s,
      title:
        s.title === "New chat"
          ? text.slice(0, 30) + (text.length > 30 ? "..." : "")
          : s.title,
      messages: [...nextMessages, { role: "ai", text: "" }],
    }));

    try {
      if (mode === "agent") {
        const res = await fetch(`${API_BASE}/agent`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: text }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Agent error");

        updateSession((s) => {
          const copy = [...s.messages];
          copy[copy.length - 1] = {
            role: "ai",
            text: data.answer,
            toolsUsed: data.tools_used,
          };
          return { ...s, messages: copy };
        });
        if (autoSpeak) speak(data.answer);
      } else {
        const res = await fetch(`${API_BASE}/chat/stream`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
            use_pdf: Boolean(pdfName),
            image_base64: attachedImg?.base64 || null,
            image_mime: attachedImg?.mime || null,
          }),
        });

        if (!res.ok || !res.body) throw new Error("Streaming failed");

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          accumulated += decoder.decode(value, { stream: true });
          const currentText = accumulated;
          updateSession((s) => {
            const copy = [...s.messages];
            copy[copy.length - 1] = { role: "ai", text: currentText };
            return { ...s, messages: copy };
          });
        }
        if (autoSpeak) speak(accumulated);
      }
    } catch (err) {
      updateSession((s) => {
        const copy = [...s.messages];
        copy[copy.length - 1] = { role: "ai", text: err.message, isError: true };
        return { ...s, messages: copy };
      });
    } finally {
      setStreaming(false);
    }
  }

  return (
    <div className="shell">
      <aside className={`sidebar ${sidebarOpen ? "open" : "collapsed"}`}>
        <div className="sidebar-top">
          <button
            type="button"
            className="icon-circle"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            title="Toggle menu"
          >
            <Menu size={20} />
          </button>
        </div>

        <button type="button" className="new-chat" onClick={handleNewChat}>
          <SquarePen size={18} />
          {sidebarOpen && <span>New chat</span>}
        </button>

        {sidebarOpen && (
          <div className="sidebar-scroll">
            <p className="section-label">Recent</p>
            {sessions.map((s) => (
              <div
                key={s.id}
                className={`recent-item ${s.id === activeSession.id ? "active" : ""}`}
                onClick={() => setActiveId(s.id)}
              >
                <span className="recent-title">{s.title}</span>
                <button
                  type="button"
                  className="trash-btn"
                  onClick={(e) => handleDeleteChat(s.id, e)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="sidebar-bottom">
          <button
            type="button"
            className="nav-pill"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            {sidebarOpen && <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>}
          </button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="model-switcher">
            <Sparkles size={18} className="gemini-star" />
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="model-select"
            >
              <option value="chat">Gemini 3.5 Flash Lite (Chat &amp; RAG)</option>
              <option value="agent">Study Agent (SQL Tools)</option>
            </select>
          </div>

          <div className="topbar-right">
            {pdfName && (
              <span className="active-pdf">
                <FileText size={14} /> {pdfName}
                <button type="button" onClick={() => setPdfName("")}>
                  <X size={12} />
                </button>
              </span>
            )}
            <button
              type="button"
              className={`icon-circle ${autoSpeak ? "accent" : ""}`}
              title="Toggle auto-speak"
              onClick={() => {
                if (autoSpeak) window.speechSynthesis?.cancel();
                setAutoSpeak(!autoSpeak);
              }}
            >
              {autoSpeak ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
          </div>
        </header>

        <div className="chat-viewport">
          {messages.length === 0 ? (
            <div className="hero">
              <h1 className="hero-title">Hello, Study Partner</h1>
              <p className="hero-sub">How can I help you learn or build today?</p>
              <div className="starter-grid">
                <button
                  type="button"
                  className="starter-card"
                  onClick={() => sendMessage(null, "Explain RAG architecture with a Python diagram")}
                >
                  <Code2 size={18} />
                  <span>Explain RAG with Python examples</span>
                </button>
                <button
                  type="button"
                  className="starter-card"
                  onClick={() => pdfInputRef.current?.click()}
                >
                  <FileText size={18} />
                  <span>Upload a PDF and ask questions</span>
                </button>
                <button
                  type="button"
                  className="starter-card"
                  onClick={() => {
                    setMode("agent");
                    sendMessage(null, "Log 2 hours for FastAPI and show my total hours");
                  }}
                >
                  <Bot size={18} />
                  <span>Log study hours with SQL Agent</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="thread">
              {messages.map((msg, i) => (
                <div key={i} className={`turn ${msg.role}`}>
                  {msg.role === "ai" && (
                    <div className="ai-badge">
                      <Sparkles size={16} />
                    </div>
                  )}
                  <div className={`turn-body ${msg.isError ? "err" : ""}`}>
                    {msg.imageUrl && (
                      <img src={msg.imageUrl} alt="Upload" className="chat-img" />
                    )}
                    {msg.role === "user" ? (
                      <p className="user-text">{msg.text}</p>
                    ) : msg.text ? (
                      <ReactMarkdown components={{ code: CodeBlock }}>
                        {msg.text}
                      </ReactMarkdown>
                    ) : (
                      <div className="dots">
                        <span />
                        <span />
                        <span />
                      </div>
                    )}

                    {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                      <div className="tool-row">
                        {msg.toolsUsed.map((t, idx) => (
                          <span key={idx} className="tool-chip">
                            ⚡ {t}
                          </span>
                        ))}
                      </div>
                    )}

                    {msg.role === "ai" && msg.text && !streaming && (
                      <div className="action-bar">
                        <button
                          type="button"
                          title="Copy"
                          onClick={() => {
                            navigator.clipboard.writeText(msg.text);
                            setCopiedIdx(i);
                            setTimeout(() => setCopiedIdx(null), 1500);
                          }}
                        >
                          {copiedIdx === i ? <Check size={15} /> : <Copy size={15} />}
                        </button>
                        <button type="button" title="Listen" onClick={() => speak(msg.text)}>
                          <Volume2 size={15} />
                        </button>
                        <button
                          type="button"
                          title="Regenerate"
                          onClick={() => {
                            const lastUser = [...messages]
                              .slice(0, i)
                              .reverse()
                              .find((m) => m.role === "user");
                            if (lastUser) sendMessage(null, lastUser.text);
                          }}
                        >
                          <RotateCcw size={15} />
                        </button>
                        <button type="button" title="Good response">
                          <ThumbsUp size={15} />
                        </button>
                        <button type="button" title="Bad response">
                          <ThumbsDown size={15} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
          )}
        </div>

        <div className="composer-container">
          {imagePreview && (
            <div className="preview-bar">
              <img src={imagePreview.url} alt="Preview" />
              <span>{imagePreview.name}</span>
              <button type="button" onClick={() => setImagePreview(null)}>
                <X size={14} />
              </button>
            </div>
          )}

          <form className="pill-composer" onSubmit={sendMessage}>
            <div className="plus-wrap">
              <button
                type="button"
                className="icon-circle"
                onClick={() => setPlusMenuOpen(!plusMenuOpen)}
                title="Attach file"
              >
                <Plus size={20} />
              </button>
              {plusMenuOpen && (
                <div className="plus-menu">
                  <button type="button" onClick={() => imgInputRef.current?.click()}>
                    <ImageIcon size={16} /> Upload Image (Vision)
                  </button>
                  <button type="button" onClick={() => pdfInputRef.current?.click()}>
                    <FileText size={16} /> Upload PDF (RAG)
                  </button>
                </div>
              )}
            </div>

            <input ref={imgInputRef} type="file" accept="image/*" hidden onChange={handleImageSelect} />
            <input ref={pdfInputRef} type="file" accept="application/pdf" hidden onChange={handlePdfUpload} />

            <input
              type="text"
              className="pill-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                listening
                  ? "Listening..."
                  : mode === "agent"
                  ? "Ask Study Agent to log or check hours..."
                  : "Ask Gemini anything..."
              }
            />

            <button
              type="button"
              className={`icon-circle ${listening ? "listening" : ""}`}
              onClick={toggleMic}
              title="Voice input"
            >
              <Mic size={19} />
            </button>

            <button
              type="submit"
              className="send-circle"
              disabled={streaming || !input.trim()}
            >
              <ArrowUp size={19} />
            </button>
          </form>
          <p className="footnote">Gemini Clone • Built with React, FastAPI &amp; Gemini API</p>
        </div>
      </main>
    </div>
  );
}