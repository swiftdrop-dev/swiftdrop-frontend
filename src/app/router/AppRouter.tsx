import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/context/useAuth';

// Public
import LandingPage from '../../components/shared/LandingPage';
import PublicTracking from '../../features/tracking/pages/PublicTracking';

// Auth
import LoginPage from '../../features/auth/pages/LoginPage';
import RegisterPage from '../../features/auth/pages/RegisterPage';

// Customer
const CustomerDashboard = lazy(() => import('../../features/customer/pages/CustomerDashboard'));
const BookParcel = lazy(() => import('../../features/customer/pages/BookParcel'));
const MyParcels = lazy(() => import('../../features/customer/pages/MyParcels'));
const NotificationsPage = lazy(() => import('../../features/notifications/pages/NotificationsPage'));

// Merchant
const MerchantDashboard = lazy(() => import('../../features/merchant/pages/MerchantDashboard'));
const BulkBooking = lazy(() => import('../../features/merchant/pages/BulkBooking'));
const MerchantParcels = lazy(() => import('../../features/merchant/pages/MerchantParcels'));
import MerchantModuleBoundary from '../../features/merchant/components/MerchantModuleBoundary';
const MerchantOnboardingPage = lazy(() => import('../../features/merchant/pages/MerchantOnboardingPage'));
const MerchantProfile = lazy(() => import('../../features/merchant/pages/MerchantProfile'));
const MerchantApiKeys = lazy(() => import('../../features/merchant/pages/MerchantApiKeys'));
const MerchantOrderCreate = lazy(() => import('../../features/merchant/pages/MerchantOrderCreate'));
const MerchantOrders = lazy(() => import('../../features/merchant/pages/MerchantOrders'));
const MerchantOrderDetail = lazy(() => import('../../features/merchant/pages/MerchantOrderDetail'));
const MerchantWebhooksPage = lazy(() => import('../../features/merchant/pages/MerchantWebhooksPage'));
const AdminMerchantReviewPage = lazy(() => import('../../features/merchant/pages/AdminMerchantReviewPage'));

// Courier
const CourierDashboard = lazy(() => import('../../features/courier/pages/CourierDashboard'));
const AssignedDeliveries = lazy(() => import('../../features/courier/pages/AssignedDeliveries'));
const ProofOfDelivery = lazy(() => import('../../features/courier/pages/ProofOfDelivery'));

// Dispatcher
const DispatcherDashboard = lazy(() => import('../../features/dispatcher/pages/DispatcherDashboard'));
const AssignCourier = lazy(() => import('../../features/dispatcher/pages/AssignCourier'));
const Reports = lazy(() => import('../../features/dispatcher/pages/Reports'));
const DispatcherParcels = lazy(() => import('../../features/dispatcher/pages/DispatcherParcels'));

// Admin Pricing, Users & Estimates
const AdminUsersPage = lazy(() => import('../../features/admin/pages/AdminUsersPage'));
const AdminPricingPage = lazy(() => import('../../features/admin/pages/AdminPricingPage'));
const SettingsPage = lazy(() => import('../../features/settings/pages/SettingsPage'));
const FeeEstimateWidget = lazy(() => import('../../features/customer/components/FeeEstimateWidget'));

import { ProtectedRoute } from '../../components/shared/SharedComponents';
import { AppErrorBoundary, PageLoader } from '../../components/shared/AppErrorBoundary';

const RootRedirect: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) return <LandingPage />;
  const redirects: Record<string, string> = {
    customer: '/customer',
    merchant: '/merchant',
    courier: '/courier',
    dispatcher: '/dispatcher',
    admin: '/admin/users',
  };
  return <Navigate to={redirects[user!.role] ?? '/login'} replace />;
};

export const AppRouter: React.FC = () => {
  return (
    <BrowserRouter>
      <AppErrorBoundary>
      <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<RootRedirect />} />
        <Route path="/track" element={<PublicTracking />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/pricing" element={<div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'var(--bg-base)' }}><FeeEstimateWidget /></div>} />
        <Route path="/estimate" element={<div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'var(--bg-base)' }}><FeeEstimateWidget /></div>} />

        {/* Customer */}
        <Route path="/customer" element={<ProtectedRoute allowedRoles={['customer']}><CustomerDashboard /></ProtectedRoute>} />
        <Route path="/customer/book" element={<ProtectedRoute allowedRoles={['customer']}><BookParcel /></ProtectedRoute>} />
        <Route path="/customer/parcels" element={<ProtectedRoute allowedRoles={['customer']}><MyParcels /></ProtectedRoute>} />
        <Route path="/customer/notifications" element={<ProtectedRoute allowedRoles={['customer']}><NotificationsPage /></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute allowedRoles={['customer', 'merchant', 'courier', 'dispatcher', 'admin']}><NotificationsPage /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute allowedRoles={['customer', 'merchant', 'courier', 'dispatcher', 'admin']}><SettingsPage /></ProtectedRoute>} />

        {/* Merchant */}
        <Route path="/merchant" element={<ProtectedRoute allowedRoles={['merchant']}><MerchantModuleBoundary><MerchantDashboard /></MerchantModuleBoundary></ProtectedRoute>} />
        <Route path="/merchant/book" element={<ProtectedRoute allowedRoles={['merchant']}><Navigate to="/merchant/orders/new" replace /></ProtectedRoute>} />
        <Route path="/merchant/onboarding" element={<ProtectedRoute allowedRoles={['merchant']}><MerchantOnboardingPage /></ProtectedRoute>} />
        <Route path="/merchant/profile" element={<ProtectedRoute allowedRoles={['merchant']}><MerchantModuleBoundary><MerchantProfile /></MerchantModuleBoundary></ProtectedRoute>} />
        <Route path="/merchant/api-keys" element={<ProtectedRoute allowedRoles={['merchant']}><MerchantModuleBoundary><MerchantApiKeys /></MerchantModuleBoundary></ProtectedRoute>} />
        <Route path="/merchant/webhooks" element={<ProtectedRoute allowedRoles={['merchant']}><MerchantModuleBoundary><MerchantWebhooksPage /></MerchantModuleBoundary></ProtectedRoute>} />
        <Route path="/merchant/webhooks/deliveries" element={<ProtectedRoute allowedRoles={['merchant']}><Navigate to="/merchant/webhooks" replace /></ProtectedRoute>} />
        <Route path="/merchant/orders/new" element={<ProtectedRoute allowedRoles={['merchant']}><MerchantModuleBoundary><MerchantOrderCreate /></MerchantModuleBoundary></ProtectedRoute>} />
        <Route path="/merchant/orders" element={<ProtectedRoute allowedRoles={['merchant']}><MerchantModuleBoundary><MerchantOrders /></MerchantModuleBoundary></ProtectedRoute>} />
        <Route path="/merchant/orders/:id" element={<ProtectedRoute allowedRoles={['merchant']}><MerchantModuleBoundary><MerchantOrderDetail /></MerchantModuleBoundary></ProtectedRoute>} />
        <Route path="/merchant/bulk" element={<ProtectedRoute allowedRoles={['merchant']}><BulkBooking /></ProtectedRoute>} />
        <Route path="/merchant/parcels" element={<ProtectedRoute allowedRoles={['merchant']}><MerchantParcels /></ProtectedRoute>} />

        {/* Courier */}
        <Route path="/courier" element={<ProtectedRoute allowedRoles={['courier']}><CourierDashboard /></ProtectedRoute>} />
        <Route path="/courier/deliveries" element={<ProtectedRoute allowedRoles={['courier']}><AssignedDeliveries /></ProtectedRoute>} />
        <Route path="/courier/proof" element={<ProtectedRoute allowedRoles={['courier']}><ProofOfDelivery /></ProtectedRoute>} />

        {/* Dispatcher */}
        <Route path="/dispatcher" element={<ProtectedRoute allowedRoles={['dispatcher', 'admin']}><DispatcherDashboard /></ProtectedRoute>} />
        <Route path="/dispatcher/parcels" element={<ProtectedRoute allowedRoles={['dispatcher', 'admin']}><DispatcherParcels /></ProtectedRoute>} />
        <Route path="/dispatcher/assign" element={<ProtectedRoute allowedRoles={['dispatcher', 'admin']}><AssignCourier /></ProtectedRoute>} />
        <Route path="/dispatcher/reports" element={<ProtectedRoute allowedRoles={['dispatcher', 'admin']}><Reports /></ProtectedRoute>} />

        {/* Admin Compliance, Pricing, Users & Verification */}
        <Route path="/admin/users" element={<ProtectedRoute allowedRoles={['admin']}><AdminUsersPage /></ProtectedRoute>} />
        <Route path="/admin/merchants" element={<ProtectedRoute allowedRoles={['admin']}><AdminMerchantReviewPage /></ProtectedRoute>} />
        <Route path="/admin/merchants/pending" element={<ProtectedRoute allowedRoles={['admin']}><AdminMerchantReviewPage /></ProtectedRoute>} />
        <Route path="/admin/pricing" element={<ProtectedRoute allowedRoles={['admin']}><AdminPricingPage /></ProtectedRoute>} />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      </AppErrorBoundary>
    </BrowserRouter>
  );
};
