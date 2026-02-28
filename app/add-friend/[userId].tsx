import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { ChevronLeft, UserPlus, UserMinus, Check, Car } from 'lucide-react-native';
import Colors from '@/constants/colors';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useFriends } from '@/contexts/FriendsContext';
import type { Profile } from '@/types';

export default function AddFriendScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated } = useAuth();
  const { isFriend, addFriend, removeFriend, isAdding, isRemoving } = useFriends();
  const [justAdded, setJustAdded] = useState(false);

  const profileQuery = useQuery({
    queryKey: ['profile', userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();
      if (error) throw error;
      return data as Profile;
    },
    enabled: !!userId,
  });

  const profile = profileQuery.data;
  const isOwnProfile = user?.id === userId;
  const alreadyFriend = isFriend(userId ?? '');
  const showAsFriend = justAdded || alreadyFriend;

  const avatarUri =
    profile?.avatar_url ??
    `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.username ?? 'U')}&background=41BC8B&color=000&size=200`;

  const handleAdd = async () => {
    if (!userId) return;
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    try {
      await addFriend(userId);
      setJustAdded(true);
    } catch (e) {
      console.log('[AddFriend] add error:', e);
    }
  };

  const handleRemove = async () => {
    if (!userId) return;
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await removeFriend(userId);
      setJustAdded(false);
    } catch (e) {
      console.log('[AddFriend] remove error:', e);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} activeOpacity={0.7}>
        <ChevronLeft size={24} color={Colors.text} />
      </TouchableOpacity>

      {profileQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={Colors.accent} size="large" />
        </View>
      ) : !profile ? (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>User not found</Text>
          <Text style={styles.errorSub}>This invite link may be invalid or expired.</Text>
        </View>
      ) : (
        <View style={styles.content}>
          <View style={styles.avatarWrap}>
            <Image source={{ uri: avatarUri }} style={styles.avatar} contentFit="cover" />
            {showAsFriend && !isOwnProfile && (
              <View style={styles.friendBadge}>
                <Check size={14} color={Colors.background} />
              </View>
            )}
          </View>

          <Text style={styles.username}>{profile.username}</Text>

          {profile.car_make && profile.car_model && (
            <View style={styles.carRow}>
              <Car size={13} color={Colors.textMuted} />
              <Text style={styles.carText}>{profile.car_make} {profile.car_model}</Text>
            </View>
          )}

          <View style={styles.divider} />

          {isOwnProfile ? (
            <View style={styles.pill}>
              <Text style={styles.pillText}>That's your profile</Text>
            </View>
          ) : !isAuthenticated ? (
            <TouchableOpacity style={styles.primaryBtn} onPress={() => router.replace('/onboarding')}>
              <Text style={styles.primaryBtnText}>Sign in to add friend</Text>
            </TouchableOpacity>
          ) : showAsFriend ? (
            <View style={styles.friendActions}>
              <View style={styles.addedRow}>
                <Check size={18} color={Colors.accent} />
                <Text style={styles.addedText}>Friends with {profile.username}</Text>
              </View>
              <TouchableOpacity
                style={styles.removeBtn}
                onPress={handleRemove}
                disabled={isRemoving}
                activeOpacity={0.7}
              >
                {isRemoving ? (
                  <ActivityIndicator size="small" color={Colors.textMuted} />
                ) : (
                  <>
                    <UserMinus size={16} color={Colors.textMuted} />
                    <Text style={styles.removeBtnText}>Remove friend</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleAdd}
              disabled={isAdding}
              activeOpacity={0.8}
            >
              {isAdding ? (
                <ActivityIndicator size="small" color="#000" />
              ) : (
                <>
                  <UserPlus size={18} color="#000" />
                  <Text style={styles.primaryBtnText}>Add as friend</Text>
                </>
              )}
            </TouchableOpacity>
          )}

          <Text style={styles.hint}>
            {showAsFriend && !isOwnProfile
              ? `${profile.username} appears in your Friends leaderboard.`
              : 'Friends appear in your Friends leaderboard.'}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  backBtn: {
    padding: 16,
    alignSelf: 'flex-start',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 8,
  },
  errorSub: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingTop: 24,
  },
  avatarWrap: {
    position: 'relative',
    marginBottom: 20,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 2,
    borderColor: Colors.surfaceBorder,
  },
  friendBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.background,
  },
  username: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.text,
    marginBottom: 8,
  },
  carRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  carText: {
    fontSize: 14,
    color: Colors.textMuted,
  },
  divider: {
    width: 40,
    height: 1,
    backgroundColor: Colors.surfaceBorder,
    marginVertical: 28,
  },
  pill: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  pillText: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.accent,
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 30,
    minWidth: 200,
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 17,
    fontWeight: '700',
    color: '#000',
  },
  friendActions: {
    alignItems: 'center',
    gap: 16,
  },
  addedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addedText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.text,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  removeBtnText: {
    fontSize: 14,
    color: Colors.textMuted,
  },
  hint: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 24,
    lineHeight: 18,
  },
});
