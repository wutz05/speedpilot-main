import createContextHook from '@nkzw/create-context-hook';
import { useState, useEffect, useCallback } from 'react';
import { Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { supabase } from '@/lib/supabase';
import { identifyUser, logOutUser } from '@/lib/revenue-cat';
import type { Session, User } from '@supabase/supabase-js';
import type { Profile } from '@/types';

export const [AuthProvider, useAuth] = createContextHook(() => {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Listen to auth state changes
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) {
        fetchProfile(session.user.id);
      } else {
        setIsLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session?.user) {
        fetchProfile(session.user.id);
        identifyUser(session.user.id).catch(() => {});
      } else {
        setProfile(null);
        setIsLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchProfile = useCallback(async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) {
        console.log('[Auth] Profile fetch error:', error.message);
      } else {
        setProfile(data as Profile);
      }
    } catch (e) {
      console.log('[Auth] Profile fetch exception:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const signInWithApple = useCallback(async () => {
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      if (!credential.identityToken) {
        throw new Error('No identity token received');
      }

      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: credential.identityToken,
      });

      if (error) throw error;

      // Update profile with Apple name if available (only provided on first sign-in)
      if (credential.fullName?.givenName && data.user) {
        const displayName = [credential.fullName.givenName, credential.fullName.familyName]
          .filter(Boolean)
          .join(' ');

        if (displayName) {
          await supabase
            .from('profiles')
            .update({ username: displayName })
            .eq('id', data.user.id);
        }
      }

      return { success: true };
    } catch (e: any) {
      if (e.code === 'ERR_REQUEST_CANCELED') {
        return { success: false, cancelled: true };
      }
      console.log('[Auth] Apple sign-in error:', e);
      return { success: false, error: e.message };
    }
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    await logOutUser().catch(() => {});
    setSession(null);
    setProfile(null);
  }, []);

  const updateProfile = useCallback(async (updates: Partial<Profile>) => {
    if (!session?.user) return;

    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', session.user.id)
      .select()
      .single();

    if (!error && data) {
      setProfile(data as Profile);
    }

    return { data, error };
  }, [session]);

  return {
    session,
    user: session?.user ?? null,
    profile,
    isLoading,
    isAuthenticated: !!session,
    signInWithApple,
    signOut,
    updateProfile,
    fetchProfile: () => session?.user ? fetchProfile(session.user.id) : Promise.resolve(),
  };
});
