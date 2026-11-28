import { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AcademyMapExplorer } from './components/AcademyMapExplorer';

function getInitialMapsKey(): string {
  const runtimeKey = (window as unknown as { __GMP_API_KEY__?: string })
    .__GMP_API_KEY__;
  if (runtimeKey && runtimeKey !== 'MY_GOOGLE_MAPS_API_KEY') {
    return runtimeKey;
  }
  const viteKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  if (viteKey && viteKey !== 'MY_GOOGLE_MAPS_API_KEY') {
    return viteKey;
  }
  return '';
}

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [language, setLanguage] = useState<'en' | 'ar'>('en');
  const [apiKey, setApiKey] = useState<string>(() => getInitialMapsKey());
  const [keyChecked, setKeyChecked] = useState<boolean>(() =>
    Boolean(getInitialMapsKey())
  );
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  const fetchMapsConfig = useCallback(async () => {
    setRetrying(true);
    const maxAttempts = 3;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const res = await fetch('/api/maps-config', {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = (await res.json()) as { apiKey?: string };
          if (data.apiKey && data.apiKey !== 'MY_GOOGLE_MAPS_API_KEY') {
            setApiKey(data.apiKey);
            setKeyChecked(true);
            setRetrying(false);
            return;
          }
        }
      } catch {
        // Retry briefly if server is warming up
      }
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => window.setTimeout(r, 700));
      }
    }
    setKeyChecked(true);
    setRetrying(false);
  }, []);

  useEffect(() => {
    if (apiKey) {
      setKeyChecked(true);
      return;
    }
    void fetchMapsConfig();
  }, [apiKey, fetchMapsConfig]);

  return (
    <div className="flex flex-col h-screen min-h-screen">
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {!keyChecked ? (
        <div className="flex-1 flex items-center justify-center bg-slate-50 text-sm text-slate-600">
          Initializing Google Maps Platform...
        </div>
      ) : !apiKey ? (
        <div className="flex-1 flex items-center justify-center bg-slate-50 p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-center">
            <h1 className="font-display text-2xl font-bold text-slate-950">
              Google Maps API Key Pending
            </h1>
            <p className="text-sm text-slate-600">
              The Google Maps runtime configuration is still initializing or the
              key is not yet active in this environment.
            </p>
            <button
              type="button"
              onClick={() => void fetchMapsConfig()}
              disabled={retrying}
              className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60"
            >
              {retrying ? 'Checking Runtime...' : 'Retry Connection'}
            </button>
          </div>
        </div>
      ) : (
        <APIProvider
          apiKey={apiKey}
          language={language}
          region="SA"
          libraries={['places', 'routes', 'marker', 'geometry', 'streetView']}
        >
          <div className="flex-1 min-h-0">
            <AcademyMapExplorer
              language={language}
              onLanguageChange={setLanguage}
            />
          </div>
        </APIProvider>
      )}
    </div>
  );
}
