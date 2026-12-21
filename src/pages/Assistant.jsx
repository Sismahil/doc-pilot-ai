
import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Plus, MessageSquareText, Bot, Trash2, Eraser, Menu, FileText, X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import ChatPanel from '../components/chat/ChatPanel';
import Button from '../components/common/Button';
import { formatRelative } from '../utils/format';
import { mockDocuments } from '../data/mockDocuments';

const SUGGESTED = [
  'Summarise the latest uploaded report.',
  "What are our company's main policies?",
  'Identify potential risks in a proposal.',
  'Compare two business documents.',
  'Find all references to a particular topic.',
];

const WELCOME =
  "Hello! I'm DocPilot Assistant. I can help you explore your documents, find information, summarise reports, compare files and uncover important insights.";

export default function Assistant() {
  const {
    conversations,
    createConversation,
    clearConversation,
    deleteConversation,
  } = useApp();

  const safeConversations = Array.isArray(conversations)
    ? conversations
    : [];

  const location = useLocation();
  const navigate = useNavigate();

  const [activeId, setActiveId] = useState(null);
  const [listOpen, setListOpen] = useState(false);
  const [attachDoc, setAttachDoc] = useState(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [initialPrompt, setInitialPrompt] = useState(
    location.state?.prompt || null
  );

  const active = safeConversations.find((c) => c.id === activeId);

  const activeMessages = Array.isArray(active?.messages)
    ? active.messages
    : [];

  const readyDocs = Array.isArray(mockDocuments)
    ? mockDocuments.filter((d) => d.status === 'ready')
    : [];

  // Ensure there is always an active conversation.
  useEffect(() => {
    if (safeConversations.length === 0) {
      const conv = createConversation();
      setActiveId(conv.id);
    } else if (
      !activeId ||
      !safeConversations.find((c) => c.id === activeId)
    ) {
      setActiveId(safeConversations[0].id);
    }
  }, [safeConversations, activeId, createConversation]);

  // Route a pending prompt into a new conversation.
  useEffect(() => {
    if (!initialPrompt) return;

    const conv = createConversation();
    setActiveId(conv.id);

    navigate('/assistant', {
      replace: true,
      state: {},
    });

    // Initial prompt is consumed by ChatPanel.
  }, [initialPrompt, createConversation, navigate]);

  const newConversation = () => {
    const conv = createConversation(
      attachDoc ? [attachDoc.id] : []
    );

    setActiveId(conv.id);
    setListOpen(false);
  };

  return (
    <div className="flex h-full min-h-0">

      {/* Conversation sidebar */}
      <div
        className={`${
          listOpen ? 'flex' : 'hidden md:flex'
        } w-full md:w-64 shrink-0 flex-col border-r border-line bg-sidebar/60 md:flex`}
      >
        <div className="flex items-center justify-between px-3 py-3 border-b border-line">
          <p className="text-[10px] uppercase tracking-wider text-ink2/70 font-medium px-1">
            Conversations
          </p>

          <button
            onClick={() => setListOpen(false)}
            className="md:hidden p-1 rounded text-ink2 hover:text-ink cursor-pointer"
            aria-label="Close conversation list"
          >
            <X size={14} />
          </button>
        </div>

        <div className="p-2.5">
          <Button
            className="w-full"
            size="sm"
            onClick={newConversation}
          >
            <Plus size={13} /> New conversation
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-1">
          {safeConversations.map((c) => {
            const messageCount = Array.isArray(c?.messages)
              ? c.messages.length
              : 0;

            return (
              <div
                key={c.id}
                className={`group flex items-center gap-2 rounded-lg px-2.5 py-2 cursor-pointer transition-colors ${
                  c.id === activeId
                    ? 'bg-cyan/10 border border-cyan/25'
                    : 'border border-transparent hover:bg-panel2/70'
                }`}
                onClick={() => {
                  setActiveId(c.id);
                  setListOpen(false);
                }}
              >
                <MessageSquareText
                  size={13}
                  className={
                    c.id === activeId
                      ? 'text-cyan shrink-0'
                      : 'text-ink2/70 shrink-0'
                  }
                />

                <div className="min-w-0 flex-1">
                  <p
                    className={`text-xs truncate ${
                      c.id === activeId ? 'text-cyan' : 'text-ink2'
                    }`}
                  >
                    {c.title || 'New conversation'}
                  </p>

                  <p className="text-[9px] text-ink2/60 mt-0.5">
                    {messageCount} messages · {formatRelative(c.updatedAt)}
                  </p>
                </div>

                {messageCount > 0 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      clearConversation(c.id);
                    }}
                    className="p-1 rounded text-ink2/50 hover:text-ink cursor-pointer"
                    title="Clear messages"
                  >
                    <Eraser size={11} />
                  </button>
                )}

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteConversation(c.id);
                  }}
                  className="p-1 rounded text-ink2/50 opacity-0 group-hover:opacity-100 hover:text-red-300 cursor-pointer"
                  title="Delete conversation"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main conversation area */}
      <div className="flex-1 flex flex-col min-w-0">

        <div className="flex items-center gap-2.5 px-4 py-2.5 border-b border-line bg-panel/50">

          <button
            onClick={() => setListOpen((v) => !v)}
            className="md:hidden p-1.5 rounded-md text-ink2 hover:text-ink cursor-pointer"
            aria-label="Conversations"
          >
            <Menu size={16} />
          </button>

          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan/80 to-teal/70 text-[#062031] flex items-center justify-center shrink-0">
            <Bot size={15} />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold truncate">
              {active?.title || 'New conversation'}
            </p>

            <p className="text-[10px] text-ink2">
              General knowledge assistant · {safeConversations.length} conversations
            </p>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={newConversation}
          >
            <Plus size={13} /> New
          </Button>

          {activeMessages.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => clearConversation(active.id)}
            >
              <Eraser size={13} /> Clear
            </Button>
          )}
        </div>

        <ChatPanel
          key={activeId}
          conversationId={activeId}
          documentIds={attachDoc ? [attachDoc.id] : []}
          attachedDocument={attachDoc}
          onClearAttachment={() => setAttachDoc(null)}
          onPickAttachment={() => setAttachOpen(true)}
          welcomeNote={WELCOME}
          suggestedPrompts={SUGGESTED}
          initialPrompt={initialPrompt}
          className="flex-1"
        />
      </div>

      {/* Attach document modal */}
      {attachOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#030a16]/70 backdrop-blur-sm"
          onClick={() => setAttachOpen(false)}
        >
          <div
            className="w-full max-w-md bg-panel border border-line rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                Attach a document as context
              </h3>

              <button
                onClick={() => setAttachOpen(false)}
                className="p-1 rounded-md text-ink2 hover:text-ink cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="p-2">
              {readyDocs.map((d) => (
                <button
                  key={d.id}
                  onClick={() => {
                    setAttachDoc(d);
                    setAttachOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left hover:bg-panel2/70 cursor-pointer"
                >
                  <FileText size={14} className="text-cyan/70 shrink-0" />

                  <span className="text-xs truncate">
                    {d.name}
                  </span>
                </button>
              ))}

              <p className="px-3 py-2 text-[10px] text-ink2/60">
                The assistant will ground its answers in the attached document.
              </p>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
