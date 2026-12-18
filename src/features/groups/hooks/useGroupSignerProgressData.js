import { useMemo } from 'react';
import { useUser } from '../../../context/UserContext';

/**
 * @hook useGroupSignerProgressData
 * @description Derivasi progres dokumen + filter signer yang sedang online.
 *
 * @param {object} args
 * @param {object} args.groupData
 * @param {number} args.totalSigners
 * @param {Array} args.pendingSigners
 * @param {string} args.documentId
 * @param {Array} [args.activeUsers=[]]
 */
export function useGroupSignerProgressData({
  groupData,
  totalSigners,
  pendingSigners,
  documentId,
  activeUsers = [],
}) {
  const { user: currentUser } = useUser();

  return useMemo(() => {
    if (!groupData || totalSigners === 0) {
      return { isVisible: false, currentUser };
    }

    const doc = groupData.documents?.find((d) => String(d.id) === String(documentId));
    const allSigners = doc?.signerRequests || [];

    const rejectedCount = allSigners.filter(
      (sr) => String(sr.status || '').toUpperCase() === 'REJECTED'
    ).length;
    const signedCount =
      allSigners.length > 0
        ? allSigners.filter((sr) => String(sr.status || '').toUpperCase() === 'SIGNED').length
        : Math.max(0, totalSigners - (pendingSigners?.length || 0) - rejectedCount);
    const percent = totalSigners > 0 ? Math.round((signedCount / totalSigners) * 100) : 0;

    const onlineSigners = allSigners.filter((sr) => {
      const isMe = String(sr.userId) === String(currentUser?.id);
      const isOnline = activeUsers.some((u) => String(u.userId) === String(sr.userId));
      return isMe || isOnline;
    });

    return {
      isVisible: true,
      currentUser,
      signedCount,
      percent,
      onlineSigners,
    };
  }, [groupData, totalSigners, pendingSigners, documentId, activeUsers, currentUser]);
}
