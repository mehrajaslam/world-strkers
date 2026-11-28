import React, { useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Compass, ExternalLink, RefreshCw } from 'lucide-react';
import type { LatLngPoint } from '../types/maps';
import { notifyIfQuotaError } from '../utils/quota';

interface StreetViewPanelProps {
  position: LatLngPoint | null;
  placeName: string;
}

export const StreetViewPanel: React.FC<StreetViewPanelProps> = ({
  position,
  placeName,
}) => {
  const streetViewLib = useMapsLibrary('streetView');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const panoInstanceRef = useRef<google.maps.StreetViewPanorama | null>(null);

  const [radiusMeters, setRadiusMeters] = useState<number>(200);
  const [status, setStatus] = useState<'loading' | 'available' | 'unavailable'>(
    'loading'
  );
  const [panoDescription, setPanoDescription] = useState<string>('');
  const [povText, setPovText] = useState<string>('Heading 0° · Pitch 0°');

  useEffect(() => {
    if (!streetViewLib || !position || !containerRef.current) return;

    let cancelled = false;
    setStatus('loading');

    const { StreetViewPanorama, StreetViewService, StreetViewPreference } =
      streetViewLib;
    const svService = new StreetViewService();

    svService
      .getPanorama({
        location: position,
        radius: radiusMeters,
        preference: StreetViewPreference.NEAREST,
      })
      .then(({ data }) => {
        if (cancelled || !containerRef.current) return;
        const panoId = data.location?.pano;
        if (!panoId) {
          setStatus('unavailable');
          return;
        }

        setPanoDescription(
          data.location?.description || 'Al Khobar Street View Panorama'
        );
        setStatus('available');

        if (!panoInstanceRef.current) {
          panoInstanceRef.current = new StreetViewPanorama(
            containerRef.current,
            {
              pano: panoId,
              pov: { heading: 0, pitch: 5 },
              visible: true,
              addressControl: true,
              linksControl: true,
              panControl: true,
              zoomControl: true,
              enableCloseButton: false,
            }
          );

          panoInstanceRef.current.addListener('pov_changed', () => {
            const pov = panoInstanceRef.current?.getPov();
            if (pov) {
              setPovText(
                `Heading ${Math.round(pov.heading)}° · Pitch ${Math.round(pov.pitch)}°`
              );
            }
          });
        } else {
          panoInstanceRef.current.setPano(panoId);
          panoInstanceRef.current.setVisible(true);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        notifyIfQuotaError(err);
        setStatus('unavailable');
      });

    return () => {
      cancelled = true;
    };
  }, [streetViewLib, position, radiusMeters]);

  if (!position) {
    return (
      <div className="p-4 border border-slate-200 rounded-lg bg-slate-50 text-sm text-slate-600">
        Resolving exact coordinates for {placeName}...
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            360° Street View Preview
          </h3>
          <p className="text-xs text-slate-500">
            {status === 'available'
              ? `${panoDescription} · ${povText}`
              : `Searching within ${radiusMeters}m of exact club pin`}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              setRadiusMeters((prev) => (prev >= 1000 ? 200 : 1000))
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {radiusMeters >= 1000 ? '200m Radius' : '1km Radius'}
          </button>
        </div>
      </div>

      <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-900 min-h-[280px] h-[300px]">
        <div
          ref={containerRef}
          className={`w-full h-full ${status === 'available' ? 'block' : 'hidden'}`}
        />

        {status === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300 text-sm gap-2">
            <Compass className="w-6 h-6 animate-spin text-red-500" />
            <span>Checking Google Street View coverage...</span>
          </div>
        )}

        {status === 'unavailable' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-slate-900 text-slate-200">
            <Compass className="w-8 h-8 text-slate-400 mb-2" />
            <p className="text-sm font-medium text-white">
              No Street View panorama within {radiusMeters}m
            </p>
            <p className="text-xs text-slate-400 mt-1 max-w-xs">
              Interior compounds like Talent Ville often sit off public Street
              View capture roads. Expand the search radius or open Google Maps
              directly.
            </p>
            <div className="mt-4 flex items-center gap-2">
              {radiusMeters < 1000 && (
                <button
                  type="button"
                  onClick={() => setRadiusMeters(1000)}
                  className="px-3 py-1.5 text-xs font-medium bg-red-700 text-white rounded-md hover:bg-red-800 whitespace-nowrap"
                >
                  Search 1km Radius
                </button>
              )}
              <a
                href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${position.lat},${position.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white text-slate-900 rounded-md hover:bg-slate-100 whitespace-nowrap"
              >
                Open Street View
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
