export type PropertyType = 'apartment' | 'independent-house' | 'villa' | 'plot' | 'penthouse' | 'commercial';
export type Furnishing = 'unfurnished' | 'semi-furnished' | 'furnished';
export type AppointmentStatus = 'pending' | 'confirmed' | 'cancelled';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface PropertyImage {
  id: string;
  url: string;
}

export interface Property {
  id: string;
  slug: string;
  title: string;
  description: string;
  type: PropertyType;
  price: number;
  areaSqft: number;
  pricePerSqft: number | null;
  bedrooms: number;
  bathrooms: number;
  furnishing: Furnishing;
  amenities: string[];
  location: { address: string; locality: string; city: string; state: string; pincode: string };
  images: PropertyImage[];
  status: 'available' | 'sold';
  isDemo?: boolean;
  version: number;
  ownerId: string | null;
  owner?: { id: string; name: string; memberSince: string };
  createdAt: string;
  updatedAt: string;
  requests?: { pending: number; total: number };
}

export interface PropertyList {
  items: Property[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PropertyMeta {
  types: PropertyType[];
  amenities: string[];
  furnishing: Furnishing[];
  cities: { name: string; count: number }[];
  priceRange: { min: number; max: number };
  total: number;
  maxImages: number;
}

export interface Appointment {
  id: string;
  property: { id: string | null; slug?: string; title?: string; city?: string; locality?: string; image: string | null; price: number | null; removed: boolean };
  name: string;
  email?: string;
  phone?: string;
  contactHidden?: boolean;
  message: string;
  scheduledAt: string;
  status: AppointmentStatus;
  isGuest: boolean;
  cancelledBy: 'requester' | 'owner' | 'system' | null;
  cancelReason: string;
  createdAt: string;
}

export interface AiResult {
  url: string;
  title: string;
  source: string;
  snippet: string;
  score: number;
  reason: string;
  priceInr: number | null;
  bedrooms: number | null;
  areaSqft: number | null;
  locality: string | null;
  scraped: boolean;
}

export interface AiSearchResponse {
  query: string;
  ranking: { method: 'ai' | 'heuristic'; model?: string };
  stats: { found: number; duplicatesRemoved: number; rentalsRemoved: number; scraped: number; returned: number };
  results: AiResult[];
}
