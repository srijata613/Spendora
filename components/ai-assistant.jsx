
"use client";

import { useState, useSyncExternalStore } from "react";
import {
  getAIConversations,
  getAIConversationMessages,
  sendAIMessage,
  deleteAIConversation,
} from "@/actions/ai-chat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  MessageSquare,
  Plus,
  History,
  ArrowLeft,
  Sparkles,
  Trash2,
} from "lucide-react";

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
  const [historyOpen, setHistoryOpen] = useState(false);

  const [conversationId, setConversationId] =
    useState(null);

  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);

  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] =
    useState(false);
  const [loadingConversation, setLoadingConversation] =
    useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [truncatedHistory, setTruncatedHistory] =
    useState(false);

  async function loadConversations() {
    setLoadingHistory(true);

    try {
      const result = await getAIConversations();
      setConversations(result || []);
    } catch (error) {
      console.error(
        "Could not load AI conversations:",
        error
      );

      toast.error("Could not load conversation history.");
    } finally {
      setLoadingHistory(false);
    }
  }

  function handleToggleAssistant() {
    const nextOpen = !open;
    setOpen(nextOpen);

    if (nextOpen) {
      loadConversations();
    }
  }

  function handleNewConversation() {
    setConversationId(null);
    setMessages([]);
    setQuestion("");
    setTruncatedHistory(false);
    setHistoryOpen(false);
  }

  async function handleSelectConversation(id) {
    if (loadingConversation) return;

    setLoadingConversation(true);

    try {
      const result =
        await getAIConversationMessages(id);

      if (!result?.success) {
        throw new Error("Could not load conversation.");
      }

      setConversationId(id);
      setMessages(result.messages || []);
      setTruncatedHistory(
        Boolean(result.truncated)
      );
      setHistoryOpen(false);
    } catch (error) {
      console.error(
        "Could not open AI conversation:",
        error
      );

      toast.error(
        error.message || "Could not open conversation."
      );
    } finally {
      setLoadingConversation(false);
    }
  }

  async function handleDeleteConversation(id) {
    if (deletingId) return;

    const confirmed = window.confirm(
      "Delete this conversation and all its messages? This cannot be undone."
    );

    if (!confirmed) return;

    setDeletingId(id);

    try {
      const result = await deleteAIConversation(id);

      if (!result?.success) {
        throw new Error("Could not delete conversation.");
      }

      setConversations((previous) =>
        previous.filter(
          (conversation) => conversation.id !== id
        )
      );

      if (conversationId === id) {
        setConversationId(null);
        setMessages([]);
        setTruncatedHistory(false);
        setHistoryOpen(false);
      }

      toast.success("Conversation deleted.");
      await loadConversations();
    } catch (error) {
      toast.error(
        error.message || "Could not delete conversation."
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSend() {
    const content = question.trim();

    if (!content || loading) return;

    setLoading(true);
    setQuestion("");

    try {
      const result = await sendAIMessage({
        conversationId,
        content,
      });

      if (!result?.success) {
        setQuestion(content);

        throw new Error(
          result?.message || "Could not send message."
        );
      }

      setConversationId(result.conversationId);

      setMessages((previous) => [
        ...previous,
        result.userMessage,
        result.assistantMessage,
      ]);

      setTruncatedHistory(false);
      await loadConversations();
    } catch (error) {
      console.error(
        "Spendora AI message failed:",
        error
      );

      toast.error(
        error.message || "Something went wrong. Try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function startVoiceInput() {
    if (!mounted) return;

    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      toast.error(
        "Voice input is not supported in this browser."
      );
      return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript =
        event.results[0][0].transcript;

      setQuestion(transcript);
    };

    recognition.onerror = (event) => {
      console.error(
        "Voice recognition error:",
        event.error
      );

      toast.error("Voice input could not be completed.");
    };

    try {
      recognition.start();
    } catch (error) {
      console.error(
        "Unable to start voice recognition:",
        error
      );

      toast.error("Unable to start voice input.");
    }
  }

  if (!mounted) return null;

  return (
    <>
      <button
        type="button"
        onClick={handleToggleAssistant}
        className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-purple-600 text-white shadow-lg transition-all duration-300 hover:scale-105 hover:shadow-xl"
        aria-label={
          open
            ? "Close Spendora AI"
            : "Open Spendora AI"
        }
        aria-expanded={open}
      >
        {open ? (
          <span className="text-2xl">×</span>
        ) : (
          <span className="text-sm font-bold">AI</span>
        )}
      </button>

      {open && (
        <section
          className="fixed bottom-24 right-4 z-50 flex h-[min(600px,calc(100vh-8rem))] w-[calc(100vw-2rem)] max-w-105 flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl sm:right-6"
          role="dialog"
          aria-label="Spendora AI Assistant"
        >
          <header className="flex items-center justify-between gap-3 border-b p-4">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-600/10 text-purple-600">
                <Sparkles className="h-5 w-5" />
              </div>

              <div className="min-w-0">
                <h2 className="font-semibold">
                  Spendora AI
                </h2>

                <p className="text-xs text-muted-foreground">
                  Your personal finance assistant
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleNewConversation}
                aria-label="New conversation"
                title="New conversation"
              >
                <Plus className="h-4 w-4" />
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() =>
                  setHistoryOpen((value) => !value)
                }
                aria-label="Conversation history"
                title="Conversation history"
              >
                {historyOpen ? (
                  <ArrowLeft className="h-4 w-4" />
                ) : (
                  <History className="h-4 w-4" />
                )}
              </Button>
            </div>
          </header>

          {historyOpen ? (
            <div className="flex-1 overflow-y-auto p-3">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  Conversation history
                </h3>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleNewConversation}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  New
                </Button>
              </div>

              {loadingHistory ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Loading conversations...
                </p>
              ) : conversations.length === 0 ? (
                <div className="py-10 text-center">
                  <MessageSquare className="mx-auto mb-2 h-7 w-7 text-muted-foreground" />

                  <p className="text-sm font-medium">
                    No saved conversations yet
                  </p>

                  <p className="mt-1 text-xs text-muted-foreground">
                    Your conversations will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {conversations.map((conversation) => (
                    <div
                      key={conversation.id}
                      className={`flex items-center gap-1 rounded-xl border p-2 ${
                        conversation.id === conversationId
                          ? "border-primary bg-muted/50"
                          : "border-border"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          handleSelectConversation(
                            conversation.id
                          )
                        }
                        disabled={loadingConversation}
                        className="min-w-0 flex-1 rounded-lg p-1 text-left hover:bg-muted disabled:opacity-50"
                      >
                        <p className="truncate text-sm font-medium">
                          {conversation.title}
                        </p>

                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {conversation.lastMessage ||
                            "No messages"}
                        </p>
                      </button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="shrink-0 text-muted-foreground hover:text-red-500"
                        disabled={
                          deletingId === conversation.id
                        }
                        onClick={() =>
                          handleDeleteConversation(
                            conversation.id
                          )
                        }
                        aria-label={`Delete ${conversation.title}`}
                        title="Delete conversation"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              <div
                className="flex-1 space-y-3 overflow-y-auto p-4"
                aria-live="polite"
                role="log"
              >
                {truncatedHistory && (
                  <p className="text-center text-xs text-muted-foreground">
                    Showing the most recent 200 messages in
                    this conversation.
                  </p>
                )}

                {messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-600/10 text-purple-600">
                      <Sparkles className="h-6 w-6" />
                    </div>

                    <h3 className="font-semibold">
                      What would you like to know?
                    </h3>

                    <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                      Ask about your recorded spending, income,
                      budgets, account balances, recurring
                      payments or debt.
                    </p>

                    <p className="mt-4 text-xs text-muted-foreground">
                      Conversations are saved to your account.
                    </p>
                  </div>
                ) : (
                  messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${
                        message.role === "USER"
                          ? "justify-end"
                          : "justify-start"
                      }`}
                    >
                      <div
                        className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-relaxed ${
                          message.role === "USER"
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-foreground"
                        }`}
                      >
                        {message.content}
                      </div>
                    </div>
                  ))
                )}

                {loading && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl bg-muted px-3 py-2 text-sm text-muted-foreground">
                      Checking your financial data...
                    </div>
                  </div>
                )}
              </div>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  handleSend();
                }}
                className="space-y-2 border-t p-3"
              >
                <Input
                  placeholder="Ask about your finances..."
                  value={question}
                  onChange={(event) =>
                    setQuestion(event.target.value)
                  }
                  maxLength={1000}
                  disabled={loading}
                />

                <div className="flex gap-2">
                  <Button
                    type="submit"
                    className="flex-1"
                    disabled={
                      !question.trim() || loading
                    }
                  >
                    {loading ? "Thinking..." : "Send"}
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={startVoiceInput}
                    disabled={loading}
                    aria-label="Use voice input"
                  >
                    🎤
                  </Button>
                </div>
              </form>
            </>
          )}
        </section>
      )}
    </>
  );
}
