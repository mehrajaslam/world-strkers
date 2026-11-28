import React, { useState } from 'react';
import Markdown from 'react-markdown';
import { ExternalLink, MapPin, Send } from 'lucide-react';
import type { GroundingResponse, LatLngPoint } from '../types/maps';
import { notifyIfQuotaError } from '../utils/quota';

interface GroundingAssistantProps {
  location: LatLngPoint | null;
  placeName: string;
  language: 'en' | 'ar';
  initialVerification: GroundingResponse | null;
  verifying: boolean;
  verifyError: string | null;
  onRetryVerify: () => void;
}

const PRESET_QUESTIONS_EN = [
  'What landmarks and main roads are right around Talent Ville in Al Khobar?',
  'Where can parents find coffee shops and parking near World Striker TKD Academy?',
  'How long is the drive from Al Khobar Corniche and Dhahran Mall?',
];

const PRESET_QUESTIONS_AR = [
  'ما هي المعالم والطرق الرئيسية القريبة من تالنت فيل في الخبر؟',
  'أين تتوفر المقاهي ومواقف السيارات بالقرب من أكاديمية وورلد سترايكر للتايكوندو؟',
];

export const GroundingAssistant: React.FC<GroundingAssistantProps> = ({
  location,
  placeName,
  language,
  initialVerification,
  verifying,
  verifyError,
  onRetryVerify,
}) => {
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<GroundingResponse | null>(null);

  const handleAsk = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed) return;
    setAsking(true);
    setAskError(null);

    try {
      const res = await fetch('/api/grounding/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          lat: location?.lat,
          lng: location?.lng,
          placeName,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429) {
          notifyIfQuotaError('RESOURCE_EXHAUSTED 429');
        }
        throw new Error(data.error || 'Failed to get Google Maps grounded answer.');
      }
      setAnswer(data as GroundingResponse);
    } catch (err) {
      notifyIfQuotaError(err);
      setAskError(
        err instanceof Error
          ? err.message
          : 'Unable to query Google Maps grounding.'
      );
    } finally {
      setAsking(false);
    }
  };

  const activeResponse = answer || initialVerification;
  const presets = language === 'ar' ? PRESET_QUESTIONS_AR : PRESET_QUESTIONS_EN;

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">
          Google Maps Grounding Insights
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Live area intelligence around Talent Ville, Al Khobar via Gemini Maps
          Grounding.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleAsk(question);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={
            language === 'ar'
              ? 'اسأل عن الطرق أو المواقف أو الأماكن القريبة...'
              : 'Ask about parking, nearby landmarks, or Al Khobar routes...'
          }
          className="flex-1 min-w-0 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-700/20 focus:border-red-700"
        />
        <button
          type="submit"
          disabled={asking || !question.trim()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          {asking ? 'Searching...' : 'Ask'}
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {presets.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => {
              setQuestion(q);
              void handleAsk(q);
            }}
            className="text-left text-xs px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {(askError || verifyError) && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-center justify-between gap-2">
          <span>{askError || verifyError}</span>
          {verifyError && !answer && (
            <button
              type="button"
              onClick={onRetryVerify}
              className="underline font-semibold shrink-0"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {(verifying || asking) && (
        <div className="p-4 border border-slate-200 rounded-lg bg-slate-50 text-xs text-slate-600">
          Querying live Google Maps grounding data...
        </div>
      )}

      {!asking && activeResponse && (
        <div className="border border-slate-200 rounded-lg bg-white p-4 space-y-3">
          <div className="prose prose-sm prose-slate max-w-none text-xs leading-relaxed text-slate-700">
            <Markdown>{activeResponse.text}</Markdown>
          </div>

          {activeResponse.sources.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-[11px] font-semibold text-slate-500">
                Google Maps Sources ({activeResponse.sources.length})
              </div>
              <ul className="space-y-1.5">
                {activeResponse.sources.map((src, idx) => (
                  <li key={`${src.uri}-${idx}`} className="space-y-1">
                    <a
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-800 hover:underline"
                    >
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{src.title}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                    {src.reviewSnippets && src.reviewSnippets.length > 0 && (
                      <div className="pl-5 space-y-1">
                        {src.reviewSnippets.map((snip, sIdx) => (
                          <div key={sIdx} className="text-[11px] text-slate-500">
                            {snip.uri ? (
                              <a
                                href={snip.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline hover:text-slate-700"
                              >
                                {snip.text}
                              </a>
                            ) : (
                              <span>{snip.text}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
