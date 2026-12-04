import React, { useState, useEffect, useCallback, lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import {
  Package,
  PlusCircle,
  Clock,
  CheckCircle,
  XCircle,
  MapPin,
  Truck,
  ArrowRight,
} from "lucide-react";

import DashboardLayout from "../../../components/layout/DashboardLayout";
import {
  StatCard,
  StatusBadge,
  EmptyState,
} from "../../../components/shared/SharedComponents";

import { useAuth } from "../../auth/context/useAuth";
import { customerParcelApi, type ParcelBookingResponse } from "../services/customer-parcel.api";
import type { Parcel, ParcelStatus, ParcelSize, Address, StatusEvent } from "../../../types/global.types";
import { trackingApi } from "../../tracking/api/tracking.api";
import { useLiveTracking } from "../../tracking/hooks/useLiveTracking";
import "../customer.css";

const CourierLiveMap = lazy(() => import("../../tracking/components/CourierLiveMap"));

const ACTIVE_STATUSES = new Set<ParcelStatus>([
  "pending", "assigned", "picked_up", "in_transit", "out_for_delivery",
]);

const DELIVERY_STEPS = [
  { status: "pending", label: "Booked" },
  { status: "assigned", label: "Courier assigned" },
  { status: "picked_up", label: "Picked up" },
  { status: "in_transit", label: "In transit" },
  { status: "out_for_delivery", label: "Out for delivery" },
  { status: "delivered", label: "Delivered" },
] as const;

function parseAddress(addrStr?: string): Address {
  if (!addrStr) return { street: "", city: "", district: "" };
  const parts = addrStr.split(",").map((p) => p.trim());
  return {
    street: parts[0] || "",
    city: parts[1] || "",
    district: parts[2] || "",
  };
}

function mapStatus(backendStatus: string): ParcelStatus {
  const s = backendStatus.toLowerCase();
  if (s === "created") return "pending";
  if (s === "assigned") return "assigned";
  if (s === "picked_up" || s === "pickedup") return "picked_up";
  if (s === "in_transit") return "in_transit";
  if (s === "out_for_delivery") return "out_for_delivery";
  if (s === "delivered") return "delivered";
  if (s === "failed") return "failed";
  if (s === "cancelled") return "cancelled";
  if (s === "returned") return "returned";
  return "pending";
}

function mapResponseToParcel(item: ParcelBookingResponse): Parcel {
  const status = mapStatus(item.status);
  return {
    id: item.id,
    trackingNumber: item.trackingNumber,
    status,
    senderId: item.senderId,
    senderName: item.senderName || "",
    senderPhone: item.senderPhone || "",
    senderType: "customer",
    recipientName: item.recipientName,
    recipientPhone: item.recipientPhone,
    recipientAddress: parseAddress(item.recipientAddress),
    pickupAddress: parseAddress(item.pickupAddress),
    description: item.description || "",
    weight: item.weightKg || 1,
    size: (item.parcelSize?.toLowerCase() || "sm") as ParcelSize,
    fragile: !!item.fragile,
    deliveryFee: item.totalFee || 0,
    totalFee: item.totalFee || 0,
    paymentStatus: (item.paymentStatus?.toLowerCase() || "pending") as "pending" | "paid" | "refunded",
    paymentMethod: (item.paymentMethod?.toLowerCase() || "cod") as "cod" | "online",
    courierId: item.courierId || undefined,
    estimatedDeliveryDate: item.estimatedDeliveryDate || undefined,
    createdAt: item.createdAt || new Date().toISOString(),
    statusHistory: [
      {
        status,
        timestamp: item.createdAt || new Date().toISOString(),
        note: `Current status: ${item.status}`,
      },
    ],
  };
}

const CustomerDashboard: React.FC = () => {
  const { user } = useAuth();
  const [myParcels, setMyParcels] = useState<Parcel[]>([]);
  const [loading, setLoading] = useState(true);
  const [trackingEvents, setTrackingEvents] = useState<StatusEvent[]>([]);

  const fetchParcels = useCallback(async () => {
    try {
      setLoading(true);
      const res = await customerParcelApi.getMyParcels({ size: 20 });
      if (res && Array.isArray(res.content)) {
        setMyParcels(res.content.map(mapResponseToParcel));
      }
    } catch (err) {
      console.error("Failed to load customer dashboard parcels:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Fetches from or subscribes to an external system; loading state is part of that sync.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchParcels();
  }, [fetchParcels]);

  const activeParcel = [...myParcels]
    .filter((parcel) => ACTIVE_STATUSES.has(parcel.status))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0] ?? null;
  const activeTrackingNumber = activeParcel?.trackingNumber;
  const liveTracking = useLiveTracking(activeTrackingNumber, "owner");
  const isLive = liveTracking.streamState === "live";

  const refreshTracking = useCallback(async (trackingNumber: string, isCurrent: () => boolean) => {
    try {
      let data;
      try {
        data = await trackingApi.getCustomerTracking(trackingNumber);
      } catch {
        data = await trackingApi.getPublicTracking(trackingNumber);
      }
      if (!isCurrent()) return;

      const events = (data.timeline ?? []).map((event) => ({
        status: mapStatus(event.status),
        timestamp: event.timestamp,
        note: event.description || event.title,
        location: event.location || undefined,
      }));
      setTrackingEvents(events);

      if (data.status) {
        const status = mapStatus(data.status);
        setMyParcels((current) => current.map((parcel) =>
          parcel.trackingNumber === trackingNumber ? { ...parcel, status } : parcel,
        ));
      }
    } catch {
      if (isCurrent()) setTrackingEvents([]);
    }
  }, []);

  useEffect(() => {
    if (!activeTrackingNumber) {
      setTrackingEvents([]);
      return;
    }
    let cancelled = false;
    void refreshTracking(activeTrackingNumber, () => !cancelled);
    return () => { cancelled = true; };
  }, [activeTrackingNumber, liveTracking.revision, refreshTracking]);

  useEffect(() => {
    if (!activeTrackingNumber || isLive) return;
    let cancelled = false;
    const timer = window.setInterval(() => {
      void refreshTracking(activeTrackingNumber, () => !cancelled);
    }, 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeTrackingNumber, isLive, refreshTracking]);

  const stats = {
    total: myParcels.length,

    delivered: myParcels.filter(
      (parcel) => parcel.status === "delivered",
    ).length,

    pending: myParcels.filter((parcel) =>
      [
        "pending",
        "assigned",
        "picked_up",
        "in_transit",
        "out_for_delivery",
      ].includes(parcel.status),
    ).length,

    cancelled: myParcels.filter(
      (parcel) => parcel.status === "cancelled",
    ).length,
  };

  const recent = myParcels.slice(0, 5);
  const activeStepIndex = activeParcel
    ? DELIVERY_STEPS.findIndex((item) => item.status === activeParcel.status)
    : -1;
  const progressPercent = activeStepIndex < 0
    ? 0
    : (activeStepIndex / (DELIVERY_STEPS.length - 1)) * 100;

  return (
    <DashboardLayout>
      <div className="customer-dashboard-heading">
        <div>
          <span className="customer-dashboard-kicker">CUSTOMER OVERVIEW</span>
          <h1>Good to see you, {user?.name.split(" ")[0] ?? "Customer"}</h1>
          <p>Your shipments and delivery updates, all in one place.</p>
        </div>
        <Link to="/customer/book" className="btn btn-primary">
          <PlusCircle size={16} />
          Book a parcel
        </Link>
      </div>

      {/* Statistics */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <StatCard
          icon={<Package size={20} />}
          value={stats.total}
          label="Total Parcels"
          variant="primary"
        />

        <StatCard
          icon={<CheckCircle size={20} />}
          value={stats.delivered}
          label="Delivered"
          variant="success"
        />

        <StatCard
          icon={<Clock size={20} />}
          value={stats.pending}
          label="In Progress"
          variant="warning"
        />

        <StatCard
          icon={<XCircle size={20} />}
          value={stats.cancelled}
          label="Cancelled"
          variant="danger"
        />
      </div>

      <section className="customer-active-shipment card" aria-labelledby="active-shipment-title">
        <div className="customer-active-main">
          <div className="customer-active-heading">
            <div>
              <span className="customer-dashboard-kicker">CURRENT DELIVERY</span>
              <h2 id="active-shipment-title">
                {activeParcel ? `Shipment ${activeParcel.trackingNumber}` : loading ? "Loading shipments" : "No active deliveries"}
              </h2>
            </div>
            {activeParcel && (
              <span className={`customer-live-pill ${isLive ? "is-live" : ""}`}>
                <span />{isLive ? "Live updates" : "Status tracking"}
              </span>
            )}
          </div>

          {activeParcel ? (
            <>
              <div className="customer-active-summary">
                <div>
                  <span>Delivering to</span>
                  <strong>{activeParcel.recipientName}</strong>
                </div>
                <div>
                  <span>Destination</span>
                  <strong>
                    {[activeParcel.recipientAddress.city, activeParcel.recipientAddress.district]
                      .filter(Boolean).join(", ") || "Address on booking"}
                  </strong>
                </div>
                <div>
                  <span>Expected delivery</span>
                  <strong>
                    {activeParcel.estimatedDeliveryDate
                      ? new Date(activeParcel.estimatedDeliveryDate).toLocaleDateString("en-LK")
                      : "Date pending"}
                  </strong>
                </div>
              </div>

              <div className="customer-progress-block">
                <div className="customer-progress-title">
                  <span>Delivery progress</span>
                  <StatusBadge status={activeParcel.status} />
                </div>
                <div className="customer-progress-track" aria-label={`Delivery ${Math.round(progressPercent)}% complete`}>
                  <div className="customer-progress-fill" style={{ width: `${progressPercent}%` }} />
                  {DELIVERY_STEPS.map((item, index) => (
                    <span
                      key={item.status}
                      className={`customer-progress-stop ${index <= activeStepIndex ? "is-complete" : ""}`}
                      style={{ left: `${(index / (DELIVERY_STEPS.length - 1)) * 100}%` }}
                      title={item.label}
                    />
                  ))}
                  <span className="customer-progress-vehicle" style={{ left: `${progressPercent}%` }} aria-hidden="true">
                    <Truck size={16} />
                  </span>
                </div>
                <div className="customer-progress-labels">
                  {DELIVERY_STEPS.map((item) => <span key={item.status}>{item.label}</span>)}
                </div>
                <p className="customer-progress-note">
                  {trackingEvents.length > 0
                    ? `${trackingEvents[trackingEvents.length - 1].note || "Latest update"}${trackingEvents[trackingEvents.length - 1].location ? ` · ${trackingEvents[trackingEvents.length - 1].location}` : ""}`
                    : "Live courier location appears after pickup when the courier starts sharing their position."}
                </p>
              </div>

              <Link
                to={`/track?q=${encodeURIComponent(activeParcel.trackingNumber)}`}
                className="btn btn-secondary btn-sm customer-active-track-link"
              >
                Open tracking details <ArrowRight size={15} />
              </Link>
            </>
          ) : (
            <div className="customer-no-active">
              <p>{loading ? "Checking your latest delivery…" : "Your latest deliveries will appear here as soon as you book a parcel."}</p>
              {!loading && <Link to="/customer/parcels" className="btn btn-secondary btn-sm">View shipment history</Link>}
            </div>
          )}
        </div>

        <div className="customer-active-map">
          {activeParcel && liveTracking.courierLocation ? (
            <Suspense fallback={<div className="customer-map-placeholder">Loading live map…</div>}>
              <CourierLiveMap location={liveTracking.courierLocation} />
            </Suspense>
          ) : (
            <div className="customer-map-placeholder">
              <div className="customer-map-grid" aria-hidden="true" />
              <span className="customer-map-pin"><MapPin size={19} /></span>
              <strong>{activeParcel ? "Courier map" : loading ? "Loading map" : "Shipment map"}</strong>
              <span>{activeParcel ? "Map starts when the courier shares a live location" : loading ? "Loading your shipment details" : "Book a parcel to start tracking"}</span>
              {activeParcel && <Truck className="customer-map-truck" size={23} aria-hidden="true" />}
            </div>
          )}
        </div>
      </section>

      {/* Recent parcels */}
      <div className="card">
        <div className="card-header">
          <span className="card-title">Recent Shipments</span>

          <Link
            to="/customer/parcels"
            className="btn btn-ghost btn-sm"
          >
            View All
          </Link>
        </div>

        <div className="table-wrapper">
          {loading && myParcels.length === 0 ? (
            <div style={{ padding: "40px 20px", textAlign: "center", color: "var(--text-muted)" }}>
              Loading shipments...
            </div>
          ) : recent.length === 0 ? (
            <EmptyState
              title="No parcels yet"
              description="Book your first parcel to get started."
              action={
                <Link
                  to="/customer/book"
                  className="btn btn-primary"
                >
                  <PlusCircle size={16} />
                  Book Now
                </Link>
              }
            />
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Tracking #</th>
                  <th>Recipient</th>
                  <th>Destination</th>
                  <th>Status</th>
                  <th>Fee</th>
                  <th>Date</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {recent.map((parcel, index) => (
                  <tr
                    key={parcel.id}
                    className="animate-fade-in"
                    style={{
                      animationDelay: `${index * 60}ms`,
                    }}
                  >
                    <td>
                      <strong
                        style={{
                          fontFamily: "var(--font-mono)",
                          fontSize: 12,
                        }}
                      >
                        {parcel.trackingNumber}
                      </strong>
                    </td>

                    <td>{parcel.recipientName}</td>

                    <td>
                      <div>{parcel.recipientAddress.city || "—"}</div>
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        {parcel.recipientAddress.district}
                      </span>
                    </td>

                    <td>
                      <StatusBadge status={parcel.status} />
                    </td>

                    <td>
                      {parcel.totalFee ? (
                        <span style={{ color: "var(--success)", fontWeight: 600 }}>
                          Rs. {parcel.totalFee.toLocaleString()}
                        </span>
                      ) : (
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            color: "#d97706",
                            background: "#fef3c7",
                            padding: "2px 6px",
                            borderRadius: 4,
                          }}
                        >
                          Pending Pricing
                        </span>
                      )}
                    </td>

                    <td>
                      {new Date(
                        parcel.createdAt,
                      ).toLocaleDateString("en-LK")}
                    </td>

                    <td>
                      <Link
                        to={`/track?q=${encodeURIComponent(
                          parcel.trackingNumber,
                        )}`}
                        className="btn btn-ghost btn-sm"
                      >
                        Track
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

    </DashboardLayout>
  );
};

export default CustomerDashboard;
