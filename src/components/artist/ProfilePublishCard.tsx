"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { togglePublishAction } from "@/app/artist-portal/actions";

interface ProfilePublishCardProps {
  status: "pending" | "active" | "suspended" | "rejected";
  isPublished: boolean;
  slug: string;
}

export function ProfilePublishCard({ status, isPublished: initialPublished, slug }: ProfilePublishCardProps) {
  const [published, setPublished] = useState(initialPublished);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const isVerified = status === "active";

  const handleToggle = () => {
    if (!isVerified || isPending) return;
    setFeedback(null);

    startTransition(async () => {
      const res = await togglePublishAction();
      if (res.error) {
        setFeedback({ message: res.error, type: "error" });
      } else if (res.ok) {
        setPublished(res.is_published ?? !published);
        setFeedback({ message: res.ok, type: "success" });
      }
    });
  };

  return (
    <div className="card mt-4 overflow-hidden border border-plum/15 bg-white p-4 sm:p-5 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold text-plum">Publish Profile to Website</h3>
            {status === "pending" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 border border-amber-200">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                Under Review
              </span>
            )}
            {status === "active" && published && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Live on Website
              </span>
            )}
            {status === "active" && !published && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 border border-amber-200">
                Bookings Paused
              </span>
            )}
            {status === "rejected" && (
              <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 border border-rose-200">
                Not Approved
              </span>
            )}
            {status === "suspended" && (
              <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 border border-rose-200">
                Account Paused
              </span>
            )}
          </div>

          <p className="text-xs text-muted sm:text-sm">
            {status === "pending" && "Controls whether your profile appears in search results and the artists directory on the main website."}
            {status === "active" && published && "Your profile is currently visible to customers in Hyderabad who can browse your designs and book you."}
            {status === "active" && !published && "Your profile and portfolio remain visible to customers, but bookings are paused and marked as 'Not currently taking bookings'. Turn on when you are ready to accept new appointments."}
            {status === "rejected" && "Your application was not approved. Profile publishing is disabled."}
            {status === "suspended" && "Your account is paused. Profile publishing is temporarily disabled."}
          </p>
        </div>

        {/* Toggle Switch */}
        <div className="flex items-center gap-3 self-start sm:self-auto flex-none">
          {isVerified && published && (
            <Link
              href={`/artists/${slug}`}
              target="_blank"
              className="text-xs font-semibold text-plum hover:underline underline-offset-2 flex items-center gap-1 mr-2"
            >
              View live ↗
            </Link>
          )}

          <button
            type="button"
            role="switch"
            aria-checked={published}
            disabled={!isVerified || isPending}
            onClick={handleToggle}
            className={`relative inline-flex h-7 w-12 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-plum focus:ring-offset-2 active:scale-95 ${
              !isVerified
                ? "cursor-not-allowed bg-gray-200 opacity-60"
                : published
                ? "bg-plum"
                : "bg-gray-300 hover:bg-gray-400"
            }`}
          >
            <span className="sr-only">Toggle profile publication</span>
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-[var(--ease-spring)] ${
                published ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>
      </div>

      {/* Lock Explanation for Pending / Non-verified */}
      {status === "pending" && (
        <div className="mt-3.5 rounded-md bg-amber-50/70 p-3 text-xs text-amber-900 border border-amber-200/60 leading-relaxed">
          <p className="font-semibold text-amber-950 flex items-center gap-1.5 mb-1">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-amber-900 flex-none" aria-hidden>
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <span>Publishing is locked while your application is under verification</span>
          </p>
          <p>
            Our team is reviewing your application details. You have full access to complete your profile below — upload past photos, select your service areas, set your working hours, and add your bank account for payouts.
            Once our team approves your application, this toggle will unlock so you can publish your profile live on the website.
          </p>
        </div>
      )}

      {/* Feedback Message */}
      {feedback && (
        <div
          className={`mt-3 rounded-md p-2.5 text-xs animate-pop-in ${
            feedback.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-800 border border-rose-200"
          }`}
        >
          {feedback.message}
        </div>
      )}
    </div>
  );
}
