import React, { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import type {
  ComputedRouteSummary,
  LatLngPoint,
  RouteStepSummary,
  TravelModeOption,
} from '../types/maps';
import { notifyIfQuotaError } from '../utils/quota';

interface RouteLayerProps {
  origin: LatLngPoint | null;
  originLabel: string;
  destination: LatLngPoint | null;
  destinationLabel: string;
  travelMode: TravelModeOption;
  onRouteComputed: (summary: ComputedRouteSummary | null) => void;
  onRouteLoading: (loading: boolean) => void;
  onRouteError: (error: string | null) => void;
}

export const RouteLayer: React.FC<RouteLayerProps> = ({
  origin,
  originLabel,
  destination,
  destinationLabel,
  travelMode,
  onRouteComputed,
  onRouteLoading,
  onRouteError,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if (!map || !routesLib || !origin || !destination) {
      onRouteComputed(null);
      onRouteError(null);
      onRouteLoading(false);
      return;
    }

    let cancelled = false;
    onRouteLoading(true);
    onRouteError(null);

    const request = {
      origin,
      destination,
      travelMode,
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
    };

    const RouteClass = routesLib.Route as unknown as {
      computeRoutes: (req: typeof request) => Promise<{
        routes?: Array<{
          distanceMeters?: number;
          durationMillis?: number;
          viewport?: google.maps.LatLngBounds;
          legs?: Array<{
            steps?: Array<{
              instructions?: string;
              distanceMeters?: number;
              durationMillis?: number;
            }>;
          }>;
          createPolylines: () => google.maps.Polyline[];
        }>;
      }>;
    };

    RouteClass.computeRoutes(request)
      .then(({ routes }) => {
        if (cancelled) return;
        onRouteLoading(false);

        if (!routes || routes.length === 0) {
          onRouteComputed(null);
          onRouteError(
            `No ${travelMode.toLowerCase()} route found between these points.`
          );
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#B91C1C',
            strokeWeight: 6,
            strokeOpacity: 0.92,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 64);
        }

        const rawSteps = primaryRoute.legs?.[0]?.steps ?? [];
        const steps: RouteStepSummary[] = rawSteps
          .map((s) => ({
            instruction: s.instructions || 'Continue along route',
            distanceMeters: s.distanceMeters ?? 0,
            durationMillis: s.durationMillis ?? 0,
          }))
          .filter((s) => Boolean(s.instruction));

        onRouteComputed({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          steps,
          originLabel,
          destinationLabel,
          travelMode,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        onRouteLoading(false);
        onRouteComputed(null);
        notifyIfQuotaError(err);
        onRouteError(
          err instanceof Error
            ? err.message
            : 'Unable to calculate route. Try switching to Driving mode.'
        );
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [
    map,
    routesLib,
    origin,
    originLabel,
    destination,
    destinationLabel,
    travelMode,
    onRouteComputed,
    onRouteLoading,
    onRouteError,
  ]);

  return null;
};
