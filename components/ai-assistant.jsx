
"use client";

import { useState, useSyncExternalStore } from "react";
import { askFinanceAI } from "@/actions/ai-chat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// Keep the server and initial client snapshots identical.
// The component becomes visible after hydration.
const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export default function AIAssistant() {
  const mounted = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot
  );

  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);

  const ask = async () => {
    const trimmedQuestion = question.trim();

    if (!trimmedQuestion || loading) return;

    try {
      setLoading(true);
      setAnswer("");

      const response = await askFinanceAI(trimmedQuestion);
      setAnswer(response || "I couldn't generate a response.");
    } catch (error) {
      console.error("Spendora AI request failed:", error);
      setAnswer("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const startVoiceInput = () => {
    if (!mounted) return;

    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      window.alert("Voice input is not supported in this browser.");
      return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setQuestion(transcript);
    };

    recognition.onerror = (event) => {
      console.error("Voice recognition error:", event.error);
    };

    try {
      recognition.start();
    } catch (error) {
      console.error("Unable to start voice recognition:", error);
    }
  };

  // Server render and initial client render both return null.
  if (!mounted) return null;

  return (
    <>
      {/* Floating AI Button */}
      <button
        type="button"
        onClick={() => setOpen((previous) => !previous)}
        className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-purple-600 text-lg text-white shadow-lg transition-all duration-300 hover:scale-110 hover:shadow-2xl animate-pulse"
        aria-label={open ? "Close Spendora AI" : "Open Spendora AI"}
        aria-expanded={open}
      >
        {open ? "×" : "AI"}
      </button>

      {/* Chat Window */}
      {open && (
        <div
          className="fixed bottom-24 right-6 z-50 flex w-[calc(100vw-3rem)] max-w-80 flex-col gap-3 rounded-xl border bg-background p-4 shadow-xl"
          role="dialog"
          aria-label="Spendora AI Assistant"
        >
          <div className="flex items-center justify-between">
            <div className="font-semibold">
              Spendora AI
            </div>

            <span className="text-xs text-muted-foreground">
              Financial assistant
            </span>
          </div>

          <Input
            placeholder="Ask about your finances..."
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                ask();
              }
            }}
          />

          <div className="flex gap-2">
            <Button
              onClick={ask}
              disabled={!question.trim() || loading}
              className="flex-1"
            >
              {loading ? "Thinking..." : "Ask"}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={startVoiceInput}
              aria-label="Use voice input"
            >
              &#127908;
            </Button>
          </div>

          {answer && (
            <div className="max-h-48 overflow-y-auto rounded-lg bg-muted p-3">
              <p className="text-sm leading-relaxed">
                {answer}
              </p>
            </div>
          )}
        </div>
      )}
    </>
  );
}
