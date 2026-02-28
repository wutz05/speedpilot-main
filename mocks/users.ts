import { User, LeaderboardEntry, LeaderboardType, LeaderboardScope } from '@/types';

export const mockUsers: User[] = [
  {
    id: 'user-1',
    username: 'SpeedDemon_DE',
    avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&h=150&fit=crop',
    totalTrips: 47,
    avgScore: 112,
    maxSpeed: 185,
    totalDistance: 1842,
    joinedAt: Date.now() - 30 * 86400000,
    best0to100: 7.2,
    best100to200: 14.8,
    city: 'Berlin',
    country: 'Germany',
  },
  {
    id: 'user-2',
    username: 'NightRacer',
    avatar: 'https://images.unsplash.com/photo-1527980965255-d3b416303d12?w=150&h=150&fit=crop',
    totalTrips: 89,
    avgScore: 125,
    maxSpeed: 198,
    totalDistance: 3521,
    joinedAt: Date.now() - 60 * 86400000,
    best0to100: 5.8,
    best100to200: 11.2,
    city: 'Berlin',
    country: 'Germany',
  },
  {
    id: 'user-3',
    username: 'AutobahnKing',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&h=150&fit=crop',
    totalTrips: 156,
    avgScore: 108,
    maxSpeed: 212,
    totalDistance: 6234,
    joinedAt: Date.now() - 120 * 86400000,
    best0to100: 4.1,
    best100to200: 8.9,
    city: 'Munich',
    country: 'Germany',
  },
  {
    id: 'user-4',
    username: 'TurboLena',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&h=150&fit=crop',
    totalTrips: 72,
    avgScore: 119,
    maxSpeed: 175,
    totalDistance: 2890,
    joinedAt: Date.now() - 45 * 86400000,
    best0to100: 8.4,
    best100to200: undefined,
    city: 'Berlin',
    country: 'Germany',
  },
  {
    id: 'user-5',
    username: 'DriftMaster',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&h=150&fit=crop',
    totalTrips: 234,
    avgScore: 105,
    maxSpeed: 167,
    totalDistance: 8921,
    joinedAt: Date.now() - 180 * 86400000,
    best0to100: 9.1,
    best100to200: undefined,
    city: 'Hamburg',
    country: 'Germany',
  },
  {
    id: 'user-6',
    username: 'RocketFuel',
    avatar: 'https://images.unsplash.com/photo-1599566150163-29194dcabd36?w=150&h=150&fit=crop',
    totalTrips: 63,
    avgScore: 131,
    maxSpeed: 189,
    totalDistance: 2456,
    joinedAt: Date.now() - 25 * 86400000,
    best0to100: 5.3,
    best100to200: 10.5,
    city: 'Munich',
    country: 'Germany',
  },
  {
    id: 'user-7',
    username: 'StreetLegend',
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&h=150&fit=crop',
    totalTrips: 198,
    avgScore: 98,
    maxSpeed: 201,
    totalDistance: 7832,
    joinedAt: Date.now() - 200 * 86400000,
    best0to100: 6.0,
    best100to200: 12.3,
    city: 'Berlin',
    country: 'Germany',
  },
  {
    id: 'user-8',
    username: 'VelocityQueen',
    avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&h=150&fit=crop',
    totalTrips: 41,
    avgScore: 142,
    maxSpeed: 178,
    totalDistance: 1654,
    joinedAt: Date.now() - 15 * 86400000,
    best0to100: 6.7,
    best100to200: 13.1,
    city: 'Vienna',
    country: 'Austria',
  },
];

export const currentUser: User = mockUsers[0];

export const friendIds = ['user-2', 'user-4', 'user-6'];

export const generateLeaderboard = (
  type: LeaderboardType,
  scope: LeaderboardScope = 'country',
): LeaderboardEntry[] => {
  let users = [...mockUsers];

  if (scope === 'friends') {
    users = users.filter((u) => u.id === currentUser.id || friendIds.includes(u.id));
  } else if (scope === 'local') {
    users = users.filter((u) => u.city === currentUser.city);
  } else if (scope === 'country') {
    users = users.filter((u) => u.country === currentUser.country);
  }

  if (type === 'best0to100') {
    users = users.filter((u) => u.best0to100 != null);
  } else if (type === 'best100to200') {
    users = users.filter((u) => u.best100to200 != null);
  }

  const sorted = users.sort((a, b) => {
    switch (type) {
      case 'maxSpeed':
        return b.maxSpeed - a.maxSpeed;
      case 'best0to100':
        return (a.best0to100 ?? 999) - (b.best0to100 ?? 999);
      case 'best100to200':
        return (a.best100to200 ?? 999) - (b.best100to200 ?? 999);
      default:
        return 0;
    }
  });

  return sorted.map((user, index) => ({
    rank: index + 1,
    user,
    value:
      type === 'maxSpeed'
        ? user.maxSpeed
        : type === 'best0to100'
          ? user.best0to100 ?? 0
          : user.best100to200 ?? 0,
  }));
};
