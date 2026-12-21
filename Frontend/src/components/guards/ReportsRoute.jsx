import React from 'react';
import { Navigate } from 'react-router-dom';

export default function ReportsRoute({ user, children }) {
  if (user?.disableReports) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
