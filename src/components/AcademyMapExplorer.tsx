import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  ColorScheme,
  CollisionBehavior,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Car,
  Check,
  Clock,
  Compass,
  Copy,
  Crosshair,
  ExternalLink,
  Footprints,
  Globe,
  Layers,
  MapPin,
  Navigation,
  Phone,
  RotateCcw,
  Share2,
  Star,
  TrainFront,
} from 'lucide-react';
import type {
  ComputedRouteSummary,
  GroundingResponse,
  LatLngPoint,
  MapTypeOption,
  NearbyPlaceItem,
  ResolvedClubPlace,
  TravelModeOption,
  WorkspaceTab,
} from '../types/maps';
import { notifyIfQuotaError } from '../utils/quota';
import { AutocompleteInput } from './AutocompleteInput';
import { GroundingAssistant } from './GroundingAssistant';
import { RouteLayer } from './RouteLayer';
import { StreetViewPanel } from './StreetViewPanel';

const ACADEMY_CREST_SRC = '/src/assets/images/academy_crest_1795865637609.jpg';
const DOJANG_FALLBACK_SRC = '/src/assets/images/dojang_fallback_banner_1795865639969.jpg';

const AL_KHOBAR_VIEWPORT_CENTER: LatLngPoint = { lat: 26.279, lng: 50.208 };

interface NearbyCategoryConfig {
  id: string;
  label: string;
  types: string[];
}

const NEARBY_CATEGORIES: NearbyCategoryConfig[] = [
  { id: 'cafe', label: 'Cafes', types: ['cafe', 'coffee_shop'] },
  { id: 'restaurant', label: 'Restaurants', types: ['restaurant'] },
  { id: 'mosque', label: 'Mosques', types: ['mosque'] },
  { id: 'parking', label: 'Parking & Fuel', types: ['parking', 'gas_station'] },
  { id: 'pharmacy', label: 'Pharmacies', types: ['pharmacy'] },
  { id: 'park', label: 'Parks', types: ['park'] },
  { id: 'school', label: 'Schools', types: ['school'] },
];

const LANDMARK_PRESETS = [
  'Al Khobar Corniche, Al Khobar',
  'Mall of Dhahran, Dhahran',
  'King Fahd Causeway Toll Gate, Al Khobar',
  'King Fahd University of Petroleum & Minerals, Dhahran',
];

interface AcademyMapExplorerProps {
  language: 'en' | 'ar';
  onLanguageChange: (lang: 'en' | 'ar') => void;
}

const TrafficLayerController: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  const map = useMap();
  const trafficLayerRef = useRef<google.maps.TrafficLayer | null>(null);

  useEffect(() => {
    if (!map) return;
    if (enabled) {
      if (!trafficLayerRef.current) {
        trafficLayerRef.current = new google.maps.TrafficLayer();
      }
      trafficLayerRef.current.setMap(map);
    } else if (trafficLayerRef.current) {
      trafficLayerRef.current.setMap(null);
    }

    return () => {
      if (trafficLayerRef.current) {
        trafficLayerRef.current.setMap(null);
      }
    };
  }, [map, enabled]);

  return null;
};

const CameraController: React.FC<{
  target: LatLngPoint | null;
  zoom?: number;
  triggerKey: number;
}> = ({ target, zoom = 17, triggerKey }) => {
  const map = useMap();

  useEffect(() => {
    if (!map || !target || triggerKey === 0) return;
    map.panTo(target);
    map.setZoom(zoom);
  }, [map, target, zoom, triggerKey]);

  return null;
};

interface NearbyMarkerItemProps {
  item: NearbyPlaceItem;
  isSelected: boolean;
  onSelect: (
    item: NearbyPlaceItem,
    marker: google.maps.marker.AdvancedMarkerElement
  ) => void;
}

const NearbyMarkerItem: React.FC<NearbyMarkerItemProps> = ({
  item,
  isSelected,
  onSelect,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <AdvancedMarker
      ref={markerRef}
      position={item.location}
      title={item.displayName}
      zIndex={isSelected ? 900 : 100}
      onClick={() => {
        if (marker) {
          onSelect(item, marker);
        }
      }}
    >
      <Pin
        background={isSelected ? '#0F172A' : '#FFFFFF'}
        borderColor={isSelected ? '#B91C1C' : '#334155'}
        glyphColor={isSelected ? '#FFFFFF' : '#0F172A'}
        scale={isSelected ? 1.15 : 0.95}
      />
    </AdvancedMarker>
  );
};

async function mapPlaceToResolvedClub(
  place: google.maps.places.Place,
  sourceQuery: string
): Promise<ResolvedClubPlace | null> {
  const loc = place.location;
  if (!loc) return null;

  const photos = (place.photos ?? []).slice(0, 6).map((p) => ({
    uri: p.getURI({ maxWidth: 900 }),
    attributions: (p.authorAttributions ?? []).map((a) => ({
      displayName: a.displayName ?? undefined,
      uri: a.uri ?? undefined,
    })),
  }));

  const reviews = (place.reviews ?? []).slice(0, 5).map((r) => ({
    rating: r.rating ?? undefined,
    text: r.text ?? undefined,
    relativePublishTimeDescription:
      r.relativePublishTimeDescription ?? undefined,
    authorName: r.authorAttribution?.displayName ?? undefined,
    authorUri: r.authorAttribution?.uri ?? undefined,
  }));

  let isOpen: boolean | null = null;
  try {
    if (typeof place.isOpen === 'function') {
      isOpen = (await place.isOpen()) ?? null;
    }
  } catch {
    isOpen = null;
  }

  return {
    id: place.id,
    displayName: place.displayName || 'World Striker TKD Academy',
    formattedAddress: place.formattedAddress || 'Talent Ville, Al Khobar, Saudi Arabia',
    location: { lat: loc.lat(), lng: loc.lng() },
    viewport: place.viewport ?? undefined,
    rating: place.rating ?? undefined,
    userRatingCount: place.userRatingCount ?? undefined,
    businessStatus: place.businessStatus ?? undefined,
    isOpen,
    weekdayDescriptions:
      place.regularOpeningHours?.weekdayDescriptions ?? undefined,
    nationalPhoneNumber: place.nationalPhoneNumber ?? undefined,
    internationalPhoneNumber: place.internationalPhoneNumber ?? undefined,
    websiteURI: place.websiteURI ?? undefined,
    googleMapsURI: place.googleMapsURI ?? undefined,
    primaryTypeDisplayName: place.primaryTypeDisplayName ?? undefined,
    editorialSummary: place.editorialSummary ?? undefined,
    plusCode: place.plusCode?.globalCode ?? place.plusCode?.compoundCode ?? undefined,
    photos,
    reviews,
    sourceQuery,
  };
}

export const AcademyMapExplorer: React.FC<AcademyMapExplorerProps> = ({
  language,
  onLanguageChange,
}) => {
  const placesLib = useMapsLibrary('places');
  const geometryLib = useMapsLibrary('geometry');

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mapType, setMapType] = useState<MapTypeOption>('hybrid');
  const [mapColorScheme, setMapColorScheme] = useState<ColorScheme>(
    ColorScheme.LIGHT
  );
  const [showTraffic, setShowTraffic] = useState<boolean>(false);

  const [candidates, setCandidates] = useState<ResolvedClubPlace[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    null
  );
  const [loadingClub, setLoadingClub] = useState<boolean>(true);
  const [clubError, setClubError] = useState<string | null>(null);

  const [isRefiningPin, setIsRefiningPin] = useState<boolean>(false);
  const [customEntranceLocation, setCustomEntranceLocation] =
    useState<LatLngPoint | null>(null);

  const [cameraTarget, setCameraTarget] = useState<LatLngPoint | null>(null);
  const [cameraZoom, setCameraZoom] = useState<number>(17);
  const [cameraTriggerKey, setCameraTriggerKey] = useState<number>(0);

  const [academyMarkerRef, academyMarker] = useAdvancedMarkerRef();
  const [academyInfoOpen, setAcademyInfoOpen] = useState<boolean>(true);

  const [copiedState, setCopiedState] = useState<'coords' | 'share' | null>(null);

  // Directions state
  const [originText, setOriginText] = useState<string>('');
  const [originPoint, setOriginPoint] = useState<LatLngPoint | null>(null);
  const [travelMode, setTravelMode] = useState<TravelModeOption>('DRIVING');
  const [routeSummary, setRouteSummary] = useState<ComputedRouteSummary | null>(
    null
  );
  const [routeLoading, setRouteLoading] = useState<boolean>(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [geoLoading, setGeoLoading] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [presetLoading, setPresetLoading] = useState<string | null>(null);

  // Nearby state
  const [nearbyCategory, setNearbyCategory] = useState<string>('cafe');
  const [nearbyPlaces, setNearbyPlaces] = useState<NearbyPlaceItem[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState<boolean>(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [selectedNearby, setSelectedNearby] = useState<{
    item: NearbyPlaceItem;
    marker: google.maps.marker.AdvancedMarkerElement;
  } | null>(null);

  // Gemini Maps Grounding initial verification
  const [groundingVerify, setGroundingVerify] =
    useState<GroundingResponse | null>(null);
  const [verifyingGrounding, setVerifyingGrounding] = useState<boolean>(false);
  const [verifyGroundingError, setVerifyGroundingError] = useState<string | null>(
    null
  );

  // Load any saved custom entrance coordinates from localStorage
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('wstkd_custom_entrance');
      if (saved) {
        const parsed = JSON.parse(saved) as LatLngPoint;
        if (
          typeof parsed?.lat === 'number' &&
          typeof parsed?.lng === 'number'
        ) {
          setCustomEntranceLocation(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const primaryClub = useMemo(() => {
    if (candidates.length === 0) return null;
    if (selectedCandidateId) {
      const found = candidates.find((c) => c.id === selectedCandidateId);
      if (found) return found;
    }
    return candidates[0];
  }, [candidates, selectedCandidateId]);

  const effectiveAcademyLocation = useMemo(() => {
    if (customEntranceLocation) return customEntranceLocation;
    return primaryClub?.location ?? null;
  }, [customEntranceLocation, primaryClub]);

  const triggerCamera = useCallback((target: LatLngPoint, zoom = 17) => {
    setCameraTarget(target);
    setCameraZoom(zoom);
    setCameraTriggerKey((k) => k + 1);
  }, []);

  // Resolve exact location of World Striker TKD Academy at Talent Ville, Al Khobar via Places API (New)
  const resolveClubLocations = useCallback(async () => {
    if (!placesLib) return;
    setLoadingClub(true);
    setClubError(null);

    const fields = [
      'id',
      'displayName',
      'formattedAddress',
      'location',
      'viewport',
      'rating',
      'userRatingCount',
      'regularOpeningHours',
      'nationalPhoneNumber',
      'internationalPhoneNumber',
      'websiteURI',
      'googleMapsURI',
      'photos',
      'reviews',
      'editorialSummary',
      'businessStatus',
      'primaryTypeDisplayName',
      'plusCode',
    ];

    const queries = [
      'World Striker TKD Academy Al Khobar',
      'World Striker Taekwondo Academy Talent Ville Al Khobar',
      'Talent Ville Al Khobar Saudi Arabia',
    ];

    try {
      const { Place } = placesLib;
      const resultsById: Record<string, ResolvedClubPlace> = {};

      for (const q of queries) {
        try {
          const request: google.maps.places.SearchByTextRequest = {
            textQuery: q,
            fields,
            locationBias: {
              center: AL_KHOBAR_VIEWPORT_CENTER,
              radius: 30000,
            },
            region: 'sa',
            language,
            maxResultCount: 4,
            internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
          } as google.maps.places.SearchByTextRequest;

          const { places } = await Place.searchByText(request);
          for (const p of places ?? []) {
            if (!p.id || resultsById[p.id]) continue;
            const mapped = await mapPlaceToResolvedClub(p, q);
            if (mapped) {
              resultsById[p.id] = mapped;
            }
          }
        } catch (innerErr) {
          notifyIfQuotaError(innerErr);
        }
      }

      const list = Object.values(resultsById);
      // Score candidates so exact "World Striker" / "TKD" / "Taekwondo" in Al Khobar is first, then "Talent Ville"
      list.sort((a, b) => {
        const score = (item: ResolvedClubPlace) => {
          const name = item.displayName.toLowerCase();
          const addr = item.formattedAddress.toLowerCase();
          let s = 0;
          if (name.includes('world striker') || name.includes('striker')) s += 100;
          if (name.includes('tkd') || name.includes('taekwondo')) s += 80;
          if (name.includes('talent') || name.includes('tallent')) s += 40;
          if (addr.includes('khobar') || addr.includes('الخبر')) s += 20;
          return s;
        };
        return score(b) - score(a);
      });

      if (list.length === 0) {
        setClubError(
          'Could not locate World Striker TKD Academy or Talent Ville in Google Places right now.'
        );
      } else {
        setCandidates(list);
        setSelectedCandidateId((prev) => prev || list[0].id);
        const focusTarget = customEntranceLocation || list[0].location;
        triggerCamera(focusTarget, 17);
      }
    } catch (err) {
      notifyIfQuotaError(err);
      setClubError(
        err instanceof Error ? err.message : 'Failed to load place details.'
      );
    } finally {
      setLoadingClub(false);
    }
  }, [placesLib, language, customEntranceLocation, triggerCamera]);

  useEffect(() => {
    void resolveClubLocations();
  }, [resolveClubLocations]);

  // Run Gemini Maps Grounding verification once coordinates resolve
  const runGroundingVerification = useCallback(async () => {
    if (!effectiveAcademyLocation) return;
    setVerifyingGrounding(true);
    setVerifyGroundingError(null);
    try {
      const res = await fetch('/api/grounding/verify-club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: effectiveAcademyLocation.lat,
          lng: effectiveAcademyLocation.lng,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429) {
          notifyIfQuotaError('RESOURCE_EXHAUSTED 429');
        }
        throw new Error(data.error || 'Unable to verify via Maps Grounding.');
      }
      setGroundingVerify(data as GroundingResponse);
    } catch (err) {
      notifyIfQuotaError(err);
      setVerifyGroundingError(
        err instanceof Error
          ? err.message
          : 'Unable to fetch Maps Grounding verification.'
      );
    } finally {
      setVerifyingGrounding(false);
    }
  }, [effectiveAcademyLocation, language]);

  useEffect(() => {
    if (effectiveAcademyLocation && !groundingVerify && !verifyingGrounding) {
      void runGroundingVerification();
    }
  }, [
    effectiveAcademyLocation,
    groundingVerify,
    verifyingGrounding,
    runGroundingVerification,
  ]);

  // Nearby Search (Place.searchNearby)
  const fetchNearbyAmenities = useCallback(
    async (categoryId: string) => {
      if (!placesLib || !effectiveAcademyLocation) return;
      const cat =
        NEARBY_CATEGORIES.find((c) => c.id === categoryId) ??
        NEARBY_CATEGORIES[0];

      setNearbyLoading(true);
      setNearbyError(null);
      setSelectedNearby(null);

      try {
        const { Place, SearchNearbyRankPreference } = placesLib;
        const request: google.maps.places.SearchNearbyRequest = {
          fields: [
            'id',
            'displayName',
            'location',
            'formattedAddress',
            'rating',
            'userRatingCount',
            'businessStatus',
            'primaryTypeDisplayName',
            'googleMapsURI',
          ],
          locationRestriction: {
            center: effectiveAcademyLocation,
            radius: 2500,
          },
          includedPrimaryTypes: cat.types,
          maxResultCount: 10,
          rankPreference: SearchNearbyRankPreference.DISTANCE,
          language,
          region: 'sa',
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        } as google.maps.places.SearchNearbyRequest;

        const { places } = await Place.searchNearby(request);
        const mapped: NearbyPlaceItem[] = (places ?? [])
          .filter((p) => Boolean(p.location))
          .map((p) => {
            const loc = { lat: p.location!.lat(), lng: p.location!.lng() };
            let dist: number | undefined;
            if (geometryLib?.spherical) {
              dist = Math.round(
                geometryLib.spherical.computeDistanceBetween(
                  effectiveAcademyLocation,
                  loc
                )
              );
            }
            return {
              id: p.id,
              displayName: p.displayName || 'Nearby Place',
              formattedAddress: p.formattedAddress || '',
              location: loc,
              rating: p.rating ?? undefined,
              userRatingCount: p.userRatingCount ?? undefined,
              businessStatus: p.businessStatus ?? undefined,
              primaryTypeDisplayName: p.primaryTypeDisplayName ?? undefined,
              googleMapsURI: p.googleMapsURI ?? undefined,
              distanceMeters: dist,
              category: cat.label,
            };
          });

        setNearbyPlaces(mapped);
      } catch (err) {
        notifyIfQuotaError(err);
        setNearbyError(
          err instanceof Error
            ? err.message
            : 'Unable to load nearby places right now.'
        );
        setNearbyPlaces([]);
      } finally {
        setNearbyLoading(false);
      }
    },
    [placesLib, geometryLib, effectiveAcademyLocation, language]
  );

  useEffect(() => {
    if (activeTab === 'nearby' && effectiveAcademyLocation) {
      void fetchNearbyAmenities(nearbyCategory);
    }
  }, [activeTab, nearbyCategory, effectiveAcademyLocation, fetchNearbyAmenities]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.');
      return;
    }
    setGeoLoading(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLoading(false);
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setOriginText('My Current Location');
        setOriginPoint(coords);
        setActiveTab('directions');
      },
      (err) => {
        setGeoLoading(false);
        setGeoError(
          err.message ||
            'Location permission denied. Search an Al Khobar address above instead.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSelectLandmarkPreset = async (landmarkQuery: string) => {
    if (!placesLib) return;
    setPresetLoading(landmarkQuery);
    setGeoError(null);
    try {
      const { Place } = placesLib;
      const { places } = await Place.searchByText({
        textQuery: landmarkQuery,
        fields: ['displayName', 'formattedAddress', 'location'],
        region: 'sa',
        language,
        maxResultCount: 1,
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      } as google.maps.places.SearchByTextRequest);
      const first = places?.[0];
      if (first?.location) {
        const label = first.displayName || landmarkQuery;
        setOriginText(label);
        setOriginPoint({
          lat: first.location.lat(),
          lng: first.location.lng(),
        });
      } else {
        setGeoError(`Could not resolve "${landmarkQuery}".`);
      }
    } catch (err) {
      notifyIfQuotaError(err);
      setGeoError('Unable to resolve landmark coordinates.');
    } finally {
      setPresetLoading(null);
    }
  };

  const handleCopyCoordinates = async () => {
    if (!effectiveAcademyLocation) return;
    const text = `${effectiveAcademyLocation.lat.toFixed(6)}, ${effectiveAcademyLocation.lng.toFixed(6)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState('coords');
      window.setTimeout(() => setCopiedState(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleShareLocation = async () => {
    if (!effectiveAcademyLocation) return;
    const shareUrl =
      primaryClub?.googleMapsURI ||
      `https://www.google.com/maps/search/?api=1&query=${effectiveAcademyLocation.lat},${effectiveAcademyLocation.lng}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: primaryClub?.displayName || 'World Striker TKD Academy',
          text:
            primaryClub?.formattedAddress ||
            'Talent Ville, Al Khobar, Saudi Arabia',
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedState('share');
        window.setTimeout(() => setCopiedState(null), 2000);
      }
    } catch {
      // User canceled share
    }
  };

  const handlePinDragEnd = (e: google.maps.MapMouseEvent) => {
    if (!e.latLng) return;
    const next = { lat: e.latLng.lat(), lng: e.latLng.lng() };
    setCustomEntranceLocation(next);
    try {
      window.localStorage.setItem('wstkd_custom_entrance', JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const handleResetCustomPin = () => {
    setCustomEntranceLocation(null);
    setIsRefiningPin(false);
    try {
      window.localStorage.removeItem('wstkd_custom_entrance');
    } catch {
      // Ignore
    }
    if (primaryClub) {
      triggerCamera(primaryClub.location, 17);
    }
  };

  const activePlaceName =
    primaryClub?.displayName || 'World Striker TKD Academy';
  const activeAddress =
    primaryClub?.formattedAddress || 'Talent Ville, Al Khobar, Saudi Arabia';
  const externalDirectionsUrl = effectiveAcademyLocation
    ? `https://www.google.com/maps/dir/?api=1&destination=${effectiveAcademyLocation.lat},${effectiveAcademyLocation.lng}`
    : 'https://www.google.com/maps/search/?api=1&query=World+Striker+TKD+Academy+Talent+Ville+Al+Khobar';

  return (
    <div className="flex flex-col h-full min-h-screen bg-slate-50 text-slate-900">
      {/* Three-Zone Top Bar Contract */}
      <header className="h-16 px-4 lg:px-6 bg-white border-b border-slate-200 flex items-center justify-between gap-8 shrink-0">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('overview');
            if (effectiveAcademyLocation) {
              triggerCamera(effectiveAcademyLocation, 17);
            }
          }}
          className="font-display text-2xl font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0"
        >
          World Striker TKD
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Map sections"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'directions', label: 'Directions' },
              { id: 'nearby', label: 'Nearby' },
              { id: 'streetview', label: 'Street View' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                activeTab === item.id
                  ? 'text-red-700 border-red-700 font-semibold'
                  : 'text-slate-600 border-transparent hover:text-slate-950'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('directions')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Navigation className="w-3.5 h-3.5" />
            Get Directions
          </button>
        </div>
      </header>

      {/* Mobile Tab Bar (below header on small screens) */}
      <div className="md:hidden flex items-center gap-1 p-1.5 bg-white border-b border-slate-200 overflow-x-auto shrink-0">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'directions', label: 'Directions' },
            { id: 'nearby', label: 'Nearby' },
            { id: 'streetview', label: 'Street View' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              activeTab === item.id
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Main Spatial Workspace */}
      <main className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Map Canvas Viewport */}
        <section className="relative flex-1 min-h-[420px] h-[52vh] lg:h-full bg-slate-200">
          {/* Map Controls Toolbar */}
          <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-white/95 backdrop-blur border border-slate-200 rounded-lg shadow-sm pointer-events-auto">
              {(
                [
                  { id: 'roadmap', label: 'Map' },
                  { id: 'hybrid', label: 'Satellite' },
                  { id: 'terrain', label: 'Terrain' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMapType(t.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                    mapType === t.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
              <div className="w-px h-4 bg-slate-200 mx-0.5" />
              <button
                type="button"
                onClick={() => setShowTraffic((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                  showTraffic
                    ? 'bg-red-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Traffic
              </button>
              <button
                type="button"
                onClick={() =>
                  setMapColorScheme((prev) =>
                    prev === ColorScheme.LIGHT
                      ? ColorScheme.DARK
                      : ColorScheme.LIGHT
                  )
                }
                className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md whitespace-nowrap transition-colors"
              >
                {mapColorScheme === ColorScheme.LIGHT ? 'Dark Map' : 'Light Map'}
              </button>
            </div>

            <div className="flex items-center gap-1.5 pointer-events-auto">
              {effectiveAcademyLocation && (
                <button
                  type="button"
                  onClick={() => {
                    triggerCamera(effectiveAcademyLocation, 17);
                    setAcademyInfoOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/95 backdrop-blur text-slate-900 border border-slate-200 rounded-lg shadow-sm hover:bg-slate-50 whitespace-nowrap"
                >
                  <Crosshair className="w-3.5 h-3.5 text-red-700" />
                  Center Academy
                </button>
              )}
            </div>
          </div>

          {isRefiningPin && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 bg-slate-900 text-white px-4 py-2 rounded-lg shadow-lg text-xs flex items-center gap-3">
              <span>
                Drag the red academy marker or click the map to mark the exact
                Talent Ville entrance.
              </span>
              <button
                type="button"
                onClick={() => setIsRefiningPin(false)}
                className="px-2.5 py-1 bg-red-700 hover:bg-red-800 rounded text-white font-semibold whitespace-nowrap"
              >
                Done
              </button>
            </div>
          )}

          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={AL_KHOBAR_VIEWPORT_CENTER}
            defaultZoom={13}
            mapTypeId={mapType}
            colorScheme={mapColorScheme}
            gestureHandling="greedy"
            streetViewControl={true}
            mapTypeControl={false}
            fullscreenControl={true}
            zoomControl={true}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={(ev) => {
              if (isRefiningPin && ev.detail.latLng) {
                const next = ev.detail.latLng;
                setCustomEntranceLocation(next);
                try {
                  window.localStorage.setItem(
                    'wstkd_custom_entrance',
                    JSON.stringify(next)
                  );
                } catch {
                  // Ignore
                }
              }
            }}
            className="w-full h-full"
          >
            <TrafficLayerController enabled={showTraffic} />
            <CameraController
              target={cameraTarget}
              zoom={cameraZoom}
              triggerKey={cameraTriggerKey}
            />

            <RouteLayer
              origin={originPoint}
              originLabel={originText || 'Selected Origin'}
              destination={effectiveAcademyLocation}
              destinationLabel={activePlaceName}
              travelMode={travelMode}
              onRouteComputed={setRouteSummary}
              onRouteLoading={setRouteLoading}
              onRouteError={setRouteError}
            />

            {/* Primary Academy Marker */}
            {effectiveAcademyLocation && (
              <AdvancedMarker
                ref={academyMarkerRef}
                position={effectiveAcademyLocation}
                title={activePlaceName}
                draggable={isRefiningPin}
                onDragEnd={handlePinDragEnd}
                zIndex={1000}
                collisionBehavior={
                  CollisionBehavior.REQUIRED_AND_HIDES_OPTIONAL
                }
                onClick={() => setAcademyInfoOpen(true)}
              >
                <div className="flex flex-col items-center cursor-pointer group">
                  <div className="px-2.5 py-1 mb-1 bg-slate-950 text-white text-[11px] font-semibold rounded shadow-md border border-white/15 whitespace-nowrap">
                    {activePlaceName}
                  </div>
                  <div
                    className={`w-11 h-11 rounded-full p-0.5 shadow-lg border-2 transition-transform group-hover:scale-105 ${
                      isRefiningPin
                        ? 'bg-amber-500 border-white'
                        : 'bg-red-700 border-white'
                    }`}
                  >
                    <img
                      src={ACADEMY_CREST_SRC}
                      alt="World Striker TKD Academy Crest"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover rounded-full"
                    />
                  </div>
                  <div className="w-2.5 h-2.5 bg-red-700 rotate-45 -mt-1.5 border-r border-b border-white" />
                </div>
              </AdvancedMarker>
            )}

            {/* Primary Academy InfoWindow */}
            {academyInfoOpen && academyMarker && effectiveAcademyLocation && (
              <InfoWindow
                anchor={academyMarker}
                pixelOffset={[0, -6]}
                onCloseClick={() => setAcademyInfoOpen(false)}
              >
                <div className="max-w-[260px] p-1 space-y-2 text-slate-900">
                  <div>
                    <h3 className="text-sm font-bold text-slate-950 leading-snug">
                      {activePlaceName}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {activeAddress}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    {primaryClub?.rating !== undefined && (
                      <>
                        <span className="font-semibold text-slate-900">
                          {primaryClub.rating.toFixed(1)} ★
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {primaryClub.userRatingCount ?? 0} reviews
                        </span>
                      </>
                    )}
                    {primaryClub?.isOpen !== null &&
                      primaryClub?.isOpen !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              primaryClub.isOpen
                                ? 'text-emerald-700 font-medium'
                                : 'text-red-700 font-medium'
                            }
                          >
                            {primaryClub.isOpen ? 'Open' : 'Closed'}
                          </span>
                        </>
                      )}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('directions');
                        setAcademyInfoOpen(false);
                      }}
                      className="px-2.5 py-1.5 text-xs font-semibold bg-red-700 text-white rounded hover:bg-red-800 whitespace-nowrap"
                    >
                      Route Here
                    </button>
                    <a
                      href={externalDirectionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-300 text-slate-800 rounded hover:bg-slate-50 whitespace-nowrap"
                    >
                      Google Maps
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </InfoWindow>
            )}

            {/* Nearby Amenity Markers */}
            {activeTab === 'nearby' &&
              nearbyPlaces.map((item) => (
                <NearbyMarkerItem
                  key={item.id}
                  item={item}
                  isSelected={selectedNearby?.item.id === item.id}
                  onSelect={(selectedItem, markerEl) => {
                    setSelectedNearby({ item: selectedItem, marker: markerEl });
                    triggerCamera(selectedItem.location, 16);
                  }}
                />
              ))}

            {activeTab === 'nearby' && selectedNearby && (
              <InfoWindow
                anchor={selectedNearby.marker}
                pixelOffset={[0, -4]}
                onCloseClick={() => setSelectedNearby(null)}
              >
                <div className="max-w-[240px] p-1 space-y-1.5 text-slate-900">
                  <div className="text-sm font-bold text-slate-950">
                    {selectedNearby.item.displayName}
                  </div>
                  <div className="text-xs text-slate-600">
                    {selectedNearby.item.formattedAddress}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
                    {selectedNearby.item.distanceMeters !== undefined && (
                      <span>
                        {(selectedNearby.item.distanceMeters / 1000).toFixed(2)}{' '}
                        km from club
                      </span>
                    )}
                    {selectedNearby.item.rating !== undefined && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{selectedNearby.item.rating.toFixed(1)} ★</span>
                      </>
                    )}
                  </div>
                  {selectedNearby.item.googleMapsURI && (
                    <a
                      href={selectedNearby.item.googleMapsURI}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline pt-1"
                    >
                      Open in Google Maps
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </section>

        {/* Right Inspector Sidebar */}
        <aside className="w-full lg:w-[440px] xl:w-[480px] bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col min-h-0 overflow-hidden shrink-0">
          {/* Inspector Sub-Toolbar: Location Verification Context & Language */}
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 truncate">
                Talent Ville · Al Khobar · Saudi Arabia
              </div>
              {effectiveAcademyLocation && (
                <div className="font-mono text-xs text-slate-800 tabular-nums">
                  {effectiveAcademyLocation.lat.toFixed(6)},{' '}
                  {effectiveAcademyLocation.lng.toFixed(6)}
                </div>
              )}
            </div>
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-md shrink-0">
              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                className={`px-2 py-1 text-xs font-medium rounded transition-colors ${
                  language === 'en'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('ar')}
                className={`px-2 py-1 text-xs font-medium rounded transition-colors ${
                  language === 'ar'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                العربية
              </button>
            </div>
          </div>

          {/* Scrollable Tab Content */}
          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            {activeTab === 'overview' && (
              <>
                {/* Visual Header / Place Photo */}
                <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-900 aspect-[16/9]">
                  <img
                    src={
                      primaryClub?.photos?.[0]?.uri || DOJANG_FALLBACK_SRC
                    }
                    alt={activePlaceName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    <div className="text-xs text-slate-200">
                      {primaryClub?.primaryTypeDisplayName ||
                        'Taekwondo & Martial Arts Academy'}
                      {primaryClub?.plusCode ? ` · ${primaryClub.plusCode}` : ''}
                    </div>
                    <h1 className="font-display text-2xl font-bold tracking-tight leading-tight text-balance">
                      {activePlaceName}
                    </h1>
                  </div>
                </div>

                {loadingClub && (
                  <div className="p-4 border border-slate-200 rounded-lg bg-slate-50 text-xs text-slate-600">
                    Resolving exact Google Maps listing for World Striker TKD
                    Academy at Talent Ville, Al Khobar...
                  </div>
                )}

                {clubError && (
                  <div className="p-4 border border-red-200 rounded-lg bg-red-50 text-xs text-red-800 flex items-center justify-between gap-2">
                    <span>{clubError}</span>
                    <button
                      type="button"
                      onClick={() => void resolveClubLocations()}
                      className="underline font-semibold shrink-0"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {/* Candidate Switcher if Google Places finds multiple matches (Club vs Talent Ville Complex) */}
                {candidates.length > 1 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-700">
                      Matched Google Maps Listings ({candidates.length})
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {candidates.map((cand) => {
                        const isActive = primaryClub?.id === cand.id;
                        return (
                          <button
                            key={cand.id}
                            type="button"
                            onClick={() => {
                              setSelectedCandidateId(cand.id);
                              setCustomEntranceLocation(null);
                              triggerCamera(cand.location, 17);
                              setAcademyInfoOpen(true);
                            }}
                            className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                              isActive
                                ? 'border-red-700 bg-red-50/50'
                                : 'border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-900 truncate">
                                {cand.displayName}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                                {cand.location.lat.toFixed(4)},{' '}
                                {cand.location.lng.toFixed(4)}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {cand.formattedAddress}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Primary Metadata & Quick Actions */}
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    {primaryClub?.rating !== undefined && (
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-900 tabular-nums">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        {primaryClub.rating.toFixed(1)} (
                        {primaryClub.userRatingCount ?? 0} reviews)
                      </span>
                    )}
                    {primaryClub?.isOpen !== null &&
                      primaryClub?.isOpen !== undefined && (
                        <>
                          {primaryClub?.rating !== undefined && (
                            <span aria-hidden="true">·</span>
                          )}
                          <span
                            className={
                              primaryClub.isOpen
                                ? 'text-emerald-700 font-semibold'
                                : 'text-red-700 font-semibold'
                            }
                          >
                            {primaryClub.isOpen ? 'Open Now' : 'Currently Closed'}
                          </span>
                        </>
                      )}
                    {primaryClub?.businessStatus && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">
                          {primaryClub.businessStatus
                            .toLowerCase()
                            .replace(/_/g, ' ')}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Quick Action Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('directions')}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 whitespace-nowrap"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Directions
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('streetview')}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      360° View
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyCoordinates()}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      {copiedState === 'coords' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedState === 'coords' ? 'Copied' : 'Copy GPS'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareLocation()}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      {copiedState === 'share' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5" />
                      )}
                      {copiedState === 'share' ? 'Link Copied' : 'Share'}
                    </button>
                  </div>

                  {/* Contact & Exact Pin Info */}
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
                    <div className="p-3.5 flex items-start gap-3">
                      <MapPin className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-xs font-medium text-slate-900">
                          {activeAddress}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <button
                            type="button"
                            onClick={() => setIsRefiningPin((v) => !v)}
                            className="text-red-700 font-semibold hover:underline"
                          >
                            {isRefiningPin
                              ? 'Finish Entrance Pin Adjustment'
                              : 'Refine Exact Entrance Pin'}
                          </button>
                          {customEntranceLocation && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={handleResetCustomPin}
                                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 underline"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Reset to Google Pin
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {(primaryClub?.nationalPhoneNumber ||
                      primaryClub?.internationalPhoneNumber) && (
                      <div className="p-3.5 flex items-center gap-3">
                        <Phone className="w-4 h-4 text-slate-500 shrink-0" />
                        <a
                          href={`tel:${primaryClub.internationalPhoneNumber || primaryClub.nationalPhoneNumber}`}
                          className="text-xs font-medium text-slate-900 hover:text-red-700 tabular-nums"
                        >
                          {primaryClub.internationalPhoneNumber ||
                            primaryClub.nationalPhoneNumber}
                        </a>
                      </div>
                    )}

                    {primaryClub?.websiteURI && (
                      <div className="p-3.5 flex items-center gap-3">
                        <Globe className="w-4 h-4 text-slate-500 shrink-0" />
                        <a
                          href={primaryClub.websiteURI}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-medium text-red-700 hover:underline truncate"
                        >
                          {primaryClub.websiteURI}
                        </a>
                      </div>
                    )}

                    <div className="p-3.5 flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-600">
                        Official Google Maps Listing
                      </span>
                      <a
                        href={
                          primaryClub?.googleMapsURI || externalDirectionsUrl
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline whitespace-nowrap"
                      >
                        Open in Google Maps
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  {/* Weekly Opening Hours */}
                  {primaryClub?.weekdayDescriptions &&
                    primaryClub.weekdayDescriptions.length > 0 && (
                      <div className="border border-slate-200 rounded-lg p-3.5 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                          <Clock className="w-4 h-4 text-slate-500" />
                          Opening Hours
                        </div>
                        <ul className="space-y-1 text-xs text-slate-600 tabular-nums">
                          {primaryClub.weekdayDescriptions.map((line, i) => (
                            <li key={i} className="leading-relaxed">
                              {line}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                  {/* Additional Place Photos */}
                  {primaryClub?.photos && primaryClub.photos.length > 1 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-900">
                        Google Maps Photos
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {primaryClub.photos.slice(1, 4).map((photo, idx) => (
                          <div
                            key={idx}
                            className="aspect-[4/3] rounded-md overflow-hidden border border-slate-200 bg-slate-100"
                          >
                            <img
                              src={photo.uri}
                              alt={`${activePlaceName} view ${idx + 2}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                      {primaryClub.photos[0]?.attributions?.[0]?.displayName && (
                        <div className="text-[11px] text-slate-400">
                          Photo attribution:{' '}
                          {primaryClub.photos[0].attributions[0].displayName}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Real Google Reviews */}
                  {primaryClub?.reviews && primaryClub.reviews.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="text-xs font-semibold text-slate-900">
                        Recent Google Reviews
                      </div>
                      <div className="space-y-2">
                        {primaryClub.reviews.map((rev, idx) => (
                          <div
                            key={idx}
                            className="p-3 border border-slate-200 rounded-lg bg-slate-50/60 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-900 truncate">
                                {rev.authorName || 'Google Reviewer'}
                              </span>
                              <span className="text-slate-500 tabular-nums shrink-0">
                                {rev.rating ? `${rev.rating} ★` : ''}{' '}
                                {rev.relativePublishTimeDescription
                                  ? `· ${rev.relativePublishTimeDescription}`
                                  : ''}
                              </span>
                            </div>
                            {rev.text && (
                              <p className="text-xs text-slate-600 leading-relaxed">
                                {rev.text}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Maps Grounding Verification Section */}
                  <div className="pt-2 border-t border-slate-200">
                    <GroundingAssistant
                      location={effectiveAcademyLocation}
                      placeName={activePlaceName}
                      language={language}
                      initialVerification={groundingVerify}
                      verifying={verifyingGrounding}
                      verifyError={verifyGroundingError}
                      onRetryVerify={() => void runGroundingVerification()}
                    />
                  </div>
                </div>
              </>
            )}

            {activeTab === 'directions' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-2xl font-bold text-slate-950">
                    Directions to {activePlaceName}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeAddress}
                  </p>
                </div>

                {/* Travel Mode Selector */}
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'DRIVING', label: 'Drive', icon: Car },
                      { id: 'WALKING', label: 'Walk', icon: Footprints },
                      { id: 'TRANSIT', label: 'Transit', icon: TrainFront },
                    ] as const
                  ).map((mode) => {
                    const Icon = mode.icon;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setTravelMode(mode.id)}
                        className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-colors ${
                          travelMode === mode.id
                            ? 'bg-white text-slate-950 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {mode.label}
                      </button>
                    );
                  })}
                </div>

                {/* Origin Search + GPS */}
                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Starting Point
                  </label>
                  <AutocompleteInput
                    value={originText}
                    onChange={setOriginText}
                    biasCenter={effectiveAcademyLocation}
                    onSelectLocation={({ label, location }) => {
                      setOriginText(label);
                      setOriginPoint(location);
                    }}
                  />

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      disabled={geoLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                    >
                      <Crosshair className="w-3.5 h-3.5 text-red-700" />
                      {geoLoading ? 'Locating...' : 'Use My Current Location'}
                    </button>

                    {originPoint && (
                      <button
                        type="button"
                        onClick={() => {
                          setOriginPoint(null);
                          setOriginText('');
                          setRouteSummary(null);
                        }}
                        className="text-xs text-slate-500 hover:text-slate-800 underline"
                      >
                        Clear Route
                      </button>
                    )}
                  </div>

                  {geoError && (
                    <div className="p-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700">
                      {geoError}
                    </div>
                  )}
                </div>

                {/* Quick Al Khobar Landmarks */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700">
                    Quick Al Khobar / Dhahran Origins
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {LANDMARK_PRESETS.map((landmark) => (
                      <button
                        key={landmark}
                        type="button"
                        disabled={presetLoading === landmark}
                        onClick={() => void handleSelectLandmarkPreset(landmark)}
                        className="px-2.5 py-1.5 text-xs text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-md transition-colors"
                      >
                        {presetLoading === landmark
                          ? 'Resolving...'
                          : landmark.split(',')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Route Computation Status & Summary */}
                {routeLoading && (
                  <div className="p-4 border border-slate-200 rounded-lg bg-slate-50 text-xs text-slate-600">
                    Calculating optimal route via Google Routes API...
                  </div>
                )}

                {routeError && (
                  <div className="p-3 border border-red-200 rounded-lg bg-red-50 text-xs text-red-800">
                    {routeError}
                  </div>
                )}

                {routeSummary && (
                  <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
                    <div className="p-4 bg-slate-950 text-white flex items-center justify-between gap-4">
                      <div>
                        <div className="text-[11px] text-slate-300">
                          Estimated {routeSummary.travelMode.toLowerCase()} time
                        </div>
                        <div className="font-display text-3xl font-bold tabular-nums">
                          {Math.max(
                            1,
                            Math.round(routeSummary.durationMillis / 60000)
                          )}{' '}
                          min
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-slate-300">
                          Total Distance
                        </div>
                        <div className="font-mono text-lg font-semibold tabular-nums">
                          {(routeSummary.distanceMeters / 1000).toFixed(1)} km
                        </div>
                      </div>
                    </div>

                    {routeSummary.steps.length > 0 && (
                      <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                        {routeSummary.steps.map((step, idx) => (
                          <div
                            key={idx}
                            className="p-3 text-xs flex items-start justify-between gap-3"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span className="font-mono text-[11px] text-slate-400 tabular-nums mt-0.5">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <span className="text-slate-800 leading-relaxed">
                                {step.instruction}
                              </span>
                            </div>
                            <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                              {step.distanceMeters >= 1000
                                ? `${(step.distanceMeters / 1000).toFixed(1)} km`
                                : `${step.distanceMeters} m`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <a
                  href={externalDirectionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                >
                  <Navigation className="w-4 h-4" />
                  Launch Live Turn-by-Turn in Google Maps
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            {activeTab === 'nearby' && (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-slate-950">
                    Around Talent Ville
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Live places within 2.5 km of {activePlaceName} for parents
                    and visiting athletes.
                  </p>
                </div>

                {/* Interactive Category Filter Buttons */}
                <div className="flex flex-wrap gap-1.5">
                  {NEARBY_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setNearbyCategory(cat.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        nearbyCategory === cat.id
                          ? 'bg-red-700 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {nearbyLoading && (
                  <div className="p-4 border border-slate-200 rounded-lg bg-slate-50 text-xs text-slate-600">
                    Searching nearby places on Google Maps...
                  </div>
                )}

                {nearbyError && (
                  <div className="p-3 border border-red-200 rounded-lg bg-red-50 text-xs text-red-800">
                    {nearbyError}
                  </div>
                )}

                {!nearbyLoading && !nearbyError && nearbyPlaces.length === 0 && (
                  <div className="p-4 border border-slate-200 rounded-lg bg-slate-50 text-xs text-slate-600">
                    No places returned for this category nearby. Try another
                    category above.
                  </div>
                )}

                <div className="space-y-2">
                  {nearbyPlaces.map((place) => {
                    const isSelected = selectedNearby?.item.id === place.id;
                    return (
                      <div
                        key={place.id}
                        className={`p-3.5 border rounded-lg transition-colors ${
                          isSelected
                            ? 'border-red-700 bg-red-50/40'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => triggerCamera(place.location, 16)}
                            className="text-left min-w-0 flex-1"
                          >
                            <div className="text-sm font-semibold text-slate-900 truncate">
                              {place.displayName}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {place.formattedAddress}
                            </div>
                          </button>
                          {place.distanceMeters !== undefined && (
                            <span className="font-mono text-xs font-medium text-slate-700 tabular-nums shrink-0">
                              {place.distanceMeters >= 1000
                                ? `${(place.distanceMeters / 1000).toFixed(2)} km`
                                : `${place.distanceMeters} m`}
                            </span>
                          )}
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="text-slate-600 tabular-nums">
                            {place.rating !== undefined
                              ? `${place.rating.toFixed(1)} ★ (${place.userRatingCount ?? 0})`
                              : place.primaryTypeDisplayName || place.category}
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setOriginText(place.displayName);
                                setOriginPoint(place.location);
                                setActiveTab('directions');
                              }}
                              className="font-semibold text-slate-800 hover:text-red-700"
                            >
                              Route to Club
                            </button>
                            {place.googleMapsURI && (
                              <a
                                href={place.googleMapsURI}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline"
                              >
                                Maps
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'streetview' && (
              <div className="space-y-6">
                <StreetViewPanel
                  position={effectiveAcademyLocation}
                  placeName={activePlaceName}
                />

                <div className="pt-4 border-t border-slate-200">
                  <GroundingAssistant
                    location={effectiveAcademyLocation}
                    placeName={activePlaceName}
                    language={language}
                    initialVerification={groundingVerify}
                    verifying={verifyingGrounding}
                    verifyError={verifyGroundingError}
                    onRetryVerify={() => void runGroundingVerification()}
                  />
                </div>
              </div>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
};
