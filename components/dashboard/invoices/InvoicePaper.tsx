"use client";

import { useDraft } from "@/components/onboarding/OnboardingDraft";
import { SENDER, num, paperDate, shortDate, totals, usd, type Invoice } from "./invoiceData";
import s from "./InvoicePaper.module.css";

/* eslint-disable @next/next/no-img-element */

type Props = {
  inv: Pick<Invoice, "number" | "company" | "contact" | "email" | "address" | "issued" | "due" | "items" | "taxRate" | "notes" | "payments">;
  /** "sm" is the live preview beside the form (Figma 470px), "lg" the sent invoice on the details page */
  size: "sm" | "lg";
};

/** The invoice as the customer sees it (Figma "Paper"): header, parties, line items, totals, note, torn edge. */
export function InvoicePaper({ inv, size }: Props) {
  const { draft } = useDraft();
  // the sender is your firm from onboarding, Lattice Works in the designs
  const from = { ...SENDER, name: draft.firmName?.trim() || SENDER.name };
  const logo = draft.logo || "/dashboard/invoice/lattice-logo.png";
  const t = totals(inv);
  const items = inv.items.filter((it) => it.title.trim() || it.rate || it.description.trim());
  const lastPayment = inv.payments[inv.payments.length - 1];

  return (
    <div className={s.paper} data-size={size}>
      <div className={s.block} data-kind="head">
        <div className={s.brand}>
          <span className={s.brandRow}>
            <img src={logo} alt="" className={s.logo} />
            <span className={s.brandName}>{from.name}</span>
          </span>
          <span className={s.word}>INVOICE</span>
        </div>
        <dl className={s.meta}>
          <div>
            <dt>No.</dt>
            <dd>{inv.number}</dd>
          </div>
          <div>
            <dt>Issued</dt>
            <dd>{paperDate(inv.issued)}</dd>
          </div>
          <div>
            <dt>Due</dt>
            <dd>{paperDate(inv.due)}</dd>
          </div>
        </dl>
      </div>

      <div className={s.block} data-kind="parties">
        <div className={s.party}>
          <span className={s.kicker}>FROM</span>
          <span className={s.partyName}>{from.name}</span>
          <span className={s.partyLine}>{from.email}</span>
          <span className={s.partyLine}>{from.address}</span>
        </div>
        <div className={s.party} data-right={size === "sm" || undefined}>
          <span className={s.kicker}>BILLED TO</span>
          <span className={s.partyName} data-empty={!inv.company || undefined}>
            {inv.company || "Pick a company"}
          </span>
          <span className={s.partyLine}>{[inv.contact, inv.email].filter(Boolean).join(" · ") || "Contact · email"}</span>
          {inv.address && <span className={s.partyLine}>{inv.address}</span>}
        </div>
      </div>

      <div className={s.block} data-kind="items">
        <div className={s.row} data-head>
          <span>Description</span>
          <span className={s.mono}>QTY</span>
          <span className={s.mono}>Rate</span>
          <span className={s.mono}>Amount</span>
        </div>
        {items.length ? (
          items.map((it) => (
            <div key={it.id} className={s.row}>
              <span className={s.desc}>
                <span className={s.itemTitle}>{it.title || "Untitled item"}</span>
                {it.description && <span className={s.itemSub}>{it.description}</span>}
              </span>
              <span className={`${s.mono} ${s.qty}`}>{it.qty}</span>
              <span className={s.mono}>{num(it.rate)}</span>
              <span className={`${s.mono} ${s.amount}`}>{num(it.qty * it.rate)}</span>
            </div>
          ))
        ) : (
          <div className={s.row} data-placeholder>
            <span className={s.desc}>
              <span className={s.bar} style={{ width: "60%" }} />
              <span className={s.bar} style={{ width: "40%" }} />
            </span>
            <span className={s.bar} style={{ width: 14 }} />
            <span className={s.bar} style={{ width: 40 }} />
            <span className={s.bar} style={{ width: 48 }} />
          </div>
        )}
      </div>

      <div className={s.block} data-kind="totals">
        <dl className={s.totals}>
          <div>
            <dt>Subtotal</dt>
            <dd>{num(t.subtotal)}</dd>
          </div>
          <div>
            <dt>Tax ({inv.taxRate}%)</dt>
            <dd>{num(t.tax)}</dd>
          </div>
          <div className={s.total}>
            <dt>Total</dt>
            <dd>{usd(t.total)}</dd>
          </div>
          {t.paid > 0 && (
            <div>
              <dt>Paid{lastPayment ? ` · ${shortDate(lastPayment.date).replace(/(\w+) (\d+)/, "$2 $1")}` : ""}</dt>
              <dd className={s.paid}>−{num(t.paid)}</dd>
            </div>
          )}
          <div className={s.balance}>
            <dt>Balance due</dt>
            <dd>{usd(t.balance)}</dd>
          </div>
        </dl>
      </div>

      {inv.notes && <p className={s.note}>{inv.notes}</p>}
      <span className={s.edge} aria-hidden />
    </div>
  );
}
