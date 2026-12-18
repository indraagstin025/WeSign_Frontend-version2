import { useMemo } from 'react';
import { getGroupDocumentStatus } from '../constants/groupDocumentStatus';

/**
 * @hook useGroupDocumentCardState
 * @description Derivasi semua nilai state UI untuk `GroupDocumentCard`.
 * Memisahkan business derivation dari rendering JSX agar komponen pure.
 *
 * @param {object} args
 * @param {object} args.doc
 * @param {boolean} [args.isAdmin=false]
 * @param {string} [args.myStatus]
 * @param {string} [args.currentUserId] - Dipakai untuk derivasi `isUploader` (izin delete).
 */
export function useGroupDocumentCardState({ doc, isAdmin = false, viewerRole = null, myStatus, currentUserId }) {
  return useMemo(() => {
    const docStatus = doc?.status?.toUpperCase();
    const signedCount = doc?.signerRequests?.filter((s) => s.status?.toUpperCase() === 'SIGNED').length || 0;
    const totalSigners = doc?.signerRequests?.length || 0;
    const hasRejected = doc?.signerRequests?.some((s) => s.status?.toUpperCase() === 'REJECTED') || false;
    const allSigned = totalSigners > 0 && signedCount === totalSigners && !hasRejected;
    const isCompleted = docStatus === 'COMPLETED';
    const isFinalizing = docStatus === 'FINALIZING';
    const isLocked = isCompleted || isFinalizing || docStatus === 'EXPIRED' || docStatus === 'ARCHIVED';
    const isViewer = viewerRole === 'viewer';

    // Otorisasi delete: uploader dokumen (non-viewer) ATAU admin grup, tidak saat finalizing.
    const isUploader =
      doc?.userId != null &&
      currentUserId != null &&
      String(doc.userId) === String(currentUserId);

    const canFinalize = isAdmin && allSigned && !isLocked && docStatus !== 'REJECTED';
    const canSignNow = myStatus === 'PENDING' && docStatus === 'PENDING';
    const canDownload = isCompleted;
    const canManageSigners = isAdmin && !isLocked;
    const canDelete = !isViewer && !isFinalizing && (isAdmin || isUploader);
    // [H-1] Pakai centralized status config dari constants/groupDocumentStatus.js
    const status = getGroupDocumentStatus(docStatus);

    return {
      docStatus,
      signedCount,
      totalSigners,
      allSigned,
      isCompleted,
      isUploader,
      canFinalize,
      canSignNow,
      canDownload,
      canManageSigners,
      canDelete,
      status,
    };
  }, [doc, isAdmin, viewerRole, myStatus, currentUserId]);
}
