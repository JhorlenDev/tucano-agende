export type PublicTenant = {
  name: string;
  slug: string;
  segment: string;
  description: string;
  logo: string | null;
  cover: string | null;
  primary_color: string;
  phone: string;
  whatsapp: string;
  instagram: string;
  facebook: string;
  tiktok: string;
  website: string;
  email: string;
  rating: { average: number | null; count: number };
  portfolio_count: number;
  address: string;
  timezone: string;
  accepting_bookings: boolean;
  business_hours: { weekday: number; start_time: string; end_time: string }[];
  booking: {
    slot_interval_minutes: number;
    max_days_ahead: number;
    min_advance_minutes: number;
    allow_any_professional: boolean;
    allow_customer_cancel: boolean;
    allow_customer_reschedule: boolean;
    cancellation_min_hours: number;
    notice: string;
    requires_confirmation: boolean;
    deposit: { percent: number; hold_minutes: number } | null;
  };
};

export type PublicService = {
  id: string;
  name: string;
  description: string;
  category: string | null;
  category_icon: string;
  price: string;
  duration_minutes: number;
  image: string | null;
  professional_ids: string[];
};

export type PublicPhoto = { id: string; image: string; caption: string; professional: string | null };

export type PublicReviews = {
  average: number | null;
  count: number;
  distribution: Record<"5" | "4" | "3" | "2" | "1", number>;
  results: { id: string; rating: number; comment: string; author: string; professional: string; services: string[]; created_at: string }[];
};

export type PublicProfessional = { id: string; name: string; specialties: string; photo: string | null };

export type PublicAppointment = {
  code: string;
  status: string;
  status_label: string;
  start_at: string;
  end_at: string;
  professional: string;
  professional_id: string;
  services: { id: string | null; name: string; price: string; duration_minutes: number }[];
  total: string;
  customer_name: string;
  customer_phone: string;
  tenant: { name: string; slug: string; address: string; phone: string };
  can_cancel: boolean;
  can_reschedule: boolean;
  change_deadline: string;
  can_review: boolean;
  review: { rating: number; comment: string } | null;
  deposit: PublicDeposit | null;
  token?: string;
};

export type PublicDeposit = {
  amount: string;
  status: "awaiting" | "reported" | "confirmed" | "expired" | "refund_pending" | "refunded" | "forfeited";
  status_label: string;
  due_at: string | null;
  balance: string;
  refund_hours: number;
  pix?: { code: string; holder: string; key_type: string };
};

/** Credenciais de agendamentos feitos neste aparelho (token de gerenciamento). */
export type SavedBooking = { code: string; token: string; start_at: string };

const key = (slug: string) => `ta.bookings.${slug}`;

export function savedBookings(slug: string): SavedBooking[] {
  if (typeof window === "undefined") return [];
  try {
    const list = JSON.parse(window.localStorage.getItem(key(slug)) ?? "[]") as SavedBooking[];
    return list.filter((b) => new Date(b.start_at).getTime() > Date.now() - 86400000);
  } catch {
    return [];
  }
}

export function saveBooking(slug: string, b: SavedBooking) {
  const list = savedBookings(slug).filter((x) => x.code !== b.code);
  window.localStorage.setItem(key(slug), JSON.stringify([b, ...list].slice(0, 10)));
}

export function tokenFor(slug: string, code: string): string | null {
  return savedBookings(slug).find((b) => b.code === code.toUpperCase())?.token ?? null;
}
