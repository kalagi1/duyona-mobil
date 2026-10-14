import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  MagnifyingGlass,
  PencilSimpleLine,
  DotsThreeVertical,
  Check,
  Checks,
  Smiley,
  PaperPlaneTilt,
  Microphone,
  ImageSquare,
  Phone,
  VideoCamera,
} from "@phosphor-icons/react";

/* ── Types ── */
type DMConversation = {
  id: string;
  name: string;
  avatar: string;
  lastMessage: string;
  time: string;
  unread: number;
  online: boolean;
  verified?: boolean;
  delivered?: "sent" | "delivered" | "read";
};

type DMMessage = {
  id: string;
  text: string;
  mine: boolean;
  time: string;
  status?: "sent" | "delivered" | "read";
};

/* ── Data ── */
const conversations: DMConversation[] = [
  {
    id: "1",
    name: "Dr. Arzu Yılmaz",
    avatar: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_3.png",
    lastMessage: "Yarınki seansımızı onayladım 🙏",
    time: "14:32",
    unread: 2,
    online: true,
    verified: true,
    delivered: "read",
  },
  {
    id: "2",
    name: "Selin Kaya",
    avatar: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_4.png",
    lastMessage: "O şiiri bana da atabilir misin?",
    time: "12:08",
    unread: 1,
    online: true,
    delivered: "delivered",
  },
  {
    id: "3",
    name: "Mert Aydın",
    avatar: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_5.png",
    lastMessage: "Bugün nasılsın? 💙",
    time: "Dün",
    unread: 0,
    online: false,
    delivered: "read",
  },
  {
    id: "4",
    name: "Zeynep Demir",
    avatar: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_6.png",
    lastMessage: "Meditation grubuna geldin mi?",
    time: "Dün",
    unread: 0,
    online: false,
    delivered: "read",
  },
  {
    id: "5",
    name: "Emre Çelik",
    avatar: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_7.png",
    lastMessage: "Harika bir grup seansıydı 🌿",
    time: "Pzt",
    unread: 0,
    online: true,
    delivered: "read",
  },
  {
    id: "6",
    name: "Nisan Aksoy",
    avatar: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_8.png",
    lastMessage: "Teşekkürler, çok iyi hissettirdin 🤍",
    time: "Pzt",
    unread: 0,
    online: false,
    delivered: "read",
  },
];

const mockMessages: DMMessage[] = [
  {
    id: "m1",
    text: "Merhaba! Nasıl hissediyorsun bugün?",
    mine: false,
    time: "14:00",
  },
  {
    id: "m2",
    text: "Biraz yorgun ama iyiyim, teşekkürler 🙏",
    mine: true,
    time: "14:02",
    status: "read",
  },
  {
    id: "m3",
    text: "Yarınki seansımız saat 15:00&#39;te. Hazır olabilir misin?",
    mine: false,
    time: "14:15",
  },
  {
    id: "m4",
    text: "Evet, tam vakitli olacağım!",
    mine: true,
    time: "14:18",
    status: "read",
  },
  {
    id: "m5",
    text: "Yarınki seansımızı onayladım, görüşürüz 🙏",
    mine: false,
    time: "14:32",
  },
];

/* ── StatusIcon ── */
function StatusIcon({ status }: { status?: "sent" | "delivered" | "read" }) {
  if (!status) return null;
  if (status === "sent")
    return <Check size={13} style={{ color: "hsl(220,8%,62%)" }} />;
  if (status === "delivered")
    return <Checks size={13} style={{ color: "hsl(220,8%,62%)" }} />;
  return <Checks size={13} style={{ color: "hsl(17,68%,52%)" }} />;
}

/* ── Status bar (same as Topbar) ── */
function DMStatusBar() {
  return (
    <div className="status-bar select-none">
      <span>9:41</span>
      <div className="flex items-center gap-1.5">
        <svg width="16" height="11" viewBox="0 0 16 11" fill="none">
          <rect x="0" y="7" width="3" height="4" rx="1" fill="currentColor" />
          <rect
            x="4.5"
            y="4.5"
            width="3"
            height="6.5"
            rx="1"
            fill="currentColor"
          />
          <rect x="9" y="2" width="3" height="9" rx="1" fill="currentColor" />
          <rect
            x="13.5"
            y="0"
            width="2.5"
            height="11"
            rx="1"
            fill="currentColor"
            opacity="0.3"
          />
        </svg>
        <svg width="16" height="11" viewBox="0 0 16 11" fill="none">
          <path
            d="M8 8.5C8.83 8.5 9.5 9.17 9.5 10S8.83 11.5 8 11.5 6.5 10.83 6.5 10 7.17 8.5 8 8.5Z"
            fill="currentColor"
          />
          <path
            d="M4.34 6.34A5.23 5.23 0 018 4.75c1.43 0 2.73.57 3.66 1.59l1.06-1.06A6.73 6.73 0 008 3.25a6.73 6.73 0 00-4.72 2.03l1.06 1.06Z"
            fill="currentColor"
            opacity="0.5"
          />
          <path
            d="M1.17 3.17A9.41 9.41 0 018 0c2.59 0 4.94 1.05 6.64 2.75l.96-.97A10.91 10.91 0 008-1.5C4.4-1.5 1.14-.04-.79 2.2l1.96.97Z"
            fill="currentColor"
            opacity="0.3"
          />
        </svg>
        <svg width="25" height="12" viewBox="0 0 25 12" fill="none">
          <rect
            x="0.5"
            y="0.5"
            width="21"
            height="11"
            rx="3.5"
            stroke="currentColor"
            strokeOpacity="0.35"
          />
          <rect x="2" y="2" width="17" height="8" rx="2" fill="currentColor" />
          <path
            d="M23 4v4a2 2 0 000-4Z"
            fill="currentColor"
            fillOpacity="0.4"
          />
        </svg>
      </div>
    </div>
  );
}

/* ── Chat Detail Screen ── */
function ChatDetail({
  conv,
  onBack,
}: {
  conv: DMConversation;
  onBack: () => void;
}) {
  const [messages, setMessages] = useState<DMMessage[]>(mockMessages);
  const [input, setInput] = useState("");

  function sendMessage() {
    const trimmed = input.trim();
    if (!trimmed) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `m${Date.now()}`,
        text: trimmed,
        mine: true,
        time: new Date().toLocaleTimeString("tr-TR", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        status: "sent",
      },
    ]);
    setInput("");
  }

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Status bar */}
      <DMStatusBar />

      {/* Header — topbar style */}
      <div
        className="flex items-center gap-3 px-4 py-2.5 border-b border-neutral-100 bg-white"
        style={{ minHeight: 56 }}
      >
        <button
          type="button"
          onClick={onBack}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-neutral-100 transition"
        >
          <ArrowLeft size={22} style={{ color: "hsl(220,12%,20%)" }} />
        </button>

        {/* Avatar + name */}
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
        >
          <div className="relative flex-shrink-0">
            <img
              src={conv.avatar}
              alt={conv.name}
              className="h-9 w-9 rounded-full object-cover border border-neutral-100"
            />
            {conv.online && (
              <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-green-400" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-neutral-900 leading-snug truncate">
              {conv.name}
            </p>
            <p
              className="text-[11px] font-medium mt-0.5"
              style={{
                color: conv.online ? "hsl(152,50%,44%)" : "hsl(220,8%,56%)",
              }}
            >
              {conv.online ? "Çevrimiçi" : "Son görülme: bugün"}
            </p>
          </div>
        </button>

        {/* Right actions — same pill style as topbar */}
        <div className="flex items-center gap-0.5 border border-neutral-200 rounded-full px-2 py-1">
          <button
            type="button"
            aria-label="Sesli Arama"
            className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-neutral-100 transition text-neutral-600"
          >
            <Phone size={20} weight="regular" />
          </button>
          <button
            type="button"
            aria-label="Görüntülü Arama"
            className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-neutral-100 transition text-neutral-600"
          >
            <VideoCamera size={20} weight="regular" />
          </button>
          <button
            type="button"
            aria-label="Daha Fazla"
            className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-neutral-100 transition text-neutral-600"
          >
            <DotsThreeVertical size={20} weight="regular" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div
        className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2"
        style={{ scrollbarWidth: "none", background: "hsl(220,14%,98%)" }}
      >
        <div className="flex justify-center my-1">
          <span className="text-[11px] font-medium text-neutral-400 bg-neutral-100 rounded-full px-3 py-1">
            Bugün
          </span>
        </div>
        {messages.map((msg) => (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className={`flex ${msg.mine ? "justify-end" : "justify-start"}`}
          >
            <div className="max-w-[76%]">
              <div
                className="rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed"
                style={
                  msg.mine
                    ? {
                        background: "hsl(17,68%,52%)",
                        color: "#fff",
                        borderBottomRightRadius: 6,
                      }
                    : {
                        background: "#fff",
                        color: "hsl(220,12%,12%)",
                        border: "1px solid hsl(220,12%,91%)",
                        borderBottomLeftRadius: 6,
                      }
                }
              >
                {msg.text}
              </div>
              <div
                className={`flex items-center gap-1 mt-0.5 ${msg.mine ? "justify-end" : "justify-start"}`}
              >
                <span className="text-[11px] text-neutral-400">{msg.time}</span>
                {msg.mine && <StatusIcon status={msg.status} />}
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Input bar */}
      <div
        className="px-4 py-3 border-t border-neutral-100 bg-white flex items-end gap-2"
        style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}
      >
        <button
          type="button"
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full hover:bg-neutral-100 transition"
        >
          <ImageSquare size={22} style={{ color: "hsl(220,8%,56%)" }} />
        </button>
        <div
          className="flex flex-1 items-end gap-2 rounded-2xl px-3 py-2"
          style={{
            background: "hsl(220,12%,96%)",
            border: "1px solid hsl(220,12%,91%)",
          }}
        >
          <textarea
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 100)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Mesaj yaz..."
            rows={1}
            className="flex-1 resize-none bg-transparent text-[14px] text-neutral-800 placeholder-neutral-400 outline-none leading-relaxed"
            style={{ maxHeight: 100, fontFamily: "var(--font-sans)" }}
          />
          <button type="button" className="flex-shrink-0 mb-0.5">
            <Smiley size={20} style={{ color: "hsl(220,8%,56%)" }} />
          </button>
        </div>
        <motion.button
          type="button"
          onClick={sendMessage}
          whileTap={{ scale: 0.9 }}
          className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-white transition"
          style={{
            background: input.trim() ? "hsl(17,68%,52%)" : "hsl(220,10%,86%)",
            boxShadow: input.trim()
              ? "0 4px 14px rgba(205,94,60,0.32)"
              : "none",
          }}
        >
          {input.trim() ? (
            <PaperPlaneTilt size={18} weight="fill" />
          ) : (
            <Microphone
              size={18}
              weight="fill"
              style={{ color: "hsl(220,8%,52%)" }}
            />
          )}
        </motion.button>
      </div>
    </div>
  );
}

/* ── DM Screen (list) ── */
export function DMScreen({ onClose }: { onClose: () => void }) {
  const [search, setSearch] = useState("");
  const [activeConv, setActiveConv] = useState<DMConversation | null>(null);

  const filtered = conversations.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase()),
  );

  const onlineConvs = conversations.filter((c) => c.online);
  const totalUnread = conversations.reduce((s, c) => s + c.unread, 0);

  return (
    <div className="flex flex-col h-full bg-white">
      <AnimatePresence mode="wait">
        {activeConv ? (
          <motion.div
            key="chat"
            initial={{ x: "100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
            className="flex flex-col h-full"
          >
            <ChatDetail conv={activeConv} onBack={() => setActiveConv(null)} />
          </motion.div>
        ) : (
          <motion.div
            key="list"
            initial={{ x: "-100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "-100%", opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
            className="flex flex-col h-full"
          >
            {/* Status bar — same as homepage */}
            <DMStatusBar />

            {/* Header row — mirrors Topbar layout */}
            <div className="flex items-center justify-between px-5 py-2 border-b border-neutral-100">
              {/* Left: back + title */}
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-neutral-100 transition"
                >
                  <ArrowLeft size={22} style={{ color: "hsl(220,12%,20%)" }} />
                </button>
                <div>
                  <h1
                    className="text-[15px] font-semibold text-neutral-900 leading-snug"
                    style={{ fontFamily: "var(--font-sans)" }}
                  >
                    Mesajlar
                  </h1>
                  {totalUnread > 0 && (
                    <p
                      className="text-[11px] font-medium"
                      style={{ color: "hsl(17,68%,52%)" }}
                    >
                      {totalUnread} okunmamış
                    </p>
                  )}
                </div>
              </div>

              {/* Right: search only — same pill as topbar */}
              <div className="flex items-center border border-neutral-200 rounded-full px-2.5 py-1.5">
                <button
                  type="button"
                  aria-label="Ara"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 transition"
                >
                  <MagnifyingGlass size={22} weight="regular" />
                </button>
              </div>
            </div>

            {/* Search bar */}
            <div className="px-4 pt-3 pb-2">
              <div
                className="flex items-center gap-2 rounded-2xl px-3 py-2.5"
                style={{
                  background: "hsl(220,12%,96%)",
                  border: "1px solid hsl(220,12%,91%)",
                }}
              >
                <MagnifyingGlass
                  size={16}
                  style={{ color: "hsl(220,8%,56%)", flexShrink: 0 }}
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Kişi veya mesaj ara..."
                  className="flex-1 bg-transparent text-[14px] text-neutral-800 placeholder-neutral-400 outline-none"
                  style={{ fontFamily: "var(--font-sans)" }}
                />
              </div>
            </div>

            {/* Section label */}
            <div className="px-5 mb-1">
              <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-400">
                Tüm Mesajlar
              </p>
            </div>

            {/* Conversation list */}
            <div
              className="flex-1 overflow-y-auto"
              style={{ scrollbarWidth: "none" }}
            >
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 gap-2">
                  <span className="text-3xl">💬</span>
                  <p className="text-[14px] text-neutral-400">
                    Sonuç bulunamadı
                  </p>
                </div>
              ) : (
                filtered.map((conv, i) => (
                  <motion.button
                    key={conv.id}
                    type="button"
                    onClick={() => setActiveConv(conv)}
                    whileTap={{ scale: 0.985 }}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04, duration: 0.2 }}
                    className="flex w-full items-center gap-3 px-5 py-3.5 hover:bg-neutral-50 transition text-left border-b border-neutral-50"
                  >
                    {/* Avatar with ring if unread */}
                    <div className="relative flex-shrink-0">
                      {conv.unread > 0 ? (
                        <div
                          className="rounded-full p-[2.5px]"
                          style={{
                            background:
                              "linear-gradient(135deg, hsl(17,68%,52%), hsl(36,78%,54%))",
                          }}
                        >
                          <div className="rounded-full p-[2px] bg-white">
                            <img
                              src={conv.avatar}
                              alt={conv.name}
                              className="h-12 w-12 rounded-full object-cover"
                            />
                          </div>
                        </div>
                      ) : (
                        <img
                          src={conv.avatar}
                          alt={conv.name}
                          className="h-[52px] w-[52px] rounded-full object-cover border border-neutral-100"
                        />
                      )}
                      {conv.online && (
                        <span className="absolute bottom-0.5 right-0.5 h-3 w-3 rounded-full border-2 border-white bg-green-400" />
                      )}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-0.5">
                        <span
                          className="text-[14px] leading-snug truncate"
                          style={{
                            fontWeight: conv.unread > 0 ? 700 : 600,
                            color: "hsl(220,12%,10%)",
                          }}
                        >
                          {conv.name}
                        </span>
                        <span
                          className="text-[11px] ml-2 flex-shrink-0"
                          style={{
                            color:
                              conv.unread > 0
                                ? "hsl(17,68%,52%)"
                                : "hsl(220,8%,56%)",
                            fontWeight: conv.unread > 0 ? 700 : 400,
                          }}
                        >
                          {conv.time}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className="text-[13px] truncate"
                          style={{
                            color:
                              conv.unread > 0
                                ? "hsl(220,12%,14%)"
                                : "hsl(220,8%,56%)",
                            fontWeight: conv.unread > 0 ? 500 : 400,
                          }}
                        >
                          {conv.lastMessage}
                        </p>
                        {conv.unread > 0 ? (
                          <span
                            className="flex-shrink-0 h-5 min-w-[20px] flex items-center justify-center rounded-full text-[11px] font-bold text-white px-1.5"
                            style={{ background: "hsl(17,68%,52%)" }}
                          >
                            {conv.unread}
                          </span>
                        ) : (
                          <StatusIcon status={conv.delivered} />
                        )}
                      </div>
                    </div>
                  </motion.button>
                ))
              )}
              <div className="h-6" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
