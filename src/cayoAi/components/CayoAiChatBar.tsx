import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  ChevronDown,
  Hand,
  Power,
  Settings2,
  X,
} from 'lucide-react';
import {
  CayoAiChatIntegration,
  CayoAiConversationMode,
} from '../cayoAiTypes';
import { useSungaI18n } from '../../i18n';
import { getCayoAiCopy } from '../../i18n/locales/cayoAi25';
import { normalizeUserFacingError } from '../../i18n/errorNormalizer';

interface CayoAiChatBarProps {
  conversationId: string;
  integration: CayoAiChatIntegration;
}

export const CayoAiChatBar: React.FC<CayoAiChatBarProps> = ({
  conversationId,
  integration,
}) => {
  const { language } = useSungaI18n();
  const copy = getCayoAiCopy(language);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const state = integration.getConversationState(conversationId);

  const statusToneClass =
    state.effectiveStatus === 'handoff_required'
      ? 'bg-[#FFF4EB] text-[#B84A00] border-[#FF7A00]/40 dark:bg-[#2D1F12] dark:text-[#FFAD66]'
      : state.effectiveStatus === 'active'
        ? 'bg-[#FFF4EB] text-[#C95C00] border-[#FF7A00]/30 dark:bg-[#2A1E13] dark:text-[#FFA24C]'
        : 'bg-[#FFFFFF]/90 text-[#4A4A47] border-[#E6E6E2] dark:bg-[#1E1E1C]/90 dark:text-[#C8C8C4] dark:border-[#32322F]';

  const runAction = async (
    key: string,
    fn: () => Promise<{ ok: boolean; error?: string }>,
    okMsg: string,
  ) => {
    setBusyKey(key);
    setNotice(null);
    const res = await fn();
    setBusyKey(null);
    if (res.ok) {
      setNotice({ tone: 'ok', text: okMsg });
    } else {
      const safeErr = res.error
        ? normalizeUserFacingError(res.error, { language }).message
        : copy.actionUnavailable;
      setNotice({ tone: 'err', text: safeErr });
    }
  };

  const handleSetMode = (mode: CayoAiConversationMode) =>
    runAction(
      `mode-${mode}`,
      () => integration.onSetConversationMode(conversationId, mode),
      mode === 'enabled'
        ? copy.enabledToast
        : mode === 'disabled'
          ? copy.disabledToast
          : copy.autoPriorityToast,
    );

  return (
    <>
      <div className="mx-auto mt-1.5 w-full max-w-[760px] shrink-0 px-[12px] font-['Inter',sans-serif]">
        <button
          type="button"
          onClick={() => {
            setNotice(null);
            setIsSheetOpen(true);
          }}
          data-testid="cayo-ai-chat-bar-btn"
          aria-expanded={isSheetOpen}
          className={`flex min-h-[34px] w-full cursor-pointer items-center justify-between gap-2 rounded-full border px-3 py-1 text-left text-[12px] font-semibold backdrop-blur-sm transition-colors ${statusToneClass}`}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            {state.effectiveStatus === 'handoff_required' ? (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            ) : (
              <Bot
                className={`h-3.5 w-3.5 shrink-0 ${
                  state.effectiveStatus === 'active'
                    ? 'text-[#FF7A00]'
                    : 'text-[#6E6E6A] dark:text-[#A3A3A0]'
                }`}
                aria-hidden="true"
              />
            )}
            <span className="truncate">
              {integration.agent_name} · {state.label}
              {state.effectiveStatus === 'handoff_required' ? ` (${state.detail})` : ''}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold opacity-80">
            <span>{copy.manage}</span>
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </button>
      </div>

      {isSheetOpen ? (
        <div
          className="fixed inset-0 z-[85] flex items-end justify-center bg-[#151515]/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 font-['Inter',sans-serif]"
          onClick={() => setIsSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cayo-chat-sheet-title"
          data-testid="cayo-ai-chat-sheet"
        >
          <div
            className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-[#ECECE9] bg-[#FFFFFF] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-[#151515] shadow-2xl sm:rounded-3xl sm:pb-5 dark:border-[#2C2C2A] dark:bg-[#1C1C1B] dark:text-[#FFFFFF]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2
                  id="cayo-chat-sheet-title"
                  className="font-['Manrope',sans-serif] text-[1.0625rem] font-extrabold tracking-[-0.015em]"
                >
                  {integration.agent_name}
                </h2>
                <p className="mt-0.5 text-[0.75rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                  {copy.effectiveStatus}:{' '}
                  <strong className="text-[#151515] dark:text-[#FFFFFF]">{state.label}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSheetOpen(false)}
                aria-label={copy.closeControls}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F3] text-[#151515] hover:bg-[#EAEAE6] dark:bg-[#2A2A27] dark:text-[#FFFFFF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mb-4 rounded-2xl bg-[#F7F7F5] px-3.5 py-2.5 text-[0.8125rem] leading-snug text-[#4A4A47] dark:bg-[#252523] dark:text-[#D4D4D0]">
              {state.detail}
            </div>

            {notice ? (
              <div
                role="status"
                className={`mb-4 rounded-xl px-3 py-2 text-[0.8125rem] font-medium ${
                  notice.tone === 'ok'
                    ? 'bg-[#FFF4EB] text-[#C95C00] dark:bg-[#2B2016] dark:text-[#FFA44F]'
                    : 'bg-[#FDECEC] text-[#B42318] dark:bg-[#2F1A1A] dark:text-[#F87171]'
                }`}
              >
                {notice.text}
              </div>
            ) : null}

            <div className="space-y-2 border-b border-[#ECECE9] pb-4 dark:border-[#2C2C2A]">
              <p className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-[#6E6E6A] dark:text-[#9E9E9A]">
                {copy.conversationControls}
              </p>

              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => void handleSetMode('enabled')}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl px-3 text-left text-[0.875rem] font-medium transition-colors hover:bg-[#F7F7F5] dark:hover:bg-[#262624]"
              >
                <span className="flex items-center gap-2.5">
                  <Power className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                  <span>{copy.enableHere}</span>
                </span>
                {state.source === 'conversation_override' && state.isAiActiveForConversation ? (
                  <Check className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                ) : null}
              </button>

              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => void handleSetMode('disabled')}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl px-3 text-left text-[0.875rem] font-medium transition-colors hover:bg-[#F7F7F5] dark:hover:bg-[#262624]"
              >
                <span className="flex items-center gap-2.5">
                  <Power className="h-4 w-4 text-[#6E6E6A]" aria-hidden="true" />
                  <span>{copy.disableHere}</span>
                </span>
                {state.source === 'conversation_override' && !state.isAiActiveForConversation ? (
                  <Check className="h-4 w-4 text-[#151515] dark:text-[#FFFFFF]" aria-hidden="true" />
                ) : null}
              </button>

              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void runAction(
                    'takeover',
                    () => integration.onTakeOverConversation(conversationId, !state.humanTakeover),
                    !state.humanTakeover ? copy.takenOverToast : copy.handBackToast,
                  )
                }
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl bg-[#151515] px-3.5 text-left text-[0.875rem] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#2A2A28] dark:bg-[#FF7A00] dark:hover:bg-[#E86E00]"
              >
                <span className="flex items-center gap-2.5">
                  <Hand className="h-4 w-4" aria-hidden="true" />
                  <span>{state.humanTakeover ? copy.handBack : copy.takeOver}</span>
                </span>
              </button>

              {state.handoffRequired ? (
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() =>
                    void runAction(
                      'clear-handoff',
                      () => integration.onClearHandoff(conversationId),
                      copy.handoffClosedToast,
                    )
                  }
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl border border-[#FF7A00] px-3 text-[0.875rem] font-semibold text-[#D96500] hover:bg-[#FFF4EB] dark:text-[#FFA44F]"
                >
                  {copy.markHandoffDone}
                </button>
              ) : null}

              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void runAction(
                    'exclude',
                    () =>
                      integration.onSetConversationExcluded(
                        conversationId,
                        !state.excludedFromGroup,
                      ),
                    !state.excludedFromGroup ? copy.excludedToast : copy.exclusionRemovedToast,
                  )
                }
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl px-3 text-left text-[0.875rem] font-medium text-[#5E5E5B] transition-colors hover:bg-[#F7F7F5] dark:text-[#C4C4BF] dark:hover:bg-[#262624]"
              >
                <span>
                  {state.excludedFromGroup
                    ? copy.removeGroupExclusion
                    : copy.excludeFromGroup}
                </span>
                {state.excludedFromGroup ? (
                  <Check className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                ) : null}
              </button>
            </div>

            {integration.groups.length > 0 ? (
              <div className="space-y-2 border-b border-[#ECECE9] py-4 dark:border-[#2C2C2A]">
                <p className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-[#6E6E6A] dark:text-[#9E9E9A]">
                  {copy.associatedGroups}
                </p>
                <div className="space-y-1">
                  {integration.groups.map((group) => {
                    const assigned = state.groupIds.includes(group.id);
                    return (
                      <button
                        key={group.id}
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() =>
                          void runAction(
                            `group-${group.id}`,
                            () =>
                              integration.onToggleConversationInGroup(
                                group.id,
                                conversationId,
                                !assigned,
                              ),
                            (!assigned ? copy.addedToGroupTpl : copy.removedFromGroupTpl).replace(
                              '{name}',
                              group.name,
                            ),
                          )
                        }
                        className="flex min-h-[42px] w-full cursor-pointer items-center justify-between rounded-xl px-3 text-left text-[0.875rem] hover:bg-[#F7F7F5] dark:hover:bg-[#262624]"
                      >
                        <span className="min-w-0 truncate">
                          {group.name}{' '}
                          <span className="text-[0.75rem] text-[#7A7A76]">
                            · {group.isEnabled ? copy.active : copy.inactive}
                          </span>
                        </span>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            assigned
                              ? 'border-[#FF7A00] bg-[#FF7A00] text-[#FFFFFF]'
                              : 'border-[#D1D1CC] dark:border-[#42423E]'
                          }`}
                        >
                          {assigned ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => {
                setIsSheetOpen(false);
                integration.onOpenControlCenter('conversations');
              }}
              className="mt-4 flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#E6E6E2] px-4 text-[0.875rem] font-semibold text-[#151515] hover:border-[#FF7A00] hover:text-[#FF7A00] dark:border-[#32322F] dark:text-[#FFFFFF]"
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              <span>{copy.openControlCenter}</span>
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
};
