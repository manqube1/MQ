import React, { useState, useEffect } from 'react';
import { Camera, CheckCircle, Search, ArrowLeft, ArrowRight, User, MapPin, Phone, RefreshCw } from 'lucide-react';

// मुख्य एप्लीकेशन कॉम्पोनेंट
export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard, entry, selection
  const [selectedTrade, setSelectedTrade] = useState('Refrigeration');
  const [isAmc, setIsAmc] = useState(null);
  const [uniqueId, setUniqueId] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [ scannedData, setScannedData] = useState({});

  // फॉर्म स्टेट
  const [formData, setFormData] = useState({
    customerName: '',
    customerAddress: '',
    unitModel: '',
    unitSerial: '',
    outdoorModel: '',
    outdoorSerial: '',
    compressorModel: '',
    compressorSerial: '',
    motorModel: '',
    motorSerial: '',
  });

  // मास्टर डेटा से ऑटो-फिल सिम्युलेटर
  const handleAmcLookup = () => {
    if (!uniqueId) return;
    setLoading(true);
    setTimeout(() => {
      setFormData({
        customerName: 'राजेश कुमार',
        customerAddress: 'फ्लैट नंबर 204, सिविल लाइंस',
        unitModel: 'FTKF50TV',
        unitSerial: 'UC908123',
        outdoorModel: 'RKF50TV',
        outdoorSerial: 'OC701234',
        compressorModel: 'JT1GFTEY',
        compressorSerial: 'CC554433',
        motorModel: 'RPG20D',
        motorSerial: 'MC112233',
      });
      setLoading(false);
    }, 1000);
  };

  // मोबाइल नंबर से पुराना रिकॉर्ड खोजने का सिम्युलेटर
  const handleMobileLookup = () => {
    if (mobileNumber.length !== 10) return;
    setLoading(true);
    setTimeout(() => {
      setFormData({
        customerName: 'सुनील वर्मा',
        customerAddress: 'हाउस नंबर 45, कर्नलगंज',
        unitModel: 'CS-VU18UKY',
        unitSerial: 'UC123987',
        outdoorModel: 'CU-VU18UKY',
        outdoorSerial: 'OC456789',
        compressorModel: '5RS102',
        compressorSerial: 'CC998877',
        motorModel: 'SIC-71FW',
        motorSerial: 'MC334455',
      });
      setLoading(false);
    }, 1000);
  };

  // AI फोटो स्कैनिंग सिम्युलेटर
  const handleAiScan = (fieldGroup) => {
    setLoading(true);
    setTimeout(() => {
      const simulatedModels = {
        unit: { model: 'AI-UNIT-99', serial: 'SN-UNIT-888' },
        outdoor: { model: 'AI-OUT-77', serial: 'SN-OUT-666' },
        compressor: { model: 'AI-COMP-55', serial: 'SN-COMP-444' },
        motor: { model: 'AI-MOT-33', serial: 'SN-MOT-222' },
      };
      const data = simulatedModels[fieldGroup];
      if (data) {
        setFormData(prev => ({
          ...prev,
          [${fieldGroup}Model]: data.model,
          [${fieldGroup}Serial]: data.serial,
        }));
      }
      setLoading(false);
    }, 1500);
  };

  const handleSave = () => {
    alert('जॉब शीट सफलतापूर्वक सहेज ली गई!');
    setActiveTab('dashboard');
    // रिसेट फॉर्म
    setIsAmc(null);
    setUniqueId('');
    setMobileNumber('');
    setFormData({
      customerName: '', customerAddress: '', unitModel: '', unitSerial: '',
      outdoorModel: '', outdoorSerial: '', compressorModel: '', compressorSerial: '',
      motorModel: '', motorSerial: '',
    });
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* फिक्स्ड हेडर विथ 10mm स्पेसिंग */}
      <header className="sticky top-0 z-50 bg-blue-600 text-white shadow-md">
        <div className="flex items-center justify-between py-3 px-[10mm]">
          <button 
            onClick={() => setActiveTab(activeTab === 'entry' ? 'selection' : 'dashboard')}
            className="p-1 rounded hover:bg-blue-700"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          
          <h1 className="text-lg font-bold truncate mx-4">
            {selectedTrade} Service
          </h1>

          <button 
            onClick={() => alert("आगे बढ़ने के लिए फील्ड्स भरें")}
            className="p-1 rounded hover:bg-blue-700"
          >
            <ArrowRight className="w-6 h-6" />
          </button>
        </div>
      </header>

      {/* मुख्य कंटेंट एरिया */}
      <main className="flex-1 max-w-xl w-full mx-auto p-4">
        {activeTab === 'dashboard' && (
          <div className="space-y-4">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <h2 className="text-xl font-semibold mb-4 text-gray-800">डैशबोर्ड</h2>
              <button
                onClick={() => setActiveTab('selection')}
                className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium shadow hover:bg-blue-700 transition"
              >
                + New Job Sheet Entry
              </button>
            </div>
          </div>
        )}

        {activeTab === 'selection' && (
          <div className="space-y-4 bg-white p-6 rounded-xl shadow-sm border border-gray-200">
            <h2 className="text-lg font-semibold text-gray-800 border-b pb-2">ट्रेड का चयन करें</h2>
            <div className="grid grid-cols-1 gap-3">
              {['Refrigeration', 'Electrical', 'Civil', 'Mechanical', 'Plumbing'].map((trade) => (
                <button
                  key={trade}
                  onClick={() => {
                    setSelectedTrade(trade);
                    setActiveTab('entry');
                  }}
                  className={`p-4 text-left font-medium rounded-lg border transition ${
                    selectedTrade === trade 
                      ? 'border-blue-600 bg-blue-50 text-blue-800' 
                      : 'border-gray-200 hover:bg-gray-50 text-gray-700'
                  }`}
                >
                  {trade} Department
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'entry' && (
          <div className="space-y-6 bg-white p-6 rounded-xl shadow-sm border border-gray-200">
            <h2 className="text-lg font-bold text-gray-800 border-b pb-2">
              {selectedTrade} Job Sheet Entry
            </h2>

            {/* 1. AMC Yes/No सेक्शन */}
            <div className="space-y-3">
              <label className="block text-sm font-medium text-gray-700">क्या यह AMC के अंतर्गत आता है?</label>
              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setIsAmc(true)}
                  className={`py-2 px-4 rounded-lg border font-medium ${
                    isAmc === true ? 'bg-green-600 text-white border-green-600' : 'border-gray-300 text-gray-700'
                  }`}
                >
                  YES
                </button>
                <button
                  type="button"
                  onClick={() => setIsAmc(false)}
                  className={`py-2 px-4 rounded-lg border font-medium ${
                    isAmc === false ? 'bg-amber-600 text-white border-amber-600' : 'border-gray-300 text-gray-700'
                  }`}
                >
                  NO
                </button>
              </div>
            </div>

            {/* AMC होने पर यूनिक ID इनपुट */}
            {isAmc === true && (
              <div className="space-y-2 p-4 bg-green-50 rounded-lg border border-green-200">
                <label className="block text-sm font-medium text-green-900">यूनिक ID दर्ज करें</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={uniqueId}
                    onChange={(e) => setUniqueId(e.target.value)}
                    placeholder="उदा. HRS-ID-123"
                    className="flex-1 p-2 border border-green-300 rounded-lg text-sm bg-white"
                  />
                  <button
                    onClick={handleAmcLookup}
                    disabled={loading}
                    className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1"
                  >
                    {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    भरो
                  </button>
                </div>
              </div>
            )}

            {/* Non-AMC होने पर मोबाइल नंबर इनपुट */}
            {isAmc === false && (
              <div className="space-y-2 p-4 bg-amber-50 rounded-lg border border-amber-200">
                <label className="block text-sm font-medium text-amber-900">कस्टमर का मोबाइल नंबर</label>
                <div className="flex gap-2">
                  <input
                    type="tel"
                    maxLength={10}
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="10 अंकों का मोबाइल नंबर"
                    className="flex-1 p-2 border border-amber-300 rounded-lg text-sm bg-white"
                  />
                  <button
                    onClick={handleMobileLookup}
                    disabled={loading}
                    className="bg-amber-600 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1"
                  >
                    {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    चेक करें
                  </button>
                </div>
              </div>
            )}

            {/* कस्टमर का नाम और पता */}
            <div className="space-y-4 pt-4 border-t border-gray-100">
              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">कस्टमर का नाम</label>
                <div className="relative">
                  <User className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={formData.customerName}
                    onChange={(e) => setFormData({...formData, customerName: e.target.value})}
                    placeholder="नाम दर्ज करें"
                    className="w-full pl-10 p-2.5 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">पता</label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
                  <textarea
                    rows="2"
                    value={formData.customerAddress}
                    onChange={(e) => setFormData({...formData, customerAddress: e.target.value})}
                    placeholder="पूरा पता लिखें"
                    className="w-full pl-10 p-2.5 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              </div>
            </div>

            {/* री-यूजेबल सेक्शन फंक्शन: मॉडल/सीरियल + AI फोटो */}
            <div className="space-y-6 pt-4 border-t border-gray-100">
              {renderModelSection('यूनीट / इनडोर (Unit / Indoor)', formData.unitModel, formData.unitSerial, (m, s) => setFormData({...formData, unitModel: m, unitSerial: s}), () => handleAiScan('unit'))}
              {renderModelSection('आउटडोर (Outdoor)', formData.outdoorModel, formData.outdoorSerial, (m, s) => setFormData({...formData, outdoorModel: m, outdoorSerial: s}), () => handleAiScan('outdoor'))}
              {renderModelSection('कंप्रेसर (Compressor)', formData.compressorModel, formData.compressorSerial, (m, s) => setFormData({...formData, compressorModel: m, compressorSerial: s}), () => handleAiScan('compressor'))}
              {renderModelSection('फैन मोटर (Fan Motor)', formData.motorModel, formData.motorSerial, (m, s) => setFormData({...formData, motorModel: m, motorSerial: s}), () => handleAiScan('motor'))}
            </div>

            <button
              onClick={handleSave}
              className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold shadow hover:bg-blue-700 transition flex items-center justify-center gap-2"
            >
              <CheckCircle className="w-5 h-5" />
              जॉब शीट सबमिट करें
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

// हेल्पर फंक्शन: मॉडल, सीरियल और AI बटन को एक साथ रखने के लिए
function renderModelSection(title, model, serial, onChange, onScanClick) {
  return (
    <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
      <h3 className="font-bold text-sm text-gray-800">{title}</h3>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-gray-500 mb-1">मॉडल नंबर</label>
          <input
            type="text"
            value={model}
            onChange={(e) => onChange(e.target.value, serial)}
            placeholder="मॉडल"
            className="w-full p-2 border border-gray-300 rounded text-sm bg-white font-mono"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">सीरियल नंबर</label>
          <input
            type="text"
            value={serial}
            onChange={(e) => onChange(model, e.target.value)}
            placeholder="सीरियल"
            className="w-full p-2 border border-gray-300 rounded text-sm bg-white font-mono"
          />
        </div>
      </div>
      <button
        onClick={onScanClick}
        className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition"
      >
        <Camera className="w-4 h-4" />
        फोटो खींचें (AI Auto-Fill)
      </button>
    </div>
  );
}