import React from 'react';
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import { Home, Egg, Warehouse, Activity, FileText } from 'lucide-react';
import FarmDashboard from './pages/FarmDashboard';
import ProductionDashboard from './pages/ProductionDashboard';
import HatcheryDashboard from './pages/HatcheryDashboard';

function App() {
  return (
    <Router>
      <div className="flex h-screen bg-gray-100">
        {/* Sidebar */}
        <aside className="w-64 bg-slate-900 text-white p-6">
          <h1 className="text-2xl font-bold mb-8 flex items-center gap-2">
            <Activity className="text-yellow-500" />
            PoultryMS
          </h1>
          <nav className="space-y-4">
            <Link to="/" className="flex items-center gap-3 p-3 rounded hover:bg-slate-800">
              <Home size={20} /> Farm Profile
            </Link>
            <Link to="/production" className="flex items-center gap-3 p-3 rounded hover:bg-slate-800">
              <Egg size={20} /> Production
            </Link>
            <Link to="/hatchery" className="flex items-center gap-3 p-3 rounded hover:bg-slate-800">
              <Warehouse size={20} /> Hatchery
            </Link>
             <Link to="/compliance" className="flex items-center gap-3 p-3 rounded hover:bg-slate-800">
              <FileText size={20} /> Compliance
            </Link>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-auto p-8">
          <Routes>
            <Route path="/" element={<FarmDashboard />} />
            <Route path="/production" element={<ProductionDashboard />} />
            <Route path="/hatchery" element={<HatcheryDashboard />} />
            <Route path="/compliance" element={<div className="text-2xl">Compliance Documents (See Farm)</div>} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;
