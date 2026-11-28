import { useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AcademyMapExplorer } from './components/AcademyMapExplorer';

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [language, setLanguage] = useState<'en' | 'ar'>('en');
  const [apiKey, setApiKey] = useState<string>(
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
  );
  const [keyChecked, setKeyChecked] = useState<boolean>(
    Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY)
  );

  useEffect(() => {
    const handleQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  useEffect(() => {
    if (apiKey) {
      setKeyChecked(true);
      return;
    }

    let cancelled = false;
    fetch('/api/maps-config')
      .then((res) => res.json())
      .then((data: { apiKey?: string }) => {
        if (cancelled) return;
        if (data.apiKey) {
          setApiKey(data.apiKey);
        }
        setKeyChecked(true);
      })
      .catch(() => {
        if (!cancelled) setKeyChecked(true);
      });

    return () => {
      cancelled = true;
    };
  }, [apiKey]);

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
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-center">
            <h1 className="font-display text-2xl font-bold text-slate-950">
              Google Maps API Key Pending
            </h1>
            <p className="text-sm text-slate-600">
              Your Google Maps API key is not yet active in this runtime.
              Please enable Google Maps Platform in Settings or restart the
              preview server.
            </p>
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
