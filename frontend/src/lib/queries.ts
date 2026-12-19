import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import type { Appointment, AppointmentStatus, Property, PropertyList, PropertyMeta } from './types';

export const qk = {
  meta: ['properties', 'meta'] as const,
  list: (params: Record<string, string>) => ['properties', 'list', params] as const,
  one: (idOrSlug: string) => ['properties', 'one', idOrSlug] as const,
  similar: (idOrSlug: string) => ['properties', 'similar', idOrSlug] as const,
  mine: ['properties', 'mine'] as const,
  myAppointments: ['appointments', 'mine'] as const,
  saved: ['saved'] as const,
  received: ['appointments', 'received'] as const,
};

export const useMeta = () =>
  useQuery({ queryKey: qk.meta, queryFn: async () => (await api.get<PropertyMeta>('/properties/meta')).data, staleTime: 5 * 60_000 });

export const useProperties = (params: Record<string, string>) =>
  useQuery({
    queryKey: qk.list(params),
    queryFn: async ({ signal }) => (await api.get<PropertyList>('/properties', { params, signal })).data,
    placeholderData: keepPreviousData, // keep showing the old grid while filters change
    staleTime: 30_000,
  });

export const useProperty = (idOrSlug: string | undefined) =>
  useQuery({
    queryKey: qk.one(idOrSlug || ''),
    queryFn: async () => (await api.get<{ property: Property }>(`/properties/${idOrSlug}`)).data.property,
    enabled: Boolean(idOrSlug),
    staleTime: 30_000,
  });

export const useSimilar = (idOrSlug: string | undefined) =>
  useQuery({
    queryKey: qk.similar(idOrSlug || ''),
    queryFn: async () => (await api.get<{ items: Property[] }>(`/properties/${idOrSlug}/similar`)).data.items,
    enabled: Boolean(idOrSlug),
    staleTime: 60_000,
  });

export const useMyProperties = (enabled = true) =>
  useQuery({ queryKey: qk.mine, queryFn: async () => (await api.get<{ items: Property[] }>('/properties/mine')).data.items, enabled });

export const useMyAppointments = (enabled = true) =>
  useQuery({ queryKey: qk.myAppointments, queryFn: async () => (await api.get<{ items: Appointment[] }>('/appointments/mine')).data.items, enabled });

export const useReceivedAppointments = (enabled = true) =>
  useQuery({ queryKey: qk.received, queryFn: async () => (await api.get<{ items: Appointment[] }>('/appointments/received')).data.items, enabled });

export function useDeleteProperty() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.delete(`/properties/${id}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['properties'] }).then(() => qc.invalidateQueries({ queryKey: ['appointments'] })),
  });
}

export function useSetAppointmentStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status, reason }: { id: string; status: Exclude<AppointmentStatus, 'pending'>; reason?: string }) =>
      (await api.patch<{ appointment: Appointment }>(`/appointments/${id}/status`, { status, reason })).data.appointment,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['appointments'] });
      qc.invalidateQueries({ queryKey: qk.mine });
    },
  });
}

/** My saved (shortlisted) homes. Only fetched when logged in. */
export const useSaved = (enabled: boolean) =>
  useQuery({
    queryKey: qk.saved,
    queryFn: async () => (await api.get<{ ids: string[]; items: Property[] }>('/users/me/saved')).data,
    enabled,
    staleTime: 60_000,
  });

/** Save / unsave with an optimistic update (the heart flips instantly, rolls back on error). */
export function useToggleSaved() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ property, save }: { property: Property; save: boolean }) =>
      save ? api.put(`/users/me/saved/${property.id}`) : api.delete(`/users/me/saved/${property.id}`),
    onMutate: async ({ property, save }) => {
      await qc.cancelQueries({ queryKey: qk.saved });
      const prev = qc.getQueryData<{ ids: string[]; items: Property[] }>(qk.saved);
      const items = prev?.items ?? [];
      qc.setQueryData(qk.saved, {
        ids: save ? [property.id, ...(prev?.ids ?? []).filter((i) => i !== property.id)] : (prev?.ids ?? []).filter((i) => i !== property.id),
        items: save ? [property, ...items.filter((p) => p.id !== property.id)] : items.filter((p) => p.id !== property.id),
      });
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(qk.saved, ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.saved }),
  });
}
