export type CropSize = { label: string; w?: number; h?: number };

export type Brand =
  | "whatsapp"
  | "instagram"
  | "facebook"
  | "x-twitter"
  | "linkedin"
  | "youtube"
  | "pinterest"
  | "tiktok";

export type Platform = {
  brand: Brand;
  name: string;
  color: string;
  sizes: CropSize[];
};

export const PLATFORMS: Platform[] = [
  {
    brand: "whatsapp",
    name: "WhatsApp",
    color: "#25D366",
    sizes: [
      { label: "Profile photo", w: 640, h: 640 },
      { label: "Status", w: 1080, h: 1920 },
    ],
  },
  {
    brand: "instagram",
    name: "Instagram",
    color: "#E4405F",
    sizes: [
      { label: "Profile photo", w: 320, h: 320 },
      { label: "Square post", w: 1080, h: 1080 },
      { label: "Portrait post", w: 1080, h: 1350 },
      { label: "Story / Reel", w: 1080, h: 1920 },
    ],
  },
  {
    brand: "facebook",
    name: "Facebook",
    color: "#1877F2",
    sizes: [
      { label: "Profile photo", w: 720, h: 720 },
      { label: "Cover photo", w: 1702, h: 630 },
      { label: "Post", w: 1200, h: 630 },
      { label: "Story", w: 1080, h: 1920 },
    ],
  },
  {
    brand: "x-twitter",
    name: "X (Twitter)",
    color: "#000000",
    sizes: [
      { label: "Profile photo", w: 400, h: 400 },
      { label: "Header", w: 1500, h: 500 },
      { label: "Post", w: 1600, h: 900 },
    ],
  },
  {
    brand: "linkedin",
    name: "LinkedIn",
    color: "#0A66C2",
    sizes: [
      { label: "Profile photo", w: 400, h: 400 },
      { label: "Banner", w: 1584, h: 396 },
      { label: "Post", w: 1200, h: 627 },
    ],
  },
  {
    brand: "youtube",
    name: "YouTube",
    color: "#FF0000",
    sizes: [
      { label: "Profile photo", w: 800, h: 800 },
      { label: "Thumbnail", w: 1280, h: 720 },
      { label: "Channel banner", w: 2560, h: 1440 },
    ],
  },
  {
    brand: "pinterest",
    name: "Pinterest",
    color: "#E60023",
    sizes: [
      { label: "Pin", w: 1000, h: 1500 },
      { label: "Square pin", w: 1000, h: 1000 },
    ],
  },
  {
    brand: "tiktok",
    name: "TikTok",
    color: "#000000",
    sizes: [
      { label: "Profile photo", w: 400, h: 400 },
      { label: "Video cover", w: 1080, h: 1920 },
    ],
  },
];

export const BASIC_SIZES: (CropSize & { icon: string })[] = [
  { label: "Free", icon: "crop" },
  { label: "Square", w: 1080, h: 1080, icon: "square" },
  { label: "4:5", w: 1080, h: 1350, icon: "rectangle-vertical" },
  { label: "16:9", w: 1920, h: 1080, icon: "rectangle-horizontal" },
  { label: "9:16", w: 1080, h: 1920, icon: "smartphone" },
];

export type SocialPreset = { platform: Platform; size: CropSize };

const pick = (brand: Brand, label: string): SocialPreset => {
  const platform = PLATFORMS.find(p => p.brand === brand)!;
  return { platform, size: platform.sizes.find(s => s.label === label)! };
};

export const FEATURED: SocialPreset[] = [
  pick("whatsapp", "Profile photo"),
  pick("whatsapp", "Status"),
  pick("instagram", "Square post"),
  pick("instagram", "Story / Reel"),
  pick("facebook", "Profile photo"),
  pick("facebook", "Cover photo"),
  pick("youtube", "Thumbnail"),
  pick("linkedin", "Banner"),
  pick("x-twitter", "Header"),
  pick("pinterest", "Pin"),
];

export function presetQuery(size: CropSize, platformName?: string): string {
  const params = new URLSearchParams();
  params.set("tool", "crop");
  params.set("label", platformName ? `${platformName} ${size.label}` : size.label);
  if (size.w && size.h) {
    params.set("w", String(size.w));
    params.set("h", String(size.h));
  }
  return params.toString();
}
