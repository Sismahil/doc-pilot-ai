
import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { getDocuments, requestUploadUrl, uploadFileToS3, completeUpload, buildLocalDocument } from '../services/documentService';
import { getConversations, sendMessage } from '../services/chatService';
import { USE_MOCK_API } from '../services/api';
import { generateId, fileExtension } from '../utils/format';

const STORAGE_KEY = 'docpilot_state_v1';

const AppContext = createContext(null);

// Normalize API and persisted conversation data
function normalizeConversations(data) {
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.conversations)
      ? data.conversations
      : [];

  return list
    .filter(c => c && typeof c === 'object')
    .map(c => ({
      ...c,
      messages: Array.isArray(c.messages) ? c.messages : [],
      documentIds: Array.isArray(c.documentIds) ? c.documentIds : [],
      title: c.title || 'New conversation',
    }));
}

function loadPersisted() {
  if (!USE_MOCK_API) return null;

  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AppProvider({ children }) {
  const [documents, setDocuments] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const hydratedRef = useRef(false);

  // Persist mock session state
  useEffect(() => {
    if (!hydratedRef.current || !USE_MOCK_API) return;

    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ documents, conversations })
      );
    } catch {
      // Storage unavailable or full — non-fatal
    }
  }, [documents, conversations]);

  // Load workspace data
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const persisted = loadPersisted();

      if (
        persisted &&
        (
          (Array.isArray(persisted.documents) && persisted.documents.length > 0) ||
          (Array.isArray(persisted.conversations) && persisted.conversations.length > 0)
        )
      ) {
        setDocuments(
          Array.isArray(persisted.documents) ? persisted.documents : []
        );

        setConversations(
          normalizeConversations(persisted.conversations)
        );

        hydratedRef.current = true;
        setLoading(false);
        return;
      }

      try {
        const [docs, convs] = await Promise.all([
          getDocuments(),
          getConversations()
        ]);

        if (cancelled) return;

        setDocuments(Array.isArray(docs) ? docs : []);
        setConversations(normalizeConversations(convs));

      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to load workspace data.');
        }
      } finally {
        if (!cancelled) {
          hydratedRef.current = true;
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // ---------------------------------------------------------------
  // Documents
  // ---------------------------------------------------------------

  const patchDocument = useCallback((id, patch) => {
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === id
          ? {
              ...d,
              ...(typeof patch === 'function' ? patch(d) : patch)
            }
          : d
      )
    );
  }, []);

  const renameDocument = useCallback(
    (id, newName) => patchDocument(id, { name: newName }),
    [patchDocument]
  );

  const removeDocument = useCallback((id) => {
    setDocuments((prev) => prev.filter((d) => d.id !== id));
  }, []);

  /**
   * Upload document and simulate processing progress.
   */
  const uploadDocument = useCallback(
    async (file) => {
      const ext = fileExtension(file.name);

      const typeMap = {
        pdf: 'application/pdf',
        docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        doc: 'application/msword',
        xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        txt: 'text/plain'
      };

      const { documentId } = await requestUploadUrl({
        fileName: file.name,
        contentType: typeMap[ext] || 'application/octet-stream',
        fileSize: file.size,
      });

      await completeUpload({ documentId });

      const doc = buildLocalDocument({
        documentId,
        fileName: file.name,
        fileSize: file.size,
        fileType: ext,
      });

      setDocuments((prev) => [doc, ...prev]);

      patchDocument(documentId, { status: 'processing' });

      setTimeout(() => {
        patchDocument(documentId, (d) => ({
          status: 'processing',
          processing: {
            pagesProcessed: Math.max(1, Math.round((d.pages || 10) * 0.4)),
            chunksIndexed: 6,
            progress: 40,
            indexed: false,
          },
        }));
      }, 1500);

      setTimeout(() => {
        patchDocument(documentId, (d) => ({
          status: 'processing',
          processing: {
            pagesProcessed: d.pages || 10,
            chunksIndexed: 14,
            progress: 80,
            indexed: true,
          },
        }));
      }, 3500);

      setTimeout(() => {
        patchDocument(documentId, {
          status: 'ready',
          processing: {
            pagesProcessed: doc.pages || 10,
            chunksIndexed: 18,
            progress: 100,
            indexed: true
          },
        });
      }, 5500);

      return documentId;
    },
    [patchDocument]
  );

  // ---------------------------------------------------------------
  // Conversations
  // ---------------------------------------------------------------

  const createConversation = useCallback((documentIds = []) => {
    const conv = {
      id: generateId('conv'),
      title: 'New conversation',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      documentIds: Array.isArray(documentIds) ? documentIds : [],
      messages: [],
    };

    setConversations((prev) => [conv, ...prev]);

    return conv;
  }, []);

  const appendMessage = useCallback((conversationId, message) => {
    if (!message || typeof message !== 'object') return;

    const content = typeof message.content === 'string'
      ? message.content
      : '';

    const safeMessage = {
      ...message,
      content
    };

    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== conversationId) return c;

        const messages = Array.isArray(c.messages)
          ? c.messages
          : [];

        return {
          ...c,
          updatedAt: new Date().toISOString(),
          title:
            messages.length === 0 && safeMessage.role === 'user'
              ? content.slice(0, 42) + (content.length > 42 ? '…' : '')
              : c.title,
          messages: [...messages, safeMessage],
        };
      })
    );
  }, []);

  const clearConversation = useCallback((conversationId) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.id === conversationId
          ? { ...c, messages: [], title: 'New conversation' }
          : c
      )
    );
  }, []);

  const deleteConversation = useCallback((conversationId) => {
    setConversations((prev) =>
      prev.filter((c) => c.id !== conversationId)
    );
  }, []);

  /**
   * Sends a user message and appends the assistant reply.
   */
  const sendChatMessage = useCallback(
    async (conversationId, content, documentIds = []) => {
      const userMsg = {
        id: generateId('msg'),
        role: 'user',
        content,
        createdAt: new Date().toISOString(),
      };

      appendMessage(conversationId, userMsg);

      const reply = await sendMessage({
        conversationId,
        message: content,
        documentIds
      });

      const assistantMsg = {
        id: generateId('msg'),
        role: 'assistant',
        content: typeof reply?.answer === 'string' ? reply.answer : '',
        sources: Array.isArray(reply?.sources) ? reply.sources : [],
        followUps: Array.isArray(reply?.followUps) ? reply.followUps : [],
        createdAt: new Date().toISOString(),
      };

      appendMessage(conversationId, assistantMsg);

      return reply;
    },
    [appendMessage]
  );

  // ---------------------------------------------------------------
  // Context value
  // ---------------------------------------------------------------

  const value = {
    documents,
    conversations,
    loading,
    error,
    renameDocument,
    removeDocument,
    uploadDocument,
    patchDocument,
    createConversation,
    appendMessage,
    clearConversation,
    deleteConversation,
    sendChatMessage,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);

  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }

  return ctx;
}
