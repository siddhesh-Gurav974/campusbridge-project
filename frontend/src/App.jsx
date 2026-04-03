import React from "react";
import { AuthProvider } from './context/AuthContext.jsx';
import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from './context/AuthContext.jsx';

// Components
import NavBar from './components/ui/componentslite/NavBar.jsx';
import Home from './components/ui/componentslite/Home.jsx';
import PrivacyPolicy from './components/ui/componentslite/PrivacyPolicy.jsx';
import Jobs from './components/ui/componentslite/Jobs.jsx';
import Profile from './components/ui/componentslite/Profile.jsx'; 
import JobDetail from './components/ui/componentslite/JobDetail.jsx';
import JobApplicationForm from './components/ui/componentslite/JobApplicationForm.jsx';

// Dashboards
import StudentDashboard from './components/ui/componentslite/StudentDashboard.jsx';
import AlumniDashboard from './components/ui/componentslite/AlumniDashboard.jsx';
import AdminDashboard from './components/ui/componentslite/AdminDashboard.jsx';


// Authentication
import Login from './components/ui/authentication/Login.jsx';
import Register from './components/ui/authentication/Register.jsx';


function App() {
  const { loading } = useAuth();
  return (
    <AuthProvider>
      <HashRouter>
        <NavBar />
        {loading ? (
          <div className="flex items-center justify-center min-h-screen">
            <div className="text-lg">Loading...</div>
          </div>
        ) : (
          <Routes>
        <Route path="/" element={<Home />} />
        
        {/* Authentication Routes */}
        <Route path="/register" element={<Register />} /> 
        <Route path="/login" element={<Login />} />      
        
        {/* Main Application Routes */}
        <Route path="/jobs" element={<Jobs />} /> 
        <Route path="/jobs/:id" element={<JobDetail />} /> 
        
        {/* Job Application Route */}
        <Route path="/apply/:jobId" element={<JobApplicationForm />} /> 
        
		<Route path="/privacy-policy" element={<PrivacyPolicy />} />
        
        {/* Dashboards Routes */}
        <Route path="/student/dashboard" element={<ProtectedRoute roles={['student']}>
          <StudentDashboard />
        </ProtectedRoute>} /> 
        <Route path="/alumni/dashboard" element={<ProtectedRoute roles={['alumni', 'alumini']}>
          <AlumniDashboard />
        </ProtectedRoute>} />
        <Route path="/admin/dashboard" element={<ProtectedRoute roles={['admin']}>
          <AdminDashboard />
        </ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute roles={['student', 'alumni', 'admin']}><Profile /></ProtectedRoute>} />
      </Routes>
        )}
      </HashRouter>
    </AuthProvider>
  );
}

const ProtectedRoute = ({ children, roles }) => {
  const { user, loading } = useAuth();
  
  if (loading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }
  
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  
  const userRole = user.role?.toLowerCase();
  if (roles && !roles.includes(userRole)) {
    return <Navigate to="/" replace />;
  }
  
  return children;
};

export default App;