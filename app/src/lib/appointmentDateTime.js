const pad = (value) => String(value ?? "").padStart(2, "0");

const isValidDate = (value) => value instanceof Date && !Number.isNaN(value.getTime());

const extractDatePart = (value) => {
  if (!value) return "";
  const text = String(value);
  if (text.includes("T")) return text.split("T")[0];
  if (text.includes(" ")) return text.split(" ")[0];
  return text;
};

const extractTimePart = (value) => {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "number" && Number.isFinite(value)) {
    return `${pad(value)}:00`;
  }
  const text = String(value).trim();
  if (!text) return "";
  if (text.includes("T")) {
    const timePart = text.split("T")[1] || "";
    return extractTimePart(timePart);
  }
  if (text.includes(" ")) {
    const timePart = text.split(" ")[1] || "";
    return extractTimePart(timePart);
  }
  const match = text.match(/(\d{1,2}):(\d{2})/);
  if (match) return `${pad(match[1])}:${pad(match[2])}`;
  if (/^\d{1,2}$/.test(text)) return `${pad(text)}:00`;
  return text.slice(0, 5);
};

export function getAppointmentDate(item) {
  return (
    item?.date ||
    item?.appointment_date ||
    item?.session_date ||
    extractDatePart(item?.scheduled_at) ||
    extractDatePart(item?.scheduled_for) ||
    extractDatePart(item?.starts_at) ||
    extractDatePart(item?.appointment_at) ||
    ""
  );
}

export function getAppointmentTime(item) {
  return (
    extractTimePart(item?.start_time) ||
    extractTimePart(item?.time) ||
    extractTimePart(item?.hour) ||
    extractTimePart(item?.scheduled_at) ||
    extractTimePart(item?.scheduled_for) ||
    extractTimePart(item?.starts_at) ||
    extractTimePart(item?.appointment_at) ||
    ""
  );
}

export function getAppointmentStart(item) {
  const date = getAppointmentDate(item);
  const time = getAppointmentTime(item) || "00:00";
  if (!date) return null;
  const parsed = new Date(`${date}T${time}`);
  return isValidDate(parsed) ? parsed : null;
}

export function isAppointmentCancelled(item) {
  const status = String(item?.status || item?.appointment_status || "").toLowerCase().trim();
  return (
    status === "cancelled" ||
    status === "canceled" ||
    status === "cancel" ||
    status.includes("iptal") ||
    status.includes("cancel")
  );
}

export function isAppointmentCompleted(item) {
  const status = String(item?.status || item?.appointment_status || "").toLowerCase().trim();
  return Boolean(
    item?.completed_by_psychologist_at ||
      item?.completed_by_client_confirmed_at ||
      status === "completed"
  );
}

export function getAppointmentJoinState(item, now = new Date()) {
  const start = getAppointmentStart(item);
  const isCancelled = isAppointmentCancelled(item);
  const isCompleted = isAppointmentCompleted(item);

  if (!start || isCancelled || isCompleted) {
    return {
      canJoin: false,
      reason: "unavailable",
      message: "Bu randevu için seans bağlantısı şu anda kullanılamıyor.",
    };
  }

  const diffMinutes = Math.floor((start.getTime() - now.getTime()) / 60000);

  if (diffMinutes < -60) {
    return {
      canJoin: false,
      reason: "expired",
      message: "Randevu saatiniz geçmiştir.",
    };
  }

  if (diffMinutes > 60) {
    return {
      canJoin: false,
      reason: "too_early",
      message: "Seansa bağlantı 1 saat kala açılacaktır.",
    };
  }

  return {
    canJoin: true,
    reason: "joinable",
    message: "Seans bağlantısı hazır.",
  };
}
