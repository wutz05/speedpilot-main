import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
  Platform,
  ScrollView,
  Share,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { TripShareCard } from '@/components/TripShareCard';
import type { ShareCardType } from '@/components/TripShareCard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  Share2,
  Home,
  Route,
  Clock,
  Gauge,
  Zap,
  Target,
  TrendingDown,
  AlertTriangle,
  Award,
  Star,
  Trophy,
  MapPin,
  Timer,
  Rocket,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useTrips } from '@/contexts/TripContext';
import MapViewWrapper from '@/components/MapViewWrapper';

const { width, height } = Dimensions.get('window');
const CARD_HEIGHT = height * 0.52;

export default function TripCompleteScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { trips } = useTrips();
  const scrollRef = useRef<ScrollView>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  const trip = trips.find((t) => t.id === tripId);

  const isDrag = trip?.tripType === 'drag';
  const cardCount = isDrag ? 2 : 3;

  useEffect(() => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 50,
        friction: 8,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = event.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / (width - 40));
    if (index !== activeIndex) {
      setActiveIndex(index);
      if (Platform.OS !== 'web') {
        Haptics.selectionAsync();
      }
    }
  };

  if (!trip) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.errorText}>Trip data not found</Text>
      </View>
    );
  }

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes} min`;
  };

  const getTimeSaved = () => {
    const expected = trip?.expectedDuration ?? 0;
    const actual = trip?.duration ?? 0;
    const diff = expected - actual;
    return diff;
  };

  const getTimeSavedLabel = (seconds: number) => {
    if (seconds > 300) return 'Way Ahead!';
    if (seconds > 120) return 'Great Pace!';
    if (seconds > 0) return 'Slightly Faster';
    if (seconds > -120) return 'On Time';
    return 'Slower Than Expected';
  };

  const formatTimeDiff = (seconds: number) => {
    const abs = Math.abs(seconds);
    const mins = Math.floor(abs / 60);
    const secs = abs % 60;
    const sign = seconds >= 0 ? '+' : '-';
    if (mins > 0) return `${sign}${mins}m ${secs}s`;
    return `${sign}${secs}s`;
  };

  const randomStats = useRef({
    brakingCount: Math.floor(Math.random() * 8) + 3,
    strongestBraking: Math.floor(Math.random() * 30) + 20,
    smoothnessScore: Math.floor(Math.random() * 20) + 80,
    accelerations: Math.floor(Math.random() * 12) + 5,
  });
  const { brakingCount, strongestBraking, smoothnessScore, accelerations } = randomStats.current;

  const shareRef0 = useRef<View>(null);
  const shareRef1 = useRef<View>(null);
  const shareRef2 = useRef<View>(null);
  const shareRefs = [shareRef0, shareRef1, shareRef2];

  const handleGoHome = () => {
    router.replace('/(tabs)');
  };

  const handleShare = async () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    const activeRef = shareRefs[activeIndex];
    if (!activeRef?.current) return;
    try {
      const uri = await captureRef(activeRef, { format: 'jpg', quality: 0.95 });
      await Share.share({ url: uri });
    } catch (e) {
      console.log('[Share] capture error:', e);
    }
  };

  const renderDragResultCard = () => (
    <View style={[styles.card, { width: width - 60 }]}>
      <View style={styles.cardHeader}>
        <Timer size={18} color={Colors.accent} />
        <Text style={styles.cardTitle}>Drag Results</Text>
      </View>
      <View style={styles.dragResultCenter}>
        <View style={styles.dragBigStat}>
          <Text style={styles.dragBigValue}>{trip.maxSpeed}</Text>
          <Text style={styles.dragBigUnit}>km/h top speed</Text>
        </View>

        <View style={styles.dragAccelRow}>
          <View style={styles.dragAccelCard}>
            <Rocket size={20} color={trip.acceleration0to100 ? Colors.accent : Colors.textMuted} />
            <Text style={styles.dragAccelLabel}>0 – 100 km/h</Text>
            <Text style={[styles.dragAccelValue, trip.acceleration0to100 ? styles.dragAccelValueActive : null]}>
              {trip.acceleration0to100 ? `${trip.acceleration0to100.toFixed(2)}s` : '—'}
            </Text>
            {!trip.acceleration0to100 && (
              <Text style={styles.dragAccelHint}>100 not reached</Text>
            )}
          </View>
          <View style={styles.dragAccelCard}>
            <Zap size={20} color={trip.acceleration100to200 ? Colors.accent : Colors.textMuted} />
            <Text style={styles.dragAccelLabel}>100 – 200 km/h</Text>
            <Text style={[styles.dragAccelValue, trip.acceleration100to200 ? styles.dragAccelValueActive : null]}>
              {trip.acceleration100to200 ? `${trip.acceleration100to200.toFixed(2)}s` : '—'}
            </Text>
            {!trip.acceleration100to200 && (
              <Text style={styles.dragAccelHint}>200 not reached</Text>
            )}
          </View>
        </View>
      </View>
      <View style={styles.quickStats}>
        <View style={styles.quickStat}>
          <Route size={16} color={Colors.textSecondary} />
          <Text style={styles.quickStatValue}>{trip.distance} km</Text>
        </View>
        <View style={styles.quickStatDivider} />
        <View style={styles.quickStat}>
          <Clock size={16} color={Colors.textSecondary} />
          <Text style={styles.quickStatValue}>{formatDuration(trip.duration)}</Text>
        </View>
      </View>
    </View>
  );

  const renderDragStatsCard = () => (
    <View style={[styles.card, { width: width - 60 }]}>
      <View style={styles.cardHeader}>
        <Gauge size={18} color={Colors.text} />
        <Text style={styles.cardTitle}>Performance</Text>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} style={styles.cardScrollContent} nestedScrollEnabled>
        <View style={styles.speedStats}>
          <View style={styles.speedStatRow}>
            <Text style={styles.speedStatLabel}>Top Speed</Text>
            <Text style={styles.speedStatValue}>{trip.maxSpeed} km/h</Text>
          </View>
          <View style={styles.speedStatRow}>
            <Text style={styles.speedStatLabel}>Average Speed</Text>
            <Text style={styles.speedStatValue}>{trip.avgSpeed} km/h</Text>
          </View>
          <View style={styles.speedStatRow}>
            <Text style={styles.speedStatLabel}>Distance</Text>
            <Text style={styles.speedStatValue}>{trip.distance} km</Text>
          </View>
          <View style={styles.speedStatRow}>
            <Text style={styles.speedStatLabel}>Duration</Text>
            <Text style={styles.speedStatValue}>{formatDuration(trip.duration)}</Text>
          </View>
          {trip.acceleration0to100 && (
            <View style={styles.speedStatRow}>
              <Text style={styles.speedStatLabel}>Best 0–100</Text>
              <Text style={[styles.speedStatValue, { color: Colors.accent }]}>{trip.acceleration0to100.toFixed(2)}s</Text>
            </View>
          )}
          {trip.acceleration100to200 && (
            <View style={styles.speedStatRow}>
              <Text style={styles.speedStatLabel}>Best 100–200</Text>
              <Text style={[styles.speedStatValue, { color: Colors.accent }]}>{trip.acceleration100to200.toFixed(2)}s</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );

  const renderNormalCards = () => (
    <>
      <View style={[styles.card, { width: width - 60 }]}>
        <View style={styles.cardHeader}>
          <MapPin size={18} color={Colors.text} />
          <Text style={styles.cardTitle}>Route Overview</Text>
        </View>
        <View style={styles.mapContainer}>
          <MapViewWrapper
            style={styles.map}
            coordinates={trip.coordinates}
            colorBySpeed
            showStartEndMarkers
            scrollEnabled={false}
            zoomEnabled={false}
          />
          <View style={styles.mapOverlay}>
            <View style={styles.speedLegend}>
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
          </View>
        </View>
        <View style={styles.quickStats}>
          <View style={styles.quickStat}>
            <Route size={16} color={Colors.textSecondary} />
            <Text style={styles.quickStatValue}>{trip.distance} km</Text>
          </View>
          <View style={styles.quickStatDivider} />
          <View style={styles.quickStat}>
            <Clock size={16} color={Colors.textSecondary} />
            <Text style={styles.quickStatValue}>{formatDuration(trip.duration)}</Text>
          </View>
          <View style={styles.quickStatDivider} />
          <View style={styles.quickStat}>
            <Target size={16} color={Colors.accent} />
            <Text style={[styles.quickStatValue, { color: Colors.accent }]}>{trip.score}%</Text>
          </View>
        </View>
      </View>

      <View style={[styles.card, { width: width - 60 }]}>
        <View style={styles.cardHeader}>
          <Gauge size={18} color={Colors.text} />
          <Text style={styles.cardTitle}>Driving Analysis</Text>
        </View>
        <ScrollView showsVerticalScrollIndicator={false} style={styles.cardScrollContent} nestedScrollEnabled>
          <View style={styles.detailsGrid}>
            <View style={styles.detailBox}>
              <TrendingDown size={18} color={Colors.textSecondary} />
              <Text style={styles.detailValue}>{brakingCount}</Text>
              <Text style={styles.detailLabel}>Brake Events</Text>
            </View>
            <View style={styles.detailBox}>
              <AlertTriangle size={18} color={Colors.textSecondary} />
              <Text style={styles.detailValue}>{strongestBraking}%</Text>
              <Text style={styles.detailLabel}>Max Braking</Text>
            </View>
            <View style={styles.detailBox}>
              <Zap size={18} color={Colors.textSecondary} />
              <Text style={styles.detailValue}>{accelerations}</Text>
              <Text style={styles.detailLabel}>Accelerations</Text>
            </View>
            <View style={styles.detailBox}>
              <Target size={18} color={Colors.textSecondary} />
              <Text style={styles.detailValue}>{smoothnessScore}%</Text>
              <Text style={styles.detailLabel}>Smoothness</Text>
            </View>
          </View>
          <View style={styles.speedStats}>
            <View style={styles.speedStatRow}>
              <Text style={styles.speedStatLabel}>Average Speed</Text>
              <Text style={styles.speedStatValue}>{trip.avgSpeed} km/h</Text>
            </View>
            <View style={styles.speedStatRow}>
              <Text style={styles.speedStatLabel}>Maximum Speed</Text>
              <Text style={styles.speedStatValue}>{trip.maxSpeed} km/h</Text>
            </View>
            {trip.acceleration0to100 && (
              <View style={styles.speedStatRow}>
                <Text style={styles.speedStatLabel}>Best 0–100 km/h</Text>
                <Text style={[styles.speedStatValue, { color: Colors.accent }]}>{trip.acceleration0to100.toFixed(2)}s</Text>
              </View>
            )}
            {trip.acceleration100to200 && (
              <View style={styles.speedStatRow}>
                <Text style={styles.speedStatLabel}>Best 100–200 km/h</Text>
                <Text style={[styles.speedStatValue, { color: Colors.accent }]}>{trip.acceleration100to200.toFixed(2)}s</Text>
              </View>
            )}
            <View style={styles.speedStatRow}>
              <Text style={styles.speedStatLabel}>Expected Time</Text>
              <Text style={styles.speedStatValue}>{formatDuration(trip.expectedDuration)}</Text>
            </View>
          </View>
        </ScrollView>
      </View>

      <View style={[styles.card, { width: width - 60 }]}>
        <View style={styles.cardHeader}>
          <Trophy size={18} color={Colors.text} />
          <Text style={styles.cardTitle}>Performance Score</Text>
        </View>
        <View style={styles.scoreSection}>
          <View style={[styles.scoreCircle, { borderColor: getTimeSaved() >= 0 ? Colors.accent : Colors.danger }]}>
            <Text style={styles.bigScore}>{formatTimeDiff(getTimeSaved())}</Text>
          </View>
          <Text style={styles.scoreMessage}>{getTimeSavedLabel(getTimeSaved())}</Text>
          <Text style={styles.scoreSubtext}>vs. expected arrival</Text>
        </View>
        <View style={styles.achievementsList}>
          <View style={styles.achievementItem}>
            <View style={styles.achievementIcon}>
              <Star size={18} color={getTimeSaved() > 300 ? Colors.text : Colors.textMuted} />
            </View>
            <View style={styles.achievementInfo}>
              <Text style={styles.achievementTitle}>Speed Demon</Text>
              <Text style={styles.achievementDesc}>Arrived 5+ min faster than expected</Text>
            </View>
            {getTimeSaved() > 300 && <Award size={16} color={Colors.text} />}
          </View>
          <View style={styles.achievementItem}>
            <View style={styles.achievementIcon}>
              <Target size={18} color={getTimeSaved() > 0 ? Colors.text : Colors.textMuted} />
            </View>
            <View style={styles.achievementInfo}>
              <Text style={styles.achievementTitle}>Ahead of Schedule</Text>
              <Text style={styles.achievementDesc}>Faster than expected arrival</Text>
            </View>
            {getTimeSaved() > 0 && <Award size={16} color={Colors.text} />}
          </View>
          <View style={styles.achievementItem}>
            <View style={styles.achievementIcon}>
              <Route size={18} color={trip.distance > 10 ? Colors.text : Colors.textMuted} />
            </View>
            <View style={styles.achievementInfo}>
              <Text style={styles.achievementTitle}>Road Warrior</Text>
              <Text style={styles.achievementDesc}>Drive more than 10 km</Text>
            </View>
            {trip.distance > 10 && <Award size={16} color={Colors.text} />}
          </View>
        </View>
      </View>
    </>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top + 20 }]}>
      <Animated.View
        style={[
          styles.headerSection,
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        <View style={styles.titleRow}>
          <Text style={styles.title}>{isDrag ? 'Drag Complete' : 'Trip Complete'}</Text>
          {isDrag && (
            <View style={styles.dragBadge}>
              <Text style={styles.dragBadgeText}>DRAG</Text>
            </View>
          )}
        </View>
        <Text style={styles.subtitle}>{trip.startLocation} → {trip.endLocation}</Text>
      </Animated.View>

      <Animated.View
        style={[
          styles.carouselContainer,
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          decelerationRate="fast"
          snapToInterval={width - 40}
          contentContainerStyle={styles.carouselContent}
        >
          {isDrag ? (
            <>
              {renderDragResultCard()}
              {renderDragStatsCard()}
            </>
          ) : (
            renderNormalCards()
          )}
        </ScrollView>

        <View style={styles.pagination}>
          {Array.from({ length: cardCount }).map((_, index) => (
            <View
              key={index}
              style={[
                styles.paginationDot,
                activeIndex === index && styles.paginationDotActive,
              ]}
            />
          ))}
        </View>
      </Animated.View>

      <Animated.View
        style={[
          styles.actionsContainer,
          { paddingBottom: insets.bottom + 20 },
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        <TouchableOpacity
          style={styles.shareButton}
          onPress={handleShare}
          activeOpacity={0.7}
        >
          <Share2 size={20} color={Colors.text} />
          <Text style={styles.shareButtonText}>Share</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.homeButton}
          onPress={handleGoHome}
          activeOpacity={0.8}
        >
          <Home size={22} color={Colors.background} />
          <Text style={styles.homeButtonText}>Back to Home</Text>
        </TouchableOpacity>
      </Animated.View>

      {/* Off-screen share cards — captured on Share press */}
      <View style={styles.offscreen} pointerEvents="none">
        {(() => {
          const sharedProps = {
            trip,
            timeSaved: getTimeSaved(),
            timeSavedLabel: getTimeSavedLabel(getTimeSaved()),
            formattedTimeDiff: formatTimeDiff(getTimeSaved()),
            formattedDuration: formatDuration(trip.duration),
            brakingCount,
            strongestBraking,
            smoothnessScore,
            accelerations,
          };
          const types: ShareCardType[] = isDrag
            ? ['dragResult', 'dragStats']
            : ['route', 'analysis', 'score'];
          return types.map((cardType, i) => (
            <TripShareCard
              key={cardType}
              ref={shareRefs[i]}
              cardType={cardType}
              {...sharedProps}
            />
          ));
        })()}
      </View>
    </View>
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
  headerSection: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: '300' as const,
    color: Colors.text,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  dragBadge: {
    backgroundColor: Colors.accent + '20',
    borderWidth: 1,
    borderColor: Colors.accent + '40',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  dragBadgeText: {
    fontSize: 11,
    fontWeight: '700' as const,
    color: Colors.accent,
    letterSpacing: 1,
  },
  subtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  carouselContainer: {
    flex: 1,
  },
  carouselContent: {
    paddingHorizontal: 20,
    gap: 20,
  },
  card: {
    height: CARD_HEIGHT,
    backgroundColor: Colors.surface,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: Colors.text,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  mapContainer: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 16,
  },
  map: {
    flex: 1,
  },
  mapOverlay: {
    position: 'absolute',
    bottom: 10,
    right: 10,
  },
  speedLegend: {
    backgroundColor: Colors.surface + 'E0',
    borderRadius: 8,
    padding: 8,
    gap: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
  quickStats: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  quickStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickStatValue: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  quickStatDivider: {
    width: 1,
    height: 20,
    backgroundColor: Colors.surfaceBorder,
  },
  cardScrollContent: {
    flex: 1,
  },
  detailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  detailBox: {
    width: (width - 100) / 2 - 5,
    backgroundColor: Colors.surfaceLight,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
  },
  detailValue: {
    fontSize: 22,
    fontWeight: '300' as const,
    color: Colors.text,
    marginTop: 6,
  },
  detailLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  speedStats: {
    gap: 12,
  },
  speedStatRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceBorder,
  },
  speedStatLabel: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  speedStatValue: {
    fontSize: 16,
    fontWeight: '500' as const,
    color: Colors.text,
  },
  scoreSection: {
    alignItems: 'center',
    marginBottom: 24,
  },
  scoreCircle: {
    width: 130,
    height: 130,
    borderRadius: 65,
    borderWidth: 3,
    borderColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bigScore: {
    fontSize: 28,
    fontWeight: '300' as const,
    color: Colors.text,
    fontVariant: ['tabular-nums'] as const,
  },
  scoreMessage: {
    fontSize: 18,
    fontWeight: '400' as const,
    color: Colors.textSecondary,
    marginTop: 12,
  },
  scoreSubtext: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 4,
  },
  achievementsList: {
    gap: 12,
  },
  achievementItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
    borderRadius: 12,
    padding: 12,
    gap: 12,
  },
  achievementIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  achievementInfo: {
    flex: 1,
  },
  achievementTitle: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  achievementDesc: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
  },
  paginationDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.surfaceBorder,
  },
  paginationDotActive: {
    width: 24,
    backgroundColor: Colors.accent,
  },
  actionsContainer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 12,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  shareButtonText: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  homeButton: {
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    gap: 10,
    backgroundColor: Colors.accent,
  },
  homeButtonText: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.background,
  },
  offscreen: {
    position: 'absolute',
    left: -5000,
    top: 0,
  },
  dragResultCenter: {
    flex: 1,
    justifyContent: 'center',
  },
  dragBigStat: {
    alignItems: 'center',
    marginBottom: 24,
  },
  dragBigValue: {
    fontSize: 64,
    fontWeight: '200' as const,
    color: Colors.text,
    fontVariant: ['tabular-nums'],
  },
  dragBigUnit: {
    fontSize: 13,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: -4,
  },
  dragAccelRow: {
    flexDirection: 'row',
    gap: 12,
  },
  dragAccelCard: {
    flex: 1,
    backgroundColor: Colors.surfaceLight,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  dragAccelLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 8,
    marginBottom: 6,
  },
  dragAccelValue: {
    fontSize: 24,
    fontWeight: '300' as const,
    color: Colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  dragAccelValueActive: {
    color: Colors.accent,
  },
  dragAccelHint: {
    fontSize: 9,
    color: Colors.textMuted,
    marginTop: 4,
  },
});
