import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { MapPin, Clock, Gauge, ChevronRight, Zap, Timer, Rocket } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import Colors from '@/constants/colors';
import { Trip } from '@/types';

interface TripCardProps {
  trip: Trip;
}

export default function TripCard({ trip }: TripCardProps) {
  const router = useRouter();
  const isDrag = trip.tripType === 'drag';

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
    });
  };

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes} min`;
  };

  const handlePress = () => {
    router.push(`/trip/${trip.id}` as any);
  };

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={handlePress}
      activeOpacity={0.7}
      testID={`trip-card-${trip.id}`}
    >
      <View style={styles.header}>
        <View style={styles.locationContainer}>
          {isDrag ? (
            <Timer size={16} color={Colors.accent} />
          ) : (
            <MapPin size={16} color={Colors.text} />
          )}
          <Text style={styles.location} numberOfLines={1}>
            {trip.startLocation} → {trip.endLocation}
          </Text>
        </View>
        <View style={styles.badgeRow}>
          {isDrag && (
            <View style={styles.dragBadge}>
              <Text style={styles.dragBadgeText}>DRAG</Text>
            </View>
          )}
          {!isDrag && (
            <View style={styles.scoreBadge}>
              <Text style={styles.scoreText}>{trip.score}%</Text>
            </View>
          )}
        </View>
      </View>

      <View style={styles.dateRow}>
        <Text style={styles.date}>{formatDate(trip.startTime)}</Text>
        <Text style={styles.time}>{formatTime(trip.startTime)}</Text>
      </View>

      {isDrag ? (
        <View style={styles.dragStatsRow}>
          <View style={styles.stat}>
            <Zap size={14} color={Colors.text} />
            <Text style={[styles.statValue, { color: Colors.text }]}>{trip.maxSpeed} km/h</Text>
          </View>
          {trip.acceleration0to100 != null && (
            <View style={styles.stat}>
              <Rocket size={14} color={Colors.accent} />
              <Text style={[styles.statValue, { color: Colors.accent }]}>0-100: {trip.acceleration0to100.toFixed(2)}s</Text>
            </View>
          )}
          {trip.acceleration100to200 != null && (
            <View style={styles.stat}>
              <Rocket size={14} color={Colors.accent} />
              <Text style={[styles.statValue, { color: Colors.accent }]}>100-200: {trip.acceleration100to200.toFixed(2)}s</Text>
            </View>
          )}
        </View>
      ) : (
        <View style={styles.statsRow}>
          <View style={styles.stat}>
            <MapPin size={14} color={Colors.textMuted} />
            <Text style={styles.statValue}>{trip.distance} km</Text>
          </View>
          <View style={styles.stat}>
            <Clock size={14} color={Colors.textMuted} />
            <Text style={styles.statValue}>{formatDuration(trip.duration)}</Text>
          </View>
          <View style={styles.stat}>
            <Gauge size={14} color={Colors.textMuted} />
            <Text style={styles.statValue}>{trip.avgSpeed} km/h</Text>
          </View>
          <View style={styles.stat}>
            <Zap size={14} color={Colors.text} />
            <Text style={[styles.statValue, { color: Colors.text }]}>{trip.maxSpeed}</Text>
          </View>
        </View>
      )}

      <View style={styles.arrowContainer}>
        <ChevronRight size={20} color={Colors.textMuted} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  location: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.text,
    marginLeft: 8,
    flex: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scoreBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: Colors.secondaryLight,
    borderWidth: 1,
    borderColor: Colors.accent + '30',
  },
  scoreText: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.accent,
  },
  dragBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: Colors.accent + '20',
    borderWidth: 1,
    borderColor: Colors.accent + '40',
  },
  dragBadgeText: {
    fontSize: 11,
    fontWeight: '700' as const,
    color: Colors.accent,
    letterSpacing: 1,
  },
  dateRow: {
    flexDirection: 'row',
    marginBottom: 12,
    marginLeft: 24,
  },
  date: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginRight: 8,
  },
  time: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceBorder,
  },
  dragStatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceBorder,
  },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statValue: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginLeft: 4,
    fontWeight: '500' as const,
  },
  arrowContainer: {
    position: 'absolute',
    right: 16,
    top: '50%',
    marginTop: 8,
  },
});
