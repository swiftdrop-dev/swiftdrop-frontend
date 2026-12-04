export interface CourierProfile {
  id: string;
  name: string;
  vehicleType: string | null;
  vehiclePlate: string | null;
  rating: number | null;
  available: boolean | null;
  deliveriesToday: number | null;
  totalDeliveries: number | null;
  /** Auth user id. Dispatch jobs and parcel assignments refer to couriers by this id. */
  userId?: string | null;
  phone?: string | null;
}

/** The id Dispatch and Parcel use for a courier: the Auth user id, or the directory id for older data. */
export function dispatchCourierId(courier: Pick<CourierProfile, 'id' | 'userId'>): string {
  return courier.userId || courier.id;
}
