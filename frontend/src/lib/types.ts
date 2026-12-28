export type Role = "owner" | "professional" | "receptionist";

export type Tenant = {
  id: string;
  name: string;
  slug: string;
  segment: string;
  segment_label: string;
  operation_mode: "solo" | "team";
  description: string;
  logo: string | null;
  cover: string | null;
  primary_color: string;
  phone: string;
  whatsapp: string;
  facebook: string;
  tiktok: string;
  website: string;
  email: string;
  instagram: string;
  address_line: string;
  address_city: string;
  address_state: string;
  address_zip: string;
  timezone: string;
  public_page_enabled: boolean;
  onboarding_completed: boolean;
  public_url: string;
};

export type SubscriptionSummary = {
  status: "trialing" | "active" | "past_due" | "suspended" | "cancelled";
  status_label: string;
  plan: string;
  plan_slug: string;
  features: Record<string, boolean>;
  max_professionals: number;
  due_at: string | null;
  grace_ends_at: string | null;
  read_only: boolean;
};

export type Session = {
  user: { id: string; email: string; full_name: string; phone: string; is_platform_admin: boolean };
  memberships: { id: string; role: Role; tenant_id: string; tenant_name: string; tenant_slug: string }[];
  active: null | {
    membership_id: string;
    role: Role;
    permissions: string[];
    tenant: Tenant;
    professional_id: string | null;
    subscription: SubscriptionSummary | null;
  };
};

export type Service = {
  id: string;
  name: string;
  description: string;
  price: string;
  duration_minutes: number;
  buffer_before_minutes: number;
  buffer_after_minutes: number;
  image: string | null;
  category_id: string | null;
  category_name: string | null;
  professional_ids: string[];
  is_active: boolean;
  online_booking: boolean;
  sort_order: number;
};

export type Category = { id: string; name: string; icon: string; sort_order: number };

export type Professional = {
  id: string;
  name: string;
  display_name: string;
  public_name: string;
  photo: string | null;
  phone: string;
  email: string;
  specialties: string;
  bio: string;
  commission_type: "none" | "percent" | "fixed";
  commission_value: string;
  is_active: boolean;
  accepts_online_booking: boolean;
  sort_order: number;
  service_ids: string[];
  has_login: boolean;
};

export type Customer = {
  id: string;
  name: string;
  phone: string;
  email: string;
  birthday: string | null;
  notes: string;
  marketing_opt_in: boolean;
  created_at: string;
  total_spent: string | null;
  visits: number | null;
  no_shows: number | null;
  cancellations: number | null;
  last_visit: string | null;
  next_visit: string | null;
  anonymized_at: string | null;
};

export type AppointmentStatus = "pending" | "confirmed" | "waiting" | "in_progress" | "completed" | "no_show" | "cancelled";
export type PaymentStatus = "pending" | "partial" | "paid" | "refunded";
export type AppointmentAction = "confirm" | "check_in" | "start" | "finish" | "no_show" | "cancel" | "reschedule" | "confirm_deposit" | "settle_deposit";

export type Payment = {
  id: string;
  method: string;
  method_label: string;
  amount: string;
  status: "confirmed" | "refunded";
  paid_at: string;
  notes: string;
  received_by_name: string | null;
  refunded_at: string | null;
  refund_reason: string;
};

export type Appointment = {
  id: string;
  code: string;
  start_at: string;
  end_at: string;
  status: AppointmentStatus;
  status_label: string;
  payment_status: PaymentStatus;
  payment_status_label: string;
  source: "online" | "panel";
  customer: { id: string; name: string; phone: string };
  professional: { id: string; name: string };
  services: string[];
  duration_minutes: number;
  subtotal: string;
  discount: string;
  surcharge: string;
  total: string;
  amount_paid: string;
  balance_due: string;
  checked_in_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  internal_notes: string;
  customer_notes: string;
  allowed_actions: AppointmentAction[];
  deposit_amount: string;
  deposit_status: DepositStatus;
  deposit_status_label: string;
  deposit_due_at: string | null;
  deposit_reported_at: string | null;
};

export type DepositStatus = "" | "awaiting" | "reported" | "confirmed" | "expired" | "refund_pending" | "refunded" | "forfeited";

export type AppointmentEvent = {
  id: number;
  action: string;
  from_status: string;
  to_status: string;
  actor_name: string | null;
  actor_type: "user" | "customer" | "system";
  reason: string;
  data: Record<string, unknown>;
  created_at: string;
};

export type AppointmentDetail = Appointment & {
  items: { id: number; service: string | null; name: string; price: string; duration_minutes: number }[];
  events: AppointmentEvent[];
  payments: Payment[];
  completion_notes: string;
  cancel_reason: string;
  no_show_reason: string;
  cancelled_at: string | null;
  commission_amount: string | null;
  reschedule_count: number;
  created_at: string;
};

export type Hours = { id?: string; weekday: number; start_time: string; end_time: string };

export type TimeOff = {
  id: string;
  professional_id: string | null;
  professional_name: string | null;
  kind: "day_off" | "vacation" | "block" | "break";
  start_at: string;
  end_at: string;
  reason: string;
};

export type Holiday = { id: string; date: string; name: string; closed: boolean };

export type BookingSettings = {
  slot_interval_minutes: number;
  min_advance_minutes: number;
  max_days_ahead: number;
  late_tolerance_minutes: number;
  cancellation_min_hours: number;
  allow_customer_cancel: boolean;
  allow_customer_reschedule: boolean;
  require_manual_confirmation: boolean;
  allow_any_professional: boolean;
  booking_notice: string;
  deposit_enabled: boolean;
  deposit_percent: number;
  deposit_hold_minutes: number;
  pix_key_type: "" | "cpf" | "cnpj" | "phone" | "email" | "random";
  pix_key: string;
  pix_holder_name: string;
  pix_city: string;
};

export type AvailabilityResponse = {
  date: string;
  timezone: string;
  duration_minutes: number;
  total_price: string;
  professionals: { professional_id: string; name: string; slots: string[] }[];
  slots: { start: string; time: string; professional_ids: string[] }[];
  closed?: boolean;
};

export type Plan = {
  id: string;
  name: string;
  slug: string;
  description: string;
  price_monthly: string;
  max_professionals: number;
  max_users: number;
  features: Record<string, boolean>;
  feature_labels: string[];
  trial_days: number;
  is_active: boolean;
  is_default: boolean;
  sort_order: number;
};

export type Subscription = {
  id: string;
  tenant_id: string;
  tenant_name: string;
  plan: Plan;
  status: SubscriptionSummary["status"];
  status_label: string;
  effective_status: SubscriptionSummary["status"];
  trial_ends_at: string | null;
  current_period_end: string | null;
  grace_days: number;
  price_override: string | null;
  monthly_price: string;
  due_at: string | null;
  grace_ends_at: string | null;
  cancelled_at: string | null;
  suspended_at: string | null;
  notes: string;
};

export type Invoice = {
  id: string;
  subscription: string;
  tenant_name: string;
  reference_month: string;
  amount: string;
  due_date: string;
  status: "pending" | "paid" | "void";
  status_label: string;
  paid_at: string | null;
  payment_method: string;
  notes: string;
};

export type AuditLog = {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  justification: string;
  data: Record<string, unknown>;
  actor_name: string | null;
  actor_email: string | null;
  tenant_name: string | null;
  ip_address: string | null;
  created_at: string;
};
