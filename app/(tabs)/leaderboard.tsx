import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Share,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useQuery } from '@tanstack/react-query';
import { Trophy, Zap, Timer, Users, MapPin, Globe, Link } from 'lucide-react-native';
import Colors from '@/constants/colors';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useFriends } from '@/contexts/FriendsContext';
import { LeaderboardEntry, LeaderboardType, LeaderboardScope, User } from '@/types';

const categoryTabs: { key: LeaderboardType; label: string; icon: React.ReactNode }[] = [
  { key: 'maxSpeed', label: 'Speed', icon: <Zap size={14} color={Colors.text} /> },
  { key: 'best0to100', label: '0-100', icon: <Timer size={14} color={Colors.text} /> },
  { key: 'best100to200', label: '100-200', icon: <Timer size={14} color={Colors.text} /> },
];

const scopeTabs: { key: LeaderboardScope; label: string; icon: React.ReactNode }[] = [
  { key: 'friends', label: 'Friends', icon: <Users size={13} color={Colors.text} /> },
  { key: 'local', label: 'Local', icon: <MapPin size={13} color={Colors.text} /> },
  { key: 'country', label: 'Country', icon: <Globe size={13} color={Colors.text} /> },
];

function mapToLeaderboardEntries(data: any[]): LeaderboardEntry[] {
  return data.map((row, index) => ({
    rank: Number(row.rank) || index + 1,
    user: {
      id: row.user_id,
      username: row.username || 'Unknown',
      avatar: row.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(row.username || 'U')}&background=41BC8B&color=000&size=100`,
      totalTrips: Number(row.total_trips) || 0,
      avgScore: 0,
      maxSpeed: 0,
      totalDistance: 0,
      joinedAt: Date.now(),
    } as User,
    value: Number(row.value) || 0,
  }));
}

export default function LeaderboardScreen() {
  const insets = useSafeAreaInsets();
  const { user, profile } = useAuth();
  const { friendIds } = useFriends();
  const [activeCategory, setActiveCategory] = useState<LeaderboardType>('maxSpeed');
  const [activeScope, setActiveScope] = useState<LeaderboardScope>('country');

  const leaderboardQuery = useQuery({
    queryKey: ['leaderboard', activeCategory, activeScope, friendIds],
    queryFn: async () => {
      const scopeCountry = activeScope === 'country' ? (profile?.country || null) : null;

      let functionName: string;
      switch (activeCategory) {
        case 'maxSpeed':
          functionName = 'get_leaderboard_max_speed';
          break;
        case 'best0to100':
          functionName = 'get_leaderboard_0_100';
          break;
        case 'best100to200':
          functionName = 'get_leaderboard_100_200';
          break;
      }

      // For friends scope: fetch globally and filter client-side
      const { data, error } = await supabase.rpc(functionName, {
        scope_country: activeScope === 'friends' ? null : scopeCountry,
      });

      if (error) {
        console.log('[Leaderboard] Query error:', error);
        return [];
      }

      const entries = mapToLeaderboardEntries(data || []);

      if (activeScope === 'friends') {
        const allowed = new Set([...(friendIds ?? []), user?.id ?? '']);
        return entries.filter((e) => allowed.has(e.user.id));
      }

      return entries;
    },
    staleTime: 30000,
  });

  const leaderboard = leaderboardQuery.data || [];

  const handleCategoryPress = useCallback((key: LeaderboardType) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setActiveCategory(key);
  }, []);

  const handleScopePress = useCallback((key: LeaderboardScope) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setActiveScope(key);
  }, []);

  const handleInviteFriends = useCallback(async () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    const inviteUrl = user?.id
      ? `https://speedpilot.app/add-friend/${user.id}`
      : 'https://speedpilot.app';
    const name = profile?.username ?? 'A driver';
    try {
      await Share.share({
        message: `${name} wants to race you on SpeedPilot! Tap to add them as a friend:\n${inviteUrl}`,
        url: inviteUrl,
      });
    } catch (e) {
      console.log('Share cancelled or failed', e);
    }
  }, [user, profile]);

  const getValueDisplay = (entry: LeaderboardEntry) => {
    switch (activeCategory) {
      case 'maxSpeed':
        return `${entry.value} km/h`;
      case 'best0to100':
        return `${entry.value.toFixed(1)}s`;
      case 'best100to200':
        return `${entry.value.toFixed(1)}s`;
      default:
        return `${entry.value}`;
    }
  };

  const getRankStyle = (rank: number) => {
    switch (rank) {
      case 1:
        return { backgroundColor: Colors.accent, color: '#000000' };
      case 2:
        return { backgroundColor: '#999999', color: '#000000' };
      case 3:
        return { backgroundColor: '#555555', color: '#FFFFFF' };
      default:
        return { backgroundColor: Colors.surfaceLight, color: Colors.textSecondary };
    }
  };

  const renderTopThree = () => {
    const top3 = leaderboard.slice(0, 3);
    const order = [1, 0, 2];

    return (
      <View style={styles.podium}>
        {order.map((index) => {
          const entry = top3[index];
          if (!entry) return null;
          const isFirst = index === 0;

          return (
            <View
              key={entry.user.id}
              style={[styles.podiumItem, isFirst && styles.podiumFirst]}
            >
              <View style={[styles.podiumRank, { backgroundColor: getRankStyle(entry.rank).backgroundColor }]}>
                <Text style={[styles.podiumRankText, { color: getRankStyle(entry.rank).color }]}>
                  {entry.rank}
                </Text>
              </View>
              <View style={[styles.avatarContainer, isFirst && styles.avatarFirst]}>
                <Image
                  source={{ uri: entry.user.avatar }}
                  style={[styles.avatar, isFirst && styles.avatarFirstImg]}
                  contentFit="cover"
                />
                {isFirst && (
                  <View style={styles.crownContainer}>
                    <Trophy size={16} color="#FFFFFF" />
                  </View>
                )}
              </View>
              <Text style={styles.podiumName} numberOfLines={1}>
                {entry.user.username}
              </Text>
              <Text style={[styles.podiumValue, isFirst && styles.podiumValueFirst]}>
                {getValueDisplay(entry)}
              </Text>
            </View>
          );
        })}
      </View>
    );
  };

  const renderItem = ({ item, index }: { item: LeaderboardEntry; index: number }) => {
    if (index < 3) return null;
    const isCurrentUser = item.user.id === user?.id;

    return (
      <View style={[styles.listItem, isCurrentUser && styles.listItemHighlight]}>
        <View style={[styles.rank, { backgroundColor: getRankStyle(item.rank).backgroundColor }]}>
          <Text style={[styles.rankText, { color: getRankStyle(item.rank).color }]}>
            {item.rank}
          </Text>
        </View>
        <Image source={{ uri: item.user.avatar }} style={styles.listAvatar} contentFit="cover" />
        <View style={styles.listInfo}>
          <Text style={styles.listName}>{item.user.username}</Text>
          <Text style={styles.listTrips}>{item.user.totalTrips} trips</Text>
        </View>
        <Text style={styles.listValue}>{getValueDisplay(item)}</Text>
      </View>
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      {leaderboardQuery.isLoading ? (
        <ActivityIndicator color={Colors.accent} size="large" />
      ) : (
        <>
          <Text style={styles.emptyTitle}>
            {activeScope === 'friends' ? 'No friends yet' : 'No data available'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {activeScope === 'friends'
              ? 'Invite friends to compete together!'
              : 'Be the first to set a record.'}
          </Text>
          {activeScope === 'friends' && (
            <TouchableOpacity style={styles.inviteButton} onPress={handleInviteFriends}>
              <Link size={16} color="#000" />
              <Text style={styles.inviteButtonText}>Invite Friends</Text>
            </TouchableOpacity>
          )}
        </>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Text style={styles.title}>Leaderboard</Text>
        <Text style={styles.subtitle}>Compete with drivers</Text>
      </View>

      <View style={styles.scopeRow}>
        {scopeTabs.map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.scopeTab, activeScope === tab.key && styles.scopeTabActive]}
            onPress={() => handleScopePress(tab.key)}
            activeOpacity={0.7}
          >
            {tab.icon}
            <Text style={[styles.scopeTabText, activeScope === tab.key && styles.scopeTabTextActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
        {activeScope === 'friends' && (
          <TouchableOpacity style={styles.inviteSmall} onPress={handleInviteFriends} activeOpacity={0.7}>
            <Link size={14} color={Colors.accent} />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.categoryRow}>
        {categoryTabs.map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.categoryTab, activeCategory === tab.key && styles.categoryTabActive]}
            onPress={() => handleCategoryPress(tab.key)}
            activeOpacity={0.7}
          >
            {tab.icon}
            <Text style={[styles.categoryTabText, activeCategory === tab.key && styles.categoryTabTextActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {leaderboard.length === 0 ? (
        renderEmptyState()
      ) : (
        <>
          {renderTopThree()}
          <FlatList
            data={leaderboard}
            keyExtractor={(item) => item.user.id}
            renderItem={renderItem}
            contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 100 }]}
            showsVerticalScrollIndicator={false}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: '300' as const,
    color: Colors.text,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  scopeRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 10,
    gap: 8,
    alignItems: 'center',
  },
  scopeTab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    gap: 5,
  },
  scopeTabActive: {
    backgroundColor: Colors.surfaceLight,
    borderColor: Colors.accent,
  },
  scopeTabText: {
    fontSize: 13,
    fontWeight: '500' as const,
    color: Colors.textSecondary,
  },
  scopeTabTextActive: {
    color: Colors.accent,
  },
  inviteSmall: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 'auto' as const,
  },
  categoryRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 20,
    gap: 10,
  },
  categoryTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    gap: 6,
  },
  categoryTabActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  categoryTabText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  categoryTabTextActive: {
    color: Colors.background,
  },
  podium: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    marginBottom: 24,
    gap: 12,
  },
  podiumItem: {
    alignItems: 'center',
    width: 100,
  },
  podiumFirst: {
    marginBottom: 20,
  },
  podiumRank: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  podiumRankText: {
    fontSize: 12,
    fontWeight: '700' as const,
  },
  avatarContainer: {
    position: 'relative' as const,
  },
  avatarFirst: {
    marginBottom: 4,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: Colors.surfaceBorder,
  },
  avatarFirstImg: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderColor: Colors.text,
    borderWidth: 3,
  },
  crownContainer: {
    position: 'absolute' as const,
    top: -12,
    alignSelf: 'center',
  },
  podiumName: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.text,
    marginTop: 8,
    textAlign: 'center',
  },
  podiumValue: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  podiumValueFirst: {
    color: Colors.text,
    fontSize: 16,
  },
  listContent: {
    paddingHorizontal: 20,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  listItemHighlight: {
    borderColor: Colors.accent,
  },
  rank: {
    width: 28,
    height: 28,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  rankText: {
    fontSize: 12,
    fontWeight: '700' as const,
  },
  listAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  listInfo: {
    flex: 1,
  },
  listName: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  listTrips: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  listValue: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600' as const,
    color: Colors.text,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  inviteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.accent,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 20,
    gap: 8,
  },
  inviteButtonText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: '#000',
  },
});
