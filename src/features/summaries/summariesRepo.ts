import type {
  EventSummaryRow,
  SummaryExtraExpenseRow,
  SummaryTicketRow,
  TicketSourceType,
} from "../../db/types";
import { supabase } from "../../db/supabase";
import { withRetry } from "../../services/network";

export const OZEN_SOURCE = "אתר האוזן";
export const GOOUT_SOURCE = "GoOut";
export const OZEN_COMMISSION_RATE = 0.06;
export const VAT_RATE = 0.18;

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function ozenCommission(price: number, quantity: number): number {
  return round2(price * quantity * OZEN_COMMISSION_RATE);
}

export const SOURCE_TYPE_LABELS: Record<TicketSourceType, string> = {
  internal: "פנימי",
  external: "חיצוני",
};

/** A ticketing source the presale CSV upload can import from. */
export interface TicketSourceConfig {
  key: string; // stored `source` value on summary_tickets
  label: string; // label shown in the upload picker
  statusHeader: string; // CSV column header holding the row status
  validStatuses: string[]; // lowercased statuses to keep (others skipped)
  priceHeader: string; // CSV column header holding the per-ticket price
  commissionRate: number; // fraction of revenue charged as commission
  sourceType: TicketSourceType; // who collected the money
}

export const TICKET_SOURCES: TicketSourceConfig[] = [
  {
    key: OZEN_SOURCE,
    label: OZEN_SOURCE,
    statusHeader: "Order Status",
    validStatuses: ["completed", "processing"],
    priceHeader: "Ticket Total",
    commissionRate: OZEN_COMMISSION_RATE,
    sourceType: "internal",
  },
  {
    key: GOOUT_SOURCE,
    label: GOOUT_SOURCE,
    statusHeader: "status",
    validStatuses: ["accepted"],
    priceHeader: "payment_sum",
    commissionRate: 0,
    sourceType: "internal",
  },
];

/** True for presale rows whose money went straight to the producer. */
export function isExternalTicket(t: {
  kind: string;
  source_type?: TicketSourceType | null;
}): boolean {
  return t.kind === "presale" && t.source_type === "external";
}

export async function getSummaryForEvent(
  eventId: number,
): Promise<EventSummaryRow | null> {
  return withRetry(async () => {
    const { data, error } = await supabase
      .from("event_summaries")
      .select("*")
      .eq("event_id", eventId)
      .maybeSingle();
    if (error) throw error;
    return data as EventSummaryRow | null;
  });
}

export async function ensureSummaryForEvent(
  eventId: number,
): Promise<EventSummaryRow> {
  const existing = await getSummaryForEvent(eventId);
  if (existing) return existing;
  return withRetry(async () => {
    const { data, error } = await supabase
      .from("event_summaries")
      .insert({ event_id: eventId })
      .select("*")
      .single();
    if (error) throw error;
    return data as EventSummaryRow;
  });
}

export interface SummaryPatch {
  counter?: number | null;
  bar_cash?: number;
  bar_credit?: number;
  bar_expenses?: number;
  acum?: number;
  stereo_record?: number;
  channels_record?: number;
  lightman?: number;
}

export async function updateSummary(
  id: number,
  patch: SummaryPatch,
): Promise<void> {
  return withRetry(async () => {
    const { error } = await supabase
      .from("event_summaries")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw error;
  });
}

export async function deleteSummary(id: number): Promise<void> {
  return withRetry(async () => {
    const { error } = await supabase
      .from("event_summaries")
      .delete()
      .eq("id", id);
    if (error) throw error;
  });
}

export async function listTickets(
  summaryId: number,
): Promise<SummaryTicketRow[]> {
  return withRetry(async () => {
    const { data, error } = await supabase
      .from("summary_tickets")
      .select("*")
      .eq("summary_id", summaryId)
      .order("kind", { ascending: true })
      .order("price", { ascending: true });
    if (error) throw error;
    return (data ?? []) as SummaryTicketRow[];
  });
}

export interface TicketInput {
  summary_id: number;
  kind: "presale" | "box_office";
  price: number;
  quantity: number;
  source: string;
  source_type: TicketSourceType;
  commission: number;
}

export async function insertTicket(input: TicketInput): Promise<number> {
  return withRetry(async () => {
    const { data, error } = await supabase
      .from("summary_tickets")
      .insert(input)
      .select("id")
      .single();
    if (error) throw error;
    return (data as { id: number }).id;
  });
}

export async function updateTicket(
  id: number,
  patch: {
    price?: number;
    quantity?: number;
    source?: string;
    source_type?: TicketSourceType;
    commission?: number;
  },
): Promise<void> {
  return withRetry(async () => {
    const { error } = await supabase
      .from("summary_tickets")
      .update(patch)
      .eq("id", id);
    if (error) throw error;
  });
}

export async function deleteTicket(id: number): Promise<void> {
  return withRetry(async () => {
    const { error } = await supabase
      .from("summary_tickets")
      .delete()
      .eq("id", id);
    if (error) throw error;
  });
}

export async function listExtraExpenses(
  summaryId: number,
): Promise<SummaryExtraExpenseRow[]> {
  return withRetry(async () => {
    const { data, error } = await supabase
      .from("summary_extra_expenses")
      .select("*")
      .eq("summary_id", summaryId)
      .order("id", { ascending: true });
    if (error) throw error;
    return (data ?? []) as SummaryExtraExpenseRow[];
  });
}

export interface ExtraExpenseInput {
  summary_id: number;
  name: string;
  amount: number;
}

export async function insertExtraExpense(
  input: ExtraExpenseInput,
): Promise<number> {
  return withRetry(async () => {
    const { data, error } = await supabase
      .from("summary_extra_expenses")
      .insert(input)
      .select("id")
      .single();
    if (error) throw error;
    return (data as { id: number }).id;
  });
}

export async function updateExtraExpense(
  id: number,
  patch: { name?: string; amount?: number },
): Promise<void> {
  return withRetry(async () => {
    const { error } = await supabase
      .from("summary_extra_expenses")
      .update(patch)
      .eq("id", id);
    if (error) throw error;
  });
}

export async function deleteExtraExpense(id: number): Promise<void> {
  return withRetry(async () => {
    const { error } = await supabase
      .from("summary_extra_expenses")
      .delete()
      .eq("id", id);
    if (error) throw error;
  });
}

export interface SummaryAggregate {
  event_id: number;
  tickets_count: number;
  tickets_revenue: number;
  presale_revenue: number;
  box_office_revenue: number;
  presale_commissions: number;
  ozen_commission: number;
  // Subset of the presale figures above sold on an external site — money the
  // producer collected directly. Used to net the producer settlement.
  external_presale_revenue: number;
  external_presale_commissions: number;
  bar_total: number;
  // Gross bar income (bar_cash + bar_credit) before VAT / operating / expenses.
  // Used for the "בר לראש" (bar per head) metric.
  bar_gross: number;
  counter: number | null;
  acum: number;
  stereo_record: number;
  channels_record: number;
  lightman: number;
  extra_expenses_total: number;
  // Producer-side: the 4 fixed items the producer reimburses the club for.
  producer_additional_expenses: number;
  // Club-side: out-of-pocket manual extras the club pays.
  club_extra_expenses: number;
}

export async function listSummaryAggregates(): Promise<
  Map<number, SummaryAggregate>
> {
  const [sumsRes, ticketsRes, extrasRes] = await Promise.all([
    supabase.from("event_summaries").select("*"),
    supabase.from("summary_tickets").select("*"),
    supabase.from("summary_extra_expenses").select("summary_id, amount"),
  ]);
  if (sumsRes.error) throw sumsRes.error;
  if (ticketsRes.error) throw ticketsRes.error;
  // Tolerate "table does not exist" (42P01) for pre-migration envs; surface all other errors.
  if (extrasRes.error && extrasRes.error.code !== "42P01") throw extrasRes.error;
  const summaries = (sumsRes.data ?? []) as EventSummaryRow[];
  const tickets = (ticketsRes.data ?? []) as SummaryTicketRow[];
  const extras = (extrasRes.data ?? []) as Array<{
    summary_id: number;
    amount: number;
  }>;
  const extrasBySummary = new Map<number, number>();
  for (const e of extras) {
    extrasBySummary.set(
      e.summary_id,
      (extrasBySummary.get(e.summary_id) ?? 0) + (e.amount ?? 0),
    );
  }

  interface TicketAgg {
    count: number;
    revenue: number;
    presale_revenue: number;
    box_office_revenue: number;
    presale_commissions: number;
    ozen_commission: number;
    external_presale_revenue: number;
    external_presale_commissions: number;
  }
  const empty = (): TicketAgg => ({
    count: 0,
    revenue: 0,
    presale_revenue: 0,
    box_office_revenue: 0,
    presale_commissions: 0,
    ozen_commission: 0,
    external_presale_revenue: 0,
    external_presale_commissions: 0,
  });
  const ticketsBySummary = new Map<number, TicketAgg>();
  for (const t of tickets) {
    const prev = ticketsBySummary.get(t.summary_id) ?? empty();
    const rev = t.price * t.quantity;
    prev.count += t.quantity;
    prev.revenue += rev;
    if (t.kind === "presale") {
      const isOzen = t.source === OZEN_SOURCE;
      const comm = isOzen
        ? ozenCommission(t.price, t.quantity)
        : t.commission ?? 0;
      prev.presale_revenue += rev;
      prev.presale_commissions += comm;
      if (isOzen) prev.ozen_commission += comm;
      if (isExternalTicket(t)) {
        prev.external_presale_revenue += rev;
        prev.external_presale_commissions += comm;
      }
    } else {
      prev.box_office_revenue += rev;
    }
    ticketsBySummary.set(t.summary_id, prev);
  }

  const byEventId = new Map<number, SummaryAggregate>();
  for (const s of summaries) {
    const agg = ticketsBySummary.get(s.id) ?? empty();
    const acum = s.acum ?? 0;
    const stereo = s.stereo_record ?? 0;
    const channels = s.channels_record ?? 0;
    const lightman = s.lightman ?? 0;
    const extra = extrasBySummary.get(s.id) ?? 0;
    byEventId.set(s.event_id, {
      event_id: s.event_id,
      tickets_count: agg.count,
      tickets_revenue: agg.revenue,
      presale_revenue: agg.presale_revenue,
      box_office_revenue: agg.box_office_revenue,
      presale_commissions: agg.presale_commissions,
      ozen_commission: agg.ozen_commission,
      external_presale_revenue: agg.external_presale_revenue,
      external_presale_commissions: agg.external_presale_commissions,
      bar_total:
        (s.bar_cash ?? 0) + (s.bar_credit ?? 0) - (s.bar_expenses ?? 0),
      bar_gross: (s.bar_cash ?? 0) + (s.bar_credit ?? 0),
      counter: s.counter,
      acum,
      stereo_record: stereo,
      channels_record: channels,
      lightman,
      extra_expenses_total: extra,
      producer_additional_expenses: acum + stereo + channels + lightman,
      club_extra_expenses: extra,
    });
  }
  return byEventId;
}

export async function replacePresaleTickets(
  summaryId: number,
  rows: Array<{ price: number; quantity: number }>,
  source: TicketSourceConfig,
): Promise<void> {
  return withRetry(async () => {
    // Scope the replace to this source so uploading one source's CSV
    // does not wipe presale rows imported from another source.
    const { error: delErr } = await supabase
      .from("summary_tickets")
      .delete()
      .eq("summary_id", summaryId)
      .eq("kind", "presale")
      .eq("source", source.key);
    if (delErr) throw delErr;
    if (rows.length === 0) return;
    const payload = rows.map((r) => ({
      summary_id: summaryId,
      kind: "presale" as const,
      price: r.price,
      quantity: r.quantity,
      source: source.key,
      source_type: source.sourceType,
      commission: round2(r.price * r.quantity * source.commissionRate),
    }));
    const { error: insErr } = await supabase
      .from("summary_tickets")
      .insert(payload);
    if (insErr) throw insErr;
  });
}
