export type EventStatus = string;
export type EventType = string;
export type DealType = "split" | "fit_price";
export type PaymentMethod = "check" | "transfer" | "cash" | "other";

export interface EventRow {
  id: number;
  name: string;
  date: string;
  start_time: string | null;
  type: EventType | null;
  sub_type: string | null;
  producer_id: number | null;
  status: EventStatus;
  deal_type: DealType;
  deal: number | null;
  deal_fit_price: number | null;
  campaign: number | null;
  campaign_amount: number | null;
  invoice_url: string | null;
  check_number: string | null;
  check_date: string | null;
  payment_method: PaymentMethod | null;
  payment_proof_url: string | null;
  notes: string | null;
  created_at: string;
}

export interface EventWithProducer extends EventRow {
  producer_name: string | null;
  has_summary: boolean;
}

export interface EventTypeStaffRow {
  id: number;
  event_type_code: string;
  sub_type: string | null;
  role: string;
  quantity: number;
  cost: number;
}

export interface EventSummaryRow {
  id: number;
  event_id: number;
  counter: number | null;
  bar_cash: number;
  bar_credit: number;
  bar_expenses: number;
  acum: number;
  stereo_record: number;
  channels_record: number;
  lightman: number;
  created_at: string;
  updated_at: string;
}

/**
 * Who physically collected the money for a ticket row.
 * `internal` — the club collected it (its own site, GoOut, box office).
 * `external` — sold on another site whose money went straight to the producer;
 *              the club is owed its deal share of it.
 */
export type TicketSourceType = "internal" | "external";

export interface SummaryTicketRow {
  id: number;
  summary_id: number;
  kind: "presale" | "box_office";
  price: number;
  quantity: number;
  source: string;
  source_type: TicketSourceType;
  commission: number;
}

export interface SummaryExtraExpenseRow {
  id: number;
  summary_id: number;
  name: string;
  amount: number;
  created_at: string;
}

export interface ProducerRow {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  created_at: string;
}

export interface StaffRow {
  id: number;
  full_name: string;
  role: string | null;
  phone: string | null;
  hourly_rate: number | null;
  active: boolean;
  job_title_ids: number[];
  created_at: string;
}

export interface JobTitleRow {
  id: number;
  name: string;
  default_rate: number | null;
  created_at: string;
}

export interface EventWorkerRow {
  id: number;
  event_id: number;
  staff_id: number;
  job_title_id: number;
  rate: number;
  hours: number | null;
  notes: string | null;
  created_at: string;
}

export interface EventWorkerWithDetails extends EventWorkerRow {
  staff_name: string;
  job_title_name: string;
  staff_job_title_ids: number[];
}

export interface ShiftRow {
  id: number;
  event_id: number;
  staff_id: number | null;
  starts_at: string | null;
  ends_at: string | null;
  position: string | null;
  notes: string | null;
}

export interface ShiftWithStaff extends ShiftRow {
  staff_name: string | null;
  event_name: string;
}

export type ForecastBasisCode = "name_producer" | "producer" | "type" | "none";

export interface PredictedAggregate {
  tickets_count: number;
  tickets_revenue: number;
  presale_revenue: number;
  box_office_revenue: number;
  presale_commissions: number;
  ozen_commission: number;
  bar_total: number;
  counter: number | null;
  acum: number;
  stereo_record: number;
  channels_record: number;
  lightman: number;
  extra_expenses_total: number;
  producer_additional_expenses: number;
  club_extra_expenses: number;
}

export interface EventForecastRow {
  event_id: number;
  basis: ForecastBasisCode;
  sources: number[];
  predicted: PredictedAggregate | null;
  effective_date: string;
  created_at: string;
}
