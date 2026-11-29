import {
  FaFacebookF,
  FaInstagram,
  FaLinkedinIn,
  FaPinterestP,
  FaTiktok,
  FaWhatsapp,
  FaXTwitter,
  FaYoutube,
} from "react-icons/fa6";
import type { IconType } from "react-icons";
import type { Brand } from "../../lib/editor/social";

const ICONS: Record<Brand, IconType> = {
  whatsapp: FaWhatsapp,
  instagram: FaInstagram,
  facebook: FaFacebookF,
  "x-twitter": FaXTwitter,
  linkedin: FaLinkedinIn,
  youtube: FaYoutube,
  pinterest: FaPinterestP,
  tiktok: FaTiktok,
};

export default function BrandIcon({
  brand,
  color,
  size = 16,
  badge = false,
}: {
  brand: Brand;
  color: string;
  size?: number;
  badge?: boolean;
}) {
  const Icon = ICONS[brand];
  if (!badge) {
    return <Icon size={size} style={{ color }} />;
  }
  return (
    <span
      className="inline-grid shrink-0 place-items-center rounded-lg text-white shadow-sm"
      style={{
        backgroundColor: color,
        width: Math.round(size * 1.9),
        height: Math.round(size * 1.9),
      }}
    >
      <Icon size={size} />
    </span>
  );
}
