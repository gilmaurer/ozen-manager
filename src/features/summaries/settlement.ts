import type { EventRow } from "../../db/types";
import { clubTicketShareOf, type DealFields } from "../events/dealCalc";
import { VAT_RATE } from "./summariesRepo";

export type SettlementEventFields = DealFields &
  Pick<EventRow, "campaign" | "campaign_amount">;

export interface SettlementInput {
  /** Gross presale revenue, all sources. */
  presaleRevenue: number;
  /** Presale commissions, all sources. */
  presaleCommissions: number;
  boxOfficeRevenue: number;
  /** Gross revenue of the external presale rows (a subset of presaleRevenue). */
  externalPresaleRevenue: number;
  /** Commissions on those same external rows (a subset of presaleCommissions). */
  externalPresaleCommissions: number;
  /** acum + stereo + channels + lightman + manual extras — all billed to the producer. */
  producerAdditionalExpenses: number;
}

export interface Settlement {
  ticketBase: number;
  clubTicketShare: number;
  producerTicketShare: number;
  producerCampaignExpense: number;
  producerExpenses: number;
  /**
   * External sales net of the external site's commission — money that is
   * already in the producer's hands, so it comes off what the club owes them.
   */
  externalHeldByProducer: number;
  /**
   * The club's deal cut of the external sales. `null` on fixed-price deals,
   * where the club's take is a flat amount and no percentage applies.
   */
  clubExternalShare: number | null;
  /** Signed: > 0 the club pays the producer, < 0 the producer transfers to the club. */
  net: number;
  netExVat: number;
  /** max(0, -net) — what the producer has to transfer to the club. */
  transferToClub: number;
  /** max(0, net) — what the club has to pay the producer. */
  producerPayable: number;
}

/**
 * The single settlement calculation shared by the summary page, the producer
 * PDF/email invoice and the payments page.
 *
 * The ticket base spans every sale — internal and external alike — so the club
 * always earns its full deal share. External sales only change *custody*: the
 * producer already holds that cash, so it is deducted from their payable. When
 * the deduction exceeds their share the balance flips and the producer owes the
 * club the difference.
 */
export function computeSettlement(
  event: SettlementEventFields,
  input: SettlementInput,
): Settlement {
  const ticketBase =
    input.presaleRevenue - input.presaleCommissions + input.boxOfficeRevenue;
  const clubTicketShare = clubTicketShareOf(event, ticketBase);
  const producerTicketShare =
    event.deal_type === "fit_price" ? ticketBase : ticketBase - clubTicketShare;

  const campaignAmount = event.campaign_amount ?? 0;
  const producerCampaignExpense = campaignAmount * ((event.campaign ?? 0) / 100);
  const producerExpenses =
    producerCampaignExpense + input.producerAdditionalExpenses;

  const externalHeldByProducer =
    input.externalPresaleRevenue - input.externalPresaleCommissions;
  const clubExternalShare =
    event.deal_type === "fit_price"
      ? null
      : externalHeldByProducer * ((event.deal ?? 0) / 100);

  const net = producerTicketShare - producerExpenses - externalHeldByProducer;

  return {
    ticketBase,
    clubTicketShare,
    producerTicketShare,
    producerCampaignExpense,
    producerExpenses,
    externalHeldByProducer,
    clubExternalShare,
    net,
    netExVat: net / (1 + VAT_RATE),
    transferToClub: Math.max(0, -net),
    producerPayable: Math.max(0, net),
  };
}
