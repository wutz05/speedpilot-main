import createContextHook from '@nkzw/create-context-hook';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { Trip, Coordinate, TripType } from '@/types';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { SensorFusionEngine, FusedPosition } from '@/lib/sensor-fusion';

const TRIPS_STORAGE_KEY = 'speedpilot_trips';

export const [TripProvider, useTrips] = createContextHook(() => {
  const queryClient = useQueryClient();
  const { user, isAuthenticated } = useAuth();
  const [isTracking, setIsTracking] = useState(false);
  const [currentCoordinates, setCurrentCoordinates] = useState<Coordinate[]>([]);
  const [currentLocation, setCurrentLocation] = useState<Coordinate | null>(null);
  const [tripStartTime, setTripStartTime] = useState<number | null>(null);
  const [locationPermission, setLocationPermission] = useState<boolean>(false);
  const [currentTripType, setCurrentTripType] = useState<TripType>('normal');
  const [fusedLocation, setFusedLocation] = useState<FusedPosition | null>(null);
  const locationSubRef = useRef<Location.LocationSubscription | null>(null);
  const webWatchIdRef = useRef<number | null>(null);
  const engineRef = useRef<SensorFusionEngine | null>(null);

  const accel0to100Ref = useRef<number | null>(null);
  const accel100to200Ref = useRef<number | null>(null);
  const reachedZeroTimestampRef = useRef<number | null>(null);
  const reached100TimestampRef = useRef<number | null>(null);
  const best0to100Ref = useRef<number | null>(null);
  const best100to200Ref = useRef<number | null>(null);
  const prevSpeedRef = useRef<number>(0);

  const tripsQuery = useQuery({
    queryKey: ['trips', user?.id],
    queryFn: async () => {
      // Try Supabase first if authenticated
      if (isAuthenticated && user) {
        try {
          const { data, error } = await supabase
            .from('trips')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });

          if (!error && data) {
            // Map DB format to app format
            const trips: Trip[] = data.map((t: any) => ({
              id: t.id,
              userId: t.user_id,
              startTime: t.start_time,
              endTime: t.end_time,
              coordinates: [], // Loaded on demand
              distance: t.distance,
              maxSpeed: t.max_speed,
              avgSpeed: t.avg_speed,
              duration: t.duration,
              expectedDuration: t.expected_duration,
              score: t.score,
              startLocation: t.start_location,
              endLocation: t.end_location,
              tripType: t.trip_type as TripType,
              acceleration0to100: t.acceleration_0_100,
              acceleration100to200: t.acceleration_100_200,
            }));

            // Cache locally
            await AsyncStorage.setItem(TRIPS_STORAGE_KEY, JSON.stringify(trips));
            return trips;
          }
        } catch (e) {
          console.log('[SpeedPilot] Supabase fetch failed, falling back to local:', e);
        }
      }

      // Fallback to local storage
      const stored = await AsyncStorage.getItem(TRIPS_STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored) as Trip[];
      }
      return [];
    },
  });

  const saveTripsMutation = useMutation({
    mutationFn: async (newTrip: Trip) => {
      // Save to Supabase if authenticated
      if (isAuthenticated && user) {
        try {
          const { data: tripData, error: tripError } = await supabase
            .from('trips')
            .insert({
              user_id: user.id,
              trip_type: newTrip.tripType,
              start_time: newTrip.startTime,
              end_time: newTrip.endTime,
              duration: newTrip.duration,
              expected_duration: newTrip.expectedDuration,
              distance: newTrip.distance,
              max_speed: newTrip.maxSpeed,
              avg_speed: newTrip.avgSpeed,
              score: newTrip.score,
              start_location: newTrip.startLocation,
              end_location: newTrip.endLocation,
              acceleration_0_100: newTrip.acceleration0to100,
              acceleration_100_200: newTrip.acceleration100to200,
            })
            .select()
            .single();

          if (tripError) {
            console.log('[SpeedPilot] Trip save error:', tripError);
          } else if (tripData && newTrip.coordinates.length > 0) {
            // Save coordinates in batches
            const coords = newTrip.coordinates.map((c, i) => ({
              trip_id: tripData.id,
              latitude: c.latitude,
              longitude: c.longitude,
              speed: c.speed,
              altitude: c.altitude ?? null,
              timestamp: c.timestamp,
              sort_order: i,
            }));

            // Insert in chunks of 100 to avoid payload limits
            for (let i = 0; i < coords.length; i += 100) {
              const chunk = coords.slice(i, i + 100);
              await supabase.from('trip_coordinates').insert(chunk);
            }

            // Update trip ID to server-generated one
            newTrip.id = tripData.id;
          }
        } catch (e) {
          console.log('[SpeedPilot] Supabase save failed:', e);
        }
      }

      // Always update local cache
      const currentTrips = tripsQuery.data || [];
      const updatedTrips = [newTrip, ...currentTrips];
      await AsyncStorage.setItem(TRIPS_STORAGE_KEY, JSON.stringify(updatedTrips));
      return updatedTrips;
    },
    onSuccess: (trips) => {
      queryClient.setQueryData(['trips', user?.id], trips);
    },
  });

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'web') {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
          });
        });
        console.log('[SpeedPilot] Web geolocation permission granted');
        setLocationPermission(true);
        const coord: Coordinate = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          speed: Math.max(0, (pos.coords.speed ?? 0) * 3.6),
          timestamp: Date.now(),
          altitude: pos.coords.altitude ?? undefined,
        };
        setCurrentLocation(coord);
        return true;
      } catch (e) {
        console.log('[SpeedPilot] Web geolocation denied:', e);
        setLocationPermission(false);
        return false;
      }
    }

    const { status } = await Location.requestForegroundPermissionsAsync();
    console.log('[SpeedPilot] Location permission:', status);
    const granted = status === 'granted';
    setLocationPermission(granted);

    if (granted) {
      try {
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        const coord: Coordinate = {
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
          speed: Math.max(0, (loc.coords.speed ?? 0) * 3.6),
          timestamp: loc.timestamp,
          altitude: loc.coords.altitude ?? undefined,
        };
        setCurrentLocation(coord);
        console.log('[SpeedPilot] Initial location:', coord.latitude, coord.longitude);
      } catch (e) {
        console.log('[SpeedPilot] Error getting initial location:', e);
      }
    }

    return granted;
  }, []);

  const getCurrentLocation = useCallback(async () => {
    if (Platform.OS === 'web') {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
          });
        });
        const coord: Coordinate = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          speed: Math.max(0, (pos.coords.speed ?? 0) * 3.6),
          timestamp: Date.now(),
          altitude: pos.coords.altitude ?? undefined,
        };
        setCurrentLocation(coord);
        return coord;
      } catch (e) {
        console.log('[SpeedPilot] Web getCurrentLocation error:', e);
        return null;
      }
    }

    if (!locationPermission) {
      const granted = await requestPermission();
      if (!granted) return null;
    }

    try {
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const coord: Coordinate = {
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        speed: Math.max(0, (loc.coords.speed ?? 0) * 3.6),
        timestamp: loc.timestamp,
        altitude: loc.coords.altitude ?? undefined,
      };
      setCurrentLocation(coord);
      return coord;
    } catch (e) {
      console.log('[SpeedPilot] getCurrentLocation error:', e);
      return null;
    }
  }, [locationPermission, requestPermission]);

  const processAcceleration = useCallback((coord: Coordinate) => {
    const speed = coord.speed;
    const timestamp = coord.timestamp;
    const prevSpeed = prevSpeedRef.current;

    if (prevSpeed < 5 && speed >= 0 && speed < 10) {
      reachedZeroTimestampRef.current = timestamp;
      reached100TimestampRef.current = null;
      accel0to100Ref.current = null;
      accel100to200Ref.current = null;
    }

    if (reachedZeroTimestampRef.current !== null && prevSpeed < 100 && speed >= 100) {
      const time0to100 = (timestamp - reachedZeroTimestampRef.current) / 1000;
      accel0to100Ref.current = time0to100;
      reached100TimestampRef.current = timestamp;
      console.log('[SpeedPilot] 0-100 km/h:', time0to100.toFixed(2), 's');

      if (best0to100Ref.current === null || time0to100 < best0to100Ref.current) {
        best0to100Ref.current = time0to100;
      }
    }

    if (reached100TimestampRef.current !== null && prevSpeed < 200 && speed >= 200) {
      const time100to200 = (timestamp - reached100TimestampRef.current) / 1000;
      accel100to200Ref.current = time100to200;
      console.log('[SpeedPilot] 100-200 km/h:', time100to200.toFixed(2), 's');

      if (best100to200Ref.current === null || time100to200 < best100to200Ref.current) {
        best100to200Ref.current = time100to200;
      }
    }

    prevSpeedRef.current = speed;
  }, []);

  const startLocationWatch = useCallback(async () => {
    // Create and start the sensor fusion engine
    const engine = new SensorFusionEngine((fused) => {
      setFusedLocation(fused);
    });
    engine.start();
    engineRef.current = engine;

    if (Platform.OS === 'web') {
      webWatchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const speedKmh = Math.max(0, (pos.coords.speed ?? 0) * 3.6);
          const coord: Coordinate = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            speed: speedKmh,
            timestamp: Date.now(),
            altitude: pos.coords.altitude ?? undefined,
            heading: pos.coords.heading ?? undefined,
          };
          console.log('[SpeedPilot] Web location update:', coord.latitude.toFixed(6), coord.longitude.toFixed(6), coord.speed.toFixed(1), 'km/h');
          setCurrentLocation(coord);
          setCurrentCoordinates((prev) => [...prev, coord]);
          processAcceleration(coord);
          // Feed into Kalman filter engine
          engineRef.current?.onGpsUpdate({
            latitude: coord.latitude,
            longitude: coord.longitude,
            speed: speedKmh,
            heading: pos.coords.heading ?? -1,
            accuracy: pos.coords.accuracy ?? 10,
            timestamp: coord.timestamp,
          });
        },
        (err) => {
          console.log('[SpeedPilot] Web watch error:', err);
        },
        {
          enableHighAccuracy: true,
          maximumAge: 1000,
        }
      );
    } else {
      locationSubRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          distanceInterval: 2,
          timeInterval: 1000,
        },
        (loc) => {
          const speedKmh = Math.max(0, (loc.coords.speed ?? 0) * 3.6);
          const coord: Coordinate = {
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
            speed: speedKmh,
            timestamp: loc.timestamp,
            altitude: loc.coords.altitude ?? undefined,
            heading: loc.coords.heading ?? undefined,
          };
          console.log('[SpeedPilot] Location update:', coord.latitude.toFixed(6), coord.longitude.toFixed(6), coord.speed.toFixed(1), 'km/h');
          setCurrentLocation(coord);
          setCurrentCoordinates((prev) => [...prev, coord]);
          processAcceleration(coord);
          // Feed into Kalman filter engine
          engineRef.current?.onGpsUpdate({
            latitude: coord.latitude,
            longitude: coord.longitude,
            speed: speedKmh,
            heading: loc.coords.heading ?? -1,
            accuracy: loc.coords.accuracy ?? 10,
            timestamp: loc.timestamp,
          });
        }
      );
    }
  }, [processAcceleration]);

  const startTracking = useCallback(async (tripType: TripType = 'normal') => {
    console.log('[SpeedPilot] Starting real GPS tracking... Type:', tripType);

    if (!locationPermission) {
      const granted = await requestPermission();
      if (!granted) {
        console.log('[SpeedPilot] Location permission not granted');
        return false;
      }
    }

    setIsTracking(true);
    setTripStartTime(Date.now());
    setCurrentCoordinates([]);
    setCurrentTripType(tripType);

    reachedZeroTimestampRef.current = Date.now();
    reached100TimestampRef.current = null;
    accel0to100Ref.current = null;
    accel100to200Ref.current = null;
    best0to100Ref.current = null;
    best100to200Ref.current = null;
    prevSpeedRef.current = 0;

    await startLocationWatch();

    return true;
  }, [locationPermission, requestPermission, startLocationWatch]);

  const stopTracking = useCallback(async (): Promise<Trip | null> => {
    console.log('[SpeedPilot] Stopping GPS tracking...');
    setIsTracking(false);
    setFusedLocation(null);

    // Stop sensor fusion engine
    if (engineRef.current) {
      engineRef.current.stop();
      engineRef.current = null;
    }

    if (Platform.OS === 'web' && webWatchIdRef.current !== null) {
      navigator.geolocation.clearWatch(webWatchIdRef.current);
      webWatchIdRef.current = null;
    }

    if (locationSubRef.current) {
      locationSubRef.current.remove();
      locationSubRef.current = null;
    }

    if (currentCoordinates.length < 2 || !tripStartTime) {
      console.log('[SpeedPilot] Not enough coordinates for trip');
      return null;
    }

    const endTime = Date.now();
    const duration = Math.floor((endTime - tripStartTime) / 1000);

    let totalDistance = 0;
    let maxSpeed = 0;
    let totalSpeed = 0;

    for (let i = 1; i < currentCoordinates.length; i++) {
      const prev = currentCoordinates[i - 1];
      const curr = currentCoordinates[i];

      const R = 6371;
      const dLat = ((curr.latitude - prev.latitude) * Math.PI) / 180;
      const dLon = ((curr.longitude - prev.longitude) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((prev.latitude * Math.PI) / 180) *
          Math.cos((curr.latitude * Math.PI) / 180) *
          Math.sin(dLon / 2) *
          Math.sin(dLon / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      totalDistance += R * c;

      if (curr.speed > maxSpeed) maxSpeed = curr.speed;
      totalSpeed += curr.speed;
    }

    const avgSpeed = totalSpeed / currentCoordinates.length || 0;
    const expectedDuration = totalDistance > 0 ? (totalDistance / (avgSpeed || 50)) * 3600 : duration;
    const score = expectedDuration > 0 ? Math.round((expectedDuration / duration) * 100) : 100;

    const newTrip: Trip = {
      id: `trip-${Date.now()}`,
      userId: user?.id || 'local',
      startTime: tripStartTime,
      endTime,
      coordinates: currentCoordinates,
      distance: Math.round(totalDistance * 10) / 10,
      maxSpeed: Math.round(maxSpeed),
      avgSpeed: Math.round(avgSpeed),
      duration,
      expectedDuration: Math.round(expectedDuration),
      score,
      startLocation: currentTripType === 'drag' ? 'Drag Race' : 'Start',
      endLocation: currentTripType === 'drag' ? 'Finish' : 'End',
      tripType: currentTripType,
      acceleration0to100: best0to100Ref.current !== null ? Math.round(best0to100Ref.current * 100) / 100 : undefined,
      acceleration100to200: best100to200Ref.current !== null ? Math.round(best100to200Ref.current * 100) / 100 : undefined,
    };

    console.log('[SpeedPilot] Trip completed:', newTrip.id, 'Type:', newTrip.tripType, 'Distance:', newTrip.distance, 'km');
    if (newTrip.acceleration0to100) console.log('[SpeedPilot] Best 0-100:', newTrip.acceleration0to100, 's');
    if (newTrip.acceleration100to200) console.log('[SpeedPilot] Best 100-200:', newTrip.acceleration100to200, 's');

    saveTripsMutation.mutate(newTrip);

    setCurrentCoordinates([]);
    setTripStartTime(null);
    setCurrentTripType('normal');

    return newTrip;
  }, [currentCoordinates, tripStartTime, tripsQuery.data, saveTripsMutation.mutate, currentTripType, user]);

  useEffect(() => {
    requestPermission();
  }, [requestPermission]);

  useEffect(() => {
    return () => {
      if (locationSubRef.current) {
        locationSubRef.current.remove();
      }
      if (Platform.OS === 'web' && webWatchIdRef.current !== null) {
        navigator.geolocation.clearWatch(webWatchIdRef.current);
      }
      if (engineRef.current) {
        engineRef.current.stop();
        engineRef.current = null;
      }
    };
  }, []);

  return {
    trips: tripsQuery.data || [],
    isLoading: tripsQuery.isLoading,
    isTracking,
    currentLocation,
    /** Kalman-filtered position + velocity vector. Use this for smooth map rendering. */
    fusedLocation,
    currentCoordinates,
    tripStartTime,
    locationPermission,
    currentTripType,
    startTracking,
    stopTracking,
    getCurrentLocation,
    requestPermission,
    currentAccel0to100: accel0to100Ref,
    currentAccel100to200: accel100to200Ref,
    best0to100: best0to100Ref,
    best100to200: best100to200Ref,
  };
});

export function useCurrentTrip() {
  const { isTracking, currentCoordinates, tripStartTime, currentLocation } = useTrips();

  if (!isTracking || !tripStartTime) return null;

  const duration = Math.floor((Date.now() - tripStartTime) / 1000);
  let totalDistance = 0;
  let maxSpeed = 0;
  let totalSpeed = 0;

  for (let i = 1; i < currentCoordinates.length; i++) {
    const prev = currentCoordinates[i - 1];
    const curr = currentCoordinates[i];

    const R = 6371;
    const dLat = ((curr.latitude - prev.latitude) * Math.PI) / 180;
    const dLon = ((curr.longitude - prev.longitude) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((prev.latitude * Math.PI) / 180) *
        Math.cos((curr.latitude * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    totalDistance += R * c;

    if (curr.speed > maxSpeed) maxSpeed = curr.speed;
    totalSpeed += curr.speed;
  }

  const avgSpeed = currentCoordinates.length > 0 ? totalSpeed / currentCoordinates.length : 0;

  return {
    duration,
    distance: Math.round(totalDistance * 10) / 10,
    maxSpeed: Math.round(maxSpeed),
    avgSpeed: Math.round(avgSpeed),
    currentSpeed: currentLocation ? Math.round(currentLocation.speed) : 0,
    coordinates: currentCoordinates,
  };
}
