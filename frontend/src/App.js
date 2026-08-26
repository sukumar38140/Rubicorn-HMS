import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { I18nProvider } from "@/contexts/I18nContext";
import { Toaster } from "sonner";

import Layout from "@/components/Layout";
import Login from "@/pages/Login";
import Dashboard from "@/pages/Dashboard";
import NewPatient from "@/pages/NewPatient";
import Patients from "@/pages/Patients";
import PatientDetail from "@/pages/PatientDetail";
import OPD from "@/pages/OPD";
import OPDConsult from "@/pages/OPDConsult";
import Appointments from "@/pages/Appointments";
import IPD from "@/pages/IPD";
import Lab from "@/pages/Lab";
import LabResults from "@/pages/LabResults";
import Pharmacy from "@/pages/Pharmacy";
import Billing from "@/pages/Billing";
import BillDetail from "@/pages/BillDetail";
import Reports from "@/pages/Reports";
import Staff from "@/pages/Staff";
import StaffProfile from "@/pages/StaffProfile";
import Attendance from "@/pages/Attendance";
import Insurance from "@/pages/Insurance";
import PublicLabReport from "@/pages/PublicLabReport";
import PublicPrescription from "@/pages/PublicPrescription";

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-slate-500">Loading Rubicorn HMS...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <I18nProvider>
        <Toaster position="top-right" richColors />
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/lab-report" element={<PublicLabReport />} />
            <Route path="/prescription" element={<PublicPrescription />} />

            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Dashboard />} />
              <Route path="patients/new" element={<NewPatient />} />
              <Route path="patients" element={<Patients />} />
              <Route path="patients/:id" element={<PatientDetail />} />
              <Route path="opd" element={<OPD />} />
              <Route path="opd/:vid" element={<OPDConsult />} />
              <Route path="appointments" element={<Appointments />} />
              <Route path="ipd" element={<IPD />} />
              <Route path="lab" element={<Lab />} />
              <Route path="lab/:id" element={<LabResults />} />
              <Route path="pharmacy" element={<Pharmacy />} />
              <Route path="billing" element={<Billing />} />
              <Route path="billing/:id" element={<BillDetail />} />
              <Route path="reports" element={<Reports />} />
              <Route path="staff" element={<Staff />} />
              <Route path="staff/:id" element={<StaffProfile />} />
              <Route path="attendance" element={<Attendance />} />
              <Route path="insurance" element={<Insurance />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </I18nProvider>
    </AuthProvider>
  );
}
