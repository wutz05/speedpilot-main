import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  X,
  Check,
  Crown,
  Star,
  Users,
} from 'lucide-react-native';
import { PurchasesPackage } from 'react-native-purchases';
import Colors from '@/constants/colors';
import { getOfferings, purchasePackage, restorePurchases, isSubscribed } from '@/lib/revenue-cat';

const { width } = Dimensions.get('window');

const FEATURES = [
  { title: 'Live Speed Tracking', desc: 'GPS-precise real-time speedometer' },
  { title: '0–100 & 0–200 Timing', desc: 'Measure your acceleration runs' },
  { title: 'Speed-Colored Routes', desc: 'Visual route replay by speed zones' },
  { title: 'Drag Mode', desc: 'Dedicated drag strip measurement' },
  { title: 'Performance Score', desc: 'See how fast you beat expected times' },
  { title: 'Unlimited Trip History', desc: 'All your drives, stored forever' },
];

export default function PaywallScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [packages, setPackages] = useState<PurchasesPackage[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const featureAnims = useRef(FEATURES.map(() => new Animated.Value(0))).current;
  const ctaScale = useRef(new Animated.Value(1)).current;
  const ctaPulse = useRef(new Animated.Value(1)).current;
  const closeOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadOfferings();

    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]).start();

    const featureStagger = FEATURES.map((_, i) =>
      Animated.timing(featureAnims[i], { toValue: 1, duration: 300, delay: 200 + i * 80, useNativeDriver: true })
    );
    Animated.parallel(featureStagger).start();

    Animated.timing(closeOpacity, { toValue: 1, duration: 400, delay: 1500, useNativeDriver: true }).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(ctaPulse, { toValue: 1.03, duration: 1400, useNativeDriver: true }),
        Animated.timing(ctaPulse, { toValue: 1, duration: 1400, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  const loadOfferings = async () => {
    try {
      const offering = await getOfferings();
      if (offering?.availablePackages) {
        setPackages(offering.availablePackages);
      }
    } catch (e) {
      console.log('[Paywall] Failed to load offerings:', e);
    }
  };

  const handleClose = useCallback(() => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    router.replace('/');
  }, [router]);

  const handleSubscribe = useCallback(async () => {
    if (packages.length === 0) {
      Alert.alert('Not Available', 'Subscriptions are not available right now. Please try again later.');
      return;
    }

    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }

    setIsPurchasing(true);
    try {
      const customerInfo = await purchasePackage(packages[selectedIndex]);
      if (isSubscribed(customerInfo)) {
        Animated.sequence([
          Animated.timing(ctaScale, { toValue: 0.95, duration: 80, useNativeDriver: true }),
          Animated.timing(ctaScale, { toValue: 1, duration: 80, useNativeDriver: true }),
        ]).start(() => {
          router.replace('/');
        });
      }
    } catch (e: any) {
      if (!e.userCancelled) {
        Alert.alert('Purchase Failed', 'Something went wrong. Please try again.');
      }
    } finally {
      setIsPurchasing(false);
    }
  }, [packages, selectedIndex, router, ctaScale]);

  const handleRestore = useCallback(async () => {
    setIsRestoring(true);
    try {
      const customerInfo = await restorePurchases();
      if (isSubscribed(customerInfo)) {
        Alert.alert('Restored!', 'Your subscription has been restored.', [
          { text: 'OK', onPress: () => router.replace('/') },
        ]);
      } else {
        Alert.alert('No Subscription Found', 'We could not find an active subscription for your account.');
      }
    } catch (e) {
      Alert.alert('Restore Failed', 'Something went wrong. Please try again.');
    } finally {
      setIsRestoring(false);
    }
  }, [router]);

  const handleSelectPlan = useCallback((index: number) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setSelectedIndex(index);
  }, []);

  const getDisplayPrice = (pkg: PurchasesPackage) => {
    return pkg.product.priceString;
  };

  const getPeriodLabel = (pkg: PurchasesPackage) => {
    const id = pkg.identifier;
    if (id.includes('annual') || id.includes('yearly')) return 'Year';
    if (id.includes('6') || id.includes('six') || id.includes('half')) return '6 Months';
    if (id.includes('month')) return 'Month';
    return pkg.packageType;
  };

  const selectedPkg = packages[selectedIndex];

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <Animated.View style={[styles.closeButton, { opacity: closeOpacity }]}>
        <TouchableOpacity
          onPress={handleClose}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.6}
          testID="paywall-close"
        >
          <X size={22} color={Colors.textSecondary} />
        </TouchableOpacity>
      </Animated.View>

      <View style={styles.content}>
        <Animated.View style={[styles.inner, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          <View style={styles.heroSection}>
            <View style={styles.crownWrap}>
              <Crown size={22} color={Colors.background} fill={Colors.background} />
            </View>
            <Text style={styles.heroTitle}>Unlock Full Power</Text>
            <Text style={styles.heroSubtitle}>Every feature. Unlimited access.</Text>
          </View>

          <View style={styles.featuresSection}>
            {FEATURES.map((feature, i) => (
              <Animated.View
                key={i}
                style={[
                  styles.featureRow,
                  {
                    opacity: featureAnims[i],
                    transform: [{
                      translateX: featureAnims[i].interpolate({
                        inputRange: [0, 1],
                        outputRange: [-20, 0],
                      }),
                    }],
                  },
                ]}
              >
                <View style={styles.featureCheck}>
                  <Check size={12} color={Colors.accent} strokeWidth={3} />
                </View>
                <View style={styles.featureTextWrap}>
                  <Text style={styles.featureTitle}>{feature.title}</Text>
                  <Text style={styles.featureDesc}>{feature.desc}</Text>
                </View>
              </Animated.View>
            ))}
          </View>

          <View style={styles.socialSection}>
            <Users size={14} color="#F5C542" />
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map(s => (
                <Star key={s} size={12} color="#F5C542" fill="#F5C542" />
              ))}
            </View>
            <Text style={styles.socialRating}>200+ happy drivers</Text>
          </View>

          <View style={styles.plansSection}>
            {packages.map((pkg, i) => {
              const isSelected = selectedIndex === i;
              return (
                <TouchableOpacity
                  key={pkg.identifier}
                  style={[styles.planCard, isSelected && styles.planCardSelected]}
                  onPress={() => handleSelectPlan(i)}
                  activeOpacity={0.7}
                >
                  <View style={styles.planRadio}>
                    <View style={[styles.planRadioInner, isSelected && styles.planRadioInnerActive]} />
                  </View>
                  <View style={styles.planInfo}>
                    <Text style={styles.planLabel}>{getPeriodLabel(pkg)}</Text>
                    <Text style={styles.planPrice}>{getDisplayPrice(pkg)}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
            {packages.length === 0 && (
              <View style={styles.loadingPackages}>
                <ActivityIndicator color={Colors.accent} size="small" />
                <Text style={styles.loadingText}>Loading plans...</Text>
              </View>
            )}
          </View>
        </Animated.View>
      </View>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        <Animated.View style={{ transform: [{ scale: Animated.multiply(ctaScale, ctaPulse) }], width: '100%' as const }}>
          <TouchableOpacity
            style={[styles.ctaButton, (isPurchasing || packages.length === 0) && styles.ctaButtonDisabled]}
            onPress={handleSubscribe}
            activeOpacity={0.85}
            disabled={isPurchasing || packages.length === 0}
            testID="paywall-subscribe"
          >
            {isPurchasing ? (
              <ActivityIndicator color={Colors.background} size="small" />
            ) : (
              <Text style={styles.ctaText}>
                {selectedPkg ? `Continue — ${getDisplayPrice(selectedPkg)}` : 'Subscribe'}
              </Text>
            )}
          </TouchableOpacity>
        </Animated.View>
        <TouchableOpacity onPress={handleRestore} disabled={isRestoring} activeOpacity={0.6}>
          <Text style={styles.legalText}>
            {isRestoring ? 'Restoring...' : 'Cancel anytime · Restore purchases'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  closeButton: {
    position: 'absolute',
    top: 0,
    right: 16,
    zIndex: 10,
    marginTop: 52,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
  },
  inner: {
    width: '100%',
  },
  heroSection: {
    alignItems: 'center',
    marginBottom: 18,
  },
  crownWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: Colors.text,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  heroSubtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  featuresSection: {
    marginBottom: 14,
    gap: 8,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  featureCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(65,188,139,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  featureTextWrap: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  featureDesc: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  socialSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    gap: 6,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
  },
  socialRating: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  plansSection: {
    gap: 10,
  },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: Colors.surfaceBorder,
  },
  planCardSelected: {
    borderColor: Colors.accent,
    backgroundColor: 'rgba(65,188,139,0.06)',
  },
  planRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.textMuted,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  planRadioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'transparent',
  },
  planRadioInnerActive: {
    backgroundColor: Colors.accent,
  },
  planInfo: {
    flex: 1,
  },
  planLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  planPrice: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 2,
  },
  loadingPackages: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  bottomBar: {
    paddingHorizontal: 24,
    paddingTop: 12,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceBorder,
    alignItems: 'center',
  },
  ctaButton: {
    width: '100%',
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ctaButtonDisabled: {
    opacity: 0.6,
  },
  ctaText: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.background,
    letterSpacing: 0.3,
  },
  legalText: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 8,
  },
});
