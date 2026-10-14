import AsyncStorage from "@react-native-async-storage/async-storage";
import apiClient from "./apiClient";

export const PSYCHOLOGIST_SETTINGS_STORAGE_KEY = "@duyona_psychologist_settings_v1";

export const WEEK_DAYS = [
  { key: "monday", label: "Pazartesi", short: "Pzt", jsDay: 1, defaultEnabled: true },
  { key: "tuesday", label: "Salı", short: "Sal", jsDay: 2, defaultEnabled: true },
  { key: "wednesday", label: "Çarşamba", short: "Çar", jsDay: 3, defaultEnabled: true },
  { key: "thursday", label: "Perşembe", short: "Per", jsDay: 4, defaultEnabled: true },
  { key: "friday", label: "Cuma", short: "Cum", jsDay: 5, defaultEnabled: true },
  { key: "saturday", label: "Cumartesi", short: "Cmt", jsDay: 6, defaultEnabled: false },
  { key: "sunday", label: "Pazar", short: "Paz", jsDay: 0, defaultEnabled: false },
];

export const HOUR_OPTIONS = Array.from({ length: 24 }, (_, index) => index);
export const END_HOUR_OPTIONS = Array.from({ length: 24 }, (_, index) => index + 1);

const clampHour = (value, fallback) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(24, Math.floor(num)));
};

const createDefaultDays = () =>
  WEEK_DAYS.reduce((acc, day) => {
    acc[day.key] = {
      enabled: day.defaultEnabled,
      startHour: 9,
      endHour: 18,
    };
    return acc;
  }, {});

const WEEKDAY_LABEL_TO_KEY = {
  Pzt: "monday",
  Sal: "tuesday",
  Car: "wednesday",
  "Çar": "wednesday",
  Per: "thursday",
  Cum: "friday",
  Cmt: "saturday",
  Paz: "sunday",
};

export const createDefaultPsychologistSettings = () => ({
  days: createDefaultDays(),
  blockedRanges: [],
  appointmentFee: 850,
});

const normalizeBlockedRanges = (ranges = []) =>
  (Array.isArray(ranges) ? ranges : [])
    .map((item, index) => {
      const dayKey = String(item?.dayKey || item?.day || "").toLowerCase().trim();
      if (!WEEK_DAYS.some((day) => day.key === dayKey)) return null;
      const startHour = clampHour(item?.startHour, 12);
      const endHour = clampHour(item?.endHour, Math.max(startHour + 1, 13));
      if (endHour <= startHour) return null;
      return {
        id: String(item?.id || `${dayKey}-${startHour}-${endHour}-${index}`),
        dayKey,
        startHour,
        endHour,
        note: String(item?.note || "").trim(),
      };
    })
    .filter(Boolean);

const extractBlockedRangesFromSchedule = (schedule) => {
  if (!schedule || typeof schedule !== "object") return [];
  return normalizeBlockedRanges(
    schedule?.__blocked_ranges ||
      schedule?.blocked_ranges ||
      schedule?.blocked_time_ranges ||
      []
  );
};

export const normalizePsychologistSettings = (raw = {}) => {
  const defaults = createDefaultPsychologistSettings();
  const enabledWeekdays = Array.isArray(raw?.available_weekdays)
    ? raw.available_weekdays.map((item) => Number(item))
    : null;
  const scheduleSource =
    raw?.working_hours_schedule && typeof raw.working_hours_schedule === "object"
      ? raw.working_hours_schedule
      : null;
  const sourceDays =
    raw?.days ||
    raw?.working_days ||
    raw?.workingHours ||
    raw?.working_hours ||
    raw?.working_hours_schedule ||
    raw?.availability ||
    {};

  const days = WEEK_DAYS.reduce((acc, day) => {
    const sourceLabel = Object.keys(WEEKDAY_LABEL_TO_KEY).find(
      (label) => WEEKDAY_LABEL_TO_KEY[label] === day.key
    );
    const source =
      sourceDays?.[day.key] ||
      sourceDays?.[day.jsDay] ||
      (sourceLabel ? scheduleSource?.[sourceLabel] : null) ||
      {};
    const startCandidate =
      source?.startHour ??
      source?.start_hour ??
      (typeof source?.bas === "string" ? Number(String(source.bas).split(":")[0]) : undefined);
    const endCandidate =
      source?.endHour ??
      source?.end_hour ??
      (typeof source?.bit === "string" ? Number(String(source.bit).split(":")[0]) : undefined);
    const enabled =
      source?.enabled != null
        ? Boolean(source.enabled)
        : source?.aktif != null
          ? Boolean(source.aktif)
        : source?.isOpen != null
          ? Boolean(source.isOpen)
          : enabledWeekdays
            ? enabledWeekdays.includes(((day.jsDay + 6) % 7) + 1)
          : defaults.days[day.key].enabled;
    const startHour = clampHour(startCandidate, defaults.days[day.key].startHour);
    const endHour = clampHour(endCandidate, defaults.days[day.key].endHour);
    acc[day.key] = {
      enabled,
      startHour: Math.min(startHour, 23),
      endHour: Math.max(Math.min(endHour, 24), Math.min(startHour, 23) + 1),
    };
    return acc;
  }, {});

  const appointmentFee = Math.max(
    0,
    Number(
      raw?.appointmentFee ??
        raw?.appointment_fee ??
        raw?.session_price ??
        raw?.session_fee ??
        raw?.price ??
        defaults.appointmentFee
    ) || defaults.appointmentFee
  );

  return {
    days,
    blockedRanges: normalizeBlockedRanges(
      raw?.blockedRanges ||
        raw?.blocked_time_ranges ||
        extractBlockedRangesFromSchedule(scheduleSource)
    ),
    appointmentFee,
  };
};

const readSettingsMap = async () => {
  try {
    const raw = await AsyncStorage.getItem(PSYCHOLOGIST_SETTINGS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

const writeSettingsMap = async (map) => {
  try {
    await AsyncStorage.setItem(PSYCHOLOGIST_SETTINGS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // best effort
  }
};

export const getCachedPsychologistSettings = async (profileId) => {
  if (!profileId) return null;
  const map = await readSettingsMap();
  const cached = map[String(profileId)];
  return cached ? normalizePsychologistSettings(cached) : null;
};

export const cachePsychologistSettings = async (profileId, settings) => {
  if (!profileId) return;
  const map = await readSettingsMap();
  map[String(profileId)] = normalizePsychologistSettings(settings);
  await writeSettingsMap(map);
};

export const getPsychologistSettingsFromProfile = async (profile) => {
  const nestedSettings =
    profile?.psychologist_settings && typeof profile.psychologist_settings === "object"
      ? { ...profile.psychologist_settings }
      : {};
  const hasDirectServerSchedule = Boolean(
    profile &&
      (
        profile?.working_hours_schedule ||
        Array.isArray(profile?.available_weekdays) ||
        profile?.work_start != null ||
        profile?.work_end != null
      )
  );

  if (hasDirectServerSchedule) {
    delete nestedSettings.days;
    delete nestedSettings.working_days;
    delete nestedSettings.workingHours;
    delete nestedSettings.working_hours;
    delete nestedSettings.working_hours_schedule;
    delete nestedSettings.availability;
  }

  const embedded = normalizePsychologistSettings({
    ...nestedSettings,
    ...(profile || {}),
  });
  const cached = await getCachedPsychologistSettings(profile?.id);
  const hasServerSettings = Boolean(
    profile &&
      (
        profile?.psychologist_settings ||
        profile?.working_hours_schedule ||
        Array.isArray(profile?.available_weekdays) ||
        profile?.work_start != null ||
        profile?.work_end != null ||
        profile?.session_price != null ||
        profile?.session_fee != null ||
        profile?.appointment_fee != null ||
        profile?.price != null
      )
  );

  if (!cached) {
    return embedded;
  }

  if (hasServerSettings) {
    return normalizePsychologistSettings({
      ...cached,
      ...embedded,
      days: { ...cached.days, ...embedded.days },
      blockedRanges:
        Array.isArray(embedded.blockedRanges) && embedded.blockedRanges.length > 0
          ? embedded.blockedRanges
          : cached.blockedRanges,
      appointmentFee:
        embedded.appointmentFee != null && Number.isFinite(Number(embedded.appointmentFee))
          ? embedded.appointmentFee
          : cached.appointmentFee,
    });
  }

  return normalizePsychologistSettings({
    ...embedded,
    ...cached,
    days: { ...embedded.days, ...cached.days },
    blockedRanges: cached.blockedRanges,
  });
};

export const mergePsychologistSettingsIntoProfile = async (profile) => {
  if (!profile) return profile;
  const settings = await getPsychologistSettingsFromProfile(profile);
  await cachePsychologistSettings(profile?.id, settings);
  return {
    ...profile,
    appointment_fee: settings.appointmentFee,
    session_fee: settings.appointmentFee,
    session_price: settings.appointmentFee,
    price: settings.appointmentFee,
    work_start:
      profile?.work_start ??
      Math.min(
        ...WEEK_DAYS.filter((day) => settings.days?.[day.key]?.enabled).map(
          (day) => Number(settings.days[day.key]?.startHour ?? 9)
        ),
        9
      ),
    work_end:
      profile?.work_end ??
      Math.max(
        ...WEEK_DAYS.filter((day) => settings.days?.[day.key]?.enabled).map(
          (day) => Number(settings.days[day.key]?.endHour ?? 18)
        ),
        18
      ),
    available_weekdays:
      profile?.available_weekdays ||
      WEEK_DAYS.filter((day) => settings.days?.[day.key]?.enabled).map((day) => ((day.jsDay + 6) % 7) + 1),
    working_hours_schedule:
      profile?.working_hours_schedule ||
      WEEK_DAYS.reduce((acc, day) => {
        const current = settings.days?.[day.key];
        const label = Object.keys(WEEKDAY_LABEL_TO_KEY).find((key) => WEEKDAY_LABEL_TO_KEY[key] === day.key);
        if (!current || !label) return acc;
        acc[label] = {
          aktif: Boolean(current.enabled),
          bas: `${String(current.startHour).padStart(2, "0")}:00`,
          bit: `${String(current.endHour).padStart(2, "0")}:00`,
        };
        return acc;
      }, {}),
    psychologist_settings: settings,
  };
};

export const persistPsychologistSettings = async ({ profile, settings }) => {
  const normalized = normalizePsychologistSettings(settings);
  const profileId = profile?.id;

  await cachePsychologistSettings(profileId, normalized);

  const enabledDays = WEEK_DAYS
    .filter((day) => normalized.days?.[day.key]?.enabled)
    .map((day) => ((day.jsDay + 6) % 7) + 1);
  const enabledRanges = WEEK_DAYS
    .filter((day) => normalized.days?.[day.key]?.enabled)
    .map((day) => normalized.days?.[day.key])
    .filter(Boolean);
  const workStart = enabledRanges.length ? Math.min(...enabledRanges.map((item) => Number(item.startHour))) : 9;
  const workEnd = enabledRanges.length ? Math.max(...enabledRanges.map((item) => Number(item.endHour))) : 18;
  const workingHours = WEEK_DAYS.reduce((acc, day) => {
    const current = normalized.days?.[day.key];
    const label = Object.keys(WEEKDAY_LABEL_TO_KEY).find((key) => WEEKDAY_LABEL_TO_KEY[key] === day.key);
    if (!current || !label) return acc;
    acc[label] = {
      aktif: Boolean(current.enabled),
      bas: `${String(current.startHour).padStart(2, "0")}:00`,
      bit: `${String(current.endHour).padStart(2, "0")}:00`,
    };
    return acc;
  }, {});
  workingHours.__blocked_ranges = normalized.blockedRanges.map((item) => ({
    id: String(item.id),
    dayKey: item.dayKey,
    startHour: Number(item.startHour),
    endHour: Number(item.endHour),
    note: String(item.note || ""),
  }));
  const payload = {
    session_price: normalized.appointmentFee,
    work_start: workStart,
    work_end: workEnd,
    available_weekdays: enabledDays,
  };

  try {
    const [{ data }] = await Promise.all([
      apiClient.post("/profile", payload),
      apiClient.put("/calendar/working-hours", { working_hours: workingHours }).catch(() => null),
    ]);
    const mergedProfile = {
      ...(profile || {}),
      ...(data || {}),
      session_price: normalized.appointmentFee,
      appointment_fee: normalized.appointmentFee,
      session_fee: normalized.appointmentFee,
      work_start: workStart,
      work_end: workEnd,
      available_weekdays: enabledDays,
      working_hours_schedule: workingHours,
      psychologist_settings: normalized,
    };
    return { profile: mergedProfile, localOnly: false };
  } catch {
    const mergedProfile = {
      ...(profile || {}),
      session_price: normalized.appointmentFee,
      appointment_fee: normalized.appointmentFee,
      session_fee: normalized.appointmentFee,
      work_start: workStart,
      work_end: workEnd,
      available_weekdays: enabledDays,
      working_hours_schedule: workingHours,
      psychologist_settings: normalized,
    };
    return { profile: mergedProfile, localOnly: true };
  }
};

export const getDayKeyFromDate = (date) => {
  const jsDay = date instanceof Date ? date.getDay() : new Date(date).getDay();
  const match = WEEK_DAYS.find((day) => day.jsDay === jsDay);
  return match?.key || "monday";
};

export const isWorkingDayEnabled = (settings, date) => {
  const normalized = normalizePsychologistSettings(settings);
  const dayKey = getDayKeyFromDate(date);
  return Boolean(normalized.days?.[dayKey]?.enabled);
};

export const getWorkingHoursForDate = (settings, date) => {
  const normalized = normalizePsychologistSettings(settings);
  const dayKey = getDayKeyFromDate(date);
  return normalized.days?.[dayKey] || createDefaultPsychologistSettings().days.monday;
};

export const getBlockedRangesForDate = (settings, date) => {
  const normalized = normalizePsychologistSettings(settings);
  const dayKey = getDayKeyFromDate(date);
  return normalized.blockedRanges.filter((item) => item.dayKey === dayKey);
};

export const isHourBlocked = (settings, date, hour) => {
  const blockedRanges = getBlockedRangesForDate(settings, date);
  return blockedRanges.some((item) => Number(hour) >= item.startHour && Number(hour) < item.endHour);
};

export const buildVisibleSlotsFromSettings = ({ settings, date, slots = [] }) => {
  const normalized = normalizePsychologistSettings(settings);
  if (!isWorkingDayEnabled(normalized, date)) return [];

  const work = getWorkingHoursForDate(normalized, date);
  const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
  const slotMap = new Map(
    (Array.isArray(slots) ? slots : []).map((slot) => [Number(slot?.hour), slot])
  );

  const list = [];
  for (let hour = work.startHour; hour < work.endHour; hour += 1) {
    const rawSlot = slotMap.get(hour);
    const blocked = isHourBlocked(normalized, date, hour);
    if (rawSlot) {
      list.push({
        ...rawSlot,
        date: rawSlot?.date || dateKey,
        hour,
        status: blocked ? "unavailable" : rawSlot?.status || "available",
      });
      continue;
    }

    list.push({
      date: dateKey,
      hour,
      status: blocked ? "unavailable" : "available",
      source: "settings",
    });
  }

  return list;
};
