import React, { useState, useEffect } from 'react';
import { Building, MapPin, ShieldCheck, AlertTriangle } from 'lucide-react';

// Mock data since we can't fetch from backend without running it
const MOCK_FARMS = [
  { id: '1', name: 'Sunrise Valley Farm', address: '123 Rural Rd', status: 'active', compliance_status: 'valid' },
  { id: '2', name: 'Highland Layer Complex', address: '456 Hilltop', status: 'active', compliance_status: 'expired' }
];

export default function FarmDashboard() {
  const [farms, setFarms] = useState(MOCK_FARMS);

  return (
    <div className="space-y-6">
      <header className="flex justify-between items-center">
        <h2 className="text-3xl font-bold text-gray-800">Farm Management</h2>
        <button className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
          + Register New Farm
        </button>
      </header>

      {/* Farm List */}
      <div className="grid md:grid-cols-2 gap-6">
        {farms.map(farm => (
          <div key={farm.id} className="bg-white p-6 rounded-lg shadow-md border border-gray-200">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="text-xl font-semibold flex items-center gap-2">
                  <Building size={20} className="text-gray-500" />
                  {farm.name}
                </h3>
                <p className="text-gray-500 flex items-center gap-1 mt-1">
                  <MapPin size={16} /> {farm.address}
                </p>
              </div>
              <span className={`px-3 py-1 rounded-full text-sm ${
                farm.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
              }`}>
                {farm.status}
              </span>
            </div>

            <div className="border-t pt-4 mt-4 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-gray-600">Compliance Status</span>
                <div className="flex items-center gap-2">
                    {farm.compliance_status === 'valid' ? (
                        <span className="flex items-center text-green-600 gap-1"><ShieldCheck size={16}/> Compliant</span>
                    ) : (
                        <span className="flex items-center text-red-600 gap-1"><AlertTriangle size={16}/> Attention Needed</span>
                    )}
                </div>
              </div>
              
              <div className="flex gap-2 mt-4">
                <button className="flex-1 bg-gray-100 py-2 rounded text-sm font-medium hover:bg-gray-200">
                    View Documents
                </button>
                 <button className="flex-1 bg-gray-100 py-2 rounded text-sm font-medium hover:bg-gray-200">
                    Biosecurity Log
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
