import React, { useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import {
  Settings,
  Award,
  Zap,
  Route,
  Target,
  Calendar,
  ChevronRight,
  Share2,
  Bell,
  HelpCircle,
  LogOut,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { useTrips } from '@/contexts/TripContext';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { profile, signOut } = useAuth();
  const { trips } = useTrips();

  const avgScore = trips.length > 0
    ? Math.round(trips.reduce((sum, trip) => sum + trip.score, 0) / trips.length)
    : 0;

  const maxSpeed = trips.length > 0
    ? Math.max(...trips.map(trip => trip.maxSpeed))
    : 0;

  const totalDistance = Math.round(trips.reduce((sum, trip) => sum + trip.distance, 0));

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('de-DE', {
      month: 'short',
      year: 'numeric',
    });
  };

  const avatarUrl = profile?.avatar_url
    || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.username || 'U')}&background=41BC8B&color=000&size=200`;

  const handleSignOut = useCallback(() => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: signOut },
    ]);
  }, [signOut]);

  const stats = [
    { icon: <Target size={20} color={Colors.text} />, label: 'Avg Score', value: `${avgScore}%` },
    { icon: <Zap size={20} color={Colors.text} />, label: 'Max Speed', value: `${maxSpeed}`, unit: 'km/h' },
    { icon: <Route size={20} color={Colors.textSecondary} />, label: 'Distance', value: `${totalDistance}`, unit: 'km' },
    { icon: <Award size={20} color={Colors.textSecondary} />, label: 'Trips', value: `${trips.length}` },
  ];

  const menuItems = [
    { icon: <Bell size={20} color={Colors.textSecondary} />, label: 'Notifications', action: () => {} },
    { icon: <Share2 size={20} color={Colors.textSecondary} />, label: 'Share Profile', action: () => {} },
    { icon: <Settings size={20} color={Colors.textSecondary} />, label: 'Settings', action: () => {} },
    { icon: <HelpCircle size={20} color={Colors.textSecondary} />, label: 'Help & Support', action: () => {} },
    { icon: <LogOut size={20} color={Colors.danger} />, label: 'Sign Out', action: handleSignOut, danger: true },
  ];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.headerSection, { paddingTop: insets.top + 20 }]}>
        <View style={styles.profileHeader}>
          <View style={styles.avatarWrapper}>
            <Image
              source={{ uri: avatarUrl }}
              style={styles.avatar}
              contentFit="cover"
            />
          </View>
          <Text style={styles.username}>{profile?.username || 'Driver'}</Text>
          {profile?.car_make && (
            <Text style={styles.carText}>{profile.car_make} {profile.car_model}</Text>
          )}
          <View style={styles.joinedContainer}>
            <Calendar size={14} color={Colors.textMuted} />
            <Text style={styles.joinedText}>
              Joined {profile?.created_at ? formatDate(profile.created_at) : ''}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.statsGrid}>
        {stats.map((stat, index) => (
          <View key={index} style={styles.statCard}>
            <View style={styles.statIcon}>
              {stat.icon}
            </View>
            <Text style={styles.statLabel}>{stat.label}</Text>
            <View style={styles.statValueRow}>
              <Text style={styles.statValue}>{stat.value}</Text>
              {stat.unit && <Text style={styles.statUnit}>{stat.unit}</Text>}
            </View>
          </View>
        ))}
      </View>

      <View style={styles.achievementsSection}>
        <Text style={styles.sectionTitle}>Achievements</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.achievementsRow}>
          <View style={styles.achievementCard}>
            <View style={styles.achievementIcon}>
              <Award size={24} color={Colors.text} />
            </View>
            <Text style={styles.achievementName}>Speed Demon</Text>
            <Text style={styles.achievementDesc}>150+ km/h reached</Text>
          </View>
          <View style={styles.achievementCard}>
            <View style={styles.achievementIcon}>
              <Target size={24} color={Colors.text} />
            </View>
            <Text style={styles.achievementName}>Efficient</Text>
            <Text style={styles.achievementDesc}>110%+ score</Text>
          </View>
          <View style={[styles.achievementCard, styles.achievementLocked]}>
            <View style={styles.achievementIcon}>
              <Route size={24} color={Colors.textMuted} />
            </View>
            <Text style={[styles.achievementName, { color: Colors.textMuted }]}>Road Warrior</Text>
            <Text style={styles.achievementDesc}>1000+ km total</Text>
          </View>
        </ScrollView>
      </View>

      <View style={styles.menuSection}>
        {menuItems.map((item, index) => (
          <TouchableOpacity key={index} style={styles.menuItem} onPress={item.action}>
            {item.icon}
            <Text style={[styles.menuLabel, item.danger && { color: Colors.danger }]}>{item.label}</Text>
            <ChevronRight size={20} color={Colors.textMuted} />
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.version}>SpeedPilot v1.0.0</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  headerSection: {
    paddingBottom: 30,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceBorder,
    marginBottom: 20,
  },
  profileHeader: {
    alignItems: 'center',
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 2,
    borderColor: Colors.accent,
  },
  username: {
    fontSize: 24,
    fontWeight: '300',
    color: Colors.text,
    marginTop: 16,
    letterSpacing: 1,
  },
  carText: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  joinedContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 6,
  },
  joinedText: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    gap: 12,
  },
  statCard: {
    width: '47%',
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  statIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    backgroundColor: Colors.surfaceLight,
  },
  statLabel: {
    fontSize: 12,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 4,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '300',
    color: Colors.text,
  },
  statUnit: {
    fontSize: 12,
    color: Colors.textMuted,
    marginLeft: 4,
  },
  achievementsSection: {
    marginTop: 24,
    paddingLeft: 20,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 16,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  achievementsRow: {
    gap: 12,
    paddingRight: 20,
  },
  achievementCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    width: 140,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  achievementLocked: {
    opacity: 0.4,
  },
  achievementIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    backgroundColor: Colors.surfaceLight,
  },
  achievementName: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
  },
  achievementDesc: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 4,
  },
  menuSection: {
    marginTop: 24,
    paddingHorizontal: 20,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  menuLabel: {
    flex: 1,
    fontSize: 15,
    color: Colors.text,
    marginLeft: 12,
  },
  version: {
    textAlign: 'center',
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 24,
  },
});
