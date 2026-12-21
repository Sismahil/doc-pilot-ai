
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from 'react';

import {
  getDocuments,
  requestUploadUrl,
  uploadFileToS3,
  completeUpload,
  buildLocalDocument,
} from '../services/documentService';

import { getConversations, sendMessage } from '../services/chatService';
import { USE_MOCK_API } from '../services/api';
import { generateId, fileExtension } from '../utils/format';

const STORAGE_KEY = 'docpilot_state_v1';

const AppContext = createContext(null);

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

  // Persist mock session state.
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (!USE_MOCK_API) return;

    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ documents, conversations })
      );
    } catch {
      // Storage unavailable or full — non-fatal.
    }
  }, [documents, conversations]);

  // Load documents and conversations.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const persisted = loadPersisted();

      if (
        persisted &&
        (persisted.documents?.length || persisted.conversations?.length)
      ) {
        setDocuments(persisted.documents || []);
        setConversations(persisted.conversations || []);

        hydratedRef.current = true;
        setLoading(false);
        return;
      }

      try {
        const [docs, convs] = await Promise.all([
          getDocuments(),
          getConversations(),
        ]);

        if (cancelled) return;

        setDocuments(Array.isArray(docs) ? docs : []);
        setConversations(Array.isArray(convs) ? convs : []);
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
              ...(typeof patch === 'function' ? patch(d) : patch),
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
   * Upload document workflow:
   *
   * 1. Request presigned S3 URL.
   * 2. Upload actual file to S3.
   * 3. Notify backend that upload is complete.
   * 4. Add document to application state.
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
        txt: 'text/plain',
      };

      const contentType =
        typeMap[ext] || 'application/octet-stream';

      // Current AWS Lambda implementation supports PDF only.
      if (!USE_MOCK_API && ext !== 'pdf') {
        throw new Error(
          'The AWS backend currently supports PDF documents only.'
        );
      }

      // Step 1: Request presigned S3 upload URL.
      const { documentId, uploadUrl } = await requestUploadUrl({
        fileName: file.name,
        contentType,
        fileSize: file.size,
      });

      if (!documentId) {
        throw new Error(
          'The backend did not return a document ID.'
        );
      }

      // Step 2: Upload the actual file to S3.
      if (!USE_MOCK_API) {
        await uploadFileToS3({
          uploadUrl,
          file,
          contentType,
        });
      }

      // Step 3: Confirm upload with backend.
      await completeUpload({ documentId });

      // Step 4: Add document to application state.
      const doc = buildLocalDocument({
        documentId,
        fileName: file.name,
        fileSize: file.size,
        fileType: ext,
      });

      setDocuments((prev) => [doc, ...prev]);

      // Existing UI processing progress simulation.
      patchDocument(documentId, {
        status: 'processing',
      });

      setTimeout(() => {
        patchDocument(documentId, (d) => ({
          status: 'processing',
          processing: {
            pagesProcessed: Math.max(
              1,
              Math.round((d.pages || 10) * 0.4)
            ),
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
            indexed: true,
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
      documentIds,
      messages: [],
    };

    setConversations((prev) => [conv, ...prev]);

    return conv;
  }, []);

  const appendMessage = useCallback((conversationId, message) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              updatedAt: new Date().toISOString(),
              title:
                c.messages.length === 0 && message.role === 'user'
                  ? message.content.slice(0, 42) +
                    (message.content.length > 42 ? '…' : '')
                  : c.title,
              messages: [...c.messages, message],
            }
          : c
      )
    );
  }, []);

  const clearConversation = useCallback((conversationId) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              messages: [],
              title: 'New conversation',
            }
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
   * Sends a user message through chatService
   * and appends the assistant response.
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
        documentIds,
      });

      const assistantMsg = {
        id: generateId('msg'),
        role: 'assistant',
        content: reply.answer,
        sources: reply.sources || [],
        followUps: reply.followUps || [],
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
 
