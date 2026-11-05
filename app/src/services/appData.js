import AsyncStorage from "@react-native-async-storage/async-storage";
import apiClient from "../lib/apiClient";
import { mergePsychologistSettingsIntoProfile } from "../lib/psychologistAvailability";
const asArray = value => Array.isArray(value) ? value : [];
export const fetchProfile = async () => {
  const {
    data
  } = await apiClient.get("/profile");
  const merged = data ? await mergePsychologistSettingsIntoProfile(data) : null;
  if (merged) {
    try {
      const raw = await AsyncStorage.getItem("user");
      const existing = raw ? JSON.parse(raw) : {};
      await AsyncStorage.setItem("user", JSON.stringify({
        ...existing,
        ...merged
      }));
    } catch {
      // Storage sync is best-effort only.
    }
  }
  return merged || null;
};
export const fetchNotifications = async limit => {
  const params = typeof limit === "number" ? {
    limit
  } : undefined;
  const {
    data
  } = await apiClient.get("/notifications", {
    params
  });
  return asArray(data);
};
export const fetchAppointmentsMy = async () => {
  const {
    data
  } = await apiClient.get("/appointments/my");
  return asArray(data);
};
export const fetchServiceAreas = async () => {
  const {
    data
  } = await apiClient.get("/service-areas");
  return asArray(data);
};
export const fetchEducations = async () => {
  const {
    data
  } = await apiClient.get("/educations");
  return asArray(data);
};
export const fetchProfileCertificates = async () => {
  const {
    data
  } = await apiClient.get("/profile/certificates");
  return asArray(data);
};
export const fetchUserBlocks = async () => {
  const {
    data
  } = await apiClient.get("/user-blocks");
  return asArray(data);
};
export const fetchFollowingUsers = async userId => {
  if (!userId) return [];
  const {
    data
  } = await apiClient.get(`/users/${userId}/following`);
  return asArray(data);
};
export const fetchFollowers = async userId => {
  if (!userId) return [];
  const {
    data
  } = await apiClient.get(`/users/${userId}/followers`);
  return asArray(data);
};
export const fetchRooms = async params => {
  const {
    data
  } = await apiClient.get("/rooms", {
    params
  });
  return asArray(data);
};
export const fetchAgendas = async () => {
  try {
    const {
      data
    } = await apiClient.get("/agendas");
    const direct = asArray(data);
    if (direct.length > 0) return direct;
  } catch {
    // Fallback below keeps old backends working.
  }
  try {
    const {
      data
    } = await apiClient.get("/site-content");
    const content = data?.content || data || {};
    return asArray(content?.gundemler);
  } catch {
    return [];
  }
};
export const fetchAppointmentsClients = async () => {
  const {
    data
  } = await apiClient.get("/appointments/clients");
  return asArray(data);
};
export const fetchCalendarSlots = async ({
  start,
  end
}) => {
  const {
    data
  } = await apiClient.get("/calendar/slots", {
    params: {
      start,
      end
    }
  });
  return asArray(data);
};
export const fetchTherapyCenters = async (filters = {}) => {
  const params = {};
  if (String(filters?.q || "").trim()) {
    params.q = String(filters.q).trim();
  }
  if (filters?.introOnly) {
    params.intro = 1;
  }
  if (Number(filters?.minRating) > 0) {
    params.min_rating = Number(filters.minRating);
  }
  if (Number(filters?.maxPrice) > 0) {
    params.max_price = Number(filters.maxPrice);
  }
  if (Array.isArray(filters?.areaIds) && filters.areaIds.length > 0) {
    params.service_area_ids = filters.areaIds;
  }
  const {
    data
  } = await apiClient.get("/psychologists", {
    params
  });
  const list = asArray(data);
  return Promise.all(list.map(item => mergePsychologistSettingsIntoProfile(item)));
};
