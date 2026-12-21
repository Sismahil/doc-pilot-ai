
import React, { useEffect, useRef, useState } from 'react';
import { Bot, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import ChatMessage from './ChatMessage';
import ChatInput from './ChatInput';
import SuggestedPrompts from './SuggestedPrompts';
import LoadingState from '../common/LoadingState';

function TypingIndicator() {
  return (
    <div className="flex gap-2.5">
      <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan/80 to-teal/70 text-[#062031] flex items-center justify-center shrink-0 mt-0.5">
        <Bot size={15} />
      </div>
      <div className="rounded-xl rounded-tl-sm bg-panel border border-line px-4 py-3 flex items-center gap-1.5">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="w-1.5 h-1.5 rounded-full bg-cyan/70 animate-bounce"
            style={{ animationDelay: `${i * 150}ms` }}
          />
        ))}
        <span className="ml-1.5 text-[11px] text-ink2">
          Searching your documents…
        </span>
      </div>
    </div>
  );
}

export default function ChatPanel({
  conversationId,
  documentIds = [],
  attachedDocument = null,
  onClearAttachment,
  onPickAttachment,
  suggestedPrompts = [],
  welcomeNote = 'Ask anything about your documents. I ground every answer in your knowledge library.',
  header,
  initialPrompt = null,
  className = '',
}) {
  const { conversations, sendChatMessage, loading } = useApp();

  const [isTyping, setIsTyping] = useState(false);
  const [sendError, setSendError] = useState(null);

  const scrollRef = useRef(null);
  const initialPromptRef = useRef(initialPrompt);
  const sendRef = useRef(null);

  // Safely normalize conversation data
  const safeConversations = Array.isArray(conversations)
    ? conversations
    : [];

  const conversation = safeConversations.find(
    (c) => c && c.id === conversationId
  );

  const messages = Array.isArray(conversation?.messages)
    ? conversation.messages.filter(
        (m) => m && typeof m === 'object'
      )
    : [];

  // Send message
  const send = async (content) => {
    if (!content || typeof content !== 'string' || !content.trim()) {
      return;
    }

    if (!conversationId) {
      setSendError('No active conversation. Please start a new conversation.');
      return;
    }

    setIsTyping(true);
    setSendError(null);

    try {
      await sendChatMessage(
        conversationId,
        content.trim(),
        Array.isArray(documentIds) ? documentIds : []
      );
    } catch (err) {
      setSendError(
        err?.message || 'The assistant could not be reached.'
      );
    } finally {
      setIsTyping(false);
    }
  };

  sendRef.current = send;

  // Handle initial prompt
  useEffect(() => {
    if (
      loading ||
      !conversationId ||
      !initialPromptRef.current ||
      messages.length > 0
    ) {
      return;
    }

    const prompt = initialPromptRef.current;
    initialPromptRef.current = null;

    sendRef.current?.(prompt);
  }, [conversationId, loading, messages.length]);

  // Auto-scroll to latest message
  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages.length, isTyping]);

  if (loading) {
    return (
      <LoadingState
        label="Loading conversation…"
        rows={2}
        className={className}
      />
    );
  }

  return (
    <div className={`flex flex-col min-h-0 ${className}`}>
      {header}

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3 py-4 space-y-4 min-h-0"
      >
        {messages.length === 0 && !isTyping && (
          <div className="pt-6 pb-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-cyan/20 to-teal/10 border border-cyan/25 flex items-center justify-center glow-cyan">
              <Bot size={22} className="text-cyan" />
            </div>

            <p className="mt-4 text-center text-xs text-ink2 leading-relaxed max-w-[85%] mx-auto">
              {welcomeNote}
            </p>

            {Array.isArray(suggestedPrompts) && suggestedPrompts.length > 0 && (
              <div className="mt-6">
                <p className="mb-2.5 px-1 text-[10px] uppercase tracking-wider text-ink2/70 font-medium flex items-center gap-1.5">
                  <Sparkles size={11} className="text-cyan/70" />
                  Suggested
                </p>

                <SuggestedPrompts
                  prompts={suggestedPrompts}
                  onSelect={send}
                />
              </div>
            )}
          </div>
        )}

        {messages.map((m, index) => (
          <ChatMessage
            key={m.id || `message-${index}`}
            message={m}
            onFollowUp={send}
          />
        ))}

        {isTyping && <TypingIndicator />}

        {sendError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
            {sendError} — your message was not answered. Please try again.
          </div>
        )}
      </div>

      <ChatInput
        onSend={send}
        disabled={isTyping || !conversationId}
        attachedDocument={attachedDocument}
        onClearAttachment={onClearAttachment}
        onPickAttachment={onPickAttachment}
      />
    </div>
  );
}
