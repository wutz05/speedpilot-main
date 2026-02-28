import createContextHook from '@nkzw/create-context-hook';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';

export const [FriendsProvider, useFriends] = createContextHook(() => {
  const { user, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['friends', user?.id],
    queryFn: async () => {
      if (!user?.id) return [] as string[];

      // Bidirectional: a friendship exists if either side initiated it
      const { data, error } = await supabase
        .from('friendships')
        .select('user_id, friend_id')
        .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`);

      if (error) {
        console.log('[Friends] fetch error:', error.message);
        return [] as string[];
      }

      return (data ?? []).map((row) =>
        row.user_id === user.id ? row.friend_id : row.user_id
      ) as string[];
    },
    enabled: isAuthenticated && !!user?.id,
    staleTime: 60_000,
  });

  const addMutation = useMutation({
    mutationFn: async (friendId: string) => {
      if (!user?.id) throw new Error('Not authenticated');
      const { error } = await supabase
        .from('friendships')
        .insert({ user_id: user.id, friend_id: friendId });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['friends', user?.id] });
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (friendId: string) => {
      if (!user?.id) throw new Error('Not authenticated');
      // Delete in both directions
      await supabase
        .from('friendships')
        .delete()
        .eq('user_id', user.id)
        .eq('friend_id', friendId);
      await supabase
        .from('friendships')
        .delete()
        .eq('user_id', friendId)
        .eq('friend_id', user.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['friends', user?.id] });
    },
  });

  const friendIds = query.data ?? [];

  return {
    friendIds,
    isLoading: query.isLoading,
    isFriend: (userId: string) => friendIds.includes(userId),
    addFriend: addMutation.mutateAsync,
    removeFriend: removeMutation.mutateAsync,
    isAdding: addMutation.isPending,
    isRemoving: removeMutation.isPending,
  };
});
