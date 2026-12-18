"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { AssistantEvent } from "@/lib/assistant/run";
import type { ToolName } from "@/lib/assistant/tools";
import { Markdown } from "./markdown";

export type ChatMessage = { role: "user" | "assistant"; text: string; tools: ToolName[] };
export type ChatLabels = {
  placeholder: string;
  send: string;
  stop: string;
  thinking: string;
  usedTools: string;
  disclaimer: string;
  suggestionsTitle: string;
  suggestions: string[];
  tools: Record<ToolName, string>;
  errors: Record<"auth" | "no_key" | "service" | "failed", string>;
};

export function Chat({ locale, threadId, initialMessages, labels }: { locale: Locale; threadId: string | null; initialMessages: ChatMessage[]; labels: ChatLabels }) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [activeTool, setActiveTool] = useState<ToolName | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const updateLast = (change: (message: ChatMessage) => ChatMessage) =>
    setMessages((current) => [...current.slice(0, -1), change(current[current.length - 1])]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || pending) return;
    setError(null);
    setInput("");
    setPending(true);
    setMessages((current) => [...current, { role: "user", text: message, tools: [] }, { role: "assistant", text: "", tools: [] }]);
    const controller = new AbortController();
    abortRef.current = controller;
    let newThread: string | null = null;
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId, message, locale }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const body = (await response.json().catch(() => null)) as { error?: keyof ChatLabels["errors"] } | null;
        setError(labels.errors[body?.error ?? "failed"] ?? labels.errors.failed);
        setMessages((current) => current.slice(0, -2));
        setInput(message);
        return;
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        let newline: number;
        while ((newline = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 1);
          if (!line) continue;
          const event = JSON.parse(line) as AssistantEvent;
          if (event.type === "thread" && event.id !== threadId) {
            newThread = event.id;
          } else if (event.type === "text") {
            setActiveTool(null);
            updateLast((last) => ({ ...last, text: last.text + event.delta }));
          } else if (event.type === "tool") {
            setActiveTool(event.name);
            updateLast((last) => ({ ...last, tools: last.tools.includes(event.name) ? last.tools : [...last.tools, event.name] }));
          } else if (event.type === "error") {
            setError(labels.errors[event.code]);
          }
        }
      }
    } catch (caught) {
      if (!(caught instanceof DOMException && caught.name === "AbortError")) setError(labels.errors.failed);
    } finally {
      setPending(false);
      setActiveTool(null);
      abortRef.current = null;
      setMessages((current) => (current.at(-1)?.role === "assistant" && !current.at(-1)?.text ? current.slice(0, -1) : current));
      if (newThread) {
        // Open the saved conversation and leave this page empty for the next new one (Next keeps the
        // previous page's state around for back navigation)
        const id = newThread;
        startTransition(() => {
          router.replace(`/${locale}/assistant/${id}`);
          setMessages([]);
        });
      }
    }
  }

  return (
    <div className="flex min-h-[60vh] flex-col rounded-lg border border-slate-200 bg-white">
      <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
        {messages.length === 0 && (
          <div className="space-y-3 py-6">
            <p className="text-sm text-slate-600">{labels.suggestionsTitle}</p>
            <div className="flex flex-wrap gap-2">
              {labels.suggestions.map((suggestion) => (
                <button key={suggestion} type="button" onClick={() => send(suggestion)} className="rounded-full border border-slate-300 px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50">
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((message, index) =>
          message.role === "user" ? (
            <div key={index} className="flex justify-end">
              <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-indigo-600 px-4 py-2 text-sm text-white">{message.text}</p>
            </div>
          ) : (
            <div key={index} className="max-w-[92%] space-y-1">
              {message.text ? (
                <div className="rounded-2xl rounded-bl-sm bg-slate-100 px-4 py-2 text-sm leading-relaxed text-slate-900">
                  <Markdown text={message.text} />
                </div>
              ) : null}
              {pending && index === messages.length - 1 && (
                <p className="text-xs text-slate-500" role="status">
                  {activeTool ? labels.tools[activeTool] : !message.text ? labels.thinking : null}
                </p>
              )}
              {message.tools.length > 0 && !(pending && index === messages.length - 1) && (
                <p className="text-xs text-slate-400">
                  {labels.usedTools}: {message.tools.map((tool) => labels.tools[tool].replace(/…$/, "")).join(", ")}
                </p>
              )}
            </div>
          ),
        )}
        <div ref={endRef} />
      </div>
      {error && (
        <p role="alert" className="border-t border-slate-100 px-4 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <form
        className="flex items-end gap-2 border-t border-slate-200 p-3"
        onSubmit={(event) => {
          event.preventDefault();
          send(input);
        }}
      >
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              send(input);
            }
          }}
          rows={2}
          maxLength={4000}
          placeholder={labels.placeholder}
          aria-label={labels.placeholder}
          className="min-h-11 flex-1 resize-none rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        {pending ? (
          <button type="button" onClick={() => abortRef.current?.abort()} className="rounded-md bg-white px-4 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">
            {labels.stop}
          </button>
        ) : (
          <button type="submit" disabled={!input.trim()} className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50">
            {labels.send}
          </button>
        )}
      </form>
      <p className="px-4 pb-3 text-xs text-slate-400">{labels.disclaimer}</p>
    </div>
  );
}
