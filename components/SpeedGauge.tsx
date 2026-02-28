import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Colors from '@/constants/colors';

interface SpeedGaugeProps {
  speed: number;
  maxSpeed?: number;
  size?: number;
}

export default function SpeedGauge({ speed, maxSpeed = 260, size = 200 }: SpeedGaugeProps) {
  const strokeWidth = 10;
  const padding = 8;
  const viewSize = size + padding * 2;
  const cx = viewSize / 2;
  const cy = viewSize / 2 + 10;
  const radius = (size - strokeWidth) / 2;

  const startAngle = 220;
  const endAngle = 320;
  const totalArc = 360 - (endAngle - startAngle);

  const progress = Math.min(speed / maxSpeed, 1);

  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const describeArc = (startDeg: number, sweepDeg: number) => {
    const s = toRad(startDeg);
    const e = toRad(startDeg + sweepDeg);
    const x1 = cx + radius * Math.cos(s);
    const y1 = cy + radius * Math.sin(s);
    const x2 = cx + radius * Math.cos(e);
    const y2 = cy + radius * Math.sin(e);
    const largeArc = sweepDeg > 180 ? 1 : 0;
    return `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`;
  };

  const bgPath = describeArc(startAngle, totalArc);
  const fillSweep = totalArc * progress;
  const fillPath = fillSweep > 0.5 ? describeArc(startAngle, fillSweep) : '';

  const getSpeedColor = (spd: number) => {
    if (spd <= 60) return '#41BC8B';
    if (spd <= 100) return '#F5C542';
    if (spd <= 160) return '#FF8C00';
    if (spd <= 210) return '#FF4D4D';
    return '#A855F7';
  };

  const displayedSpeed = useRef(new Animated.Value(speed)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const previousSpeed = useRef(speed);

  useEffect(() => {
    const speedDiff = Math.abs(speed - previousSpeed.current);
    const duration = Math.min(300 + speedDiff * 10, 600);

    Animated.parallel([
      Animated.timing(displayedSpeed, {
        toValue: speed,
        duration: duration,
        useNativeDriver: false,
      }),
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: speedDiff > 10 ? 1.05 : 1.02,
          duration: 100,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 4,
          tension: 100,
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    previousSpeed.current = speed;
  }, [speed, displayedSpeed, scaleAnim]);

  return (
    <Animated.View style={[styles.container, { width: size, height: size, transform: [{ scale: scaleAnim }] }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${viewSize} ${viewSize}`}>
        <Path
          d={bgPath}
          stroke="#1A1A1A"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
        />
        {fillSweep > 0.5 && (
          <Path
            d={fillPath}
            stroke={getSpeedColor(speed)}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
          />
        )}
      </Svg>
      <View style={styles.speedContainer}>
        <AnimatedSpeedText displayedSpeed={displayedSpeed} size={size} />
        <Text style={[styles.speedUnit, size < 160 && styles.speedUnitSmall]}>km/h</Text>
      </View>
    </Animated.View>
  );
}

function AnimatedSpeedText({ displayedSpeed, size }: { displayedSpeed: Animated.Value; size: number }) {
  const [currentSpeed, setCurrentSpeed] = React.useState(0);

  useEffect(() => {
    const listener = displayedSpeed.addListener(({ value }) => {
      setCurrentSpeed(Math.round(value));
    });
    return () => displayedSpeed.removeListener(listener);
  }, [displayedSpeed]);

  return (
    <Text style={[styles.speedValue, size < 160 && styles.speedValueSmall]}>{currentSpeed}</Text>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  speedContainer: {
    position: 'absolute',
    alignItems: 'center',
    marginTop: 4,
  },
  speedValue: {
    fontSize: 56,
    fontWeight: '200',
    color: Colors.text,
    fontVariant: ['tabular-nums'],
  },
  speedValueSmall: {
    fontSize: 42,
  },
  speedUnit: {
    fontSize: 14,
    color: Colors.textMuted,
    marginTop: -4,
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  speedUnitSmall: {
    fontSize: 11,
    marginTop: -2,
  },
});
