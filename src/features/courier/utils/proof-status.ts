/** Statuses parcel-service accepts proof of delivery for (ParcelStatusTransitionValidator.validateDeliveryCompletion). */
const PROVABLE_STATUSES = new Set(['in_transit', 'out_for_delivery']);
export const canProve = (status: string | null | undefined) => PROVABLE_STATUSES.has(String(status ?? '').toLowerCase());
