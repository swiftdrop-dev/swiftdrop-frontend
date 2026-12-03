import { apiClient } from '../../../lib/api-client';

export interface CourierLocationFix {
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  headingDegrees?: number | null;
  speedMps?: number | null;
  recordedAt: string;
}

export interface CourierLocationUpdateResult {
  stored: boolean;
  sharedWithParcels: number;
}

export const courierLocationApi = {
  // Reports the signed-in courier's position. Only stored while they carry an active parcel
  report: async (fix: CourierLocationFix): Promise<CourierLocationUpdateResult> => {
    const response = await apiClient.post<CourierLocationUpdateResult>('/tracking/couriers/me/location', fix);
    return response.data;
  },
};
