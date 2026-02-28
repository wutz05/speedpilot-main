import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { useLocalSearchParams, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MapViewWrapper from '@/components/MapViewWrapper';
import {
  Clock,
  Route,
  Gauge,
  Zap,
  Target,
  Calendar,
  Timer,
  Rocket,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useTrips } from '@/contexts/TripContext';
import StatCard from '@/components/StatCard';

export default function TripDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { trips } = useTrips();

  const trip = trips.find((t) => t.id === id);
  const isDrag = trip?.tripType === 'drag';

  const mapRegion = useMemo(() => {
    if (!trip || trip.coordinates.length === 0) {
      return {
        latitude: 52.52,
        longitude: 13.405,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
      };
    }

    const lats = trip.coordinates.map((c) => c.latitude);
    const lngs = trip.coordinates.map((c) => c.longitude);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);

    return {
      latitude: (minLat + maxLat) / 2,
      longitude: (minLng + maxLng) / 2,
      latitudeDelta: Math.max((maxLat - minLat) * 1.4, 0.01),
      longitudeDelta: Math.max((maxLng - minLng) * 1.4, 0.01),
    };
  }, [trip]);

  if (!trip) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.errorText}>Trip not found</Text>
      </View>
    );
  }

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString('de-DE', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  };

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString('de-DE', {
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

  const getScoreLabel = (score: number) => {
    if (score >= 120) return 'Excellent';
    if (score >= 110) return 'Great';
    if (score >= 100) return 'Good';
    if (score >= 90) return 'Average';
    return 'Slow';
  };

  const headerTitle = isDrag
    ? 'Drag Race'
    : trip.startLocation + ' → ' + trip.endLocation;

  return (
    <>
      <Stack.Screen
        options={{
          headerTitle: headerTitle,
          headerStyle: { backgroundColor: Colors.surface },
          headerTintColor: Colors.text,
        }}
      />
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.mapContainer}>
          <MapViewWrapper
            style={styles.map}
            initialRegion={mapRegion}
            scrollEnabled={false}
            zoomEnabled={false}
            coordinates={trip.coordinates}
            colorBySpeed
            showStartEndMarkers
          />
          <View style={styles.mapLegend}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: Colors.speed0to60 }]} />
              <Text style={styles.legendText}>0–60</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: Colors.speed61to100 }]} />
              <Text style={styles.legendText}>61–100</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: Colors.speed101to160 }]} />
              <Text style={styles.legendText}>101–160</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: Colors.speed161to210 }]} />
              <Text style={styles.legendText}>161–210</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: Colors.speed211plus }]} />
              <Text style={styles.legendText}>211+</Text>
            </View>
          </View>
          {isDrag && (
            <View style={styles.dragMapBadge}>
              <Timer size={14} color={Colors.accent} />
              <Text style={styles.dragMapBadgeText}>DRAG</Text>
            </View>
          )}
        </View>

        <View style={styles.content}>
          <View style={styles.dateSection}>
            <Calendar size={16} color={Colors.textSecondary} />
            <Text style={styles.dateText}>{formatDate(trip.startTime)}</Text>
            <Text style={styles.timeText}>
              {formatTime(trip.startTime)} - {formatTime(trip.endTime)}
            </Text>
          </View>

          {isDrag && (
            <View style={styles.accelSection}>
              <Text style={styles.sectionTitle}>Acceleration</Text>
              <View style={styles.accelCards}>
                <View style={styles.accelCard}>
                  <Rocket size={22} color={trip.acceleration0to100 != null ? Colors.accent : Colors.textMuted} />
                  <Text style={styles.accelLabel}>0 – 100 km/h</Text>
                  <Text style={[
                    styles.accelValue,
                    trip.acceleration0to100 != null && styles.accelValueActive,
                  ]}>
                    {trip.acceleration0to100 != null ? `${trip.acceleration0to100.toFixed(2)}s` : '—'}
                  </Text>
                  {trip.acceleration0to100 == null && (
                    <Text style={styles.accelHint}>100 km/h not reached</Text>
                  )}
                </View>
                <View style={styles.accelCard}>
                  <Zap size={22} color={trip.acceleration100to200 != null ? Colors.accent : Colors.textMuted} />
                  <Text style={styles.accelLabel}>100 – 200 km/h</Text>
                  <Text style={[
                    styles.accelValue,
                    trip.acceleration100to200 != null && styles.accelValueActive,
                  ]}>
                    {trip.acceleration100to200 != null ? `${trip.acceleration100to200.toFixed(2)}s` : '—'}
                  </Text>
                  {trip.acceleration100to200 == null && (
                    <Text style={styles.accelHint}>200 km/h not reached</Text>
                  )}
                </View>
              </View>
            </View>
          )}

          {!isDrag && (
            <View style={styles.scoreCard}>
              <View style={styles.scoreHeader}>
                <Target size={24} color={Colors.accent} />
                <Text style={styles.scoreLabel}>Efficiency Score</Text>
              </View>
              <View style={styles.scoreValueRow}>
                <Text style={styles.scoreValue}>
                  {trip.score}%
                </Text>
                <View style={styles.scoreBadge}>
                  <Text style={styles.scoreBadgeText}>
                    {getScoreLabel(trip.score)}
                  </Text>
                </View>
              </View>
              <Text style={styles.scoreFormula}>
                Score = (Expected Time / Actual Time) × 100
              </Text>
              <View style={styles.scoreBreakdown}>
                <View style={styles.breakdownItem}>
                  <Text style={styles.breakdownLabel}>Expected</Text>
                  <Text style={styles.breakdownValue}>{formatDuration(trip.expectedDuration)}</Text>
                </View>
                <View style={styles.breakdownDivider} />
                <View style={styles.breakdownItem}>
                  <Text style={styles.breakdownLabel}>Actual</Text>
                  <Text style={styles.breakdownValue}>{formatDuration(trip.duration)}</Text>
                </View>
              </View>
            </View>
          )}

          <View style={styles.statsGrid}>
            <View style={styles.statRow}>
              <View style={styles.statHalf}>
                <StatCard
                  label="Distance"
                  value={trip.distance}
                  unit="km"
                  icon={<Route size={18} color={Colors.text} />}
                  color={Colors.text}
                />
              </View>
              <View style={styles.statHalf}>
                <StatCard
                  label="Duration"
                  value={formatDuration(trip.duration)}
                  icon={<Clock size={18} color={Colors.textSecondary} />}
                  color={Colors.textSecondary}
                />
              </View>
            </View>
            <View style={styles.statRow}>
              <View style={styles.statHalf}>
                <StatCard
                  label="Max Speed"
                  value={trip.maxSpeed}
                  unit="km/h"
                  icon={<Zap size={18} color={Colors.text} />}
                  color={Colors.text}
                />
              </View>
              <View style={styles.statHalf}>
                <StatCard
                  label="Avg Speed"
                  value={trip.avgSpeed}
                  unit="km/h"
                  icon={<Gauge size={18} color={Colors.textSecondary} />}
                  color={Colors.textSecondary}
                />
              </View>
            </View>
          </View>

          {!isDrag && (
            <View style={styles.locationSection}>
              <Text style={styles.sectionTitle}>Route</Text>
              <View style={styles.locationCard}>
                <View style={styles.locationRow}>
                  <View style={[styles.locationDot, { backgroundColor: Colors.accent }]} />
                  <View style={styles.locationInfo}>
                    <Text style={styles.locationLabel}>Start</Text>
                    <Text style={styles.locationName}>{trip.startLocation}</Text>
                  </View>
                  <Text style={styles.locationTime}>{formatTime(trip.startTime)}</Text>
                </View>
                <View style={styles.locationLine} />
                <View style={styles.locationRow}>
                  <View style={[styles.locationDot, { backgroundColor: Colors.textMuted }]} />
                  <View style={styles.locationInfo}>
                    <Text style={styles.locationLabel}>End</Text>
                    <Text style={styles.locationName}>{trip.endLocation}</Text>
                  </View>
                  <Text style={styles.locationTime}>{formatTime(trip.endTime)}</Text>
                </View>
              </View>
            </View>
          )}

          {!isDrag && (trip.acceleration0to100 != null || trip.acceleration100to200 != null) && (
            <View style={styles.accelSection}>
              <Text style={styles.sectionTitle}>Acceleration</Text>
              <View style={styles.accelCards}>
                {trip.acceleration0to100 != null && (
                  <View style={styles.accelCard}>
                    <Rocket size={22} color={Colors.accent} />
                    <Text style={styles.accelLabel}>0 – 100 km/h</Text>
                    <Text style={[styles.accelValue, styles.accelValueActive]}>
                      {trip.acceleration0to100.toFixed(2)}s
                    </Text>
                  </View>
                )}
                {trip.acceleration100to200 != null && (
                  <View style={styles.accelCard}>
                    <Zap size={22} color={Colors.accent} />
                    <Text style={styles.accelLabel}>100 – 200 km/h</Text>
                    <Text style={[styles.accelValue, styles.accelValueActive]}>
                      {trip.acceleration100to200.toFixed(2)}s
                    </Text>
                  </View>
                )}
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: 16,
    color: Colors.textSecondary,
  },
  mapContainer: {
    height: 250,
    position: 'relative',
  },
  map: {
    flex: 1,
  },
  mapLegend: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    flexDirection: 'row',
    backgroundColor: Colors.surface + 'E0',
    borderRadius: 8,
    padding: 8,
    gap: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
  dragMapBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surface + 'E0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  dragMapBadgeText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: Colors.accent,
    letterSpacing: 1,
  },
  content: {
    padding: 20,
  },
  dateSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 8,
  },
  dateText: {
    fontSize: 14,
    color: Colors.text,
    fontWeight: '500' as const,
  },
  timeText: {
    fontSize: 14,
    color: Colors.textMuted,
    marginLeft: 'auto',
  },
  accelSection: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  accelCards: {
    flexDirection: 'row',
    gap: 12,
  },
  accelCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  accelLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 8,
    marginBottom: 6,
  },
  accelValue: {
    fontSize: 28,
    fontWeight: '200' as const,
    color: Colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  accelValueActive: {
    color: Colors.accent,
  },
  accelHint: {
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: 4,
  },
  scoreCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  scoreLabel: {
    fontSize: 16,
    fontWeight: '500' as const,
    color: Colors.text,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  scoreValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  scoreValue: {
    fontSize: 48,
    fontWeight: '200' as const,
    color: Colors.text,
  },
  scoreBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: Colors.surfaceLight,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  scoreBadgeText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  scoreFormula: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 16,
  },
  scoreBreakdown: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
    borderRadius: 12,
    padding: 16,
  },
  breakdownItem: {
    flex: 1,
    alignItems: 'center',
  },
  breakdownLabel: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  breakdownValue: {
    fontSize: 18,
    fontWeight: '500' as const,
    color: Colors.text,
  },
  breakdownDivider: {
    width: 1,
    height: 40,
    backgroundColor: Colors.surfaceBorder,
    marginHorizontal: 16,
  },
  statsGrid: {
    gap: 12,
    marginBottom: 20,
  },
  statRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statHalf: {
    flex: 1,
  },
  locationSection: {
    marginTop: 4,
  },
  locationCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  locationDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  locationInfo: {
    flex: 1,
    marginLeft: 12,
  },
  locationLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  locationName: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.text,
    marginTop: 2,
  },
  locationTime: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  locationLine: {
    width: 2,
    height: 24,
    backgroundColor: Colors.surfaceBorder,
    marginLeft: 5,
    marginVertical: 4,
  },
});
