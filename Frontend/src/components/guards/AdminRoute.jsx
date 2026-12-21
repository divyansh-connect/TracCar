import React from 'react';
import { Navigate } from 'react-router-dom';

export default function AdminRoute({ user, children }) {
  if (!user?.administrator) {
    return <Navigate to="/live-tracking" replace />;
  }

  return children;
}
