import React from 'react';
import { Activity, Thermometer, Wind } from 'lucide-react';

const MOCK_BATCHES = [
  { id: '1', batch_no: 'H-2024-001', set_date: '2024-02-01', eggs: 5000, status: 'incubating', days_left: 4 },
  { id: '2', batch_no: 'H-2024-002', set_date: '2024-02-10', eggs: 4500, status: 'incubating', days_left: 13 },
];

export default function HatcheryDashboard() {
  return (
    <div className="space-y-6">
      <header className="flex justify-between items-center">
        <h2 className="text-3xl font-bold text-gray-800">Hatchery Management</h2>
        <button className="bg-purple-600 text-white px-4 py-2 rounded hover:bg-purple-700">
          + Set New Batch
        </button>
      </header>

      {/* Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-lg shadow-sm border-l-4 border-green-500">
          <p className="text-gray-500 text-sm uppercase font-semibold">Fertility Rate</p>
          <h3 className="text-3xl font-bold mt-2">94.5%</h3>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border-l-4 border-blue-500">
           <p className="text-gray-500 text-sm uppercase font-semibold">Hatchability</p>
           <h3 className="text-3xl font-bold mt-2">88.2%</h3>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border-l-4 border-purple-500">
           <p className="text-gray-500 text-sm uppercase font-semibold">Active Eggs</p>
           <h3 className="text-3xl font-bold mt-2">9,500</h3>
        </div>
      </div>

      {/* Active Batches */}
      <h3 className="text-xl font-semibold mt-4">Active Incubation Batches</h3>
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Batch #</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Set Date</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Eggs Set</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {MOCK_BATCHES.map((batch) => (
              <tr key={batch.id}>
                <td className="px-6 py-4 whitespace-nowrap font-medium text-gray-900">{batch.batch_no}</td>
                <td className="px-6 py-4 whitespace-nowrap text-gray-500">{batch.set_date}</td>
                <td className="px-6 py-4 whitespace-nowrap text-gray-900">{batch.eggs.toLocaleString()}</td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800">
                    {batch.status} ({batch.days_left} days left)
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-blue-600 hover:text-blue-900 cursor-pointer">
                  Monitor
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
