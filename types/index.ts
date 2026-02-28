export interface Coordinate {
  latitude: number;
  longitude: number;
  speed: number;
  timestamp: number;
  altitude?: number;
  /** Compass heading in degrees clockwise from North (0–360). -1 if unavailable. */
  heading?: number;
}

export type TripType = 'normal' | 'drag';

export interface Trip {
  id: string;
  userId: string;
  startTime: number;
  endTime: number;
  coordinates: Coordinate[];
  distance: number;
  maxSpeed: number;
  avgSpeed: number;
  duration: number;
  expectedDuration: number;
  score: number;
  startLocation: string;
  endLocation: string;
  tripType: TripType;
  acceleration0to100?: number;
  acceleration100to200?: number;
}

export interface User {
  id: string;
  username: string;
  avatar: string;
  totalTrips: number;
  avgScore: number;
  maxSpeed: number;
  totalDistance: number;
  joinedAt: number;
  best0to100?: number;
  best100to200?: number;
  city?: string;
  country?: string;
}

export interface Profile {
  id: string;
  username: string;
  avatar_url: string | null;
  car_make: string | null;
  car_model: string | null;
  car_year: number | null;
  city: string | null;
  country: string | null;
  onboarding_completed: boolean;
  created_at: string;
}

export interface LeaderboardEntry {
  rank: number;
  user: User;
  value: number;
  tripId?: string;
}

export type LeaderboardType = 'maxSpeed' | 'best0to100' | 'best100to200';
export type LeaderboardScope = 'friends' | 'local' | 'country';

export interface TripState {
  isTracking: boolean;
  currentTrip: Trip | null;
  trips: Trip[];
  currentLocation: Coordinate | null;
}
