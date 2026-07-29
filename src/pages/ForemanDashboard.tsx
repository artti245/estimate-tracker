import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext.tsx";
import { ClipboardList, Plus, Loader2, ArrowLeft, Check, Trash } from "lucide-react";
import { format } from "date-fns";

export function ForemanDashboard() {
  const { firebaseUser } = useAuth();
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Report flow state
  const [selectedProject, setSelectedProject] = useState<any | null>(null);
  const [workers, setWorkers] = useState<any[]>([]);
  const [estimateLines, setEstimateLines] = useState<any[]>([]);
  
  // Current report state
  const [reportLines, setReportLines] = useState<any[]>([]);
  const [periodStart, setPeriodStart] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [periodEnd, setPeriodEnd] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  
  // New line state
  const [addingLine, setAddingLine] = useState(false);
  const [newLine, setNewLine] = useState<any>({ workerId: "", estimateLineId: "", workDesc: "", qty: "", unit: "", isExtra: false });

  useEffect(() => {
    fetchProjects();
    seedAndFetchWorkers();
  }, []);

  const fetchProjects = async () => {
    const token = await firebaseUser?.getIdToken();
    const res = await fetch("/api/projects", { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setProjects(await res.json());
    setLoading(false);
  };

  const seedAndFetchWorkers = async () => {
    const token = await firebaseUser?.getIdToken();
    await fetch("/api/reports/seed-workers", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    const res = await fetch("/api/reports/workers", { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setWorkers(await res.json());
  };

  const handleSelectProject = async (p: any) => {
    setSelectedProject(p);
    const token = await firebaseUser?.getIdToken();
    const res = await fetch(`/api/reports/estimate-lines/${p.id}`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      setEstimateLines(await res.json());
    }
  };

  const handleAddLine = () => {
    if (!newLine.workerId || !newLine.qty || (!newLine.isExtra && !newLine.estimateLineId) || (newLine.isExtra && !newLine.workDesc)) {
      alert("Please fill in required fields.");
      return;
    }
    
    let desc = newLine.workDesc;
    let unit = newLine.unit;
    
    if (!newLine.isExtra) {
      const el = estimateLines.find(e => e.id === parseInt(newLine.estimateLineId));
      if (el) {
        desc = el.name;
        unit = el.unit;
      }
    }

    setReportLines([...reportLines, { ...newLine, workDesc: desc, unit, qty: parseFloat(newLine.qty) }]);
    setAddingLine(false);
    setNewLine({ workerId: newLine.workerId, estimateLineId: "", workDesc: "", qty: "", unit: "", isExtra: false }); // keep worker selected
  };

  const removeLine = (index: number) => {
    setReportLines(reportLines.filter((_, i) => i !== index));
  };

  const submitReport = async () => {
    if (reportLines.length === 0) {
      alert("Add at least one line before submitting.");
      return;
    }
    const token = await firebaseUser?.getIdToken();
    const payload = {
      projectId: selectedProject.id,
      periodStart,
      periodEnd,
      lines: reportLines
    };
    
    const res = await fetch("/api/reports/submit", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    
    if (res.ok) {
      alert("Report submitted successfully!");
      setSelectedProject(null);
      setReportLines([]);
    } else {
      const err = await res.json();
      alert("Error: " + err.error);
    }
  };

  if (selectedProject) {
    return (
      <div className="p-4 sm:p-8 max-w-4xl mx-auto space-y-6">
        <button onClick={() => setSelectedProject(null)} className="flex items-center gap-2 text-blue-600 font-medium hover:underline">
          <ArrowLeft className="w-4 h-4" /> К списку объектов
        </button>
        
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Выполнение: {selectedProject.name}</h1>
        
        <div className="bg-white p-4 sm:p-6 rounded-xl border shadow-sm space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Начало периода</label>
              <input type="date" value={periodStart} onChange={e => setPeriodStart(e.target.value)} className="w-full border rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Конец периода</label>
              <input type="date" value={periodEnd} onChange={e => setPeriodEnd(e.target.value)} className="w-full border rounded-lg px-3 py-2" />
            </div>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-6 rounded-xl border shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-semibold">Выполненные работы</h2>
            {!addingLine && (
              <button onClick={() => setAddingLine(true)} className="bg-blue-50 text-blue-600 px-3 py-1.5 rounded-lg font-medium hover:bg-blue-100 flex items-center gap-2 text-sm">
                <Plus className="w-4 h-4" /> Добавить строку
              </button>
            )}
          </div>

          {addingLine && (
            <div className="p-4 border border-blue-200 bg-blue-50/50 rounded-lg space-y-4">
              <h3 className="font-medium text-blue-900">Новая строка выполнения</h3>
              
              <div>
                <label className="block text-sm font-medium mb-1">Работник</label>
                <select value={newLine.workerId} onChange={e => setNewLine({...newLine, workerId: e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white">
                  <option value="">Выберите работника...</option>
                  {workers.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </div>

              <div className="flex items-center gap-2 mb-2">
                <input type="checkbox" id="isExtra" checked={newLine.isExtra} onChange={e => setNewLine({...newLine, isExtra: e.target.checked, estimateLineId: ""})} />
                <label htmlFor="isExtra" className="text-sm font-medium">Доп. работа (вне сметы)</label>
              </div>

              {!newLine.isExtra ? (
                <div>
                  <label className="block text-sm font-medium mb-1">Работа по смете</label>
                  <select value={newLine.estimateLineId} onChange={e => setNewLine({...newLine, estimateLineId: e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white">
                    <option value="">Выберите работу...</option>
                    {estimateLines.map(el => <option key={el.id} value={el.id}>{el.systemCode ? `[${el.systemCode}] ` : ''}{el.name}</option>)}
                  </select>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-sm font-medium mb-1">Описание работы</label>
                    <input type="text" value={newLine.workDesc} onChange={e => setNewLine({...newLine, workDesc: e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white" placeholder="Что было сделано?" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Ед. изм.</label>
                    <input type="text" value={newLine.unit} onChange={e => setNewLine({...newLine, unit: e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white" placeholder="напр. м2, шт" />
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-medium mb-1">Количество</label>
                <input type="number" step="0.01" value={newLine.qty} onChange={e => setNewLine({...newLine, qty: e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white" placeholder="Сколько сделано" />
              </div>

              <div className="flex gap-2 pt-2">
                <button onClick={handleAddLine} className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 flex-1">Сохранить строку</button>
                <button onClick={() => setAddingLine(false)} className="bg-white border text-gray-700 px-4 py-2 rounded-lg font-medium hover:bg-gray-50">Отмена</button>
              </div>
            </div>
          )}

          {reportLines.length > 0 ? (
            <ul className="space-y-3 mt-4">
              {reportLines.map((line, i) => (
                <li key={i} className="p-3 border rounded-lg flex justify-between items-start bg-gray-50">
                  <div>
                    <div className="font-medium">{line.workDesc}</div>
                    <div className="text-sm text-gray-500">
                      Работник: {workers.find(w => w.id === parseInt(line.workerId))?.name || 'Неизвестно'} 
                      {line.isExtra && <span className="ml-2 text-xs bg-yellow-100 text-yellow-800 px-1.5 py-0.5 rounded">Доп</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="font-semibold">{line.qty} {line.unit}</div>
                    <button onClick={() => removeLine(i)} className="text-red-500 hover:text-red-700"><Trash className="w-4 h-4" /></button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            !addingLine && <p className="text-gray-500 text-sm py-4 text-center">Строки еще не добавлены.</p>
          )}

          <div className="pt-6 border-t mt-6">
            <button 
              onClick={submitReport}
              disabled={reportLines.length === 0}
              className="w-full bg-green-600 text-white px-4 py-3 rounded-lg font-bold hover:bg-green-700 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Check className="w-5 h-5" /> Отправить выполнение
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-8 max-w-4xl mx-auto space-y-6">
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Кабинет прораба</h1>
      
      <div className="bg-white p-4 sm:p-6 rounded-xl border shadow-sm">
        <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-blue-600" />
          Мои объекты
        </h2>
        
        {loading ? (
          <div className="flex justify-center p-8"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
        ) : projects.length === 0 ? (
          <p className="text-gray-500">Нет доступных объектов.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {projects.map(p => (
              <div key={p.id} className="p-4 border rounded-lg flex flex-col sm:flex-row sm:items-center justify-between hover:bg-gray-50 transition-colors gap-4">
                <div>
                  <div className="font-semibold text-lg">{p.name}</div>
                  <div className="text-sm text-gray-500">{p.client}</div>
                </div>
                <button 
                  onClick={() => handleSelectProject(p)}
                  className="bg-blue-50 text-blue-600 px-4 py-2 rounded-lg font-medium hover:bg-blue-100 flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  Внести выполнение
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
