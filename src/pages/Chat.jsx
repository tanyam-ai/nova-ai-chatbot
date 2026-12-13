
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "../App.css";
import { signOut } from "firebase/auth";
import { useNavigate } from "react-router-dom";
import { auth } from "../firebase/firebase";

function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  const sendMessage = async () => {
    const text = input.trim();

    if (!text || isLoading) return;

    const updatedMessages = [
      ...messages,
      { role: "user", content: text },
    ];

    setMessages(updatedMessages);
    setInput("");
    setIsLoading(true);

    try {
      const user = auth.currentUser;

      if (!user) {
        throw new Error("Please sign in again.");
      }

      const token = await user.getIdToken();

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          messages: updatedMessages.slice(-20),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Failed to get an AI response."
        );
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.reply,
        },
      ]);
    } catch (error) {
      console.error("Chat error:", error);

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            error.message ||
            "Something went wrong. Please try again.",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const startNewChat = () => {
    setMessages([]);
    setInput("");
  };

  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">✦</div>
          <span>Nova AI</span>
        </div>

        <button className="new-chat-btn" onClick={startNewChat}>
          <span>＋</span> New Chat
        </button>

        <div className="sidebar-section">
          <p className="sidebar-label">WORKSPACE</p>
          <div className="sidebar-item active">
            <span>◈</span> Chat Assistant
          </div>
        </div>

        <div className="sidebar-bottom">
          <div className="user-avatar">U</div>
          <div className="user-info">
            <strong>Your Account</strong>
            <span>Personal workspace</span>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button className="logout-btn" onClick={handleLogout}>
            Logout
          </button>

          <div className="mobile-brand">✦ Nova AI</div>

          <span className="model-label">AI Assistant</span>

          <div className="status">
            <span className="status-dot"></span>
            Ready
          </div>
        </header>

        <section className="chat-area">
          {messages.length === 0 ? (
            <div className="welcome-screen">
              <div className="welcome-icon">✦</div>

              <p className="welcome-subtitle">
                YOUR INTELLIGENT ASSISTANT
              </p>

              <h1>What can I help you with?</h1>

              <p className="welcome-description">
                Ask me anything. Let's explore ideas,
                solve problems and learn something new.
              </p>

              <div className="suggestions">
                <button
                  onClick={() =>
                    setInput("Explain artificial intelligence simply")
                  }
                >
                  <span>✧</span>
                  <div>
                    <strong>Learn something</strong>
                    <small>Explain a complex topic</small>
                  </div>
                </button>

                <button
                  onClick={() =>
                    setInput("Give me some creative project ideas")
                  }
                >
                  <span>◇</span>
                  <div>
                    <strong>Get creative</strong>
                    <small>Explore new ideas</small>
                  </div>
                </button>

                <button
                  onClick={() =>
                    setInput("Help me write a Python program")
                  }
                >
                  <span>⌘</span>
                  <div>
                    <strong>Write some code</strong>
                    <small>Build something useful</small>
                  </div>
                </button>

                <button
                  onClick={() =>
                    setInput("Help me plan my day")
                  }
                >
                  <span>◷</span>
                  <div>
                    <strong>Plan your day</strong>
                    <small>Organize your tasks</small>
                  </div>
                </button>
              </div>
            </div>
          ) : (
            <div className="messages">
              {messages.map((message, index) => (
                <div
                  key={index}
                  className={`message-row ${message.role}`}
                >
                  <div className="message-avatar">
                    {message.role === "user" ? "U" : "✦"}
                  </div>

                  <div className="message-content">
                    <strong>
                      {message.role === "user" ? "You" : "Nova AI"}
                    </strong>

                    <div className="markdown-content">
                      {message.role === "assistant" ? (
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {message.content}
                        </ReactMarkdown>
                      ) : (
                        <p>{message.content}</p>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {isLoading && (
                <div className="message-row assistant">
                  <div className="message-avatar">✦</div>

                  <div className="message-content">
                    <strong>Nova AI</strong>
                    <p>Thinking...</p>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <footer className="chat-footer">
          <form
            className="input-container"
            onSubmit={(event) => {
              event.preventDefault();
              sendMessage();
            }}
          >
            <input
              type="text"
              placeholder="Message Nova AI..."
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />

            <button
              type="submit"
              className="send-btn"
              disabled={!input.trim() || isLoading}
              aria-label="Send message"
            >
              ↑
            </button>
          </form>

          <p className="disclaimer">
            Nova AI can make mistakes. Verify important information.
          </p>
        </footer>
      </main>
    </div>
  );
}

export default App;
