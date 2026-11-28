import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { MapPin, Search, X } from 'lucide-react';
import type { LatLngPoint } from '../types/maps';
import { notifyIfQuotaError } from '../utils/quota';

interface AutocompleteInputProps {
  value: string;
  onChange: (value: string) => void;
  onSelectLocation: (place: { label: string; location: LatLngPoint }) => void;
  biasCenter?: LatLngPoint | null;
  placeholder?: string;
}

export const AutocompleteInput: React.FC<AutocompleteInputProps> = ({
  value,
  onChange,
  onSelectLocation,
  biasCenter,
  placeholder = 'Search starting address or landmark in Al Khobar...',
}) => {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [open, setOpen] = useState(false);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    setSuggestions([]);
  }, []);

  useEffect(() => {
    if (!placesLib) return;
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsLoading(false);
      return;
    }

    const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
    if (!sessionTokenRef.current) {
      sessionTokenRef.current = new AutocompleteSessionToken();
    }

    let cancelled = false;
    setIsLoading(true);

    const timer = window.setTimeout(() => {
      const request: google.maps.places.AutocompleteRequest = {
        input: trimmed,
        sessionToken: sessionTokenRef.current ?? undefined,
        includedRegionCodes: ['sa'],
        ...(biasCenter
          ? {
              locationBias: {
                center: biasCenter,
                radius: 30000,
              },
            }
          : {}),
      };

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          setSuggestions(res.suggestions ?? []);
          setOpen(true);
          setIsLoading(false);
        })
        .catch((err) => {
          if (cancelled) return;
          notifyIfQuotaError(err);
          setSuggestions([]);
          setIsLoading(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, value, biasCenter]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });

        const loc = place.location;
        if (loc) {
          const label =
            place.displayName ||
            suggestion.placePrediction.text.text ||
            place.formattedAddress ||
            value;
          onChange(label);
          onSelectLocation({
            label,
            location: { lat: loc.lat(), lng: loc.lng() },
          });
        }
        setOpen(false);
        resetSession();
      } catch (err) {
        notifyIfQuotaError(err);
      }
    },
    [placesLib, onChange, onSelectLocation, resetSession, value]
  );

  return (
    <div className="relative">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            if (suggestions.length > 0) setOpen(true);
          }}
          placeholder={placeholder}
          className="w-full pl-9 pr-9 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-700/20 focus:border-red-700"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              resetSession();
              setOpen(false);
            }}
            aria-label="Clear origin"
            className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && (isLoading || suggestions.length > 0) && (
        <div className="absolute z-30 mt-1.5 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-y-auto">
          {isLoading && suggestions.length === 0 ? (
            <div className="px-3.5 py-2.5 text-xs text-slate-500">
              Searching Al Khobar places...
            </div>
          ) : (
            <ul>
              {suggestions.map((suggestion, idx) => {
                const prediction = suggestion.placePrediction;
                if (!prediction) return null;
                return (
                  <li key={prediction.placeId || idx}>
                    <button
                      type="button"
                      onClick={() => void handleSelectSuggestion(suggestion)}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 border-b border-slate-100 last:border-b-0 flex items-start gap-2.5 transition-colors"
                    >
                      <MapPin className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {prediction.mainText?.text || prediction.text.text}
                        </div>
                        {prediction.secondaryText?.text && (
                          <div className="text-xs text-slate-500 truncate">
                            {prediction.secondaryText.text}
                          </div>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
