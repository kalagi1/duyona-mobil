export type TabKey = "Senin için" | "Takip" | "Gündem";

export type StoryItem = {
  id: string;
  name: string;
  label?: string;
  image: string;
  alt: string;
  isOwn?: boolean;
  isLive?: boolean;
};

export type ReactionCounts = {
  likes: number;
  comments: number;
  reposts: number;
  saves: number;
};

export type TextPost = {
  id: string;
  type: "text";
  author: string;
  role: string;
  image: string;
  alt: string;
  verified?: boolean;
  following?: boolean;
  time: string;
  content: string;
  hashtags: string[];
  reactions: ReactionCounts;
};

export type AudioPost = {
  id: string;
  type: "audio";
  author: string;
  role: string;
  image: string;
  alt: string;
  time: string;
  caption: string;
  duration: string;
  reactions: ReactionCounts;
};

export type PromoPost = {
  id: string;
  type: "promo";
  title: string;
  description: string;
  cta: string;
  image: string;
  alt: string;
};

export type LivePost = {
  id: string;
  type: "live";
  title: string;
  subtitle: string;
  liveCount: string;
  participants: Array<{
    id: string;
    name: string;
    image: string;
    alt: string;
  }>;
};

export type AppointmentPost = {
  id: string;
  type: "appointment";
  title: string;
  therapist: string;
  time: string;
  note: string;
};

export type FeedPost =
  | TextPost
  | AudioPost
  | PromoPost
  | LivePost
  | AppointmentPost;

export const stories: StoryItem[] = [
  {
    id: "my-story",
    name: "Hikayem",
    label: "+",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_1.png",
    alt: "female therapist portrait",
    isOwn: true,
  },
  {
    id: "dr-arzu",
    name: "Dr. Arzu",
    label: "LIVE",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_1.png",
    alt: "female therapist portrait",
    isLive: true,
  },
  {
    id: "deniz",
    name: "Deniz",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_3.png",
    alt: "community group sharing session",
  },
  {
    id: "community",
    name: "Topluluk",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_5.png",
    alt: "cozy therapy workspace",
  },
  {
    id: "explore",
    name: "Keşfet",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_2.png",
    alt: "abstract smoky terracotta background",
  },
];

export const tabs: TabKey[] = ["Senin için", "Takip", "Gündem"];

export const quickShares = ["Ses Kaydı", "Düşünce", "Şiir", "Kitap Notu"];

export const feedPosts: FeedPost[] = [
  {
    id: "post-1",
    type: "text",
    author: "Dr. Arzu Demir",
    role: "Terapist",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_1.png",
    alt: "female therapist portrait",
    verified: true,
    following: false,
    time: "14 dk",
    content:
      "Bazen duygunun ağırlığını hafifletmek için onu çözmek değil, önce duyulduğunu hissettirmek gerekir. Bu akşam kendinize daha yumuşak bir cümle kurmayı deneyin.",
    hashtags: ["#özşefkat", "#akşamyazısı", "#duygusaldenge"],
    reactions: {
      likes: 284,
      comments: 32,
      reposts: 14,
      saves: 91,
    },
  },
  {
    id: "post-2",
    type: "audio",
    author: "Deniz",
    role: "Sesli paylaşım",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_3.png",
    alt: "community group sharing session",
    time: "29 dk",
    caption:
      "Bugün biraz yoruldum ama sesimi bırakmak iyi geldi. Belki dinleyen birine de iyi gelir.",
    duration: "02:18",
    reactions: {
      likes: 148,
      comments: 19,
      reposts: 8,
      saves: 41,
    },
  },
  {
    id: "post-3",
    type: "promo",
    title: "Gölge Sohbet",
    description:
      "İsmini vermeden paylaş. Yargısız, güvenli ve yumuşak bir alan içinde duygunu bırak.",
    cta: "Anonim olarak paylaş",
    image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_2.png",
    alt: "abstract smoky terracotta background",
  },
  {
    id: "post-4",
    type: "live",
    title: "Akşam Paylaşım Çemberi",
    subtitle: "Topluluk Canlı",
    liveCount: "126 canlı",
    participants: [
      {
        id: "p1",
        name: "Arzu",
        image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_1.png",
        alt: "female therapist portrait",
      },
      {
        id: "p2",
        name: "Deniz",
        image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_3.png",
        alt: "community group sharing session",
      },
      {
        id: "p3",
        name: "Melis",
        image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_5.png",
        alt: "cozy therapy workspace",
      },
      {
        id: "p4",
        name: "Arel",
        image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_2.png",
        alt: "abstract smoky terracotta background",
      },
      {
        id: "p5",
        name: "Ece",
        image: "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_1.png",
        alt: "female therapist portrait",
      },
    ],
  },
  {
    id: "post-5",
    type: "appointment",
    title: "Yaklaşan görüşme",
    therapist: "Dr. Arzu Demir",
    time: "Yarın 20:30",
    note: "Haftalık bireysel seans",
  },
];
