export type WorkspaceTab = 'overview' | 'directions' | 'nearby' | 'streetview';

export type MapTypeOption = 'roadmap' | 'satellite' | 'hybrid' | 'terrain';

export type TravelModeOption = 'DRIVING' | 'WALKING' | 'TRANSIT';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface PlacePhotoItem {
  uri: string;
  attributions: Array<{
    displayName?: string;
    uri?: string;
  }>;
}

export interface PlaceReviewItem {
  rating?: number;
  text?: string;
  relativePublishTimeDescription?: string;
  authorName?: string;
  authorUri?: string;
}

export interface ResolvedClubPlace {
  id: string;
  displayName: string;
  formattedAddress: string;
  location: LatLngPoint;
  viewport?: google.maps.LatLngBoundsLiteral | google.maps.LatLngBounds;
  rating?: number;
  userRatingCount?: number;
  businessStatus?: string;
  isOpen?: boolean | null;
  weekdayDescriptions?: string[];
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteURI?: string;
  googleMapsURI?: string;
  primaryTypeDisplayName?: string;
  editorialSummary?: string;
  plusCode?: string;
  photos: PlacePhotoItem[];
  reviews: PlaceReviewItem[];
  sourceQuery: string;
}

export interface NearbyPlaceItem {
  id: string;
  displayName: string;
  formattedAddress: string;
  location: LatLngPoint;
  rating?: number;
  userRatingCount?: number;
  businessStatus?: string;
  primaryTypeDisplayName?: string;
  googleMapsURI?: string;
  distanceMeters?: number;
  category: string;
}

export interface RouteStepSummary {
  instruction: string;
  distanceMeters: number;
  durationMillis: number;
}

export interface ComputedRouteSummary {
  distanceMeters: number;
  durationMillis: number;
  steps: RouteStepSummary[];
  originLabel: string;
  destinationLabel: string;
  travelMode: TravelModeOption;
}

export interface GroundingSource {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets?: Array<{
    text: string;
    uri?: string;
    author?: string;
  }>;
}

export interface GroundingResponse {
  text: string;
  sources: GroundingSource[];
  widgetContextToken?: string;
}
