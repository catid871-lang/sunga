import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Edit3,
  MessageCircle,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  createMediaComment,
  deleteMediaComment,
  fetchMediaComments,
  updateMediaComment,
} from './videoMediaService';
import { mergeRealtimeComment, subscribeToMediaComments } from './videoRealtime';
import { ProviderMediaCommentRecord } from './videoTypes';
import {
  DEFAULT_COMMENTS_PAGE_SIZE,
  MAX_COMMENT_LENGTH,
  validateCommentBody,
} from './videoValidation';
import { SungaLoader } from '../components/SungaLoader';

export interface VideoCommentsSheetProps {
  mediaId: string | null;
  mediaTitle?: string;
  currentUserId?: string | null;
  currentUserName?: string;
  currentUserAvatarUrl?: string | null;
  onClose: () => void;
  onRequireLogin?: () => void;
}

function formatCommentDate(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const VideoCommentsSheet: React.FC<VideoCommentsSheetProps> = ({
  mediaId,
  mediaTitle,
  currentUserId,
  currentUserName,
  currentUserAvatarUrl,
  onClose,
  onRequireLogin,
}) => {
  const [comments, setComments] = useState<ProviderMediaCommentRecord[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadComments = useCallback(async () => {
    if (!mediaId) return;
    setIsLoading(true);
    setError(null);
    const res = await fetchMediaComments({
      mediaId,
      currentUserId,
      offset: 0,
      limit: DEFAULT_COMMENTS_PAGE_SIZE,
    });
    if (!res.success || !res.data) {
      setError(res.error || 'Impossible de charger les commentaires.');
      setComments([]);
      setHasMore(false);
    } else {
      setComments(res.data.comments);
      setHasMore(res.data.hasMore);
    }
    setIsLoading(false);
  }, [currentUserId, mediaId]);

  useEffect(() => {
    void loadComments();
  }, [loadComments]);

  // Actualisation Realtime des nouveaux commentaires / modifications / suppressions
  useEffect(() => {
    if (!mediaId) return;
    return subscribeToMediaComments({
      mediaId,
      onEvent: (evt, row) => {
        setComments((prev) =>
          mergeRealtimeComment(prev, evt, row, currentUserId),
        );
      },
    });
  }, [currentUserId, mediaId]);

  useEffect(() => {
    if (!mediaId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mediaId, onClose]);

  if (!mediaId) return null;

  const handleLoadMore = async () => {
    if (isLoadingMore || !hasMore) return;
    setIsLoadingMore(true);
    const res = await fetchMediaComments({
      mediaId,
      currentUserId,
      offset: comments.length,
      limit: DEFAULT_COMMENTS_PAGE_SIZE,
    });
    if (res.success && res.data) {
      setComments((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...res.data!.comments.filter((c) => !seen.has(c.id))];
      });
      setHasMore(res.data.hasMore);
    } else if (res.error) {
      setError(res.error);
    }
    setIsLoadingMore(false);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId) {
      onRequireLogin?.();
      return;
    }
    const check = validateCommentBody(draft);
    if (!check.valid) {
      setError(check.error || 'Commentaire invalide.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    const res = await createMediaComment({
      mediaId,
      userId: currentUserId,
      body: check.normalized,
      authorName: currentUserName || 'Vous',
      authorAvatarUrl: currentUserAvatarUrl,
    });
    setIsSubmitting(false);
    if (!res.success || !res.data) {
      setError(res.error || 'Impossible de publier votre commentaire.');
      return;
    }
    setDraft('');
    setComments((prev) => {
      if (prev.some((c) => c.id === res.data!.id)) return prev;
      return [res.data!, ...prev];
    });
  };

  const handleSaveEdit = async (commentId: string) => {
    if (!currentUserId) return;
    const check = validateCommentBody(editingBody);
    if (!check.valid) {
      setError(check.error || 'Commentaire invalide.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    const res = await updateMediaComment({
      commentId,
      userId: currentUserId,
      body: check.normalized,
    });
    setIsSubmitting(false);
    if (!res.success || !res.data) {
      setError(res.error || 'Impossible de modifier ce commentaire.');
      return;
    }
    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId
          ? { ...c, body: res.data!.body, updatedAt: res.data!.updatedAt }
          : c,
      ),
    );
    setEditingId(null);
    setEditingBody('');
  };

  const handleDelete = async (commentId: string) => {
    if (!currentUserId) return;
    setDeletingId(commentId);
    setError(null);
    const res = await deleteMediaComment({
      commentId,
      userId: currentUserId,
    });
    setDeletingId(null);
    if (!res.success) {
      setError(res.error || 'Impossible de supprimer ce commentaire.');
      return;
    }
    setComments((prev) => prev.filter((c) => c.id !== commentId));
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-[#151515]/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Commentaires de la réalisation"
        onClick={(e) => e.stopPropagation()}
        className="sunga-sheet-enter flex max-h-[82dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#EAEAE8] dark:border-[#282826] bg-[#FFFFFF] dark:bg-[#1A1A19] text-[#151515] dark:text-[#FFFFFF]"
      >
        <div className="flex items-center justify-between border-b border-[#EAEAE8] dark:border-[#282826] px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-[1rem] font-bold">
              <MessageCircle className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
              <span>Commentaires</span>
            </h2>
            {mediaTitle ? (
              <p className="truncate text-[0.75rem] text-[#666664] dark:text-[#A3A3A0]">
                {mediaTitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer les commentaires"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#151515] dark:text-[#FFFFFF] hover:bg-[#F5F5F3] dark:hover:bg-[#262624]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {error ? (
            <div
              role="alert"
              className="mb-3 flex items-start gap-2 rounded-xl border border-[#F1B8BE] bg-[#FCEBEC] dark:border-[#5C2228] dark:bg-[#2B1416] px-3.5 py-2.5 text-[0.8125rem] text-[#842029] dark:text-[#F5A3AC]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">{error}</span>
            </div>
          ) : null}

          {isLoading ? (
            <div className="py-12">
              <SungaLoader variant="screen" />
            </div>
          ) : comments.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-[0.9375rem] font-semibold">
                Aucun commentaire pour le moment
              </p>
              <p className="mt-1 text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
                Posez une question ou partagez votre avis sur cette réalisation.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#EFEFED] dark:divide-[#262624]">
              {comments.map((comment) => {
                const isOwn = Boolean(currentUserId && comment.userId === currentUserId);
                const isEditing = editingId === comment.id;
                const initials = comment.authorName
                  .split(' ')
                  .slice(0, 2)
                  .map((p) => p[0] ?? '')
                  .join('')
                  .toUpperCase() || 'S';

                return (
                  <li key={comment.id} className="py-3.5">
                    <div className="flex items-start gap-3">
                      {comment.authorAvatarUrl ? (
                        <img
                          src={comment.authorAvatarUrl}
                          alt={comment.authorName}
                          referrerPolicy="no-referrer"
                          className="h-9 w-9 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#151515] dark:bg-[#2C2C2A] text-[0.75rem] font-bold text-[#FFFFFF]">
                          {initials}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[0.8125rem]">
                            <span className="font-bold">{comment.authorName}</span>
                            <span aria-hidden="true" className="text-[#A3A3A0]">·</span>
                            <span className="text-[0.75rem] text-[#666664] dark:text-[#A3A3A0]">
                              {formatCommentDate(comment.createdAt)}
                            </span>
                            {comment.status === 'pending' || comment.status === 'under_review' ? (
                              <>
                                <span aria-hidden="true" className="text-[#A3A3A0]">·</span>
                                <span className="text-[0.75rem] font-medium text-[#C85F00] dark:text-[#FFC98A]">
                                  En attente
                                </span>
                              </>
                            ) : null}
                          </div>

                          {isOwn && !isEditing ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(comment.id);
                                  setEditingBody(comment.body);
                                }}
                                aria-label="Modifier mon commentaire"
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#666664] hover:text-[#151515] dark:text-[#A3A3A0] dark:hover:text-[#FFFFFF]"
                              >
                                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === comment.id}
                                onClick={() => void handleDelete(comment.id)}
                                aria-label="Supprimer mon commentaire"
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#666664] hover:text-[#B91C1C] dark:text-[#A3A3A0] disabled:opacity-50"
                              >
                                {deletingId === comment.id ? (
                                  <SungaLoader variant="inline" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          ) : null}
                        </div>

                        {isEditing ? (
                          <div className="mt-2 space-y-2">
                            <textarea
                              value={editingBody}
                              onChange={(e) => setEditingBody(e.target.value)}
                              maxLength={MAX_COMMENT_LENGTH}
                              rows={2}
                              className="w-full rounded-xl border border-[#DADAD6] dark:border-[#343430] bg-[#FFFFFF] dark:bg-[#151515] px-3 py-2 text-[0.875rem] focus:border-[#FF7A00] focus:outline-none"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditingBody('');
                                }}
                                className="min-h-[36px] cursor-pointer rounded-full px-3 text-[0.8125rem] font-semibold text-[#666664] hover:text-[#151515]"
                              >
                                Annuler
                              </button>
                              <button
                                type="button"
                                disabled={isSubmitting}
                                onClick={() => void handleSaveEdit(comment.id)}
                                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 text-[0.8125rem] font-bold text-[#151515] disabled:opacity-60"
                              >
                                Enregistrer
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="mt-1 whitespace-pre-wrap break-words text-[0.875rem] leading-relaxed text-[#2A2A28] dark:text-[#E5E5E1]">
                            {comment.body}
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {hasMore ? (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={() => void handleLoadMore()}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-[#EAEAE8] dark:border-[#2E2E2B] px-4 text-[0.8125rem] font-semibold hover:border-[#FF7A00] disabled:opacity-60"
              >
                {isLoadingMore ? <SungaLoader variant="inline" /> : null}
                <span>Afficher plus</span>
              </button>
            </div>
          ) : null}
        </div>

        <form
          onSubmit={handlePublish}
          className="border-t border-[#EAEAE8] dark:border-[#282826] bg-[#FFFFFF] dark:bg-[#1A1A19] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          {currentUserId ? (
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={MAX_COMMENT_LENGTH}
                  rows={1}
                  placeholder="Écrire un commentaire…"
                  aria-label="Votre commentaire"
                  className="max-h-24 min-h-[44px] w-full resize-none rounded-2xl border border-[#EAEAE8] dark:border-[#2E2E2B] bg-[#F8F8F7] dark:bg-[#151515] px-3.5 py-2.5 text-[0.875rem] focus:border-[#FF7A00] focus:outline-none"
                />
                {draft.length > MAX_COMMENT_LENGTH - 200 ? (
                  <p className="mt-1 text-right text-[0.7rem] text-[#666664] tabular-nums">
                    {draft.length}/{MAX_COMMENT_LENGTH}
                  </p>
                ) : null}
              </div>
              <button
                type="submit"
                disabled={isSubmitting || !draft.trim()}
                aria-label="Publier le commentaire"
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#FF7A00] text-[#151515] transition-colors hover:bg-[#E86E00] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? (
                  <SungaLoader variant="button" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onRequireLogin?.()}
              className="min-h-[46px] w-full cursor-pointer rounded-full bg-[#FF7A00] px-4 text-[0.875rem] font-bold text-[#151515]"
            >
              Se connecter pour commenter
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
