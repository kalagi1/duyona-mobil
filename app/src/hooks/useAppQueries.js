import { useQuery } from "@tanstack/react-query";
import {
  appointmentsMyQueryOptions,
  appointmentsClientsQueryOptions,
  calendarSlotsQueryOptions,
  educationsQueryOptions,
  followersQueryOptions,
  followingQueryOptions,
  notificationsQueryOptions,
  profileCertificatesQueryOptions,
  profileQueryOptions,
  roomsQueryOptions,
  serviceAreasQueryOptions,
  storiesQueryOptions,
  therapyCentersQueryOptions,
  userBlocksQueryOptions,
} from "../services/queryOptions";

const withPreviousData = (options = {}) => ({
  placeholderData: (previousData) => previousData,
  ...options,
});

export const useProfileQuery = (options = {}) =>
  useQuery(withPreviousData(profileQueryOptions(options)));

export const useNotificationsQuery = (limit, options = {}) =>
  useQuery(withPreviousData(notificationsQueryOptions(limit, options)));

export const useStoriesQuery = (options = {}) =>
  useQuery(withPreviousData(storiesQueryOptions(options)));

export const useAppointmentsMyQuery = (options = {}) =>
  useQuery(withPreviousData(appointmentsMyQueryOptions(options)));

export const useAppointmentsClientsQuery = (options = {}) =>
  useQuery(withPreviousData(appointmentsClientsQueryOptions(options)));

export const useServiceAreasQuery = (options = {}) =>
  useQuery(withPreviousData(serviceAreasQueryOptions(options)));

export const useEducationsQuery = (options = {}) =>
  useQuery(withPreviousData(educationsQueryOptions(options)));

export const useProfileCertificatesQuery = (options = {}) =>
  useQuery(withPreviousData(profileCertificatesQueryOptions(options)));

export const useUserBlocksQuery = (options = {}) =>
  useQuery(withPreviousData(userBlocksQueryOptions(options)));

export const useFollowersQuery = (userId, options = {}) =>
  useQuery(withPreviousData(followersQueryOptions(userId, options)));

export const useFollowingUsersQuery = (userId, options = {}) =>
  useQuery(withPreviousData(followingQueryOptions(userId, options)));

export const useCalendarSlotsQuery = (params, options = {}) =>
  useQuery(withPreviousData(calendarSlotsQueryOptions(params, options)));

export const useRoomsQuery = (filters = {}, options = {}) =>
  useQuery(withPreviousData(roomsQueryOptions(filters, options)));

export const useTherapyCentersQuery = (filters = {}, options = {}) =>
  useQuery(withPreviousData(therapyCentersQueryOptions(filters, options)));
