import createContextHook from '@nkzw/create-context-hook';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';

const ONBOARDING_KEY = 'speedpilot_onboarding';

interface OnboardingData {
  completed: boolean;
  username: string;
  car: string | null;
  carImageUrl: string | null;
}

const defaultData: OnboardingData = {
  completed: false,
  username: '',
  car: null,
  carImageUrl: null,
};

export const [OnboardingProvider, useOnboarding] = createContextHook(() => {
  const queryClient = useQueryClient();
  const { isAuthenticated, profile, updateProfile } = useAuth();
  const [data, setData] = useState<OnboardingData>(defaultData);

  const query = useQuery({
    queryKey: ['onboarding'],
    queryFn: async () => {
      // If authenticated, check profile for onboarding status
      if (isAuthenticated && profile) {
        return {
          completed: profile.onboarding_completed,
          username: profile.username || '',
          car: profile.car_make && profile.car_model
            ? `${profile.car_make} ${profile.car_model}`
            : null,
        } as OnboardingData;
      }

      // Fallback to local storage for unauthenticated state
      const stored = await AsyncStorage.getItem(ONBOARDING_KEY);
      if (stored) {
        return JSON.parse(stored) as OnboardingData;
      }
      return defaultData;
    },
    enabled: true,
  });

  const saveMutation = useMutation({
    mutationFn: async (newData: OnboardingData) => {
      // Save locally as backup
      await AsyncStorage.setItem(ONBOARDING_KEY, JSON.stringify(newData));

      // Sync to Supabase if authenticated
      if (isAuthenticated) {
        const carParts = newData.car?.split(' ') || [];
        const carMake = carParts[0] || null;
        const carModel = carParts.slice(1).join(' ') || null;

        await updateProfile({
          username: newData.username,
          car_make: carMake,
          car_model: carModel,
          avatar_url: newData.carImageUrl ?? undefined,
          onboarding_completed: newData.completed,
        });
      }

      return newData;
    },
    onSuccess: (newData) => {
      queryClient.setQueryData(['onboarding'], newData);
    },
  });

  useEffect(() => {
    if (query.data) {
      setData(query.data);
    }
  }, [query.data]);

  // Re-fetch when auth state changes
  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ['onboarding'] });
  }, [isAuthenticated, profile, queryClient]);

  const { mutate: saveMutate } = saveMutation;

  const completeOnboarding = useCallback((username: string, car: string | null, carImageUrl?: string) => {
    const newData: OnboardingData = { completed: true, username, car, carImageUrl: carImageUrl ?? null };
    setData(newData);
    saveMutate(newData);
  }, [saveMutate]);

  const resetOnboarding = useCallback(() => {
    setData(defaultData);
    saveMutate(defaultData);
  }, [saveMutate]);

  return {
    isCompleted: data.completed,
    username: data.username,
    car: data.car,
    isLoading: query.isLoading,
    completeOnboarding,
    resetOnboarding,
  };
});
