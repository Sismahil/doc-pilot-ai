
/**
 * Document service.
 * Handles mock mode and real AWS document uploads.
 *
 * Real workflow:
 * 1. POST /documents/upload-url
 * 2. PUT actual file to S3 using presigned URL
 * 3. POST /documents/complete
 * 4. Backend starts Bedrock Knowledge Base ingestion
 */
import { api, USE_MOCK_API, ApiError } from './api';
import * as mock from './mockService';
import { generateId } from '../utils/format';

export async function getDocuments() {
  if (USE_MOCK_API) return mock.mockGetDocuments();
  return api.get('/documents');
}

export async function getDocument(id) {
  if (USE_MOCK_API) return mock.mockGetDocument(id);
  return api.get(`/documents/${id}`);
}

export async function requestUploadUrl({
  fileName,
  contentType,
  fileSize,
}) {
  if (USE_MOCK_API) {
    return mock.mockRequestUploadUrl({
      fileName,
      contentType,
      fileSize,
    });
  }

  return api.post('/documents/upload-url', {
    fileName,
    contentType,
    fileSize,
  });
}

/**
 * Upload the actual file directly to Amazon S3.
 * Do not use the API Gateway JSON request helper here.
 */
export async function uploadFileToS3({
  uploadUrl,
  file,
  contentType,
}) {
  if (!uploadUrl) {
    throw new ApiError('S3 upload URL was not returned by the backend.', 0);
  }

  let response;

  try {
    response = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
      },
      body: file,
    });
  } catch (err) {
    throw new ApiError(
      `S3 upload failed: ${err.message}`,
      0
    );
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');

    throw new ApiError(
      `S3 upload failed (${response.status}): ${detail || response.statusText}`,
      response.status
    );
  }

  return true;
}

export async function completeUpload({ documentId }) {
  if (USE_MOCK_API) {
    return mock.mockCompleteUpload({ documentId });
  }

  return api.post('/documents/complete', { documentId });
}

/**
 * Builds a local document record after upload acceptance.
 */
export function buildLocalDocument({
  documentId,
  fileName,
  fileSize,
  fileType,
  pages = null,
}) {
  return {
    id: documentId,
    name: fileName,
    fileType,
    size: fileSize,
    pages,
    uploadDate: new Date().toISOString(),
    status: 'uploaded',
    processing: {
      pagesProcessed: 0,
      chunksIndexed: 0,
      progress: 0,
      indexed: false,
    },
  };
}

export { generateId, ApiError };

