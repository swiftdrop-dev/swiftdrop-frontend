import type { MerchantProfile } from "../types/merchant.types";
export function MerchantApprovalBanner({
  profile,
}: {
  profile: MerchantProfile | null | undefined;
}) {
  if (!profile)
    return (
      <div className="merchant-notice">
        Business profile not loaded. Complete onboarding after verified access
        is available.
      </div>
    );
  const status = profile.status;
  const isApproved = status === "APPROVED" || status === "ACTIVE";
  const isPending =
    status === "PENDING" || status === "SUBMITTED" || status === "UNDER_REVIEW";
  const isDraft = status === "DRAFT";

  return (
    <section
      className={`merchant-notice merchant-status-${status.toLowerCase()}`}
      aria-label="Merchant approval"
    >
      <strong>{status}</strong>
      <p>
        {isApproved
          ? "Your merchant profile is approved."
          : isPending
            ? "Your application is awaiting review. New credentials and orders are unavailable."
            : isDraft
              ? "Your business profile is saved as a draft. Complete verification details or ask an admin to review."
              : "Your application was rejected. Contact the team for clarification; resubmission is not supported yet."}
      </p>
      {profile.reviewReason && <p>Review reason: {profile.reviewReason}</p>}
    </section>
  );
}
