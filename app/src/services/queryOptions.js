import { QUERY_TTL } from "../lib/queryClient";
import {
  fetchAppointmentsMy,
  fetchAppointmentsClients,
  fetchEducations,
  fetchFollowers,
  fetchFollowingUsers,
  fetchCalendarSlots,
  fetchNotifications,
  fetchProfile,
  fetchProfileCertificates,
  fetchRooms,
  fetchServiceAreas,
  fetchStories,
  fetchTherapyCenters,
  fetchUserBlocks,
} from "./appData";

const normalizeArray = (value) =>
  Array.isArray(value) ? value.map((item) => String(item)).sort() : [];

const normalizeTherapyFilters = (filters = {}) => ({
  q: String(filters?.q || "").trim(),
  introOnly: Boolean(filters?.introOnly),
  minRating: Number(filters?.minRating || 0),
  maxPrice: Number(filters?.maxPrice || 0),
  areaIds: normalizeArray(filters?.areaIds),
});

const normalizeRoomsFilters = (filters = {}) => {
  const normalized = {};
  Object.entries(filters || {}).forEach(([key, value]) => {
    if (value == null || value === "") return;
    normalized[key] = Array.isArray(value)
      ? value.map((item) => String(item)).sort()
      : String(value);
  });
  return normalized;
};

export const queryKeys = {
  profile: () => ["profile"],
  notifications: (limit = "all") => ["notifications", String(limit)],
  stories: () => ["stories"],
  appointmentsMy: () => ["appointments", "my"],
  appointmentsClients: () => ["appointments", "clients"],
  serviceAreas: () => ["service-areas"],
  educations: () => ["educations"],
  profileCertificates: () => ["profile", "certificates"],
  userBlocks: () => ["user-blocks"],
  followers: (userId) => ["users", String(userId || "me"), "followers"],
  following: (userId) => ["users", String(userId || "me"), "following"],
  calendarSlots: ({ start, end }) => ["calendar", "slots", String(start || ""), String(end || "")],
  rooms: (filters = {}) => ["rooms", normalizeRoomsFilters(filters)],
  therapyCenters: (filters = {}) => ["psychologists", normalizeTherapyFilters(filters)],
};

export const profileQueryOptions = (overrides = {}) => ({
  queryKey: queryKeys.profile(),
  queryFn: fetchProfile,
  staleTime: QUERY_TTL.PROFILE,
  gcTime: QUERY_TTL.LONG_LIVED,
  ...overrides,
});

export const notificationsQueryOptions = (limit, overrides = {}) => ({
  queryKey: queryKeys.notifications(limit ?? "all"),
  queryFn: () => fetchNotifications(limit),
  staleTime: QUERY_TTL.NOTIFICATIONS,
  gcTime: QUERY_TTL.PROFILE,
  ...overrides,
});

export const storiesQueryOptions = (overrides = {}) => ({
  queryKey: queryKeys.stories(),
  queryFn: fetchStories,
  staleTime: QUERY_TTL.STORIES,
  gcTime: QUERY_TTL.PROFILE,
  ...overrides,
});

export const appointmentsMyQueryOptions = (overrides = {}) => ({
  queryKey: queryKeys.appointmentsMy(),
  queryFn: fetchAppointmentsMy,
  staleTime: QUERY_TTL.APPOINTMENTS,
  gcTime: QUERY_TTL.LONG_LIVED,
  ...overrides,
});

export const appointmentsClientsQueryOptions = (overrides = {}) => ({
  queryKey: queryKeys.appointmentsClients(),
  queryFn: fetchAppointmentsClients,
  staleTime: QUERY_TTL.APPOINTMENTS,
  gcTime: QUERY_TTL.LONG_LIVED,
  ...overrides,
});

export const serviceAreasQueryOptions = (overrides = {}) => ({
  queryKey: queryKeys.serviceAreas(),
  queryFn: fetchServiceAreas,
  staleTime: QUERY_TTL.STATIC,
  gcTime: QUERY_TTL.LONG_LIVED,
  ...overrides,
});

export const educationsQueryOptions = (overrides = {}) => ({
  queryKey: queryKeys.educations(),
  queryFn: fetchEducations,
  staleTime: QUERY_TTL.STATIC,
  gcTime: QUERY_TTL.LONG_LIVED,
  ...overrides,
});

export const profileCertificatesQueryOptions = (overrides = {}) => ({
  queryKey: queryKeys.profileCertificates(),
  queryFn: fetchProfileCertificates,
  staleTime: QUERY_TTL.PROFILE,
  gcTime: QUERY_TTL.LONG_LIVED,
  ...overrides,
});

export const userBlocksQueryOptions = (overrides = {}) => ({
  queryKey: queryKeys.userBlocks(),
  queryFn: fetchUserBlocks,
  staleTime: QUERY_TTL.PROFILE,
  gcTime: QUERY_TTL.LONG_LIVED,
  ...overrides,
});

export const followersQueryOptions = (userId, overrides = {}) => ({
  queryKey: queryKeys.followers(userId),
  queryFn: () => fetchFollowers(userId),
  staleTime: QUERY_TTL.PROFILE,
  gcTime: QUERY_TTL.LONG_LIVED,
  enabled: Boolean(userId),
  ...overrides,
});

export const followingQueryOptions = (userId, overrides = {}) => ({
  queryKey: queryKeys.following(userId),
  queryFn: () => fetchFollowingUsers(userId),
  staleTime: QUERY_TTL.PROFILE,
  gcTime: QUERY_TTL.LONG_LIVED,
  enabled: Boolean(userId),
  ...overrides,
});

export const calendarSlotsQueryOptions = ({ start, end }, overrides = {}) => ({
  queryKey: queryKeys.calendarSlots({ start, end }),
  queryFn: () => fetchCalendarSlots({ start, end }),
  staleTime: QUERY_TTL.SHORT,
  gcTime: QUERY_TTL.PROFILE,
  enabled: Boolean(start && end),
  ...overrides,
});

export const roomsQueryOptions = (filters = {}, overrides = {}) => ({
  queryKey: queryKeys.rooms(filters),
  queryFn: () => fetchRooms(filters),
  staleTime: QUERY_TTL.SHORT,
  gcTime: QUERY_TTL.PROFILE,
  ...overrides,
});

export const therapyCentersQueryOptions = (filters = {}, overrides = {}) => ({
  queryKey: queryKeys.therapyCenters(filters),
  queryFn: () => fetchTherapyCenters(filters),
  staleTime: QUERY_TTL.THERAPY_CENTERS,
  gcTime: QUERY_TTL.LONG_LIVED,
  ...overrides,
});
