import React from 'react';
import { HashRouter as Router, Route, Routes } from 'react-router-dom';
import MainLayout from './pages/MainLayout/MainLayout';
import ProblemPage from './pages/ProblemPage/ProblemPage';

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<MainLayout />} />
        <Route path="/main" element={<MainLayout />} />
        <Route path="/problem" element={<ProblemPage />} />
      </Routes>
    </Router>
  );
}

export default App;
