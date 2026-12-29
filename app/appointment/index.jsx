import { formFieldStyle } from "../src/theme/formInput";
import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import TurkishUppercaseText from "../components/TurkishUppercaseText";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useRoute } from "../src/lib/safeNavigation";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Animated, Image, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from "react-native";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import Modal from "../components/AppModal";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppAlert from "../components/AppAlert";
import PsychologistHomeworkPanel from "../components/PsychologistHomeworkPanel";
import SearchInput from "../components/SearchInput";
import {
  useProfileQuery,
  useServiceAreasQuery,
  useTherapyCentersQuery,
} from "../src/hooks/useAppQueries";
import { API_CONFIG } from "../src/config/api";
import apiClient from "../src/lib/apiClient";
import {
  cancelScheduledNotification,
  scheduleTaskReminderNotification,
} from "../src/services/pushNotifications";

const MAIN_COLOR = "#A34A38";
const BG_COLOR = "#FFFFFF";
const TASK_REMINDER_KEY = "@duyona_task_reminders";
const PRICE_FILTER_OPTIONS = [500, 750, 1000, 1500, 2500];
const OFFER_MIN_DESCRIPTION_LENGTH = 150;
// Etiket ekranda ve talep metninde, tutar talebin bütçe alanında kullanılır.
const OFFER_BUDGETS = [
  { label: "₺2.500'e kadar", amount: 2500 },
  { label: "₺2.500 – ₺3.500", amount: 3500 },
  { label: "₺3.500 – ₺4.500", amount: 4500 },
  { label: "₺4.500+", amount: 4500 },
  { label: "Fark etmez", amount: null },
];
const REMINDER_DAY_OPTIONS = [
  { key: 0, label: "Pzt", weekday: 2 },
  { key: 1, label: "Sal", weekday: 3 },
  { key: 2, label: "Çar", weekday: 4 },
  { key: 3, label: "Per", weekday: 5 },
  { key: 4, label: "Cum", weekday: 6 },
  { key: 5, label: "Cmt", weekday: 7 },
  { key: 6, label: "Paz", weekday: 1 },
];
const softShadow = {
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.04,
  shadowRadius: 10,
  elevation: 2,
};

export default function PsychologistScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const route = useRoute();
  const navParams = route?.params || {};
  const [currentUserId, setCurrentUserId] = useState(null);
  const [brokenAvatarMap, setBrokenAvatarMap] = useState({});
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState(0);
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [appliedIntroOnly, setAppliedIntroOnly] = useState(false);
  const [appliedMinRating, setAppliedMinRating] = useState(0);
  const [appliedMaxPrice, setAppliedMaxPrice] = useState(0);
  const [appliedAreaIds, setAppliedAreaIds] = useState([]);
  const [draftIntroOnly, setDraftIntroOnly] = useState(false);
  const [draftMinRating, setDraftMinRating] = useState(0);
  const [draftMaxPrice, setDraftMaxPrice] = useState(0);
  const [draftAreaIds, setDraftAreaIds] = useState([]);
  const [taskFrequency, setTaskFrequency] = useState("daily");
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [taskGrouping, setTaskGrouping] = useState("liste");
  const [role, setRole] = useState("user");
  const [complaintTitle, setComplaintTitle] = useState("");
  const [complaintDesc, setComplaintDesc] = useState("");
  const [complaintBudget, setComplaintBudget] = useState("");
  const [offerCategory, setOfferCategory] = useState("");
  const [offerSessionType, setOfferSessionType] = useState("haftalik");
  const [offerSessionCount, setOfferSessionCount] = useState("");
  const [offerBudgetLabel, setOfferBudgetLabel] = useState("");
  const [offerAnonymous, setOfferAnonymous] = useState(false);
  const [offerStep, setOfferStep] = useState(0);
  const [complaints, setComplaints] = useState([]);
  const [publicComplaints, setPublicComplaints] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [taskReminderMap, setTaskReminderMap] = useState({});
  const [reminderModalVisible, setReminderModalVisible] = useState(false);
  const [reminderTask, setReminderTask] = useState(null);
  const [reminderHour, setReminderHour] = useState(20);
  const [reminderMinute, setReminderMinute] = useState(0);
  const [reminderDays, setReminderDays] = useState([0, 1, 2, 3, 4]);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [alert, setAlert] = useState({ visible: false, title: "", message: "" });
  const [cancelOfferConfirmVisible, setCancelOfferConfirmVisible] = useState(false);
  const [handledOfferSignal, setHandledOfferSignal] = useState(null);
  const filterSheetTranslateY = useMemo(() => new Animated.Value(0), []);

  const therapyFilters = useMemo(
    () => ({
      q: debouncedSearch,
      introOnly: appliedIntroOnly,
      minRating: appliedMinRating,
      maxPrice: appliedMaxPrice,
      areaIds: appliedAreaIds,
    }),
    [appliedAreaIds, appliedIntroOnly, appliedMaxPrice, appliedMinRating, debouncedSearch]
  );

  const { data: profileData, refetch: refetchProfile } = useProfileQuery();
  const { data: serviceAreas = [], refetch: refetchServiceAreas } = useServiceAreasQuery();
  const {
    data: psychologistsData = [],
    refetch: refetchPsychologists,
  } = useTherapyCentersQuery(therapyFilters);

  const psychologists = useMemo(
    () =>
      currentUserId
        ? psychologistsData.filter((item) => String(item?.id || "") !== String(currentUserId))
        : psychologistsData,
    [currentUserId, psychologistsData]
  );

  const fetchMyComplaints = useCallback(async () => {
    try {
      const { data } = await apiClient.get("/complaints/my");
      setComplaints(Array.isArray(data) ? data : []);
    } catch (err) {
      setComplaints([]);
    }
  }, []);

  const fetchPublicComplaints = useCallback(async () => {
    try {
      const { data } = await apiClient.get("/complaints");
      setPublicComplaints(Array.isArray(data) ? data : []);
    } catch (err) {
      setPublicComplaints([]);
    }
  }, []);

  const fetchTasks = useCallback(async (frequency = taskFrequency, date = selectedDate) => {
    try {
      const dateKey = new Date(date).toISOString().slice(0, 10);
      const { data } = await apiClient.get("/tasks", {
        params: { frequency, date: dateKey },
      });
      setTasks(Array.isArray(data) ? data : []);
    } catch (err) {
      setTasks([]);
    }
  }, [selectedDate, taskFrequency]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  useEffect(() => {
    const nextRole = profileData?.role || "user";
    setCurrentUserId(profileData?.id || null);
    setRole(nextRole);

    if (nextRole === "psychologist") {
      fetchPublicComplaints();
      return;
    }

    fetchMyComplaints();
  }, [fetchMyComplaints, fetchPublicComplaints, profileData?.id, profileData?.role]);

  useEffect(() => {
    AsyncStorage.getItem(TASK_REMINDER_KEY)
      .then((value) => {
        if (!value) return;
        const parsed = JSON.parse(value);
        if (parsed && typeof parsed === "object") {
          setTaskReminderMap(parsed);
        }
      })
      .catch(() => setTaskReminderMap({}));
  }, []);

  useEffect(() => {
    const nextTab = Number(params?.tab ?? navParams?.tab);
    if (!Number.isNaN(nextTab) && nextTab >= 0) {
      setTab(nextTab);
    } else {
      setTab(0);
    }
  }, [navParams?.tab, params?.tab]);

  useEffect(() => {
    const offerSignal = params?.offer_signal
      ? String(params.offer_signal)
      : navParams?.offer_signal
        ? String(navParams.offer_signal)
        : null;
    if (!offerSignal || handledOfferSignal === offerSignal) return;
    setHandledOfferSignal(offerSignal);
    setTab(1);
    setAlert({
      visible: true,
      title: "Teklif Gönderildi",
      message: "Teklifin başarıyla iletildi ve listene eklendi.",
    });
    if (role === "psychologist") {
      fetchPublicComplaints();
    }
  }, [fetchPublicComplaints, handledOfferSignal, navParams?.offer_signal, params?.offer_signal, role]);

  const submitComplaint = async () => {
    const normalizedTitle = (complaintTitle.trim() || offerCategory || "Terapi Talebi").trim();
    const normalizedDescription = [
      offerCategory ? `Kategori: ${offerCategory}` : null,
      complaintDesc.trim() ? `Durum: ${complaintDesc.trim()}` : null,
      offerSessionCount ? `Sıklık: ${offerSessionCount} seans / ${offerSessionType === "haftalik" ? "hafta" : "ay"}` : null,
      offerBudgetLabel ? `Bütçe Tercihi: ${offerBudgetLabel}` : null,
      `Gizlilik: ${offerAnonymous ? "Rumuz" : "İsim gösterilebilir"}`,
    ]
      .filter(Boolean)
      .join("\n");

    if (
      !offerCategory ||
      complaintDesc.trim().length < OFFER_MIN_DESCRIPTION_LENGTH ||
      !offerSessionCount ||
      !offerBudgetLabel
    ) {
      setAlert({
        visible: true,
        title: "Eksik Bilgi",
        message: `Lütfen teklif alanlarını eksiksiz doldurun. Durumunu anlat kısmı en az ${OFFER_MIN_DESCRIPTION_LENGTH} karakter olmalı.`,
      });
      return;
    }

    const selectedBudget = OFFER_BUDGETS.find((item) => item.label === offerBudgetLabel);
    try {
      const { data } = await apiClient.post("/complaints", {
        title: normalizedTitle,
        description: normalizedDescription,
        budget: selectedBudget ? selectedBudget.amount : complaintBudget ? Number(complaintBudget) : null,
      });
      setComplaints((prev) => [data, ...prev]);
      setComplaintTitle("");
      setComplaintDesc("");
      setComplaintBudget("");
      setOfferCategory("");
      setOfferSessionType("haftalik");
      setOfferSessionCount("");
      setOfferBudgetLabel("");
      setOfferAnonymous(false);
      setOfferStep(0);
      setAlert({
        visible: true,
        title: "Gönderildi",
        message: "Talebiniz iletildi. En kısa sürede teklifler gelecek.",
      });
    } catch (err) {
      const message =
        err?.response?.data?.message ||
        err?.message ||
        "Talebiniz gönderilemedi. Lütfen tekrar deneyin.";
      setAlert({
        visible: true,
        title: "Hata",
        message,
      });
    }
  };

  const removeComplaint = async (complaintId) => {
    if (!complaintId) return;
    try {
      await apiClient.delete(`/complaints/${complaintId}`);
      setComplaints((prev) => prev.filter((item) => String(item?.id) !== String(complaintId)));
      setAlert({
        visible: true,
        title: "Teklif Kaldırıldı",
        message: "Aktif teklif talebin kaldırıldı. İstersen yeni bir talep oluşturabilirsin.",
      });
    } catch (err) {
      const message =
        err?.response?.data?.message ||
        err?.message ||
        "Teklif talebi kaldırılamadı. Lütfen tekrar deneyin.";
      setAlert({
        visible: true,
        title: "Hata",
        message,
      });
    }
  };

  const filtered = psychologists;
  const appliedFilterCount =
    (appliedIntroOnly ? 1 : 0) +
    (appliedMinRating > 0 ? 1 : 0) +
    (appliedMaxPrice > 0 ? 1 : 0) +
    (appliedAreaIds.length > 0 ? 1 : 0);

  const getInitials = (name = "") =>
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toLocaleUpperCase("tr-TR") || "PS";

  const openFilterModal = () => {
    filterSheetTranslateY.setValue(0);
    setDraftIntroOnly(appliedIntroOnly);
    setDraftMinRating(appliedMinRating);
    setDraftMaxPrice(appliedMaxPrice);
    setDraftAreaIds(appliedAreaIds);
    setFilterModalVisible(true);
  };

  const closeFilterModal = useCallback(() => {
    setFilterModalVisible(false);
  }, []);

  useEffect(() => {
    if (filterModalVisible) return;
    const timer = setTimeout(() => {
      filterSheetTranslateY.setValue(0);
    }, 180);
    return () => clearTimeout(timer);
  }, [filterModalVisible, filterSheetTranslateY]);

  const filterSheetPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: (_event, gestureState) =>
          Math.abs(gestureState.dy) > 8 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx),
        onMoveShouldSetPanResponderCapture: (_event, gestureState) =>
          Math.abs(gestureState.dy) > 4 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx),
        onPanResponderGrant: () => {
          filterSheetTranslateY.stopAnimation();
        },
        onPanResponderMove: (_event, gestureState) => {
          filterSheetTranslateY.setValue(Math.max(0, gestureState.dy));
        },
        onPanResponderRelease: (_event, gestureState) => {
          if (gestureState.dy > 110 || gestureState.vy > 1.1) {
            Animated.timing(filterSheetTranslateY, {
              toValue: 420,
              duration: 220,
              useNativeDriver: true,
            }).start(({ finished }) => {
              if (finished) {
                closeFilterModal();
              }
            });
            return;
          }
          Animated.spring(filterSheetTranslateY, {
            toValue: 0,
            useNativeDriver: true,
            tension: 80,
            friction: 10,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(filterSheetTranslateY, {
            toValue: 0,
            useNativeDriver: true,
            tension: 80,
            friction: 10,
          }).start();
        },
      }),
    [closeFilterModal, filterSheetTranslateY]
  );

  const clearFilters = () => {
    setDraftIntroOnly(false);
    setDraftMinRating(0);
    setDraftMaxPrice(0);
    setDraftAreaIds([]);
  };

  const applyFilters = () => {
    setAppliedIntroOnly(draftIntroOnly);
    setAppliedMinRating(draftMinRating);
    setAppliedMaxPrice(draftMaxPrice);
    setAppliedAreaIds(draftAreaIds);
    setFilterModalVisible(false);
  };

  const toggleDraftArea = (id) => {
    setDraftAreaIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const getTaskReminderMode = (task) => {
    const raw = String(task?.frequency || task?.repeat_type || taskFrequency || "daily").toLowerCase();
    return raw.includes("week") || raw.includes("hafta") ? "weekly" : "daily";
  };

  const toggleTask = async (task) => {
    const today = new Date();
    const selected = new Date(selectedDate);
    if (
      today.getFullYear() !== selected.getFullYear() ||
      today.getMonth() !== selected.getMonth() ||
      today.getDate() !== selected.getDate()
    ) {
      setAlert({
        visible: true,
        title: "İşaretleme Kapalı",
        message: "Ödevler sadece bugünün tarihinde tamamlandı olarak işaretlenebilir.",
      });
      return;
    }

    try {
      await apiClient.post(`/tasks/${task.id}/complete`, {
        date: new Date().toISOString().slice(0, 10),
        completed: !task.completed,
      });
      setTasks((prev) =>
        prev.map((item) => (item.id === task.id ? { ...item, completed: !item.completed } : item))
      );
    } catch (err) {
      setAlert({
        visible: true,
        title: "Hata",
        message: err?.response?.data?.message || "Ödev güncellenemedi.",
      });
    }
  };

  const persistTaskReminderMap = async (nextMap) => {
    setTaskReminderMap(nextMap);
    try {
      await AsyncStorage.setItem(TASK_REMINDER_KEY, JSON.stringify(nextMap));
    } catch {
      // ignore storage failure
    }
  };

  const openTaskReminderModal = (task) => {
    const taskKey = String(task.id);
    const currentReminder = taskReminderMap[taskKey];
    const nextMode = currentReminder?.mode || getTaskReminderMode(task);
    setReminderTask(task);
    setShowTimePicker(false);
    setReminderHour(typeof currentReminder?.hour === "number" ? currentReminder.hour : 20);
    setReminderMinute(typeof currentReminder?.minute === "number" ? currentReminder.minute : 0);
    setReminderDays(
      Array.isArray(currentReminder?.days) && currentReminder.days.length > 0
        ? currentReminder.days
        : nextMode === "weekly"
        ? [0, 1, 2, 3, 4]
        : []
    );
    setReminderModalVisible(true);
  };

  const closeTaskReminderModal = () => {
    setReminderModalVisible(false);
    setReminderTask(null);
    setShowTimePicker(false);
  };

  const toggleTaskReminder = async (task) => {
    const taskKey = String(task.id);
    const currentReminder = taskReminderMap[taskKey];
    const reminderMode = getTaskReminderMode(task);
    try {
      if (currentReminder?.enabled) {
        await cancelScheduledNotification(currentReminder.notificationId);
        const nextMap = {
          ...taskReminderMap,
          [taskKey]: {
            ...currentReminder,
            enabled: false,
            notificationId: null,
          },
        };
        await persistTaskReminderMap(nextMap);
        setAlert({
          visible: true,
          title: "Hatırlatıcı Kaldırıldı",
          message:
            reminderMode === "weekly"
              ? `"${task.title}" için haftalık hatırlatıcı iptal edildi.`
              : `"${task.title}" için günlük hatırlatıcı iptal edildi.`,
        });
        return;
      }
    } catch (err) {
      setAlert({
        visible: true,
        title: "Hatırlatıcı Kurulamadı",
        message: err?.message || "Bildirim izni veya planlama sırasında hata oluştu.",
      });
    }
  };

  const saveTaskReminder = async () => {
    if (!reminderTask) return;
    const reminderMode = getTaskReminderMode(reminderTask);
    if (reminderMode === "weekly" && reminderDays.length === 0) {
      setAlert({
        visible: true,
        title: "Gün Seç",
        message: "Haftalık hatırlatıcı için en az bir gün seçmelisin.",
      });
      return;
    }

    const taskKey = String(reminderTask.id);
    const currentReminder = taskReminderMap[taskKey];

    try {
      if (currentReminder?.notificationId) {
        await cancelScheduledNotification(currentReminder.notificationId);
      }

      const title = "Duyona Ödev Hatırlatıcısı";
      const body = `${reminderTask.title} ödevini tamamlamayı unutma.`;
      let notificationId = null;

      if (reminderMode === "daily") {
        notificationId = await scheduleTaskReminderNotification({
          title,
          body,
          hour: reminderHour,
          minute: reminderMinute,
        });
      } else {
        notificationId = await Promise.all(
          reminderDays.map((dayKey) => {
            const day = REMINDER_DAY_OPTIONS.find((item) => item.key === dayKey);
            return scheduleTaskReminderNotification({
              title,
              body,
              weekday: day?.weekday,
              hour: reminderHour,
              minute: reminderMinute,
            });
          })
        );
      }

      const nextMap = {
        ...taskReminderMap,
        [taskKey]: {
          enabled: true,
          notificationId,
          mode: reminderMode,
          hour: reminderHour,
          minute: reminderMinute,
          days: reminderMode === "weekly" ? reminderDays : [],
        },
      };
      await persistTaskReminderMap(nextMap);
      closeTaskReminderModal();
      setAlert({
        visible: true,
        title: "Hatırlatıcı Kuruldu",
        message:
          reminderMode === "daily"
            ? `"${reminderTask.title}" için her gün ${String(reminderHour).padStart(2, "0")}:${String(reminderMinute).padStart(2, "0")}'de bildirim kuruludu.`
            : `"${reminderTask.title}" için haftalık hatırlatıcı kaydedildi.`,
      });
    } catch (err) {
      setAlert({
        visible: true,
        title: "Hatırlatıcı Kurulamadı",
        message: err?.message || "Bildirim planlanırken hata oluştu.",
      });
    }
  };

  const completedTaskCount = tasks.filter((task) => task.completed).length;
  const taskProgress = Math.round((completedTaskCount / Math.max(tasks.length || 1, 1)) * 100);
  const hasTasks = tasks.length > 0;
  const offerReady =
    !!offerCategory &&
    complaintDesc.trim().length >= OFFER_MIN_DESCRIPTION_LENGTH &&
    !!offerSessionCount &&
    !!offerBudgetLabel;
  const offerDescriptionLength = complaintDesc.trim().length;
  const offerDescriptionReady = offerDescriptionLength >= OFFER_MIN_DESCRIPTION_LENGTH;
  const offerStepValid = useMemo(() => {
    if (offerStep === 0) return !!offerCategory;
    if (offerStep === 1) return offerDescriptionReady;
    if (offerStep === 2) return !!offerSessionCount && !!offerBudgetLabel;
    return true;
  }, [offerBudgetLabel, offerCategory, offerDescriptionReady, offerSessionCount, offerStep]);
  const offerStepCount = 4;
  const goToNextOfferStep = useCallback(() => {
    if (!offerStepValid) return;
    setOfferStep((prev) => Math.min(prev + 1, offerStepCount - 1));
  }, [offerStepValid]);
  const goToPrevOfferStep = useCallback(() => {
    setOfferStep((prev) => Math.max(prev - 1, 0));
  }, []);
  const activeComplaint = useMemo(() => {
    return complaints.find((item) => item?.status !== "accepted" && item?.status !== "closed") || null;
  }, [complaints]);
  const activeComplaintMeta = useMemo(() => {
    const text = String(activeComplaint?.description || "");
    const lines = text.split("\n").map((line) => line.trim());
    const pick = (prefix) => lines.find((line) => line.startsWith(prefix))?.replace(prefix, "").trim() || "—";
    return {
      category: pick("Kategori:"),
      detail: pick("Durum:"),
      frequency: pick("Sıklık:"),
      budget: pick("Bütçe Tercihi:"),
      privacy: pick("Gizlilik:"),
    };
  }, [activeComplaint]);
  const activeComplaintDays = useMemo(() => {
    const raw = activeComplaint?.created_at || activeComplaint?.createdAt;
    if (!raw) return 0;
    const diff = Date.now() - new Date(raw).getTime();
    return Math.max(0, Math.floor(diff / 86400000));
  }, [activeComplaint]);
  const openComplaints = useMemo(() => {
    const source = role === "psychologist" ? publicComplaints : complaints;
    return source.filter((item) => item?.status !== "accepted" && item?.status !== "closed");
  }, [complaints, publicComplaints, role]);
  const groupedTasks = useMemo(() => {
    return tasks.reduce((acc, task) => {
      const key =
        task?.psychologist?.name ||
        task?.psychologist_name ||
        task?.assigned_by_name ||
        "Psikolog";
      if (!acc[key]) acc[key] = [];
      acc[key].push(task);
      return acc;
    }, {});
  }, [tasks]);

  const getTaskTypeMeta = (task) => {
    const source = `${task?.type || task?.category || task?.title || ""}`.toLowerCase();
    if (source.includes("nefes")) return { icon: "air", label: "Nefes", color: "#0EA5E9" };
    if (source.includes("medit")) return { icon: "self-improvement", label: "Meditasyon", color: "#8B5CF6" };
    if (source.includes("yürü") || source.includes("hareket")) return { icon: "directions-walk", label: "Yürüyüş", color: "#10B981" };
    if (source.includes("uyku")) return { icon: "bedtime", label: "Uyku", color: "#6366F1" };
    if (source.includes("günlük") || source.includes("yaz")) return { icon: "menu-book", label: "Günlük", color: "#F59E0B" };
    return { icon: "assignment", label: "Ödev", color: MAIN_COLOR };
  };

  const parseComplaintMeta = (complaint) => {
    const text = String(complaint?.description || "");
    const lines = text.split("\n").map((line) => line.trim());
    const pick = (prefix) => lines.find((line) => line.startsWith(prefix))?.replace(prefix, "").trim() || "—";
    return {
      category: pick("Kategori:"),
      detail: pick("Durum:"),
      frequency: pick("Sıklık:"),
      budget: pick("Bütçe Tercihi:"),
      privacy: pick("Gizlilik:"),
    };
  };

  const renderTaskCard = (task) => {
    const reminder = taskReminderMap[String(task.id)];
    const reminderEnabled = !!reminder?.enabled;
    const typeMeta = getTaskTypeMeta(task);
    const reminderTimeLabel =
      reminderEnabled && typeof reminder?.hour === "number" && typeof reminder?.minute === "number"
        ? `${String(reminder.hour).padStart(2, "0")}:${String(reminder.minute).padStart(2, "0")}`
        : null;
    const psychologistName =
      task?.psychologist?.name || task?.psychologist_name || task?.assigned_by_name || "Psikolog";

    return (
      <TouchableOpacity
        key={task.id}
        style={[
          styles.taskCard,
          task.completed && styles.taskDone,
          !task.completed && styles.taskCardPending,
        ]}
        onPress={() => toggleTask(task)}
        activeOpacity={0.9}
      >
        <View style={styles.taskRadioWrap}>
          <MaterialIcons
            name={task.completed ? "radio-button-checked" : "radio-button-unchecked"}
            size={24}
            color={task.completed ? MAIN_COLOR : "#C9B2AA"}
          />
        </View>

        <View style={styles.taskBody}>
          <Text style={[styles.taskTitle, task.completed && styles.taskTitleDone]}>{task.title}</Text>
          {task.description ? (
            <Text style={[styles.taskDesc, task.completed && styles.taskDescDone]}>{task.description}</Text>
          ) : null}

          <View style={styles.taskMetaRow}>
            <View style={[styles.taskTypePill, { backgroundColor: `${typeMeta.color}14` }]}>
              <MaterialIcons name={typeMeta.icon} size={11} color={typeMeta.color} />
              <Text style={[styles.taskTypePillText, { color: typeMeta.color }]}>{typeMeta.label}</Text>
            </View>

            {!task.completed ? (
              <TouchableOpacity
                onPress={(event) => {
                  event?.stopPropagation?.();
                  if (reminderEnabled) {
                    toggleTaskReminder(task);
                    return;
                  }
                  openTaskReminderModal(task);
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={[
                  styles.taskReminderPill,
                  reminderEnabled && styles.taskReminderPillActive,
                ]}
              >
                <MaterialIcons
                  name={reminderEnabled ? "notifications-active" : "notifications-none"}
                  size={11}
                  color={reminderEnabled ? "#D97706" : "#94A3B8"}
                />
                <Text
                  style={[
                    styles.taskReminderText,
                    reminderEnabled && styles.taskReminderTextActive,
                  ]}
                >
                  {reminderEnabled && reminderTimeLabel ? `Hatırlat ${reminderTimeLabel}` : "Hatırlat"}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <Text style={styles.taskPsychologistName}>{psychologistName}</Text>
        </View>

        {task.completed ? (
          <View style={styles.taskStatusBadge}>
            <Text style={styles.taskStatusText}>Tamam</Text>
          </View>
        ) : (
          <MaterialIcons name="chevron-right" size={22} color={`${MAIN_COLOR}66`} style={styles.taskChevron} />
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["left","right"]}>
      <StatusBar
        style="dark"
        backgroundColor={BG_COLOR}
        translucent={false}
      />
      <View style={[styles.sourceHeader, { paddingTop: 0 }]}>
        <View style={styles.sourceHeaderTop}>
          <View style={styles.sourceHeaderLeft}>
            <View style={styles.sourceHeaderCopy}>
              <Text style={styles.sourceHeaderTitle}>Terapi Merkezi</Text>
            </View>
          </View>
          <View style={styles.sourceHeaderSpacer} />
        </View>
      </View>

      <View style={styles.sourceTabsOuter}>
        <View style={styles.sourceTabs}>
          {[
            { label: "Psikologlar", value: 0 },
            { label: role === "psychologist" ? "Teklif Ver" : "Teklif Topla", value: 1 },
            { label: role === "psychologist" ? "Ödev" : "Ödevlerim", value: 2 },
          ].map((item) => {
            const active = tab === item.value;
            return (
              <TouchableOpacity
                key={item.value}
                style={[styles.sourceTabItem, active && styles.sourceTabItemActive]}
                onPress={() => setTab(item.value)}
                activeOpacity={0.86}
              >
                <Text style={[styles.sourceTabText, active && styles.sourceTabTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {tab === 0 ? (
        <ScrollView
          style={styles.page}
          contentContainerStyle={styles.pageContent}
          refreshControl={
            <SnakeRefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await Promise.all([
                  refetchPsychologists(),
                  refetchServiceAreas(),
                  refetchProfile(),
                ]);
                setRefreshing(false);
              }}
              tintColor={MAIN_COLOR}
            />
          }
        >
          <SearchInput
            value={search}
            onChangeText={setSearch}
            placeholder="Psikolog veya uzmanlık ara..."
          />

          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Uzman Psikologlar</Text>
            <TouchableOpacity
              style={[
                styles.filterButton,
                appliedFilterCount > 0 && styles.filterButtonActive,
              ]}
              onPress={openFilterModal}
            >
              <MaterialIcons name="tune" size={18} color="#64748B" />
              {appliedFilterCount > 0 ? (
                <View style={styles.filterBadge}>
                  <Text style={styles.filterBadgeText}>{appliedFilterCount}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          </View>

          {search.trim().length > 0 || appliedFilterCount > 0 ? (
            <Text style={styles.resultText}>{filtered.length} psikolog bulundu</Text>
          ) : null}

          {filtered.length === 0 ? (
            <Text style={styles.emptyText}>Henüz psikolog bulunamadı.</Text>
          ) : (
            filtered.map((item) => {
              const ratingValue = Number(item?.rating ?? item?.avg_rating ?? 0);
              const ratingText = ratingValue ? ratingValue.toFixed(1) : "0.0";

              const areas = Array.isArray(item?.service_areas)
                ? item.service_areas.map((s) => s?.title).filter(Boolean).join(", ")
                : "";

              const introAvailable = !!(item?.has_intro_session || item?.available_today);
              const displayName = item?.name || item?.full_name || "Psikolog";
              const specialtyText = areas || item?.specialty || "Uzmanlık bilgisi";
              const sessionPrice = Number(
                item?.appointment_fee ?? item?.session_fee ?? item?.session_price ?? item?.price ?? 850
              );
              const imageRaw = item?.profile_image || item?.avatar_url;
              const imageUrl = imageRaw
                ? imageRaw.startsWith("http")
                  ? imageRaw
                  : `${API_CONFIG.FRONT_URL}${imageRaw.replace(/^\/?/, "")}`
                : null;
              const avatarKey = String(item?.id || displayName || imageUrl || "psychologist");
              const hasValidImage = Boolean(imageUrl) && !brokenAvatarMap[avatarKey];

              return (
                <TouchableOpacity
                  key={item.id}
                  style={styles.card}
                  activeOpacity={0.85}
                  onPress={() =>
                    router.push({
                      pathname: "/appointment/detail",
                      params: { id: String(item.id) },
                    })
                  }
                >
                  <View style={styles.cardHeader}>
                    <View style={styles.avatarShell}>
                      {hasValidImage ? (
                        <Image
                          source={{ uri: imageUrl }}
                          style={styles.avatar}
                          onError={() =>
                            setBrokenAvatarMap((prev) => ({ ...prev, [avatarKey]: true }))
                          }
                        />
                      ) : (
                        <View style={styles.avatarFallback}>
                          <Text style={styles.avatarFallbackText}>{getInitials(displayName)}</Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.cardInfo}>
                      <View style={styles.nameRow}>
                        <View style={styles.nameTopRow}>
                          <Text style={styles.name} numberOfLines={1}>
                            {displayName}
                          </Text>
                          <View style={styles.ratingInline}>
                            <MaterialIcons name="star" size={13} color={MAIN_COLOR} />
                            <Text style={styles.ratingInlineText}>{ratingText}</Text>
                          </View>
                        </View>
                      </View>
                      <Text style={styles.specialityTag} numberOfLines={1}>
                        {specialtyText}
                      </Text>
                    </View>
                  </View>

                  {introAvailable ? (
                    <View style={styles.introRow}>
                      <MaterialIcons name="video-call" size={13} color="#16A34A" />
                      <Text style={styles.introRowText}>Tanışma seansı uygun</Text>
                    </View>
                  ) : null}

                  {role !== "psychologist" ? (
                    <View style={styles.cardFooterRow}>
                      <View style={styles.priceBlock}>
                        <Text style={styles.priceLabel}>Seans ücreti</Text>
                        <Text style={styles.priceValue}>₺{sessionPrice.toLocaleString("tr-TR")}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.singleAppointmentButton}
                        onPress={() =>
                          router.push({
                            pathname: "/appointment/book",
                            params: { id: String(item.id) },
                          })
                        }
                      >
                        <Text style={styles.singleAppointmentText}>Randevu</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      ) : tab === 1 ? (
        <ScrollView
          style={styles.page}
          contentContainerStyle={styles.pageContent}
          refreshControl={
            <SnakeRefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                if (role === "psychologist") {
                  await fetchPublicComplaints();
                } else {
                  await fetchMyComplaints();
                }
                setRefreshing(false);
              }}
              tintColor={MAIN_COLOR}
            />
          }
        >
          {role === "psychologist" ? (
            <>
              <View style={styles.offerHero}>
                <View style={styles.offerHeroIcon}>
                  <MaterialIcons name="volunteer-activism" size={28} color="#fff" />
                </View>
                <View style={styles.offerHeroTextWrap}>
                  <Text style={styles.offerHeroTitle}>Teklif Bekleyen Talepler</Text>
                  <Text style={styles.offerHeroSubtitle}>
                    Rahatsızlığını paylaşan kişileri incele, uygun gördüğün talebe detaydan teklif ver.
                  </Text>
                </View>
              </View>

              {openComplaints.length === 0 ? (
                <View style={styles.offerFormCard}>
                  <Text style={styles.offerFormStepTitle}>Şu anda açık talep yok.</Text>
                  <Text style={styles.offerFooterText}>
                    Yeni bir danışan talebi geldiğinde burada listelenecek.
                  </Text>
                </View>
              ) : (
                openComplaints.map((complaint) => {
                  const meta = parseComplaintMeta(complaint);
                  const hasOffer = Array.isArray(complaint?.offers) && complaint.offers.length > 0;
                  return (
                    <TouchableOpacity
                      key={complaint.id}
                      style={styles.offerRequestCard}
                      activeOpacity={0.9}
                      onPress={() =>
                        router.push({
                          pathname: "/complaints/detail",
                          params: { id: String(complaint.id) },
                        })
                      }
                    >
                      <View style={styles.offerRequestTop}>
                        <View style={styles.offerRequestBadge}>
                          <Text style={styles.offerRequestBadgeText}>{meta.category}</Text>
                        </View>
                        <Text style={[styles.offerRequestStatus, hasOffer && styles.offerRequestStatusActive]}>
                          {hasOffer || complaint.status === "offered" ? "Teklif verdiniz" : "Açık talep"}
                        </Text>
                      </View>

                      <Text style={styles.offerRequestTitle} numberOfLines={1}>
                        {complaint.title || "Terapi Talebi"}
                      </Text>
                      <Text style={styles.offerRequestDesc} numberOfLines={2}>
                        {meta.detail !== "—" ? meta.detail : complaint.description || "Detay bulunmuyor."}
                      </Text>

                      <View style={styles.offerRequestMetaRow}>
                        <View style={styles.offerRequestMetaPill}>
                          <MaterialIcons name="event-repeat" size={12} color={MAIN_COLOR} />
                          <Text style={styles.offerRequestMetaText}>{meta.frequency}</Text>
                        </View>
                        <View style={styles.offerRequestMetaPill}>
                          <MaterialIcons name="payments" size={12} color={MAIN_COLOR} />
                          <Text style={styles.offerRequestMetaText}>{meta.budget}</Text>
                        </View>
                      </View>

                      <View style={styles.offerRequestBottom}>
                        <Text style={styles.offerRequestInfo}>
                          {hasOffer
                            ? `${complaint.offers.length} teklif listelendi`
                            : meta.privacy === "Anonim" || meta.privacy === "Rumuz"
                              ? "Rumuz talebi"
                              : "Profil gösterilebilir"}
                        </Text>
                        <View style={styles.offerRequestAction}>
                          <Text style={styles.offerRequestActionText}>Detaya Git</Text>
                          <MaterialIcons name="chevron-right" size={18} color={MAIN_COLOR} />
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </>
          ) : activeComplaint ? (
            <>
              <View style={styles.offerWaitingDetailCard}>
                <View style={styles.offerWaitingHero}>
                  <View style={styles.offerWaitingHeroIcon}>
                    <MaterialIcons name="hourglass-top" size={22} color="#fff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.offerWaitingHeroTitle}>Talebiniz İnceleniyor</Text>
                    <Text style={styles.offerWaitingHeroSubtitle}>
                      Uygun uzmanlar talebinizi görüyor. İlk teklif geldiğinde sizi bilgilendireceğiz.
                    </Text>
                  </View>
                  <View style={styles.offerWaitingStatusPill}>
                    <Text style={styles.offerWaitingStatusPillText}>Aktif</Text>
                  </View>
                </View>

                <View style={styles.offerWaitingStatsRow}>
                  <View style={styles.offerWaitingStatCard}>
                    <Text style={styles.offerWaitingStatValue}>{activeComplaintDays}</Text>
                    <Text style={styles.offerWaitingStatLabel}>Gün geçti</Text>
                  </View>
                  <View style={styles.offerWaitingStatCard}>
                    <Text style={[styles.offerWaitingStatValue, { color: "#64748B" }]}>2-4</Text>
                    <Text style={styles.offerWaitingStatLabel}>Ort. yanıt</Text>
                  </View>
                </View>

                <View style={styles.offerWaitingSummaryList}>
                  {[
                    { icon: "category", label: "Kategori", value: activeComplaintMeta.category },
                    { icon: "repeat", label: "Sıklık", value: activeComplaintMeta.frequency },
                    { icon: "account-balance-wallet", label: "Bütçe", value: activeComplaintMeta.budget },
                    { icon: "visibility-off", label: "Gizlilik", value: activeComplaintMeta.privacy },
                  ].map((item) => (
                    <View
                      key={item.label}
                      style={styles.offerWaitingSummaryItem}
                    >
                      <View style={styles.offerWaitingSummaryIconWrap}>
                        <MaterialIcons name={item.icon} size={14} color={MAIN_COLOR} />
                      </View>
                      <View style={styles.offerWaitingSummaryTextWrap}>
                        <Text style={styles.offerWaitingSummaryLabel}>{item.label}</Text>
                        <Text style={styles.offerWaitingSummaryValue} numberOfLines={1}>{item.value}</Text>
                      </View>
                    </View>
                  ))}
                </View>

                {activeComplaintMeta.detail !== "—" ? (
                  <View style={styles.offerWaitingDescription}>
                    <View style={styles.offerWaitingDescriptionHead}>
                      <MaterialIcons name="notes" size={13} color={MAIN_COLOR} />
                      <Text style={styles.offerWaitingDescriptionTitle}>Paylaştığın not</Text>
                    </View>
                    <Text style={styles.offerWaitingDescriptionText} numberOfLines={4}>
                      {activeComplaintMeta.detail}
                    </Text>
                  </View>
                ) : null}

                <TouchableOpacity
                  onPress={() =>
                    router.push({
                      pathname: "/complaints/detail",
                      params: { id: String(activeComplaint.id) },
                    })
                  }
                  style={styles.offerWaitingPrimaryBtn}
                >
                  <MaterialIcons name="science" size={14} color="#16A34A" />
                  <Text style={styles.offerWaitingPrimaryText}>Teklifleri Gör</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setCancelOfferConfirmVisible(true)}
                  style={styles.offerWaitingSecondaryBtn}
                >
                  <MaterialIcons name="delete-outline" size={16} color="#DC2626" />
                  <Text style={styles.offerWaitingSecondaryText}>Teklifimi Kaldır</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>


              <View style={styles.offerStepperCard}>
                <Text style={styles.offerStepperCaption}>Adım {offerStep + 1} / {offerStepCount}</Text>
                <Text style={styles.offerStepperTitle}>
                  {offerStep === 0
                    ? "Hangi konuda destek arıyorsun?"
                    : offerStep === 1
                      ? "Durumunu biraz anlat"
                      : offerStep === 2
                        ? "Seans ve bütçe tercihlerin"
                        : "Son kontroller"}
                </Text>
                <View style={styles.offerProgressTrack}>
                  <View
                    style={[
                      styles.offerProgressFill,
                      { width: `${((offerStep + 1) / offerStepCount) * 100}%` },
                    ]}
                  />
                </View>
              </View>

              <View style={styles.offerFormCard}>
                {offerStep === 0 ? (
                  <>
                    <Text style={styles.offerSectionHint}>Sana uygun uzmanları daha iyi eşleştirebilmemiz için bir alan seç.</Text>
                    <View style={styles.chipWrap}>
                      {[
                        ["Anksiyete", "sentiment-very-dissatisfied"],
                        ["Depresyon", "cloud"],
                        ["İlişki Terapisi", "favorite"],
                        ["Travma", "healing"],
                        ["Uyku Sorunları", "bedtime"],
                        ["Çocuk Terapisi", "child-care"],
                        ["Kariyer", "work"],
                        ["Diğer", "more-horiz"],
                      ].map(([label, icon]) => {
                        const active = offerCategory === label;
                        return (
                          <TouchableOpacity
                            key={label}
                            onPress={() => setOfferCategory(active ? "" : label)}
                            style={[styles.offerChip, active && styles.offerChipActive]}
                          >
                            <MaterialIcons name={icon} size={14} color={active ? "#fff" : "#64748B"} />
                            <Text style={[styles.offerChipText, active && styles.offerChipTextActive]}>{label}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </>
                ) : null}

                {offerStep === 1 ? (
                  <>
                    <Text style={styles.offerSectionHint}>Kendini rahat hissettiğin kadarını paylaşman yeterli.</Text>
                    <TextInput
                      placeholder="Ne hissediyorsun? Ne zamandır bu sorunu yaşıyorsun? Daha önce terapi aldın mı?"
                      style={formFieldStyle([styles.input, styles.textarea, styles.offerTextarea], true)}
                      placeholderTextColor="#94A3B8"
                      value={complaintDesc}
                      onChangeText={setComplaintDesc}
                      multiline
                    />
                    <Text
                      style={[
                        styles.charCount,
                        offerDescriptionReady ? styles.charCountSuccess : styles.charCountError,
                      ]}
                    >
                      {offerDescriptionLength} / {OFFER_MIN_DESCRIPTION_LENGTH} harf
                    </Text>
                  </>
                ) : null}

                {offerStep === 2 ? (
                  <>
                    <Text style={styles.offerSectionHint}>Seans sıklığını ve bütçeni seç, daha uygun teklif gelsin.</Text>
                    <View style={styles.offerToggleRow}>
                      {[
                        ["haftalik", "Haftalık"],
                        ["aylik", "Aylık"],
                      ].map(([key, label]) => {
                        const active = offerSessionType === key;
                        return (
                          <TouchableOpacity
                            key={key}
                            onPress={() => setOfferSessionType(key)}
                            style={[styles.offerToggleBtn, active && styles.offerToggleBtnActive]}
                          >
                            <Text style={[styles.offerToggleText, active && styles.offerToggleTextActive]}>{label}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <View style={styles.budgetInputRow}>
                      <TextInput
                        placeholder="Kaç seans?"
                        placeholderTextColor="#94A3B8"
                        style={formFieldStyle(styles.budgetInput, false)}
                        keyboardType="number-pad"
                        value={offerSessionCount}
                        onChangeText={(value) => setOfferSessionCount(value.replace(/[^0-9]/g, "").slice(0, 2))}
                      />
                      <Text style={styles.currency}>seans / {offerSessionType === "haftalik" ? "hafta" : "ay"}</Text>
                    </View>
                    <Text style={styles.helperText}>Seans başına düşündüğün ücret aralığı. Teklif verirken psikologlara gösterilir.</Text>
                    <View style={styles.chipWrap}>
                      {OFFER_BUDGETS.map(({ label }) => {
                        const active = offerBudgetLabel === label;
                        return (
                          <TouchableOpacity
                            key={label}
                            onPress={() => setOfferBudgetLabel(active ? "" : label)}
                            style={[styles.offerChip, active && styles.offerChipActive]}
                          >
                            <Text style={[styles.offerChipText, active && styles.offerChipTextActive]}>{label}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </>
                ) : null}

                {offerStep === 3 ? (
                  <>
                    <View style={styles.privacyRow}>
                      <View style={styles.privacyIconWrap}>
                        <MaterialIcons
                          name="visibility-off"
                          size={22}
                          color={offerAnonymous ? MAIN_COLOR : "#94A3B8"}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.privacyTitle}>Rumuz ile paylaş</Text>
                        <Text style={styles.privacySub}>Adın ve fotoğrafın, teklifi kabul edip ödemeyi tamamlayana kadar psikologlara gösterilmez</Text>
                      </View>
                      <Switch
                        value={offerAnonymous}
                        onValueChange={setOfferAnonymous}
                        trackColor={{ false: "#E2E8F0", true: MAIN_COLOR }}
                        thumbColor="#FFFFFF"
                        ios_backgroundColor="#E2E8F0"
                      />
                    </View>

                    <View style={styles.offerSummaryCard}>
                      <Text style={styles.offerSummaryTitle}>Özet</Text>
                      <View style={styles.offerSummaryRow}>
                        <Text style={styles.offerSummaryLabel}>Kategori</Text>
                        <Text style={styles.offerSummaryValue}>{offerCategory || "-"}</Text>
                      </View>
                      <View style={styles.offerSummaryRow}>
                        <Text style={styles.offerSummaryLabel}>Sıklık</Text>
                        <Text style={styles.offerSummaryValue}>
                          {offerSessionCount ? `${offerSessionCount} seans / ${offerSessionType === "haftalik" ? "hafta" : "ay"}` : "-"}
                        </Text>
                      </View>
                      <View style={styles.offerSummaryRow}>
                        <Text style={styles.offerSummaryLabel}>Bütçe</Text>
                        <Text style={styles.offerSummaryValue}>{offerBudgetLabel || "-"}</Text>
                      </View>
                    </View>
                  </>
                ) : null}

                <View style={styles.offerStepActions}>
                  {offerStep > 0 ? (
                    <TouchableOpacity style={styles.offerBackButton} onPress={goToPrevOfferStep}>
                      <Text style={styles.offerBackButtonText}>Geri</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.offerStepSpacer} />
                  )}

                  {offerStep < offerStepCount - 1 ? (
                    <TouchableOpacity
                      style={[styles.offerNextButton, !offerStepValid && styles.offerSubmitButtonDisabled]}
                      disabled={!offerStepValid}
                      onPress={goToNextOfferStep}
                    >
                      <Text style={styles.offerNextButtonText}>Devam Et</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={[styles.offerSubmitButton, !offerReady && styles.offerSubmitButtonDisabled]}
                      disabled={!offerReady}
                      onPress={submitComplaint}
                    >
                      <MaterialIcons name="send" size={18} color="#fff" />
                      <Text style={styles.offerSubmitText}>Teklifleri Topla</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
              <Text style={styles.offerFooterText}>
                Gönderdiğinde gizlilik politikamızı kabul etmiş olursun.
              </Text>

          {complaints.length > 0 ? (
            <View style={styles.offerListSection}>
              <Text style={styles.tasksTitle}>Tekliflerim</Text>
              {complaints.map((complaint) => (
                <TouchableOpacity
                  key={complaint.id}
                  style={[
                    complaint.status === "accepted" ? styles.acceptedOfferCard : styles.taskCard,
                    complaint.status === "accepted" && softShadow,
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: "/complaints/detail",
                      params: { id: String(complaint.id) },
                    })
                  }
                >
                  {complaint.status === "accepted" ? (
                    <>
                      <View style={styles.acceptedOfferTop}>
                        <View style={styles.acceptedOfferIconWrap}>
                          <Ionicons name="checkmark-done-circle" size={22} color="#15803D" />
                        </View>
                        <View style={styles.acceptedOfferHeaderContent}>
                          <View style={styles.acceptedOfferBadge}>
                            <Text style={styles.acceptedOfferBadgeText}>Kabul Edilen Teklif</Text>
                          </View>
                          <Text style={styles.acceptedOfferTitle} numberOfLines={2}>
                            {complaint.title}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                      </View>
                      {!!complaint.description ? (
                        <Text style={styles.acceptedOfferDesc} numberOfLines={2}>
                          {complaint.description}
                        </Text>
                      ) : null}
                      <View style={styles.acceptedOfferMetaRow}>
                        <View style={styles.acceptedOfferMetaPill}>
                          <Ionicons name="mail-open-outline" size={14} color="#15803D" />
                          <Text style={styles.acceptedOfferMetaText}>
                            {(complaint.offers || []).length} teklif alındı
                          </Text>
                        </View>
                        <View style={styles.acceptedOfferMetaPill}>
                          <Ionicons name="calendar-clear-outline" size={14} color={MAIN_COLOR} />
                          <Text style={styles.acceptedOfferMetaText}>Randevuya geçebilirsin</Text>
                        </View>
                      </View>
                    </>
                  ) : (
                    <>
                      <Text style={styles.taskTitle}>{complaint.title}</Text>
                      <Text style={styles.taskDesc}>{complaint.description}</Text>
                      <Text style={styles.smallMuted}>Teklif sayısı: {(complaint.offers || []).length}</Text>
                      <Text style={styles.smallMuted}>Durum: Açık</Text>
                    </>
                  )}
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
            </>
          )}
        </ScrollView>
      ) : role === "psychologist" ? (
        <PsychologistHomeworkPanel />
      ) : (
        <ScrollView style={styles.page} contentContainerStyle={styles.pageContent}>
          <View style={styles.tasksHeader}>
            <View style={styles.tasksHeaderTop}>
              <View>
                <Text style={styles.tasksTitle}>Ödevlerim</Text>
                <Text style={styles.tasksSubtitle}>
                  {hasTasks
                    ? `${completedTaskCount}/${tasks.length} ödev tamamlandı`
                    : "Bugün için planlanan bir ödev görünmüyor."}
                </Text>
              </View>
              <View style={styles.taskFrequencyTabs}>
                <TouchableOpacity
                  style={[styles.taskFreqBtn, taskFrequency === "daily" && styles.taskFreqBtnActive]}
                  onPress={() => setTaskFrequency("daily")}
                >
                  <Text style={[styles.taskFreqText, taskFrequency === "daily" && styles.taskFreqTextActive]}>
                    Günlük
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.taskFreqBtn, taskFrequency === "weekly" && styles.taskFreqBtnActive]}
                  onPress={() => setTaskFrequency("weekly")}
                >
                  <Text style={[styles.taskFreqText, taskFrequency === "weekly" && styles.taskFreqTextActive]}>
                    Haftalık
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <View style={styles.dayRow}>
            {Array.from({ length: 7 }).map((_, idx) => {
              const day = new Date();
              day.setDate(day.getDate() + idx - 3);
              const active = day.toDateString() === selectedDate.toDateString();
              return (
                <TouchableOpacity
                  key={`day-${idx}`}
                  style={[styles.dayPill, active && styles.dayPillActive]}
                  onPress={() => setSelectedDate(day)}
                >
                  <Text style={[styles.dayLabel, active && styles.dayLabelActive]}>
                    {day.toLocaleDateString("tr-TR", { weekday: "short" }).toLocaleUpperCase("tr-TR")}
                  </Text>
                  <Text style={[styles.dayNumber, active && styles.dayNumberActive]}>
                    {day.getDate()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {hasTasks ? (
            <View style={styles.progressCard}>
              <View style={styles.progressCardTop}>
                <View>
                  <Text style={styles.progressTitle}>Günün İlerlemesi</Text>
                  <Text style={styles.progressHint}>
                    Bugün {Math.max(tasks.length - completedTaskCount, 0)} ödevin kaldı.
                  </Text>
                </View>
                <Text style={styles.progressValue}>%{taskProgress}</Text>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${taskProgress}%` }]} />
              </View>
            </View>
          ) : (
            <View style={styles.tasksEmptyCard}>
              <View style={styles.tasksEmptyIconWrap}>
                <MaterialIcons name="event-note" size={22} color={MAIN_COLOR} />
              </View>
              <Text style={styles.tasksEmptyTitle}>Bugün için ödev görünmüyor</Text>
              <Text style={styles.tasksEmptyText}>
                Yeni bir görev tanımlandığında burada sade bir liste halinde göreceksin.
              </Text>
            </View>
          )}

          {hasTasks ? (
            <View style={styles.taskSectionHeader}>
              <TurkishUppercaseText style={styles.taskSectionEyebrow}>Görev Listesi</TurkishUppercaseText>
              <TouchableOpacity
                onPress={() => setTaskGrouping((prev) => (prev === "liste" ? "psikolog" : "liste"))}
                style={[
                  styles.taskGroupingButton,
                  taskGrouping === "psikolog" && styles.taskGroupingButtonActive,
                ]}
              >
                <MaterialIcons
                  name={taskGrouping === "psikolog" ? "person" : "list"}
                  size={14}
                  color={taskGrouping === "psikolog" ? MAIN_COLOR : "#64748B"}
                />
                <Text
                  style={[
                    styles.taskGroupingText,
                    taskGrouping === "psikolog" && styles.taskGroupingTextActive,
                  ]}
                >
                  {taskGrouping === "psikolog" ? "Psikolog" : "Liste"}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {hasTasks ? (
            taskGrouping === "psikolog" ? (
            Object.entries(groupedTasks).map(([psychologist, list]) => (
              <View key={psychologist} style={styles.groupWrap}>
                <View style={styles.groupHeader}>
                  <View style={styles.groupAvatar}>
                    <MaterialIcons name="person" size={16} color={MAIN_COLOR} />
                  </View>
                  <Text style={styles.groupTitle}>{psychologist}</Text>
                  <View style={styles.groupCount}>
                    <Text style={styles.groupCountText}>
                      {list.filter((task) => task.completed).length}/{list.length}
                    </Text>
                  </View>
                </View>
                {list.map(renderTaskCard)}
              </View>
            ))
            ) : (
            tasks.map(renderTaskCard)
            )
          ) : null}

          {hasTasks ? (
            <View style={styles.quoteCard}>
              <MaterialIcons name="format-quote" size={36} color={MAIN_COLOR} style={{ marginBottom: 10 }} />
              <Text style={styles.quoteText}>
                {"Küçük adımlar zamanla büyük değişimler yaratır. Bugün kendin için yaptığın her şey değerli."}
              </Text>
              <Text style={styles.quoteAuthor}>— Duyona</Text>
            </View>
          ) : null}
        </ScrollView>
      )}

      <Modal
        visible={filterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeFilterModal}
      >
        <View style={styles.filterModalBackdrop}>
          <Pressable style={styles.filterModalBackdropPressable} onPress={closeFilterModal} />
          <Animated.View
            style={[
              styles.filterModalCard,
              {
                paddingBottom: 24 + Math.max(insets.bottom, 8),
                transform: [{ translateY: filterSheetTranslateY }],
              },
            ]}
          >
            <View style={styles.filterModalTopArea}>
              <View {...filterSheetPanResponder.panHandlers} style={styles.filterModalDragArea}>
                <View style={styles.filterModalHandle} />
              </View>
              <View style={styles.filterModalHeader}>
                <View>
                  <Text style={styles.filterModalTitle}>Filtrele</Text>
                  <Text style={styles.filterModalSubtitle}>
                    Psikolog listesini ihtiyacına göre daralt.
                  </Text>
                </View>
                <TouchableOpacity style={styles.filterModalClose} onPress={closeFilterModal}>
                  <MaterialIcons name="close" size={20} color="#64748B" />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.filterModalContent}
            >
              <TouchableOpacity
                activeOpacity={0.9}
                style={styles.filterOptionCard}
                onPress={() => setDraftIntroOnly((prev) => !prev)}
              >
                <View style={styles.filterOptionLeft}>
                  <View style={styles.filterIconWrap}>
                    <MaterialIcons
                      name="video-call"
                      size={18}
                      color={draftIntroOnly ? "#16A34A" : "#94A3B8"}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.filterOptionTitle}>Tanışma Görüşmesi</Text>
                    <Text style={styles.filterOptionText}>
                      Tanışma seansı sunan psikologları göster.
                    </Text>
                  </View>
                </View>
                <Switch
                  value={draftIntroOnly}
                  onValueChange={setDraftIntroOnly}
                  trackColor={{ false: "#E2E8F0", true: MAIN_COLOR }}
                  thumbColor="#FFFFFF"
                  ios_backgroundColor="#E2E8F0"
                />
              </TouchableOpacity>

              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Minimum Puan</Text>
                <View style={styles.filterRatingRow}>
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = draftMinRating >= star;
                    return (
                      <TouchableOpacity
                        key={star}
                        style={[styles.filterRatingChip, active && styles.filterRatingChipActive]}
                        onPress={() => setDraftMinRating((prev) => (prev === star ? 0 : star))}
                      >
                        <MaterialIcons
                          name="star"
                          size={18}
                          color={active ? "#F59E0B" : "#CBD5E1"}
                        />
                        <Text
                          style={[
                            styles.filterRatingChipText,
                            active && styles.filterRatingChipTextActive,
                          ]}
                        >
                          {star}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.filterSection}>
                <View style={styles.filterSectionRow}>
                  <Text style={styles.filterSectionTitle}>Maksimum Fiyat</Text>
                  <Text style={styles.filterPriceHint}>
                    {draftMaxPrice > 0 ? `₺${draftMaxPrice.toLocaleString("tr-TR")}` : "Tümü"}
                  </Text>
                </View>
                <View style={styles.filterAreaWrap}>
                  {PRICE_FILTER_OPTIONS.map((price) => {
                    const active = draftMaxPrice === price;
                    return (
                      <TouchableOpacity
                        key={price}
                        style={[styles.filterAreaChip, active && styles.filterAreaChipActive]}
                        onPress={() => setDraftMaxPrice((prev) => (prev === price ? 0 : price))}
                      >
                        <Text
                          style={[
                            styles.filterAreaChipText,
                            active && styles.filterAreaChipTextActive,
                          ]}
                        >
                          ₺{price.toLocaleString("tr-TR")}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Uzmanlık Alanları</Text>
                <View style={styles.filterAreaWrap}>
                  {serviceAreas.map((area) => {
                    const key = String(area.id);
                    const active = draftAreaIds.includes(key);
                    return (
                      <TouchableOpacity
                        key={key}
                        style={[styles.filterAreaChip, active && styles.filterAreaChipActive]}
                        onPress={() =>
                          setDraftAreaIds((prev) =>
                            prev.includes(key)
                              ? prev.filter((id) => id !== key)
                              : [...prev, key]
                          )
                        }
                      >
                        <Text
                          style={[
                            styles.filterAreaChipText,
                            active && styles.filterAreaChipTextActive,
                          ]}
                        >
                          {area.title || area.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.filterActionRow}>
                <TouchableOpacity style={styles.filterGhostButton} onPress={clearFilters}>
                  <Text style={styles.filterGhostButtonText}>Temizle</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.filterPrimaryButton} onPress={applyFilters}>
                  <Text style={styles.filterPrimaryButtonText}>Uygula</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>

      <Modal
        visible={reminderModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeTaskReminderModal}
      >
        <View style={styles.reminderModalBackdrop}>
          <View style={styles.reminderModalCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
            {(() => {
              const derivedMode = reminderTask ? getTaskReminderMode(reminderTask) : "daily";
              const timeValue = new Date(2026, 0, 1, reminderHour, reminderMinute, 0);
              return (
                <>
                  <View style={styles.reminderModalHeader}>
                    <View>
                      <Text style={styles.reminderModalTitle}>Hatırlatıcı Kur</Text>
                      <Text style={styles.reminderModalSubtitle} numberOfLines={1}>
                        {reminderTask?.title || "Ödev"}
                      </Text>
                    </View>
                    <TouchableOpacity style={styles.reminderCloseButton} onPress={closeTaskReminderModal}>
                      <MaterialIcons name="close" size={20} color="#64748B" />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.reminderModeInfo}>
                    <MaterialIcons
                      name={derivedMode === "weekly" ? "event-repeat" : "today"}
                      size={16}
                      color={MAIN_COLOR}
                    />
                    <Text style={styles.reminderModeInfoText}>
                      {derivedMode === "weekly" ? "Haftalık hatırlatıcı" : "Günlük hatırlatıcı"}
                    </Text>
                  </View>

                  <Text style={styles.reminderSectionLabel}>Saat Seç</Text>
                  <TouchableOpacity style={styles.reminderTimeButton} onPress={() => setShowTimePicker(true)}>
                    <MaterialIcons name="schedule" size={18} color={MAIN_COLOR} />
                    <Text style={styles.reminderTimeButtonText}>
                      {String(reminderHour).padStart(2, "0")}:{String(reminderMinute).padStart(2, "0")}
                    </Text>
                    <MaterialIcons name="keyboard-arrow-down" size={20} color="#64748B" />
                  </TouchableOpacity>

                  {showTimePicker ? (
                    <DateTimePicker
                      value={timeValue}
                      mode="time"
                      is24Hour
                      display={Platform.OS === "ios" ? "spinner" : "default"}
                      onChange={(event, date) => {
                        if (Platform.OS !== "ios") setShowTimePicker(false);
                        if (!date) return;
                        setReminderHour(date.getHours());
                        setReminderMinute(date.getMinutes());
                      }}
                    />
                  ) : null}

                  {derivedMode === "weekly" ? (
                    <>
                      <Text style={styles.reminderSectionLabel}>Gün Seç</Text>
                      <View style={styles.reminderDaysWrap}>
                        {REMINDER_DAY_OPTIONS.map((day) => {
                          const active = reminderDays.includes(day.key);
                          return (
                            <TouchableOpacity
                              key={day.key}
                              style={[styles.reminderDayPill, active && styles.reminderDayPillActive]}
                              onPress={() =>
                                setReminderDays((prev) =>
                                  prev.includes(day.key)
                                    ? prev.filter((item) => item !== day.key)
                                    : [...prev, day.key].sort((a, b) => a - b)
                                )
                              }
                            >
                              <Text style={[styles.reminderDayText, active && styles.reminderDayTextActive]}>
                                {day.label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </>
                  ) : null}

                  <View style={styles.reminderActions}>
                    <TouchableOpacity style={styles.reminderRemoveButton} onPress={closeTaskReminderModal}>
                      <Text style={styles.reminderRemoveText}>İptal</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.reminderSaveButton} onPress={saveTaskReminder}>
                      <Text style={styles.reminderSaveText}>Kaydet</Text>
                    </TouchableOpacity>
                  </View>
                </>
              );
            })()}
          </View>
        </View>
      </Modal>

      <AppAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        onClose={() => setAlert({ visible: false, title: "", message: "" })}
      />
      <Modal
        visible={cancelOfferConfirmVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCancelOfferConfirmVisible(false)}
      >
        <TouchableOpacity
          style={styles.confirmOverlay}
          activeOpacity={1}
          onPress={() => setCancelOfferConfirmVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.confirmCard}>
            <View style={styles.confirmIconWrap}>
              <MaterialIcons name="delete-outline" size={24} color="#DC2626" />
            </View>
            <Text style={styles.confirmTitle}>Emin misin?</Text>
            <Text style={styles.confirmText}>
              Aktif talebini kaldırırsan uzmanlardan yeni teklif alamazsın. Devam etmek istiyor musun?
            </Text>
            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={styles.confirmSecondaryBtn}
                onPress={() => setCancelOfferConfirmVisible(false)}
              >
                <Text style={styles.confirmSecondaryText}>Vazgeç</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmPrimaryBtn}
                onPress={async () => {
                  const complaintId = activeComplaint?.id;
                  setCancelOfferConfirmVisible(false);
                  await removeComplaint(complaintId);
                }}
              >
                <Text style={styles.confirmPrimaryText}>Evet, Kaldır</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG_COLOR,
  },
  sourceHeader: {
    backgroundColor: "#fff",
    paddingHorizontal: 16,
    paddingTop: 0,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF2F6",
  },
  sourceHeaderTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  sourceHeaderLeft: {
    flex: 1,
    justifyContent: "center",
  },
  sourceHeaderBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E4E6EC",
    backgroundColor: "#FFFFFF",
  },
  sourceHeaderCopy: {
    flex: 1,
  },
  sourceHeaderTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#121826",
  },
  sourceHeaderIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D8DDE7",
    alignItems: "center",
    justifyContent: "center",
  },
  sourceHeaderSpacer: {
    width: 36,
    height: 36,
  },
  sourceTabsOuter: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
  },
  sourceTabs: {
    flexDirection: "row",
    backgroundColor: "#F7F8FA",
    borderRadius: 18,
    padding: 4,
    gap: 4,
  },
  sourceTabItem: {
    flex: 1,
    minHeight: 38,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
  },
  sourceTabItemActive: {
    backgroundColor: "#000000",
  },
  sourceTabText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#7E8797",
  },
  sourceTabTextActive: {
    color: "#FFFFFF",
  },
  page: {
    flex: 1,
  },
  pageContent: {
    padding: 12,
    paddingBottom: 120,
  },
  searchBox: {
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E7ECF2",
  },
  searchInput: {
    marginLeft: 8,
    flex: 1,
    fontSize: 14,
    color: "#1F2937",
  },
  sectionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#202531",
  },
  filterButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E7ECF2",
  },
  filterButtonActive: {
    borderColor: `${MAIN_COLOR}55`,
    backgroundColor: `${MAIN_COLOR}10`,
  },
  filterBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: MAIN_COLOR,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBadgeText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "800",
  },
  filterModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.32)",
    justifyContent: "flex-end",
  },
  filterModalBackdropPressable: {
    ...StyleSheet.absoluteFill,
  },
  filterModalCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 24,
    maxHeight: "82%",
  },
  filterModalTopArea: {
    paddingTop: 2,
    paddingBottom: 6,
  },
  filterModalDragArea: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 2,
    paddingBottom: 10,
    marginTop: -4,
  },
  filterModalHandle: {
    width: 48,
    height: 5,
    borderRadius: 999,
    backgroundColor: "#D8DEE6",
    alignSelf: "center",
  },
  filterModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 14,
  },
  filterModalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1F2937",
  },
  filterModalSubtitle: {
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 4,
  },
  filterModalClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
  },
  filterModalContent: {
    paddingBottom: 12,
  },
  filterOptionCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#fff",
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  filterOptionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  filterIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
  },
  filterOptionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1E293B",
  },
  filterOptionText: {
    marginTop: 3,
    fontSize: 11,
    lineHeight: 16,
    color: "#94A3B8",
  },
  filterSection: {
    marginTop: 18,
  },
  filterSectionTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.4,
    marginBottom: 10,
  },
  filterSectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  filterPriceHint: {
    fontSize: 12,
    fontWeight: "700",
    color: MAIN_COLOR,
  },
  filterRatingRow: {
    flexDirection: "row",
    gap: 8,
  },
  filterRatingChip: {
    flex: 1,
    minWidth: 0,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  filterRatingChipActive: {
    borderColor: "#000000",
    backgroundColor: "#000000",
  },
  filterRatingChipText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#94A3B8",
  },
  filterRatingChipTextActive: {
    color: "#FFFFFF",
  },
  filterAreaWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  filterAreaChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
  },
  filterAreaChipActive: {
    backgroundColor: "#000000",
    borderColor: "#000000",
  },
  filterAreaChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  filterAreaChipTextActive: {
    color: "#fff",
  },
  filterActionRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 18,
    marginBottom: 8,
  },
  filterGhostButton: {
    flex: 1,
    height: 54,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
  },
  filterGhostButtonText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#64748B",
  },
  filterPrimaryButton: {
    flex: 1,
    height: 54,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: MAIN_COLOR,
    shadowColor: MAIN_COLOR,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 4,
  },
  filterPrimaryButtonText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#fff",
  },
  resultText: {
    fontSize: 11,
    color: "#8A93A5",
    marginBottom: 10,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#EEF2F6",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  avatarShell: {
    width: 68,
    height: 68,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EEF2F6",
  },
  avatar: {
    width: "100%",
    height: "100%",
    borderRadius: 18,
  },
  avatarFallback: {
    width: "100%",
    height: "100%",
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  avatarFallbackText: {
    fontSize: 20,
    fontWeight: "800",
    color: MAIN_COLOR,
  },
  cardInfo: {
    flex: 1,
  },
  nameRow: {
    gap: 4,
  },
  nameTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  name: {
    fontSize: 14,
    fontWeight: "800",
    color: "#1F2937",
    lineHeight: 18,
    flex: 1,
  },
  specialityTag: {
    color: "#667085",
    marginTop: 2,
    fontSize: 11,
    fontWeight: "600",
  },
  introRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
  },
  introRowText: {
    color: "#16A34A",
    fontSize: 10,
    fontWeight: "700",
  },
  ratingInline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  ratingInlineText: {
    fontSize: 11,
    fontWeight: "700",
    color: MAIN_COLOR,
  },
  cardFooterRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  priceBlock: {
    flex: 1,
    minWidth: 0,
  },
  priceLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: "#98A0AE",
  },
  priceValue: {
    marginTop: 2,
    fontSize: 16,
    fontWeight: "800",
    color: "#1F2937",
  },
  singleAppointmentButton: {
    backgroundColor: MAIN_COLOR,
    minHeight: 38,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  singleAppointmentText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 11,
  },
  input: {
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#E7D9D1",
    marginBottom: 10,
  },
  offerHero: {
    marginBottom: 12,
    borderRadius: 18,
    backgroundColor: "#FFF6F1",
    borderWidth: 1,
    borderColor: "#F7DED1",
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  offerHeroIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: MAIN_COLOR,
    alignItems: "center",
    justifyContent: "center",
  },
  offerHeroTextWrap: {
    flex: 1,
  },
  offerHeroTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#202531",
    marginBottom: 2,
  },
  offerHeroSubtitle: {
    fontSize: 11,
    lineHeight: 17,
    color: "#7C8595",
  },
  offerWaitingHero: {
    backgroundColor: "#FFF7F1",
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    marginBottom: 10,
  },
  offerWaitingHeroIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: MAIN_COLOR,
    alignItems: "center",
    justifyContent: "center",
  },
  offerWaitingHeroTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#202531",
    marginBottom: 2,
  },
  offerWaitingHeroSubtitle: {
    fontSize: 11,
    color: "#7C8595",
    lineHeight: 17,
  },
  offerWaitingStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F0D6C8",
  },
  offerWaitingStatusPillText: {
    fontSize: 11,
    fontWeight: "800",
    color: MAIN_COLOR,
  },
  offerWaitingStatsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
  },
  offerWaitingStatCard: {
    flex: 1,
    backgroundColor: "#FFF9F5",
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: "center",
  },
  offerWaitingStatValue: {
    fontSize: 22,
    fontWeight: "800",
    color: MAIN_COLOR,
  },
  offerWaitingStatLabel: {
    fontSize: 11,
    color: "#94A3B8",
    fontWeight: "700",
  },
  offerWaitingDetailCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: "#EEF2F6",
  },
  offerWaitingSummaryList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  offerWaitingSummaryItem: {
    flexDirection: "row",
    alignItems: "center",
    width: "48.8%",
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EEF2F6",
  },
  offerWaitingSummaryIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "#FFF1E8",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  offerWaitingSummaryTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  offerWaitingSummaryLabel: {
    fontSize: 10,
    color: "#94A3B8",
    fontWeight: "700",
  },
  offerWaitingSummaryValue: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: "700",
    color: "#1E293B",
  },
  offerWaitingDescription: {
    marginTop: 10,
    padding: 10,
    borderRadius: 14,
    backgroundColor: "#FFF9F5",
    borderWidth: 1,
    borderColor: "#F5E2D7",
  },
  offerWaitingDescriptionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 6,
  },
  offerWaitingDescriptionTitle: {
    fontSize: 11,
    fontWeight: "800",
    color: MAIN_COLOR,
  },
  offerWaitingDescriptionText: {
    fontSize: 13,
    color: "#475569",
    lineHeight: 20,
  },
  offerWaitingPrimaryBtn: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "#F0FDF4",
    borderWidth: 1.5,
    borderColor: "#86EFAC",
  },
  offerWaitingPrimaryText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#16A34A",
  },
  offerWaitingSecondaryBtn: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  offerWaitingSecondaryText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#DC2626",
  },
  offerStepperCard: {
    marginBottom: 12,
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#EEF2F6",
  },
  offerStepperCaption: {
    fontSize: 11,
    fontWeight: "700",
    color: MAIN_COLOR,
    marginBottom: 4,
  },
  offerStepperTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1E293B",
  },
  offerProgressTrack: {
    marginTop: 12,
    height: 6,
    borderRadius: 999,
    backgroundColor: "#F3F4F6",
    overflow: "hidden",
  },
  offerProgressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: MAIN_COLOR,
  },
  offerFormCard: {
    marginBottom: 14,
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#EEF2F6",
  },
  offerSectionHint: {
    fontSize: 12,
    lineHeight: 18,
    color: "#8A93A5",
    marginBottom: 12,
  },
  offerFormStep: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 14,
  },
  offerFormStepBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: MAIN_COLOR,
    alignItems: "center",
    justifyContent: "center",
  },
  offerFormStepBadgeText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#fff",
  },
  offerFormStepTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1E293B",
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  offerChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: "#F7F8FA",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
  },
  offerChipActive: {
    backgroundColor: MAIN_COLOR,
    borderColor: MAIN_COLOR,
  },
  offerChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
  },
  offerChipTextActive: {
    color: "#fff",
  },
  label: {
    fontSize: 14,
    fontWeight: "700",
    color: "#000",
    marginBottom: 6,
  },
  textarea: {
    height: 140,
    textAlignVertical: "top",
  },
  offerTextarea: {
    backgroundColor: BG_COLOR,
    borderColor: BG_COLOR,
    padding: 14,
    lineHeight: 22,
  },
  charCount: {
    fontSize: 11,
    marginTop: 4,
    textAlign: "right",
  },
  charCountError: {
    color: "#DC2626",
  },
  charCountSuccess: {
    color: "#16A34A",
  },
  infoCard: {
    backgroundColor: "#FFF6F1",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#F7DED1",
    marginBottom: 16,
  },
  infoText: {
    color: "#AE6D57",
    fontSize: 13,
  },
  budgetInputRow: {
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 46,
    borderWidth: 1,
    borderColor: "#E7ECF2",
    marginBottom: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  currency: {
    color: "#B26C58",
    fontWeight: "700",
  },
  budgetInput: {
    flex: 1,
    fontSize: 14,
    color: "#000",
  },
  helperText: {
    fontSize: 12,
    color: "#8A93A5",
    marginBottom: 14,
  },
  offerToggleRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  offerToggleBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: "#F7F8FA",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
  },
  offerToggleBtnActive: {
    backgroundColor: "#000000",
    borderColor: "#000000",
  },
  offerToggleText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#475569",
  },
  offerToggleTextActive: {
    color: "#FFFFFF",
  },
  privacyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 10,
    gap: 12,
  },
  privacyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#F7F8FA",
    alignItems: "center",
    justifyContent: "center",
  },
  privacyTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1E293B",
  },
  privacySub: {
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 2,
  },
  offerSummaryCard: {
    marginTop: 14,
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#EEF2F6",
    gap: 8,
  },
  offerSummaryTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: "#1E293B",
  },
  offerSummaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  offerSummaryLabel: {
    fontSize: 11,
    color: "#94A3B8",
    fontWeight: "700",
  },
  offerSummaryValue: {
    flex: 1,
    textAlign: "right",
    fontSize: 12,
    color: "#1E293B",
    fontWeight: "700",
  },
  offerStepActions: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  offerBackButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  offerBackButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
  },
  offerStepSpacer: {
    flex: 1,
  },
  offerNextButton: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: MAIN_COLOR,
  },
  offerNextButtonText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  offerSubmitButton: {
    backgroundColor: MAIN_COLOR,
    borderRadius: 14,
    minHeight: 44,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  offerSubmitButtonDisabled: {
    backgroundColor: "#E2E8F0",
  },
  offerSubmitText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 15,
  },
  offerFooterText: {
    fontSize: 12,
    color: "#94A3B8",
    textAlign: "center",
    marginTop: 10,
    marginBottom: 14,
  },
  offerListSection: {
    marginTop: 4,
  },
  offerRequestCard: {
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: "#EEF2F6",
  },
  offerRequestTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  offerRequestBadge: {
    backgroundColor: `${MAIN_COLOR}12`,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  offerRequestBadgeText: {
    color: MAIN_COLOR,
    fontSize: 12,
    fontWeight: "700",
  },
  offerRequestStatus: {
    color: "#64748B",
    fontSize: 12,
    fontWeight: "600",
  },
  offerRequestStatusActive: {
    color: "#15803D",
  },
  offerRequestTitle: {
    color: "#111827",
    fontSize: 16,
    fontWeight: "800",
  },
  offerRequestDesc: {
    color: "#475569",
    fontSize: 13,
  },
  offerRequestMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  offerRequestMetaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#F9F4F1",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  offerRequestMetaText: {
    color: "#475569",
    fontSize: 12,
    fontWeight: "600",
  },
  offerRequestBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  offerRequestInfo: {
    color: "#94A3B8",
    fontSize: 12,
    fontWeight: "600",
  },
  offerRequestAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  offerRequestActionText: {
    color: MAIN_COLOR,
    fontSize: 13,
    fontWeight: "700",
  },
  tasksHeader: {
    paddingTop: 0,
    marginBottom: 10,
  },
  tasksHeaderTop: {
    gap: 10,
  },
  tasksTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1F2937",
  },
  tasksSubtitle: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 18,
    color: "#8A93A5",
  },
  taskFrequencyTabs: {
    flexDirection: "row",
    gap: 4,
    backgroundColor: "#F7F8FA",
    padding: 4,
    borderRadius: 18,
  },
  taskFreqBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 14,
    alignItems: "center",
  },
  taskFreqBtnActive: {
    backgroundColor: MAIN_COLOR,
  },
  taskFreqText: {
    color: "#7E8797",
    fontWeight: "700",
  },
  taskFreqTextActive: {
    color: "#fff",
  },
  dayRow: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 12,
  },
  dayPill: {
    flex: 1,
    minWidth: 0,
    height: 74,
    borderRadius: 16,
    backgroundColor: "#F7F8FA",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 2,
  },
  dayPillActive: {
    backgroundColor: MAIN_COLOR,
  },
  dayLabel: {
    fontSize: 10,
    color: "#7E8797",
    fontWeight: "700",
    marginBottom: 5,
  },
  dayLabelActive: {
    color: "#fff",
  },
  dayNumber: {
    fontSize: 16,
    color: "#1F2937",
    fontWeight: "800",
  },
  dayNumberActive: {
    color: "#fff",
  },
  progressCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#EEF2F6",
  },
  progressCardTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 12,
  },
  progressTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1F2937",
  },
  progressValue: {
    fontSize: 18,
    fontWeight: "800",
    color: MAIN_COLOR,
  },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: "#F7E6DB",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: MAIN_COLOR,
  },
  progressHint: {
    fontSize: 12,
    color: "#8A93A5",
    marginTop: 4,
  },
  tasksEmptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    paddingVertical: 22,
    paddingHorizontal: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#EEF2F6",
    alignItems: "center",
   ...EMPTY_LAYOUT },
  tasksEmptyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#FFF1E8",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
   ...EMPTY_LAYOUT },
  tasksEmptyTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1F2937",
   ...EMPTY_TITLE },
  tasksEmptyText: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 18,
    color: "#8A93A5",
    textAlign: "center",
   ...EMPTY_DESCRIPTION },
  taskSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  taskSectionEyebrow: {
    fontSize: 12,
    fontWeight: "700",
    color: "#94A3B8",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  taskGroupingButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
  },
  taskGroupingButtonActive: {
    backgroundColor: `${MAIN_COLOR}15`,
  },
  taskGroupingText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
  },
  taskGroupingTextActive: {
    color: MAIN_COLOR,
  },
  groupWrap: {
    marginBottom: 12,
  },
  groupHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  groupAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: `${MAIN_COLOR}15`,
    alignItems: "center",
    justifyContent: "center",
  },
  groupTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1E293B",
  },
  groupCount: {
    backgroundColor: "#F7F8FA",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  groupCountText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
  },
  taskCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
    borderWidth: 1,
    borderColor: "#EEF2F6",
  },
  acceptedOfferCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#DDEFE2",
    gap: 10,
  },
  acceptedOfferTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  acceptedOfferIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 16,
    backgroundColor: "#ECFDF3",
    alignItems: "center",
    justifyContent: "center",
  },
  acceptedOfferHeaderContent: {
    flex: 1,
    gap: 7,
  },
  acceptedOfferBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "#ECFDF3",
  },
  acceptedOfferBadgeText: {
    color: "#15803D",
    fontSize: 11,
    fontWeight: "800",
  },
  acceptedOfferTitle: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "800",
    color: "#10231A",
  },
  acceptedOfferDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: "#5B6B63",
  },
  acceptedOfferMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  acceptedOfferMetaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#F8FAFC",
  },
  acceptedOfferMetaText: {
    color: "#475569",
    fontSize: 12,
    fontWeight: "700",
  },
  taskCardPending: {
    opacity: 1,
  },
  taskDone: {
    backgroundColor: "#FFF",
    borderWidth: 1,
    borderColor: `${MAIN_COLOR}1A`,
    opacity: 0.78,
  },
  taskRadioWrap: {
    width: 28,
    paddingTop: 2,
    alignItems: "center",
  },
  taskBody: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1F2937",
    marginBottom: 3,
  },
  taskTitleDone: {
    color: "#94A3B8",
    textDecorationLine: "line-through",
  },
  taskDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: "#6B7280",
  },
  taskDescDone: {
    color: "#CBD5E1",
    textDecorationLine: "line-through",
  },
  taskMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
    marginBottom: 8,
  },
  taskTypePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
  },
  taskTypePillText: {
    fontSize: 10,
    fontWeight: "700",
  },
  taskReminderPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
    backgroundColor: "#F1F5F9",
  },
  taskReminderPillActive: {
    backgroundColor: "#FEF3C7",
  },
  taskReminderText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#94A3B8",
  },
  taskReminderTextActive: {
    color: "#D97706",
  },
  taskPsychologistName: {
    fontSize: 11,
    color: "#94A3B8",
    fontWeight: "600",
  },
  taskStatusBadge: {
    backgroundColor: `${MAIN_COLOR}18`,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: "center",
  },
  taskStatusText: {
    fontSize: 11,
    fontWeight: "700",
    color: MAIN_COLOR,
  },
  taskChevron: {
    alignSelf: "center",
  },
  smallMuted: {
    fontSize: 11,
    color: "#8A93A5",
    marginTop: 4,
  },
  quoteCard: {
    marginTop: 24,
    padding: 24,
    borderRadius: 20,
    backgroundColor: "#FFF8F3",
    borderWidth: 1,
    borderColor: "#F7E6DB",
    alignItems: "center",
  },
  quoteText: {
    fontSize: 14,
    fontStyle: "italic",
    color: "#475569",
    textAlign: "center",
  },
  quoteAuthor: {
    marginTop: 14,
    fontWeight: "700",
    color: MAIN_COLOR,
  },
  reminderModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    justifyContent: "flex-end",
    padding: 0,

    paddingHorizontal: 0, paddingBottom: 0, alignItems: "stretch",
  },
  reminderModalCard: {
    backgroundColor: "#fff",
    borderRadius: 0,
    padding: 20,
    ...softShadow,

    width: "100%", maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0, shadowOpacity: 0, elevation: 0,
  },
  reminderModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  reminderModalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
  },
  reminderModalSubtitle: {
    marginTop: 4,
    fontSize: 13,
    color: "#64748B",
    fontWeight: "600",
    maxWidth: 230,
  },
  reminderCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
  },
  reminderModeInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    marginBottom: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: `${MAIN_COLOR}10`,
  },
  reminderModeInfoText: {
    fontSize: 12,
    fontWeight: "700",
    color: MAIN_COLOR,
  },
  reminderSectionLabel: {
    fontSize: 13,
    fontWeight: "800",
    color: "#334155",
    marginBottom: 10,
  },
  reminderTimeButton: {
    height: 54,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 18,
  },
  reminderTimeButtonText: {
    flex: 1,
    marginLeft: 10,
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  reminderDaysWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 18,
  },
  reminderDayPill: {
    width: 48,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  reminderDayPillActive: {
    backgroundColor: "#000000",
    borderColor: "#000000",
  },
  reminderDayText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#64748B",
  },
  reminderDayTextActive: {
    color: "#fff",
  },
  reminderActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 4,
  },
  reminderRemoveButton: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "#F8FAFC",
  },
  reminderRemoveText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#64748B",
  },
  reminderSaveButton: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: MAIN_COLOR,
  },
  reminderSaveText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#fff",
  },
  description: {
    marginTop: 12,
    color: "#555",
    lineHeight: 20,
  },
  subInfo: {
    color: "#7b5b52",
    fontSize: 12,
    marginTop: 6,
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    paddingHorizontal: 0,

    padding: 0, paddingBottom: 0,
  },
  confirmCard: {
    width: "100%",
    maxWidth: 560,
    backgroundColor: "#FFFFFF",
    borderRadius: 0,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 36,
    alignItems: "center",

    maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, marginBottom: 0, shadowOpacity: 0, elevation: 0,
  },
  confirmIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  confirmTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1E293B",
    marginBottom: 8,
  },
  confirmText: {
    fontSize: 14,
    lineHeight: 21,
    color: "#64748B",
    textAlign: "center",
    marginBottom: 16,
  },
  confirmActions: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
  },
  confirmSecondaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  confirmSecondaryText: {
    color: "#475569",
    fontWeight: "700",
  },
  confirmPrimaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: "#DC2626",
    alignItems: "center",
    justifyContent: "center",
  },
  confirmPrimaryText: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  emptyText: {
    textAlign: "center",
    marginTop: 24,
    color: "#8A93A5",
    fontSize: 13,
   ...EMPTY_DESCRIPTION },
});
