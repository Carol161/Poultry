import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Egg, Thermometer } from 'lucide-react';

const MOCK_DATA = [
  { name: 'Mon', eggs: 4000, broken: 240 },
  { name: 'Tue', eggs: 3000, broken: 139 },
  { name: 'Wed', eggs: 2000, broken: 980 },
  { name: 'Thu', eggs: 2780, broken: 390 },
  { name: 'Fri', eggs: 1890, broken: 480 },
  { name: 'Sat', eggs: 2390, broken: 380 },
  { name: 'Sun', eggs: 3490, broken: 430 },
];

export default function ProductionDashboard() {
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-3xl font-bold text-gray-800">Production Overview</h2>
      </header>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-lg shadow border border-gray-100">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-yellow-100 rounded-full text-yellow-600">
              <Egg size={24} />
            </div>
            <div>
              <p className="text-sm text-gray-500">Daily Egg Collection</p>
              <h3 className="text-2xl font-bold">24,500</h3>
              <p className="text-green-500 text-sm">↑ 12% vs last week</p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow border border-gray-100">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-red-100 rounded-full text-red-600">
              <Egg size={24} className="opacity-50" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Breakage Rate</p>
              <h3 className="text-2xl font-bold">1.2%</h3>
              <p className="text-red-500 text-sm">↑ 0.1% vs target</p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow border border-gray-100">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-blue-100 rounded-full text-blue-600">
              <Thermometer size={24} />
            </div>
            <div>
              <p className="text-sm text-gray-500">Avg House Temp</p>
              <h3 className="text-2xl font-bold">24.5°C</h3>
              <p className="text-green-500 text-sm">Optimal Range</p>
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="bg-white p-6 rounded-lg shadow">
        <h3 className="text-xl font-semibold mb-6">Weekly Production Trends</h3>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={MOCK_DATA}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="eggs" fill="#eab308" name="Total Eggs" />
              <Bar dataKey="broken" fill="#ef4444" name="Broken/Rejects" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
