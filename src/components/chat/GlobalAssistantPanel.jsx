
import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Bot, X, Sparkles, Plus, Eraser, Trash2, MessageSquareText } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import ChatPanel from './ChatPanel';
import { formatRelative } from '../../utils/format';

// Stable fallback prevents undefined conversation errors
const EMPTY_CONVERSATIONS = [];

export default function GlobalAssistantPanel() {
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState(null);
  const [showList, setShowList] = useState(false);

  const location = useLocation();

  // Safely retrieve application context
  const app = useApp() || {};

  const {
    conversations: rawConversations,
    createConversation,
    clearConversation,
    deleteConversation
  } = app;

  // Always ensure conversations is an array
  const conversations = Array.isArray(rawConversations)
    ? rawConversations
    : EMPTY_CONVERSATIONS;

  // Don't show on dedicated AI Assistant page
  const hidden = location.pathname === '/assistant';

  // Keyboard shortcut Ctrl+J
  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setOpen(v => !v);
      }

      if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open]);

  // Ensure there's always an active conversation
  useEffect(() => {
    if (!open) return;

    if (conversations.length === 0) {
      if (typeof createConversation === 'function') {
        const c = createConversation();
        if (c?.id) setActiveId(c.id);
      }
      return;
    }

    const activeExists = conversations.some(
      c => c?.id === activeId
    );

    if (!activeExists) {
      const first = conversations.find(c => c?.id);
      if (first) setActiveId(first.id);
    }
  }, [open, conversations, activeId, createConversation]);

  if (hidden) return null;

  const newConv = () => {
    if (typeof createConversation !== 'function') return;

    const c = createConversation();

    if (c?.id) {
      setActiveId(c.id);
      setShowList(false);
    }
  };

  const active = conversations.find(
    c => c?.id === activeId
  );

  return (
    <>
      {/* Floating trigger button */}
      <button
        onClick={() => setOpen(v => !v)}
        title="AI Assistant (Ctrl+J)"
        className={`
          fixed bottom-6 right-6 z-50
          w-12 h-12 rounded-2xl shadow-lg
          flex items-center justify-center
          transition-all duration-200 cursor-pointer
          ${open
            ? 'bg-accent text-white scale-95'
            : 'bg-accent text-white hover:scale-105 hover:shadow-accent/30 hover:shadow-xl'
          }
        `}
      >
        {open ? <X size={18} /> : <Bot size={20} />}

        {!open && (
          <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-success border-2 border-bg" />
        )}
      </button>

      {/* Backdrop (mobile) */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px] lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Slide-in panel */}
      <div
        className={`
          fixed top-0 right-0 z-40 h-full
          w-full sm:w-[380px] lg:w-[420px]
          flex flex-col
          bg-panel border-l border-line shadow-2xl
          transition-transform duration-300 ease-in-out
          ${open ? 'translate-x-0' : 'translate-x-full'}
        `}
      >
        {/* Panel header */}
        <div className="flex items-center gap-2.5 px-4 h-14 border-b border-line shrink-0 bg-panel">
          <div className="w-7 h-7 rounded-lg bg-accent/15 text-accent flex items-center justify-center shrink-0">
            <Sparkles size={14} />
          </div>

          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold truncate">
              {active?.title && active.title !== 'New conversation'
                ? active.title
                : 'DocPilot Assistant'}
            </p>

            <p className="text-[10px] text-ink3">
              {conversations.length} conversation{conversations.length !== 1 ? 's' : ''}
              {' · '}Ctrl+J to toggle
            </p>
          </div>

          {/* History toggle */}
          <button
            onClick={() => setShowList(v => !v)}
            className={`p-1.5 rounded-lg cursor-pointer transition-colors ${showList ? 'bg-accent/10 text-accent' : 'text-ink3 hover:text-ink hover:bg-panel2'}`}
            title="Conversation history"
          >
            <MessageSquareText size={15} />
          </button>

          {/* New conversation */}
          <button
            onClick={newConv}
            className="p-1.5 rounded-lg text-ink3 hover:text-ink hover:bg-panel2 cursor-pointer transition-colors"
            title="New conversation"
          >
            <Plus size={15} />
          </button>

          {/* Clear */}
          {active?.messages?.length > 0 && (
            <button
              onClick={() => clearConversation?.(activeId)}
              className="p-1.5 rounded-lg text-ink3 hover:text-ink hover:bg-panel2 cursor-pointer transition-colors"
              title="Clear conversation"
            >
              <Eraser size={15} />
            </button>
          )}

          {/* Close */}
          <button
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-ink3 hover:text-ink hover:bg-panel2 cursor-pointer transition-colors"
            title="Close"
          >
            <X size={15} />
          </button>
        </div>

        {/* Conversation history */}
        {showList && (
          <div className="border-b border-line bg-panel2/60 max-h-56 overflow-y-auto shrink-0">
            <div className="px-3 py-2">
              <button
                onClick={newConv}
                className="w-full flex items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2 text-[12px] text-ink2 hover:text-ink hover:border-line2 cursor-pointer transition-colors"
              >
                <Plus size={13} /> New conversation
              </button>
            </div>

            {conversations.filter(Boolean).map(c => (
              <div
                key={c.id}
                className={`group flex items-center gap-2 px-3 py-2 cursor-pointer transition-colors ${
                  c.id === activeId ? 'bg-accent/8 text-accent' : 'text-ink2 hover:bg-panel2 hover:text-ink'
                }`}
                onClick={() => {
                  setActiveId(c.id);
                  setShowList(false);
                }}
              >
                <MessageSquareText size={12} className="shrink-0" />

                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium truncate">
                    {c.title || 'New conversation'}
                  </p>

                  <p className="text-[10px] text-ink3">
                    {c.updatedAt ? formatRelative(c.updatedAt) : ''}
                  </p>
                </div>

                <button
                  onClick={e => {
                    e.stopPropagation();
                    deleteConversation?.(c.id);
                    if (c.id === activeId) setActiveId(null);
                  }}
                  className="p-1 rounded opacity-0 group-hover:opacity-100 text-ink3 hover:text-danger cursor-pointer transition-all"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Chat area */}
        {activeId && (
          <ChatPanel
            key={activeId}
            conversationId={activeId}
            documentIds={[]}
            welcomeNote="Ask me anything about your documents. I can summarise, analyse, find risks, extract dates and compare files."
            suggestedPrompts={[
              'Summarise the latest report.',
              'What are the key risks in our documents?',
              'Find information about company policies.',
              'What are the most important dates mentioned?',
            ]}
            className="flex-1 min-h-0"
          />
        )}
      </div>
    </>
  );
}
