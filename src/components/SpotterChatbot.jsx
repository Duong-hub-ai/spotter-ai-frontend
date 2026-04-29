import { useMemo, useState } from "react";
import { askSpotterChatbot } from "../api/tripsApi";

export default function SpotterChatbot() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Hi, I am Spotter AI assistant. Ask me about HOS rules, logs, and trip planning.",
    },
  ]);

  const apiHistory = useMemo(
    () => messages.map((message) => ({ role: message.role, content: message.content })),
    [messages]
  );

  async function sendMessage() {
    const question = input.trim();
    if (!question || loading) return;

    const userMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: question,
    };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    try {
      const data = await askSpotterChatbot({
        message: question,
        history: apiHistory,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: data.reply || "I could not generate a response.",
        },
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-error-${Date.now()}`,
          role: "assistant",
          content:
            error.response?.data?.error ||
            "Chat service is unavailable. Please verify the backend PDF chatbot setup.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function onInputKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  }

  return (
    <div className="fixed bottom-3 right-3 z-50 sm:bottom-5 sm:right-5">
      {open && (
        <div className="mb-3 flex h-[70vh] w-[calc(100vw-1.5rem)] max-w-[360px] flex-col overflow-hidden rounded-2xl border border-cyan-300/30 bg-white shadow-2xl sm:h-[520px] sm:w-[360px]">
          <div className="flex items-center justify-between bg-[#0A122A] px-4 py-3 text-white">
            <div>
              <div className="text-sm font-bold">Spotter AI</div>
              <div className="text-xs text-cyan-200">FMCSA PDF Assistant</div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="rounded-md px-2 py-1 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              Close
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`max-w-[90%] rounded-xl px-3 py-2 text-sm shadow-sm ${
                  message.role === "user"
                    ? "ml-auto bg-[#0A122A] text-white"
                    : "bg-white text-slate-800"
                }`}
              >
                {message.content}
              </div>
            ))}
            {loading && (
              <div className="max-w-[90%] rounded-xl bg-white px-3 py-2 text-sm text-slate-500 shadow-sm">
                Spotter AI is typing...
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 bg-white p-3">
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={onInputKeyDown}
              rows={2}
              placeholder="Ask about HOS, logs, or trip rules..."
              className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-300/40"
            />
            <button
              onClick={sendMessage}
              disabled={loading || !input.trim()}
              className="mt-2 w-full rounded-lg bg-[#0A122A] px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Sending..." : "Send"}
            </button>
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-2 rounded-full bg-[#0A122A] px-3 py-2.5 text-xs font-semibold text-white shadow-xl shadow-black/35 transition hover:bg-[#10204a] sm:px-4 sm:py-3 sm:text-sm"
      >
        <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
        Spotter AI Chat
      </button>
    </div>
  );
}
