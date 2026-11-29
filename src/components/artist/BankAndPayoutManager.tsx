"use client";

import { useState } from "react";
import { Drawer } from "@/components/ui/Drawer";
import { ActionForm } from "@/components/admin/ActionForm";
import { Badge } from "@/components/artist/ui";
import { formatPaise } from "@/lib/money";
import { formatIstDate } from "@/lib/time";
import { maskAccount } from "@/lib/format";
import type { ActionState } from "@/app/admin/actions";

export interface BankAccountData {
  holder_name: string;
  account_last4: string;
  ifsc: string;
  bank_name: string;
  upi_id: string | null;
  updated_at: string;
  verified_at: string | null;
}

export interface PayoutRequestData {
  id: string;
  amount_paise: number;
  status: "requested" | "approved" | "paid" | "rejected";
  reference: string | null;
  admin_note: string | null;
  requested_at: string;
  processed_at: string | null;
}

export function BankAndPayoutManager({
  bank,
  openPayout,
  availablePaise,
  payoutMinPaise,
  artistStatus,
  canRequest,
  saveBankAction,
  requestPayoutAction,
}: {
  bank: BankAccountData | null;
  openPayout: PayoutRequestData | undefined;
  availablePaise: number;
  payoutMinPaise: number;
  artistStatus: string;
  canRequest: boolean;
  saveBankAction: (s: ActionState, f: FormData) => Promise<ActionState>;
  requestPayoutAction: (s: ActionState, f: FormData) => Promise<ActionState>;
}) {
  const [bankDrawerOpen, setBankDrawerOpen] = useState(false);
  const [withdrawDrawerOpen, setWithdrawDrawerOpen] = useState(false);

  return (
    <>
      {/* Withdraw Section */}
      <section className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl text-plum">Withdraw</h2>
            <p className="text-xs text-muted sm:text-sm">Transfer your available balance to your bank account.</p>
          </div>
          {canRequest && (
            <button
              type="button"
              onClick={() => setWithdrawDrawerOpen(true)}
              className="btn btn-primary btn-sm flex items-center gap-1.5 shadow-xs"
            >
              Request payout
            </button>
          )}
        </div>

        {openPayout ? (
          <div className="card mt-3 flex items-center justify-between gap-3 p-4 text-sm border-plum/20">
            <div>
              <p className="font-semibold text-plum-ink">
                Payout request of {formatPaise(openPayout.amount_paise)}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Requested on {formatIstDate(openPayout.requested_at)} · {openPayout.status === "approved" ? "Approved — funds sending" : "Waiting for admin approval"}
              </p>
            </div>
            <Badge tone="warning">{openPayout.status === "approved" ? "Sending" : "In review"}</Badge>
          </div>
        ) : artistStatus !== "active" ? (
          <p className="card mt-3 p-4 text-sm text-muted">Payouts open once your artist account is verified by our team.</p>
        ) : !bank ? (
          <div className="card mt-3 flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold text-plum-ink">Add a bank account to withdraw</p>
              <p className="text-xs text-muted sm:text-sm">You need a bank account on file to request your earnings.</p>
            </div>
            <button
              type="button"
              onClick={() => setBankDrawerOpen(true)}
              className="btn btn-secondary btn-sm"
            >
              + Add bank account
            </button>
          </div>
        ) : canRequest ? (
          <div className="card mt-3 flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold text-plum-ink">
                {formatPaise(availablePaise)} ready for withdrawal
              </p>
              <p className="text-xs text-muted sm:text-sm">
                Payouts are processed within 2 working days directly to your verified bank account.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setWithdrawDrawerOpen(true)}
              className="btn btn-primary btn-sm"
            >
              Withdraw funds
            </button>
          </div>
        ) : (
          <div className="card mt-3 p-4 text-sm text-muted">
            You can request a payout when your available balance reaches {formatPaise(payoutMinPaise)}. (Current balance: {formatPaise(availablePaise)})
          </div>
        )}
      </section>

      {/* Bank Account Section */}
      <section id="bank" className="mt-8 scroll-mt-20">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl text-plum">Bank account</h2>
            <p className="text-xs text-muted sm:text-sm">Account where VAISHORA deposits your earnings.</p>
          </div>
          <button
            type="button"
            onClick={() => setBankDrawerOpen(true)}
            className="btn btn-secondary btn-sm"
          >
            {bank ? "Update bank details" : "+ Add bank account"}
          </button>
        </div>

        {bank ? (
          <div className="card mt-3 flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-plum-ink text-base sm:text-lg">
                  {bank.holder_name}
                </span>
                {bank.verified_at ? (
                  <Badge tone="success">Verified</Badge>
                ) : (
                  <Badge tone="warning">Verification pending</Badge>
                )}
              </div>
              <p className="text-sm font-mono text-plum-ink">
                Account: {maskAccount(bank.account_last4)}
              </p>
              <p className="text-xs text-muted sm:text-sm">
                {bank.bank_name ? `${bank.bank_name} · ` : ""}
                IFSC: <span className="font-mono">{bank.ifsc}</span>
                {bank.upi_id ? ` · UPI: ${bank.upi_id}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBankDrawerOpen(true)}
              className="link tap-link text-sm font-medium"
            >
              Edit details
            </button>
          </div>
        ) : (
          <div className="card mt-3 p-6 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-blush text-plum">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <line x1="3" y1="21" x2="21" y2="21" />
                <line x1="3" y1="10" x2="21" y2="10" />
                <polyline points="5 6 12 3 19 6" />
                <line x1="4" y1="10" x2="4" y2="21" />
                <line x1="20" y1="10" x2="20" y2="21" />
                <line x1="8" y1="14" x2="8" y2="17" />
                <line x1="12" y1="14" x2="12" y2="17" />
                <line x1="16" y1="14" x2="16" y2="17" />
              </svg>
            </div>
            <p className="mt-3 font-semibold text-plum-ink">No bank account linked</p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted sm:text-sm">
              Link your Indian bank account to receive advance payouts safely. Only the last 4 digits are visible on the dashboard.
            </p>
            <button
              type="button"
              onClick={() => setBankDrawerOpen(true)}
              className="btn btn-primary btn-sm mt-4"
            >
              Add bank account
            </button>
          </div>
        )}
      </section>

      {/* Bank Account Drawer (Side drawer on PC, Full screen on mobile) */}
      <Drawer
        open={bankDrawerOpen}
        onClose={() => setBankDrawerOpen(false)}
        title={bank ? "Update bank account" : "Add bank account"}
        subtitle="Your account details are securely encrypted. Only the last 4 digits are displayed."
        maxWidth="lg"
      >
        <ActionForm
          action={saveBankAction}
          submitLabel={bank ? "Save updated account" : "Save bank account"}
          onSuccess={() => {
            setTimeout(() => setBankDrawerOpen(false), 900);
          }}
          className="space-y-4"
        >
          <div className="field">
            <label htmlFor="holder_name">Account holder name</label>
            <input
              id="holder_name"
              name="holder_name"
              className="input"
              required
              maxLength={80}
              autoComplete="name"
              autoCapitalize="words"
              defaultValue={bank?.holder_name ?? ""}
              placeholder="Full name as printed in bank passbook"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="field">
              <label htmlFor="account">Account number</label>
              <input
                id="account"
                name="account"
                className="input"
                required
                inputMode="numeric"
                pattern="[0-9 ]{9,22}"
                autoComplete="off"
                placeholder="9 to 18 digits"
              />
            </div>
            <div className="field">
              <label htmlFor="account_confirm">Re-enter account number</label>
              <input
                id="account_confirm"
                name="account_confirm"
                className="input"
                required
                inputMode="numeric"
                pattern="[0-9 ]{9,22}"
                autoComplete="off"
                placeholder="Confirm account number"
              />
            </div>
            <div className="field">
              <label htmlFor="ifsc">IFSC code</label>
              <input
                id="ifsc"
                name="ifsc"
                className="input uppercase"
                required
                maxLength={11}
                defaultValue={bank?.ifsc ?? ""}
                placeholder="e.g. HDFC0001234"
                autoCapitalize="characters"
                spellCheck={false}
              />
            </div>
            <div className="field">
              <label htmlFor="bank_name">
                Bank name <span className="font-normal text-muted">(optional)</span>
              </label>
              <input
                id="bank_name"
                name="bank_name"
                className="input"
                maxLength={80}
                defaultValue={bank?.bank_name ?? ""}
                placeholder="e.g. HDFC Bank, SBI"
              />
            </div>
            <div className="field sm:col-span-2">
              <label htmlFor="upi_id">
                UPI ID <span className="font-normal text-muted">(optional)</span>
              </label>
              <input
                id="upi_id"
                name="upi_id"
                className="input"
                maxLength={80}
                defaultValue={bank?.upi_id ?? ""}
                placeholder="name@okhdfc"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>
          </div>
          <p className="rounded-md bg-blush/60 p-3 text-xs text-muted">
            Changing bank details sends an alert to your registered email and may require brief verification by our team before the next payout is released.
          </p>
        </ActionForm>
      </Drawer>

      {/* Withdraw Request Drawer (Side drawer on PC, Full screen on mobile) */}
      {canRequest && bank && (
        <Drawer
          open={withdrawDrawerOpen}
          onClose={() => setWithdrawDrawerOpen(false)}
          title="Request payout"
          subtitle={`Available balance: ${formatPaise(availablePaise)}`}
          maxWidth="md"
        >
          <ActionForm
            action={requestPayoutAction}
            submitLabel="Confirm withdrawal"
            pendingLabel="Submitting request…"
            onSuccess={() => {
              setTimeout(() => setWithdrawDrawerOpen(false), 900);
            }}
            className="space-y-4"
          >
            <div className="field">
              <label htmlFor="amount">Amount to withdraw (₹)</label>
              <input
                id="amount"
                name="amount"
                type="number"
                inputMode="decimal"
                min={payoutMinPaise / 100}
                max={Math.max(0, availablePaise) / 100}
                step="0.01"
                required
                defaultValue={Math.floor(availablePaise / 100)}
                className="input text-lg font-semibold"
              />
              <p className="field-hint">
                Minimum withdrawal is {formatPaise(payoutMinPaise)}.
              </p>
            </div>

            <div className="rounded-[var(--radius-sm)] border hairline bg-blush/40 p-3.5 text-sm space-y-1">
              <p className="font-semibold text-plum-ink">Transfer to:</p>
              <p className="text-plum-ink">{bank.holder_name}</p>
              <p className="text-xs text-muted font-mono">
                {maskAccount(bank.account_last4)} · {bank.ifsc}
              </p>
            </div>
          </ActionForm>
        </Drawer>
      )}
    </>
  );
}
