import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
  Platform,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Play, Square, Clock, Route, Zap, Timer, Gauge, ToggleLeft, ToggleRight } from 'lucide-react-native';
import MapViewWrapper from '@/components/MapViewWrapper';
import Colors from '@/constants/colors';
import { useTrips, useCurrentTrip } from '@/contexts/TripContext';
import SpeedGauge from '@/components/SpeedGauge';

const { width } = Dimensions.get('window');

export default function TrackScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { isTracking, currentLocation, fusedLocation, startTracking, stopTracking, getCurrentLocation, currentCoordinates, currentTripType, best0to100, best100to200 } = useTrips();
  const currentTrip = useCurrentTrip();
  const mapRef = useRef<any>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;
  const [isStarting, setIsStarting] = useState(false);
  const [, setTick] = useState(0);
  const [isDragMode, setIsDragMode] = useState(false);
  const modeTransition = useRef(new Animated.Value(0)).current;
  const gForceAnim = useRef(new Animated.Value(0)).current;
  const prevSpeedForG = useRef(0);
  const prevTimestamp = useRef(Date.now());

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (isTracking) {
      interval = setInterval(() => setTick((t) => t + 1), 100);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTracking]);

  useEffect(() => {
    Animated.timing(modeTransition, {
      toValue: isDragMode ? 1 : 0,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [isDragMode, modeTransition]);

  useEffect(() => {
    if (isTracking && currentLocation) {
      const now = Date.now();
      const dt = (now - prevTimestamp.current) / 1000;
      if (dt > 0.1) {
        const dv = (currentLocation.speed - prevSpeedForG.current) / 3.6;
        const g = dv / (dt * 9.81);
        Animated.timing(gForceAnim, {
          toValue: g,
          duration: 200,
          useNativeDriver: false,
        }).start();
        prevSpeedForG.current = currentLocation.speed;
        prevTimestamp.current = now;
      }
    }
  }, [isTracking, currentLocation, gForceAnim]);

  useEffect(() => {
    if (isTracking) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.05,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isTracking, pulseAnim]);

  const animateButtonPress = () => {
    Animated.sequence([
      Animated.timing(buttonScale, {
        toValue: 0.95,
        duration: 80,
        useNativeDriver: true,
      }),
      Animated.timing(buttonScale, {
        toValue: 1,
        duration: 80,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleStartTrip = async () => {
    setIsStarting(true);
    animateButtonPress();
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }
    const tripType = isDragMode ? 'drag' : 'normal';
    const started = await startTracking(tripType);
    if (!started) {
      Alert.alert(
        'Location Required',
        'Please enable location access to start tracking your trip.',
        [{ text: 'OK' }]
      );
    }
    setIsStarting(false);
  };

  const handleStopTrip = async () => {
    animateButtonPress();
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    const trip = await stopTracking();
    if (trip) {
      router.push({
        pathname: '/trip-complete' as any,
        params: { tripId: trip.id },
      });
    }
  };

  const toggleDragMode = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    setIsDragMode((prev) => !prev);
  };

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  const defaultRegion = {
    latitude: currentLocation?.latitude || 52.52,
    longitude: currentLocation?.longitude || 13.405,
    latitudeDelta: 0.01,
    longitudeDelta: 0.01,
  };

  const isDragTracking = isTracking && currentTripType === 'drag';
  const isNormalTracking = isTracking && currentTripType === 'normal';

  const renderDragMode = () => {
    const current0to100 = best0to100.current;
    const current100to200 = best100to200.current;

    return (
      <View style={[styles.dragContainer, { paddingTop: insets.top + 16 }]}>
        <View style={styles.dragHeader}>
          <Text style={styles.dragTitle}>DRAG MODE</Text>
          {!isTracking && (
            <TouchableOpacity onPress={toggleDragMode} style={styles.toggleButton}>
              <ToggleRight size={28} color={Colors.accent} />
            </TouchableOpacity>
          )}
        </View>

        {!isDragTracking && !isTracking && (
          <>
            <View style={styles.dragIdleCenter}>
              <View style={styles.dragIconRing}>
                <Timer size={48} color={Colors.accent} />
              </View>
              <Text style={styles.dragIdleTitle}>Ready to Launch</Text>
              <Text style={styles.dragIdleSubtext}>Hit start and floor it</Text>
            </View>

            <View style={[styles.dragStartSection, { paddingBottom: insets.bottom + 100 }]}>
              <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
                <TouchableOpacity
                  style={styles.dragStartButton}
                  onPress={handleStartTrip}
                  disabled={isStarting}
                  activeOpacity={0.8}
                  testID="start-drag-button"
                >
                  <Play size={28} color={Colors.background} fill={Colors.background} />
                  <Text style={styles.dragStartText}>Start</Text>
                </TouchableOpacity>
              </Animated.View>
            </View>
          </>
        )}

        {isDragTracking && currentTrip && (
          <View style={styles.dragLiveContainer}>
            <View style={styles.dragGaugeSection}>
              <SpeedGauge speed={currentTrip.currentSpeed} size={220} />
            </View>

            <View style={styles.dragGForceContainer}>
              <GForceDisplay gForceAnim={gForceAnim} />
            </View>

            <View style={styles.dragTimesContainer}>
              <View style={styles.dragTimeBox}>
                <Text style={styles.dragTimeLabel}>0 – 100 km/h</Text>
                <Text style={[styles.dragTimeValue, current0to100 !== null && styles.dragTimeValueActive]}>
                  {current0to100 !== null ? `${current0to100.toFixed(2)}s` : '—'}
                </Text>
              </View>
              <View style={styles.dragTimeDivider} />
              <View style={styles.dragTimeBox}>
                <Text style={styles.dragTimeLabel}>100 – 200 km/h</Text>
                <Text style={[styles.dragTimeValue, current100to200 !== null && styles.dragTimeValueActive]}>
                  {current100to200 !== null ? `${current100to200.toFixed(2)}s` : '—'}
                </Text>
              </View>
            </View>

            <View style={styles.dragLiveStats}>
              <View style={styles.dragLiveStat}>
                <Text style={styles.dragLiveStatValue}>{currentTrip.maxSpeed}</Text>
                <Text style={styles.dragLiveStatLabel}>MAX km/h</Text>
              </View>
              <View style={styles.dragLiveStatDivider} />
              <View style={styles.dragLiveStat}>
                <Text style={styles.dragLiveStatValue}>{formatDuration(currentTrip.duration)}</Text>
                <Text style={styles.dragLiveStatLabel}>TIME</Text>
              </View>
              <View style={styles.dragLiveStatDivider} />
              <View style={styles.dragLiveStat}>
                <Text style={styles.dragLiveStatValue}>{currentTrip.distance}</Text>
                <Text style={styles.dragLiveStatLabel}>KM</Text>
              </View>
            </View>

            <View style={[styles.dragStopSection, { paddingBottom: insets.bottom + 8 }]}>
              <Animated.View style={[styles.stopButtonWrapper, { transform: [{ scale: pulseAnim }] }]}>
                <TouchableOpacity
                  style={styles.stopButton}
                  onPress={handleStopTrip}
                  activeOpacity={0.8}
                  testID="stop-drag-button"
                >
                  <Square size={18} color={Colors.background} fill={Colors.background} />
                  <Text style={styles.stopButtonText}>Stop</Text>
                </TouchableOpacity>
              </Animated.View>
            </View>
          </View>
        )}
      </View>
    );
  };

  if (isDragMode || isDragTracking) {
    return renderDragMode();
  }

  return (
    <View style={styles.container}>
      <MapViewWrapper
        mapRef={mapRef}
        style={styles.map}
        initialRegion={defaultRegion}
        showsUserLocation
        showsMyLocationButton={false}
        coordinates={currentCoordinates}
        routeColor={Colors.accent}
        colorBySpeed={false}
        liveUpdate={isTracking}
        fusedLocation={fusedLocation}
      />

      <View style={styles.bottomGradient} pointerEvents="none" />

      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Text style={styles.title}>SpeedPilot</Text>
        {!isTracking && (
          <TouchableOpacity onPress={toggleDragMode} style={styles.toggleButton}>
            <ToggleLeft size={28} color={Colors.textSecondary} />
            <Text style={styles.toggleLabel}>Drag</Text>
          </TouchableOpacity>
        )}
      </View>

      {!isTracking && (
        <View style={[styles.controls, { paddingBottom: insets.bottom + 100 }]}>
          <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
            <TouchableOpacity
              style={styles.startButton}
              onPress={handleStartTrip}
              disabled={isStarting}
              activeOpacity={0.8}
              testID="start-trip-button"
            >
              <Play size={28} color={Colors.background} fill={Colors.background} />
              <Text style={styles.startButtonText}>Start Trip</Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      )}

      {isNormalTracking && currentTrip && (
        <>
          <View style={styles.speedOverlay}>
            <SpeedGauge speed={currentTrip.currentSpeed} size={100} />
          </View>

          <View style={[styles.trackingBottomPanel, { paddingBottom: insets.bottom + 8 }]}>
            <View style={styles.statsRowCompact}>
              <View style={styles.statBoxCompact}>
                <Clock size={11} color={Colors.textSecondary} />
                <Text style={styles.statValueCompact}>{formatDuration(currentTrip.duration)}</Text>
                <Text style={styles.statLabelCompact}>time</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBoxCompact}>
                <Route size={11} color={Colors.textSecondary} />
                <Text style={styles.statValueCompact}>{currentTrip.distance} km</Text>
                <Text style={styles.statLabelCompact}>dist</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBoxCompact}>
                <Zap size={11} color={Colors.textSecondary} />
                <Text style={styles.statValueCompact}>{currentTrip.maxSpeed}</Text>
                <Text style={styles.statLabelCompact}>max km/h</Text>
              </View>
            </View>

            <Animated.View style={[styles.stopButtonWrapper, { transform: [{ scale: pulseAnim }] }]}>
              <TouchableOpacity
                style={styles.stopButton}
                onPress={handleStopTrip}
                activeOpacity={0.8}
                testID="stop-trip-button"
              >
                <Square size={18} color={Colors.background} fill={Colors.background} />
                <Text style={styles.stopButtonText}>Stop Trip</Text>
              </TouchableOpacity>
            </Animated.View>
          </View>
        </>
      )}
    </View>
  );
}

function GForceDisplay({ gForceAnim }: { gForceAnim: Animated.Value }) {
  const [gForce, setGForce] = useState(0);

  useEffect(() => {
    const listener = gForceAnim.addListener(({ value }) => {
      setGForce(value);
    });
    return () => gForceAnim.removeListener(listener);
  }, [gForceAnim]);

  const absG = Math.abs(gForce);
  const gColor = absG > 0.5 ? Colors.accent : Colors.textSecondary;

  return (
    <View style={styles.gForceBox}>
      <Text style={[styles.gForceValue, { color: gColor }]}>
        {gForce >= 0 ? '+' : ''}{gForce.toFixed(2)}
      </Text>
      <Text style={styles.gForceLabel}>G-FORCE</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  bottomGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 300,
    backgroundColor: 'transparent',
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  title: {
    fontSize: 22,
    fontWeight: '700' as const,
    color: Colors.text,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  toggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  toggleLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  speedOverlay: {
    position: 'absolute',
    bottom: 150,
    left: 16,
    zIndex: 10,
  },
  trackingBottomPanel: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 14,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  statsRowCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginBottom: 14,
  },
  statBoxCompact: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: Colors.surfaceBorder,
  },
  statValueCompact: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.text,
    fontVariant: ['tabular-nums'],
  },
  statLabelCompact: {
    fontSize: 9,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  stopButtonWrapper: {
    width: '100%',
  },
  controls: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  startButton: {
    width: width - 48,
    height: 68,
    borderRadius: 34,
    backgroundColor: Colors.text,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  startButtonText: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.background,
    marginLeft: 12,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  stopButton: {
    width: '100%',
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FF4D4D',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stopButtonText: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.background,
    marginLeft: 8,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  dragContainer: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: 20,
  },
  dragHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  dragTitle: {
    fontSize: 22,
    fontWeight: '700' as const,
    color: Colors.accent,
    letterSpacing: 2,
  },
  dragIdleCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dragIconRing: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    borderColor: Colors.accent + '40',
    backgroundColor: Colors.accent + '10',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  dragIdleTitle: {
    fontSize: 24,
    fontWeight: '300' as const,
    color: Colors.text,
    letterSpacing: 1,
    marginBottom: 8,
  },
  dragIdleSubtext: {
    fontSize: 14,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  dragStartSection: {
    alignItems: 'center',
  },
  dragStartButton: {
    width: width - 80,
    height: 68,
    borderRadius: 34,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },
  dragStartText: {
    fontSize: 20,
    fontWeight: '700' as const,
    color: Colors.background,
    marginLeft: 12,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  dragLiveContainer: {
    flex: 1,
  },
  dragGaugeSection: {
    alignItems: 'center',
    marginTop: 8,
  },
  dragGForceContainer: {
    alignItems: 'center',
    marginTop: 12,
  },
  gForceBox: {
    alignItems: 'center',
    backgroundColor: Colors.surface,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  gForceValue: {
    fontSize: 28,
    fontWeight: '200' as const,
    fontVariant: ['tabular-nums'],
  },
  gForceLabel: {
    fontSize: 10,
    color: Colors.textMuted,
    letterSpacing: 2,
    marginTop: 2,
  },
  dragTimesContainer: {
    flexDirection: 'row',
    marginTop: 20,
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  dragTimeBox: {
    flex: 1,
    alignItems: 'center',
  },
  dragTimeDivider: {
    width: 1,
    backgroundColor: Colors.surfaceBorder,
  },
  dragTimeLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  dragTimeValue: {
    fontSize: 26,
    fontWeight: '200' as const,
    color: Colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  dragTimeValueActive: {
    color: Colors.accent,
  },
  dragLiveStats: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginTop: 16,
    paddingVertical: 12,
  },
  dragLiveStat: {
    alignItems: 'center',
  },
  dragLiveStatValue: {
    fontSize: 18,
    fontWeight: '500' as const,
    color: Colors.text,
    fontVariant: ['tabular-nums'],
  },
  dragLiveStatLabel: {
    fontSize: 9,
    color: Colors.textMuted,
    letterSpacing: 1,
    marginTop: 2,
  },
  dragLiveStatDivider: {
    width: 1,
    height: 24,
    backgroundColor: Colors.surfaceBorder,
  },
  dragStopSection: {
    marginTop: 'auto' as const,
    paddingTop: 8,
  },
});
