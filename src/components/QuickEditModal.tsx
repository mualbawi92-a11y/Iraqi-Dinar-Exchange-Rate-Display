import React, { useState, useEffect } from 'react';
import { X, Save, DollarSign, Globe } from 'lucide-react';
import { UsdRateData, CurrencyItem } from '../types';
import { formatPreciseNumber } from '../utils/formatters';

interface QuickEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  usdData: UsdRateData;
  setUsdData: React.Dispatch<React.SetStateAction<UsdRateData>>;
  currencies: CurrencyItem[];
  setCurrencies: React.Dispatch<React.SetStateAction<CurrencyItem[]>>;
  onSaveSuccess: (
    msg?: string,
    dataOverride?: {
      usdData?: UsdRateData;
      currencies?: CurrencyItem[];
    }
  ) => void;
}

export const QuickEditModal: React.FC<QuickEditModalProps> = ({
  isOpen,
  onClose,
  usdData,
  setUsdData,
  currencies,
  setCurrencies,
  onSaveSuccess,
}) => {
  const [buy100, setBuy100] = useState<number>(usdData.buy100);
  const [sell100, setSell100] = useState<number>(usdData.sell100);
  const [localCurrencies, setLocalCurrencies] = useState<CurrencyItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  // Only initialize local modal state when the modal actually opens
  useEffect(() => {
    if (isOpen) {
      setBuy100(usdData.buy100);
      setSell100(usdData.sell100);
      setLocalCurrencies(JSON.parse(JSON.stringify(currencies)));
      setDrafts({});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCurrencyChange = (id: string, field: 'buyPrice' | 'sellPrice', rawStr: string) => {
    setDrafts((prev) => ({ ...prev, [`${id}_${field}`]: rawStr }));
    const numVal = parseFloat(rawStr) || 0;
    setLocalCurrencies((prev) =>
      prev.map((c) => (c.id === id ? { ...c, [field]: numVal } : c))
    );
  };

  const handleSave = () => {
    const updatedUsd = {
      ...usdData,
      buy100,
      sell100,
    };
    setUsdData(updatedUsd);
    setCurrencies(localCurrencies);
    onSaveSuccess('تم حفظ وتحديث أسعار الصرف بنجاح وبثها للشاشة!', {
      usdData: updatedUsd,
      currencies: localCurrencies,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 dir-rtl animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
        
        {/* Modal Header */}
        <div className="bg-[#0f172a] text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <DollarSign className="w-6 h-6 text-emerald-400" />
            <h2 className="text-lg font-bold">التعديل السريع لأسعار الصرف والعملات</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          
          {/* USD Rates Section */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <h3 className="text-sm font-extrabold text-slate-800 mb-3 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-600" />
              <span>سعر الدولار الأمريكي (لكل 100$)</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  سعر الشراء (دينار)
                </label>
                <input
                  type="number"
                  value={buy100 || ''}
                  onChange={(e) => setBuy100(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold font-mono text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-left dir-ltr text-base shadow-2xs"
                  placeholder="154000"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  سعر البيع (دينار)
                </label>
                <input
                  type="number"
                  value={sell100 || ''}
                  onChange={(e) => setSell100(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold font-mono text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-left dir-ltr text-base shadow-2xs"
                  placeholder="154500"
                />
              </div>

            </div>
          </div>

          {/* Foreign Currencies Section */}
          <div>
            <h3 className="text-sm font-extrabold text-slate-800 mb-3 flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-600" />
              <span>أسعار العملات الأجنبية</span>
            </h3>
            
            <div className="space-y-3">
              {localCurrencies.map((c) => (
                <div key={c.id} className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xs">
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <span className="text-xl">{c.flag}</span>
                    <span className="font-bold text-sm text-slate-800">{c.nameAr}</span>
                    <span className="text-xs text-slate-500 font-mono">({c.code})</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 w-full sm:w-72">
                    <div>
                      <label className="block text-[10px] font-bold text-emerald-700 mb-0.5">الشراء</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={drafts[`${c.id}_buyPrice`] !== undefined ? drafts[`${c.id}_buyPrice`] : (c.buyPrice ? formatPreciseNumber(c.buyPrice) : '')}
                        onChange={(e) => handleCurrencyChange(c.id, 'buyPrice', e.target.value)}
                        placeholder="مثال: 0.000000015 أو 154000"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold font-mono text-slate-900 text-xs text-left dir-ltr shadow-2xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-red-700 mb-0.5">البيع</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={drafts[`${c.id}_sellPrice`] !== undefined ? drafts[`${c.id}_sellPrice`] : (c.sellPrice ? formatPreciseNumber(c.sellPrice) : '')}
                        onChange={(e) => handleCurrencyChange(c.id, 'sellPrice', e.target.value)}
                        placeholder="مثال: 0.000000015 أو 154500"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold font-mono text-slate-900 text-xs text-left dir-ltr shadow-2xs"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex items-center justify-between shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 transition"
          >
            إلغاء
          </button>
          <button
            onClick={handleSave}
            className="px-5 py-2.5 bg-[#008751] hover:bg-emerald-700 text-white rounded-xl font-bold text-sm shadow flex items-center gap-2 transition"
          >
            <Save className="w-4 h-4" />
            <span>حفظ الأسعار والتحديث</span>
          </button>
        </div>

      </div>
    </div>
  );
};
