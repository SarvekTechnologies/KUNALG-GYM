import { QueryClient } from '@tanstack/react-query';

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 10 * 60_000,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        retry: (failureCount, error: any) => {
          const status = error?.status;
          if (status && [400, 401, 403, 404, 409].includes(status)) {
            return false;
          }
          return failureCount < 1;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export const queryKeys = {
  settings: (userId: string) => ['gym', userId, 'settings'] as const,
  exercises: (userId: string) => ['gym', userId, 'exercises'] as const,
  splits: (userId: string) => ['gym', userId, 'splits'] as const,
  activeSession: (userId: string) => ['gym', userId, 'activeSession'] as const,
  schedules: (userId: string, startDate?: string) =>
    startDate
      ? (['gym', userId, 'schedules', startDate] as const)
      : (['gym', userId, 'schedules'] as const),
  attendance: (userId: string) => ['gym', userId, 'attendance'] as const,
  progressSummary: (userId: string) => ['gym', userId, 'progressSummary'] as const,
  exerciseProgress: (userId: string, exerciseId: string) =>
    ['gym', userId, 'exerciseProgress', exerciseId] as const,
  history: (
    userId: string,
    filters?: { exerciseId?: string; category?: string; startDate?: string; endDate?: string }
  ) =>
    filters
      ? (['gym', userId, 'history', filters] as const)
      : (['gym', userId, 'history'] as const),
  nutrition: (userId: string, date: string) => ['gym', userId, 'nutrition', date] as const,
};

export async function invalidateWorkoutRelatedQueries(
  queryClient: QueryClient,
  userId: string
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.activeSession(userId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.schedules(userId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.attendance(userId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.progressSummary(userId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.exercises(userId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.splits(userId) }),
    queryClient.invalidateQueries({ queryKey: ['gym', userId, 'history'] }),
    queryClient.invalidateQueries({ queryKey: ['gym', userId, 'exerciseProgress'] }),
  ]);
}

export async function invalidateScheduleRelatedQueries(
  queryClient: QueryClient,
  userId: string
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.schedules(userId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.settings(userId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.attendance(userId) }),
  ]);
}

export async function invalidateTemplateRelatedQueries(
  queryClient: QueryClient,
  userId: string
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.exercises(userId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.splits(userId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.schedules(userId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.progressSummary(userId) }),
    queryClient.invalidateQueries({ queryKey: ['gym', userId, 'history'] }),
  ]);
}
