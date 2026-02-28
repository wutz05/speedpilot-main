import React, { forwardRef } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import {
  Zap,
  Route,
  Clock,
  Target,
  TrendingDown,
  AlertTriangle,
  Rocket,
  Star,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import type { Trip } from '@/types';

export type ShareCardType = 'route' | 'analysis' | 'score' | 'dragResult' | 'dragStats';

export const SHARE_W = 360;
export const SHARE_H = 640;

interface Props {
  trip: Trip;
  cardType: ShareCardType;
  timeSaved: number;
  timeSavedLabel: string;
  formattedTimeDiff: string;
  formattedDuration: string;
  brakingCount: number;
  strongestBraking: number;
  smoothnessScore: number;
  accelerations: number;
}

function Header() {
  return (
    <View style={styles.header}>
      <View style={styles.accentBar} />
      <View style={styles.logoRow}>
        <Zap size={18} color={Colors.accent} fill={Colors.accent} />
        <Text style={styles.logoText}>SPEEDPILOT</Text>
      </View>
      <View style={styles.headerDivider} />
    </View>
  );
}

function Footer() {
  return <Text style={styles.footer}>speedpilot.app</Text>;
}

export const TripShareCard = forwardRef<View, Props>(
  (
    {
      trip,
      cardType,
      timeSaved,
      timeSavedLabel,
      formattedTimeDiff,
      formattedDuration,
      brakingCount,
      strongestBraking,
      smoothnessScore,
      accelerations,
    },
    ref,
  ) => {
    const renderContent = () => {
      switch (cardType) {
        case 'route':
          return (
            <View style={styles.content}>
              <Text style={styles.cardLabel}>Route Overview</Text>
              <Text style={styles.routeLocation} numberOfLines={1}>
                {trip.startLocation}
              </Text>
              <Text style={styles.routeArrow}>↓</Text>
              <Text style={styles.routeLocation} numberOfLines={1}>
                {trip.endLocation}
              </Text>

              <View style={styles.statRow}>
                <View style={styles.statBox}>
                  <Route size={18} color={Colors.accent} />
                  <Text style={styles.statValue}>{trip.distance} km</Text>
                  <Text style={styles.statLabel}>DISTANCE</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statBox}>
                  <Clock size={18} color={Colors.accent} />
                  <Text style={styles.statValue}>{formattedDuration}</Text>
                  <Text style={styles.statLabel}>DURATION</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statBox}>
                  <Target size={18} color={Colors.accent} />
                  <Text style={[styles.statValue, { color: Colors.accent }]}>{trip.score}%</Text>
                  <Text style={styles.statLabel}>SCORE</Text>
                </View>
              </View>

              <View style={styles.speedBlock}>
                <Text style={styles.bigSpeed}>{trip.maxSpeed}</Text>
                <Text style={styles.bigSpeedUnit}>km/h top speed</Text>
              </View>
            </View>
          );

        case 'analysis':
          return (
            <View style={styles.content}>
              <Text style={styles.cardLabel}>Driving Analysis</Text>

              <View style={styles.grid2x2}>
                <View style={styles.gridItem}>
                  <TrendingDown size={20} color={Colors.textSecondary} />
                  <Text style={styles.gridValue}>{brakingCount}</Text>
                  <Text style={styles.gridLabel}>Brake Events</Text>
                </View>
                <View style={styles.gridItem}>
                  <AlertTriangle size={20} color={Colors.textSecondary} />
                  <Text style={styles.gridValue}>{strongestBraking}%</Text>
                  <Text style={styles.gridLabel}>Max Braking</Text>
                </View>
                <View style={styles.gridItem}>
                  <Zap size={20} color={Colors.textSecondary} />
                  <Text style={styles.gridValue}>{accelerations}</Text>
                  <Text style={styles.gridLabel}>Accelerations</Text>
                </View>
                <View style={styles.gridItem}>
                  <Target size={20} color={Colors.textSecondary} />
                  <Text style={[styles.gridValue, { color: Colors.accent }]}>{smoothnessScore}%</Text>
                  <Text style={styles.gridLabel}>Smoothness</Text>
                </View>
              </View>

              <View style={styles.speedList}>
                <View style={styles.speedListRow}>
                  <Text style={styles.speedListLabel}>Average Speed</Text>
                  <Text style={styles.speedListValue}>{trip.avgSpeed} km/h</Text>
                </View>
                <View style={styles.speedListRow}>
                  <Text style={styles.speedListLabel}>Top Speed</Text>
                  <Text style={styles.speedListValue}>{trip.maxSpeed} km/h</Text>
                </View>
              </View>
            </View>
          );

        case 'score':
          return (
            <View style={styles.content}>
              <Text style={styles.cardLabel}>Performance Score</Text>

              <View
                style={[
                  styles.scoreCircle,
                  { borderColor: timeSaved >= 0 ? Colors.accent : Colors.danger },
                ]}
              >
                <Text
                  style={[
                    styles.scoreValue,
                    { color: timeSaved >= 0 ? Colors.accent : Colors.danger },
                  ]}
                >
                  {formattedTimeDiff}
                </Text>
              </View>

              <Text style={styles.scoreLabel}>{timeSavedLabel}</Text>
              <Text style={styles.scoreSubLabel}>vs. expected arrival</Text>

              <View style={styles.chipList}>
                {timeSaved > 300 && (
                  <View style={styles.chip}>
                    <Star size={13} color={Colors.accent} />
                    <Text style={styles.chipText}>Speed Demon</Text>
                  </View>
                )}
                {timeSaved > 0 && (
                  <View style={styles.chip}>
                    <Target size={13} color={Colors.accent} />
                    <Text style={styles.chipText}>Ahead of Schedule</Text>
                  </View>
                )}
                {trip.distance > 10 && (
                  <View style={styles.chip}>
                    <Route size={13} color={Colors.accent} />
                    <Text style={styles.chipText}>Road Warrior</Text>
                  </View>
                )}
              </View>
            </View>
          );

        case 'dragResult':
          return (
            <View style={styles.content}>
              <Text style={styles.cardLabel}>Drag Results</Text>

              <View style={styles.dragTopSpeed}>
                <Text style={styles.dragBigValue}>{trip.maxSpeed}</Text>
                <Text style={styles.dragBigUnit}>km/h top speed</Text>
              </View>

              <View style={styles.dragTimes}>
                <View style={styles.dragTimeCard}>
                  <Rocket
                    size={20}
                    color={trip.acceleration0to100 ? Colors.accent : Colors.textMuted}
                  />
                  <Text style={styles.dragTimeLabel}>0 – 100 km/h</Text>
                  <Text
                    style={[
                      styles.dragTimeValue,
                      trip.acceleration0to100 ? { color: Colors.accent } : null,
                    ]}
                  >
                    {trip.acceleration0to100
                      ? `${trip.acceleration0to100.toFixed(2)}s`
                      : '—'}
                  </Text>
                </View>
                <View style={styles.dragTimeCard}>
                  <Zap
                    size={20}
                    color={trip.acceleration100to200 ? Colors.accent : Colors.textMuted}
                  />
                  <Text style={styles.dragTimeLabel}>100 – 200 km/h</Text>
                  <Text
                    style={[
                      styles.dragTimeValue,
                      trip.acceleration100to200 ? { color: Colors.accent } : null,
                    ]}
                  >
                    {trip.acceleration100to200
                      ? `${trip.acceleration100to200.toFixed(2)}s`
                      : '—'}
                  </Text>
                </View>
              </View>
            </View>
          );

        case 'dragStats':
          return (
            <View style={styles.content}>
              <Text style={styles.cardLabel}>Performance</Text>

              <View style={styles.speedList}>
                <View style={styles.speedListRow}>
                  <Text style={styles.speedListLabel}>Top Speed</Text>
                  <Text style={styles.speedListValue}>{trip.maxSpeed} km/h</Text>
                </View>
                <View style={styles.speedListRow}>
                  <Text style={styles.speedListLabel}>Average Speed</Text>
                  <Text style={styles.speedListValue}>{trip.avgSpeed} km/h</Text>
                </View>
                <View style={styles.speedListRow}>
                  <Text style={styles.speedListLabel}>Distance</Text>
                  <Text style={styles.speedListValue}>{trip.distance} km</Text>
                </View>
                <View style={styles.speedListRow}>
                  <Text style={styles.speedListLabel}>Duration</Text>
                  <Text style={styles.speedListValue}>{formattedDuration}</Text>
                </View>
                {trip.acceleration0to100 && (
                  <View style={styles.speedListRow}>
                    <Text style={styles.speedListLabel}>0 – 100 km/h</Text>
                    <Text style={[styles.speedListValue, { color: Colors.accent }]}>
                      {trip.acceleration0to100.toFixed(2)}s
                    </Text>
                  </View>
                )}
                {trip.acceleration100to200 && (
                  <View style={styles.speedListRow}>
                    <Text style={styles.speedListLabel}>100 – 200 km/h</Text>
                    <Text style={[styles.speedListValue, { color: Colors.accent }]}>
                      {trip.acceleration100to200.toFixed(2)}s
                    </Text>
                  </View>
                )}
              </View>
            </View>
          );

        default:
          return null;
      }
    };

    return (
      <View ref={ref} style={styles.container} collapsable={false}>
        <Header />
        {renderContent()}
        <Footer />
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    width: SHARE_W,
    height: SHARE_H,
    backgroundColor: Colors.background,
    flexDirection: 'column',
  },
  // Header
  header: {
    paddingHorizontal: 24,
  },
  accentBar: {
    height: 3,
    backgroundColor: Colors.accent,
    marginBottom: 20,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 20,
  },
  logoText: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: 3,
  },
  headerDivider: {
    height: 1,
    backgroundColor: Colors.surfaceBorder,
  },
  // Content
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 8,
    justifyContent: 'center',
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
    letterSpacing: 2,
    marginBottom: 20,
    textTransform: 'uppercase',
  },
  // Footer
  footer: {
    fontSize: 12,
    color: Colors.textMuted,
    letterSpacing: 1,
    textAlign: 'center',
    paddingBottom: 20,
    paddingTop: 12,
  },
  // Route card
  routeLocation: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.text,
  },
  routeArrow: {
    fontSize: 18,
    color: Colors.accent,
    marginVertical: 6,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 20,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: Colors.surfaceBorder,
  },
  statValue: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.text,
  },
  statLabel: {
    fontSize: 9,
    color: Colors.textMuted,
    letterSpacing: 1,
  },
  speedBlock: {
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 16,
    paddingVertical: 20,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  bigSpeed: {
    fontSize: 52,
    fontWeight: '200',
    color: Colors.text,
    lineHeight: 56,
  },
  bigSpeedUnit: {
    fontSize: 11,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 2,
  },
  // Analysis card
  grid2x2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  gridItem: {
    width: (SHARE_W - 48 - 10) / 2,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  gridValue: {
    fontSize: 26,
    fontWeight: '300',
    color: Colors.text,
  },
  gridLabel: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  speedList: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    overflow: 'hidden',
  },
  speedListRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceBorder,
  },
  speedListLabel: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  speedListValue: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.text,
  },
  // Score card
  scoreCircle: {
    width: 130,
    height: 130,
    borderRadius: 65,
    borderWidth: 3,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 14,
  },
  scoreValue: {
    fontSize: 28,
    fontWeight: '300',
  },
  scoreLabel: {
    fontSize: 20,
    fontWeight: '400',
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  scoreSubLabel: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 20,
  },
  chipList: {
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.surface,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  chipText: {
    fontSize: 14,
    color: Colors.text,
    fontWeight: '500',
  },
  // Drag cards
  dragTopSpeed: {
    alignItems: 'center',
    marginBottom: 28,
  },
  dragBigValue: {
    fontSize: 80,
    fontWeight: '200',
    color: Colors.text,
    lineHeight: 88,
  },
  dragBigUnit: {
    fontSize: 12,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  dragTimes: {
    flexDirection: 'row',
    gap: 12,
  },
  dragTimeCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  dragTimeLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  dragTimeValue: {
    fontSize: 24,
    fontWeight: '300',
    color: Colors.textMuted,
  },
});
