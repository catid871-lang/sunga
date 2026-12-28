import React, { useState } from 'react';
import { Hash, Plus, X } from 'lucide-react';
import {
  formatHashtagDisplay,
  MAX_HASHTAGS_PER_PUBLICATION,
  mergeHashtags,
  normalizeHashtag,
  parseHashtagInput,
} from '../../video/hashtagUtils';

export interface HashtagInputProps {
  value: readonly string[];
  onChange: (next: string[]) => void;
  suggestions?: readonly string[];
  maxCount?: number;
  disabled?: boolean;
  tone?: 'light' | 'dark';
  label?: string;
}

export const HashtagInput: React.FC<HashtagInputProps> = ({
  value,
  onChange,
  suggestions = [],
  maxCount = MAX_HASHTAGS_PER_PUBLICATION,
  disabled = false,
  tone = 'light',
  label = 'Hashtags',
}) => {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const isDark = tone === 'dark';
  const remaining = Math.max(0, maxCount - value.length);

  const commitTokens = (raw: string) => {
    if (!raw.trim()) return;
    const parsed = parseHashtagInput(raw);
    const merged = mergeHashtags(value, parsed.tags, maxCount);
    onChange(merged.tags);

    const firstErr = parsed.rejected[0]?.error ?? merged.rejected[0]?.error ?? null;
    setError(firstErr);
    setDraft('');
  };

  const handleRemove = (tag: string) => {
    const normalized = normalizeHashtag(tag);
    onChange(value.filter((t) => normalizeHashtag(t) !== normalized));
    setError(null);
  };

  const handleAddSuggestion = (tag: string) => {
    if (disabled) return;
    const merged = mergeHashtags(value, [tag], maxCount);
    onChange(merged.tags);
    setError(merged.rejected[0]?.error ?? null);
  };

  const filteredSuggestions = suggestions
    .map(normalizeHashtag)
    .filter((tag, idx, arr) => tag && arr.indexOf(tag) === idx && !value.includes(tag))
    .slice(0, 6);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label
          className={`inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold ${
            isDark ? 'text-[#FFFFFF]' : 'text-[#151515]'
          }`}
        >
          <Hash className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
          <span>{label}</span>
        </label>
        <span
          className={`text-[0.75rem] font-medium tabular-nums ${
            isDark ? 'text-[#B8B8B8]' : 'text-[#6E6E6E]'
          }`}
        >
          {value.length}/{maxCount}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <div
          className={`flex min-h-[44px] flex-1 items-center gap-2 rounded-xl border px-3 transition-colors focus-within:border-[#FF7A00] ${
            isDark
              ? 'border-[#FFFFFF]/20 bg-[#000000] text-[#FFFFFF]'
              : 'border-[#E5E5E5] bg-[#FFFFFF] text-[#151515]'
          }`}
        >
          <span className="text-[0.9375rem] font-bold text-[#FF7A00]" aria-hidden="true">
            #
          </span>
          <input
            type="text"
            value={draft}
            disabled={disabled || remaining === 0}
            onChange={(e) => {
              const nextVal = e.target.value;
              if (error) setError(null);
              if (/[,;]$/.test(nextVal)) {
                commitTokens(nextVal.slice(0, -1));
                return;
              }
              setDraft(nextVal);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Tab') {
                if (draft.trim()) {
                  e.preventDefault();
                  commitTokens(draft);
                }
              } else if (e.key === 'Backspace' && !draft && value.length > 0) {
                handleRemove(value[value.length - 1]);
              }
            }}
            placeholder={
              remaining === 0
                ? 'Maximum atteint'
                : 'plomberie, gombe, electricite…'
            }
            aria-label="Ajouter un hashtag"
            className="min-w-0 flex-1 bg-transparent text-[0.875rem] placeholder:text-[#8E8E8E] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          />
        </div>
        <button
          type="button"
          disabled={disabled || remaining === 0 || !draft.trim()}
          onClick={() => commitTokens(draft)}
          aria-label="Ajouter ce hashtag"
          className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#FF7A00] text-[#FFFFFF] transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {error ? (
        <p role="alert" className="text-[0.75rem] font-medium text-[#C75A00]">
          {error}
        </p>
      ) : null}

      {value.length > 0 ? (
        <div className="flex flex-wrap gap-1.5" aria-label="Hashtags sélectionnés">
          {value.map((tag) => (
            <span
              key={tag}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.75rem] font-semibold ${
                isDark
                  ? 'bg-[#FF7A00]/20 text-[#FFB36B]'
                  : 'bg-[#FFF4EB] text-[#151515] border border-[#FF7A00]/30'
              }`}
            >
              <span>{formatHashtagDisplay(tag)}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => handleRemove(tag)}
                aria-label={`Retirer ${formatHashtagDisplay(tag)}`}
                className="inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded-full hover:bg-[#FF7A00]/25"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      {filteredSuggestions.length > 0 && remaining > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`text-[0.6875rem] font-medium ${
              isDark ? 'text-[#A3A3A3]' : 'text-[#6E6E6E]'
            }`}
          >
            Populaires :
          </span>
          {filteredSuggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              disabled={disabled}
              onClick={() => handleAddSuggestion(tag)}
              className={`cursor-pointer rounded-full px-2 py-0.5 text-[0.6875rem] font-medium transition-colors ${
                isDark
                  ? 'bg-[#FFFFFF]/10 text-[#E5E5E5] hover:bg-[#FF7A00]/30'
                  : 'bg-[#F3F3F3] text-[#4A4A4A] hover:bg-[#FFF4EB] hover:text-[#151515]'
              }`}
            >
              {formatHashtagDisplay(tag)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export interface HashtagChipsProps {
  hashtags?: readonly string[];
  onSelectHashtag?: (tag: string) => void;
  tone?: 'overlay' | 'light' | 'dark';
  maxVisible?: number;
}

export const HashtagChips: React.FC<HashtagChipsProps> = ({
  hashtags = [],
  onSelectHashtag,
  tone = 'overlay',
  maxVisible = MAX_HASHTAGS_PER_PUBLICATION,
}) => {
  const clean = hashtags
    .map(normalizeHashtag)
    .filter((tag, idx, arr) => tag && arr.indexOf(tag) === idx)
    .slice(0, maxVisible);

  if (clean.length === 0) return null;

  const chipClass =
    tone === 'overlay'
      ? 'bg-[#000000]/45 text-[#FFB36B] hover:bg-[#FF7A00] hover:text-[#FFFFFF]'
      : tone === 'dark'
        ? 'bg-[#242424] text-[#FFB36B] hover:bg-[#FF7A00] hover:text-[#FFFFFF]'
        : 'bg-[#FFF4EB] text-[#C75A00] hover:bg-[#FF7A00] hover:text-[#FFFFFF]';

  return (
    <div className="flex flex-wrap gap-1.5" aria-label="Hashtags">
      {clean.map((tag) =>
        onSelectHashtag ? (
          <button
            key={tag}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectHashtag(tag);
            }}
            className={`cursor-pointer rounded-full px-2 py-0.5 text-[0.75rem] font-semibold transition-colors ${chipClass}`}
          >
            {formatHashtagDisplay(tag)}
          </button>
        ) : (
          <span
            key={tag}
            className={`rounded-full px-2 py-0.5 text-[0.75rem] font-semibold ${chipClass}`}
          >
            {formatHashtagDisplay(tag)}
          </span>
        ),
      )}
    </div>
  );
};
