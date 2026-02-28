import { Trip, Coordinate } from '@/types';

const generateRoute = (startLat: number, startLng: number, points: number): Coordinate[] => {
  const coords: Coordinate[] = [];
  let lat = startLat;
  let lng = startLng;
  const baseTime = Date.now() - 3600000;
  
  for (let i = 0; i < points; i++) {
    lat += (Math.random() - 0.5) * 0.005;
    lng += (Math.random() - 0.5) * 0.005;
    const speed = 20 + Math.random() * 100;
    coords.push({
      latitude: lat,
      longitude: lng,
      speed,
      timestamp: baseTime + i * 5000,
      altitude: 100 + Math.random() * 50,
    });
  }
  return coords;
};

export const mockTrips: Trip[] = [
  {
    id: 'trip-1',
    userId: 'user-1',
    startTime: Date.now() - 86400000,
    endTime: Date.now() - 86400000 + 2400000,
    coordinates: generateRoute(52.52, 13.405, 50),
    distance: 28.5,
    maxSpeed: 142,
    avgSpeed: 68,
    duration: 2400,
    expectedDuration: 2800,
    score: 117,
    startLocation: 'Berlin Mitte',
    endLocation: 'Potsdam',
    tripType: 'normal',
  },
  {
    id: 'trip-2',
    userId: 'user-1',
    startTime: Date.now() - 172800000,
    endTime: Date.now() - 172800000 + 1800000,
    coordinates: generateRoute(48.1351, 11.582, 40),
    distance: 22.3,
    maxSpeed: 128,
    avgSpeed: 74,
    duration: 1800,
    expectedDuration: 2000,
    score: 111,
    startLocation: 'München Zentrum',
    endLocation: 'Starnberg',
    tripType: 'normal',
  },
  {
    id: 'trip-3',
    userId: 'user-1',
    startTime: Date.now() - 259200000,
    endTime: Date.now() - 259200000 + 3600000,
    coordinates: generateRoute(50.9375, 6.9603, 60),
    distance: 45.2,
    maxSpeed: 156,
    avgSpeed: 75,
    duration: 3600,
    expectedDuration: 3200,
    score: 89,
    startLocation: 'Köln',
    endLocation: 'Düsseldorf',
    tripType: 'normal',
  },
  {
    id: 'trip-4',
    userId: 'user-1',
    startTime: Date.now() - 345600000,
    endTime: Date.now() - 345600000 + 1200000,
    coordinates: generateRoute(53.5511, 9.9937, 30),
    distance: 15.8,
    maxSpeed: 95,
    avgSpeed: 47,
    duration: 1200,
    expectedDuration: 1400,
    score: 117,
    startLocation: 'Hamburg Altstadt',
    endLocation: 'Hamburg Hafen',
    tripType: 'normal',
  },
];
