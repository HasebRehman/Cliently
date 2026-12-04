import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext.js';
import { api } from '../../lib/apiClient.js';

export interface NotificationItem {
  id: string; title: string; description: string; category: string; href: string; createdAt: string; isUnseen: boolean;
}
export interface NotificationFeed {
  items: NotificationItem[]; unseenCount: number; seenThrough: string;
  pagination: { page: number; limit: number; total: number; totalPages: number };
}
export function useNotifications(page = 1, limit = 10) {
  const { user, activeOrgId, currentRole } = useAuth();
  return useQuery({
    queryKey: ['notifications', user?.id, activeOrgId, currentRole, page, limit],
    queryFn: () => api.get<NotificationFeed>(`/notifications?page=${page}&limit=${limit}`, { skipOrgHeader: true, headers: { 'X-Organization-Id': activeOrgId! } }),
    enabled: Boolean(user?.id && activeOrgId), refetchInterval: 15000, staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: true,
  });
}
export function useSeeNotifications(feed: NotificationFeed | undefined, visible: boolean) {
  const { user, activeOrgId, currentRole } = useAuth();
  const queryClient = useQueryClient();
  const attempted = useRef('');
  const prefix = ['notifications', user?.id, activeOrgId, currentRole];
  const mutation = useMutation({
    mutationFn: ({ through, orgId }: { through: string; orgId: string; key: (string | null | undefined)[] }) => api.post('/notifications/seen', { through }, { skipOrgHeader: true, headers: { 'X-Organization-Id': orgId } }),
    onSuccess: (_result, { through, key }) => {
      queryClient.setQueriesData<NotificationFeed>({ queryKey: key }, cached => cached ? {
        ...cached, unseenCount: cached.seenThrough <= through ? 0 : cached.unseenCount,
        items: cached.items.map(item => item.createdAt <= through ? { ...item, isUnseen: false } : item),
      } : cached);
      queryClient.invalidateQueries({ queryKey: key });
    },
  });
  useEffect(() => {
    if (!visible) { attempted.current = ''; return; }
    if (!feed || !feed.unseenCount || !activeOrgId || mutation.isPending) return;
    const attempt = `${activeOrgId}:${feed.seenThrough}`;
    if (attempted.current === attempt) return;
    attempted.current = attempt;
    mutation.mutate({ through: feed.seenThrough, orgId: activeOrgId, key: prefix });
  }, [feed, visible, activeOrgId, mutation.isPending]);
  return mutation;
}
