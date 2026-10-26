"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { paperDate, stateOf, totals, usd, useInvoices } from "./invoiceData";
import l from "./InvoicesList.module.css";

/* eslint-disable @next/next/no-img-element */

// Not in Figma: the list the "Invoices /" breadcrumb leads back to, in the Leads table's style.

const TONE = { Paid: "paid", Due: "due", Overdue: "late" } as const;

export function InvoicesList() {
  const router = useRouter();
  const { list, ready } = useInvoices();
  const outstanding = list.reduce((n, inv) => n + totals(inv).balance, 0);
  const overdue = list.filter((inv) => stateOf(inv) === "Overdue");

  return (
    <div className={l.page}>
      <div className={l.header}>
        <div className={l.titles}>
          <h1>Invoices</h1>
          {ready && (
            <p>
              {usd(outstanding)} outstanding
              {overdue.length > 0 && (
                <>
                  {" · "}
                  <span className={l.late}>{overdue.length} overdue</span>
                </>
              )}
            </p>
          )}
        </div>
        <Link href="/invoices/new" className={l.primary}>
          <img src="/dashboard/add.svg" alt="" width={12} height={12} />
          New invoice
        </Link>
      </div>

      <div className={l.panel}>
        <div className={l.table} role="table" aria-label="Invoices">
          <div className={l.row} data-head role="row">
            {["Invoice", "Customer", "Issued", "Due", "Total", "Balance", "Status"].map((h) => (
              <span key={h} role="columnheader">
                {h}
              </span>
            ))}
          </div>
          {ready &&
            list.map((inv) => {
              const t = totals(inv);
              const state = stateOf(inv);
              return (
                <div
                  key={inv.id}
                  className={l.row}
                  role="row"
                  tabIndex={0}
                  onClick={() => router.push(`/invoices/${inv.id}`)}
                  onKeyDown={(e) => e.key === "Enter" && router.push(`/invoices/${inv.id}`)}
                >
                  <span role="cell" className={l.mono}>
                    {inv.number}
                  </span>
                  <span role="cell" className={l.customer}>
                    <b>{inv.company}</b>
                    <i>{inv.contact}</i>
                  </span>
                  <span role="cell" className={l.muted}>
                    {paperDate(inv.issued)}
                  </span>
                  <span role="cell" className={l.muted}>
                    {paperDate(inv.due)}
                  </span>
                  <span role="cell" className={l.mono}>
                    {usd(t.total)}
                  </span>
                  <span role="cell" className={l.mono}>
                    {usd(t.balance)}
                  </span>
                  <span role="cell">
                    <span className={l.status} data-tone={TONE[state]}>
                      {state}
                    </span>
                  </span>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
