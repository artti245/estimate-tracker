import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext.tsx";
import { Upload, FileSpreadsheet, Check, Building, Loader2, FileText, ArrowLeft, TrendingUp } from "lucide-react";

export function OwnerDashboard() {
  const { firebaseUser } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [detectResult, setDetectResult] = useState<any>(null);
  
  const [projectName, setProjectName] = useState("");
  const [clientName, setClientName] = useState("");

  const [projects, setProjects] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);

  // Modals state
  const [selectedReport, setSelectedReport] = useState<any | null>(null);
  const [selectedProject, setSelectedProject] = useState<any | null>(null);
  const [reportDetails, setReportDetails] = useState<any>(null);
  const [projectSummary, setProjectSummary] = useState<any>(null);
  const [approvalRates, setApprovalRates] = useState<Record<number, string>>({});
  
  useEffect(() => {
    fetchProjects();
    fetchReports();
  }, []);

  const fetchProjects = async () => {
    const token = await firebaseUser?.getIdToken();
    const res = await fetch("/api/projects", { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setProjects(await res.json());
  };

  const fetchReports = async () => {
    const token = await firebaseUser?.getIdToken();
    const res = await fetch("/api/reports", { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setReports(await res.json());
  };

  const handleUpload = async () => {
    if (!file) return;
    setDetecting(true);
    const token = await firebaseUser?.getIdToken();
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch("/api/projects/import/detect", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    const data = await res.json();
    setDetecting(false);
    
    if (res.ok) {
      setDetectResult(data);
    } else {
      alert("Error: " + data.error);
    }
  };

  const confirmImport = async () => {
    if (!projectName || !clientName) {
      alert("Project and Client names are required.");
      return;
    }
    const token = await firebaseUser?.getIdToken();
    
    const payload = {
      projectName,
      clientName,
      data: detectResult.allData,
      mapping: detectResult.suggestedMap,
      headerRowIndex: detectResult.headerRowIndex,
      saveTemplate: true
    };

    const res = await fetch("/api/projects/import/confirm", {
      method: "POST",
      headers: { 
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload),
    });
    
    if (res.ok) {
      alert("Import successful!");
      setDetectResult(null);
      setFile(null);
      setProjectName("");
      setClientName("");
      fetchProjects();
    } else {
      const err = await res.json();
      alert("Error: " + err.error);
    }
  };

  const viewReport = async (report: any) => {
    setSelectedReport(report);
    const token = await firebaseUser?.getIdToken();
    const res = await fetch(`/api/reports/${report.id}`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const data = await res.json();
      setReportDetails(data);
      const rates: Record<number, string> = {};
      data.lines.forEach((l: any) => {
        rates[l.id] = l.brigadeRateSnapshot || "";
      });
      setApprovalRates(rates);
    }
  };

  const approveReport = async () => {
    const token = await firebaseUser?.getIdToken();
    const lines = reportDetails.lines.map((l: any) => ({
      id: l.id,
      brigadeRateSnapshot: parseFloat(approvalRates[l.id] || "0")
    }));

    const res = await fetch(`/api/reports/${selectedReport.id}/approve`, {
      method: "POST",
      headers: { 
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ lines }),
    });

    if (res.ok) {
      alert("Report approved!");
      setSelectedReport(null);
      setReportDetails(null);
      fetchReports();
    } else {
      alert("Error approving report");
    }
  };

  const viewProjectSummary = async (project: any) => {
    setSelectedProject(project);
    const token = await firebaseUser?.getIdToken();
    const res = await fetch(`/api/projects/${project.id}/summary`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      setProjectSummary(await res.json());
    }
  };

  if (selectedReport && reportDetails) {
    let totalSalary = 0;
    reportDetails.lines.forEach((l: any) => {
      totalSalary += l.qty * (parseFloat(approvalRates[l.id] || "0"));
    });

    return (
      <div className="p-8 max-w-4xl mx-auto space-y-6">
        <button onClick={() => setSelectedReport(null)} className="flex items-center gap-2 text-blue-600 font-medium hover:underline">
          <ArrowLeft className="w-4 h-4" /> Вернуться в кабинет
        </button>
        <div className="flex justify-between items-center">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Согласование: {reportDetails.projectName}</h1>
          <span className={`px-3 py-1 rounded-full text-sm font-semibold uppercase ${
            reportDetails.status === 'approved' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
          }`}>
            {reportDetails.status === 'approved' ? 'согласован' : 'на согласовании'}
          </span>
        </div>
        <p className="text-gray-500">Период: {reportDetails.periodStart} по {reportDetails.periodEnd}</p>
        
        <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="p-4 font-medium">Работник</th>
                <th className="p-4 font-medium">Работа / Система</th>
                <th className="p-4 font-medium text-right">Кол-во</th>
                <th className="p-4 font-medium text-right">Расценка (₽)</th>
                <th className="p-4 font-medium text-right">Итого (₽)</th>
              </tr>
            </thead>
            <tbody>
              {reportDetails.lines.map((l: any) => (
                <tr key={l.id} className="border-b last:border-0 hover:bg-gray-50">
                  <td className="p-4">{l.workerName}</td>
                  <td className="p-4">
                    {l.isExtra && <span className="bg-yellow-100 text-yellow-800 text-xs px-1.5 py-0.5 rounded mr-2">Доп</span>}
                    {l.systemCode ? `[${l.systemCode}] ` : ''}{l.workDesc}
                  </td>
                  <td className="p-4 text-right font-medium">{l.qty} {l.unit}</td>
                  <td className="p-4 text-right">
                    {reportDetails.status === 'approved' ? (
                      l.brigadeRateSnapshot
                    ) : (
                      <input 
                        type="number" 
                        value={approvalRates[l.id]} 
                        onChange={e => setApprovalRates({...approvalRates, [l.id]: e.target.value})}
                        className="w-24 border rounded px-2 py-1 text-right ml-auto block bg-white"
                        placeholder="Расценка"
                      />
                    )}
                  </td>
                  <td className="p-4 text-right font-medium text-gray-900">
                    {(l.qty * (parseFloat(approvalRates[l.id]) || 0)).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-blue-50/50 border-t">
              <tr>
                <td colSpan={4} className="p-4 text-right font-bold text-blue-900">Итого зарплата:</td>
                <td className="p-4 text-right font-bold text-blue-900">{totalSalary.toLocaleString()} ₽</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {reportDetails.status !== 'approved' && (
          <div className="flex justify-end pt-4">
            <button onClick={approveReport} className="bg-green-600 text-white px-6 py-2.5 rounded-lg font-bold hover:bg-green-700 flex items-center gap-2">
              <Check className="w-5 h-5" /> Согласовать и зафиксировать расценки
            </button>
          </div>
        )}
      </div>
    );
  }

  if (selectedProject && projectSummary) {
    return (
      <div className="p-8 max-w-6xl mx-auto space-y-6">
        <button onClick={() => setSelectedProject(null)} className="flex items-center gap-2 text-blue-600 font-medium hover:underline">
          <ArrowLeft className="w-4 h-4" /> Вернуться в кабинет
        </button>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">План / Факт: {selectedProject.name}</h1>
        
        <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
          <h2 className="text-lg font-semibold p-6 border-b bg-gray-50 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-blue-600" />
            Прогресс по смете
          </h2>
          <div className="max-h-[600px] overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white border-b sticky top-0 shadow-sm">
                <tr>
                  <th className="p-4 font-medium">Система</th>
                  <th className="p-4 font-medium">Наименование</th>
                  <th className="p-4 font-medium text-right">План</th>
                  <th className="p-4 font-medium text-right">Факт</th>
                  <th className="p-4 font-medium text-right">Прогресс</th>
                </tr>
              </thead>
              <tbody>
                {projectSummary.estimateSummary.map((est: any) => (
                  <tr key={est.id} className="border-b last:border-0 hover:bg-gray-50">
                    <td className="p-4">{est.systemCode || '-'}</td>
                    <td className="p-4 max-w-md truncate" title={est.name}>{est.name}</td>
                    <td className="p-4 text-right">{est.plannedQty} {est.unit}</td>
                    <td className="p-4 text-right font-medium text-blue-700">{est.factQty} {est.unit}</td>
                    <td className="p-4">
                      <div className="flex items-center gap-3 justify-end">
                        <span className="w-8 text-right font-medium">{est.percent}%</span>
                        <div className="w-24 bg-gray-200 rounded-full h-2 overflow-hidden">
                          <div 
                            className={`h-full ${est.percent >= 100 ? 'bg-green-500' : 'bg-blue-500'}`} 
                            style={{ width: `${Math.min(est.percent, 100)}%` }} 
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {projectSummary.extraWorks.length > 0 && (
          <div className="bg-white rounded-xl border shadow-sm overflow-hidden mt-8">
            <h2 className="text-lg font-semibold p-6 border-b bg-yellow-50 text-yellow-900">Доп. работы (вне сметы)</h2>
            <table className="w-full text-left text-sm">
              <thead className="bg-white border-b">
                <tr>
                  <th className="p-4 font-medium">Описание</th>
                  <th className="p-4 font-medium">Работник</th>
                  <th className="p-4 font-medium text-right">Кол-во</th>
                </tr>
              </thead>
              <tbody>
                {projectSummary.extraWorks.map((xw: any, i: number) => (
                  <tr key={i} className="border-b last:border-0 hover:bg-gray-50">
                    <td className="p-4">{xw.workDesc}</td>
                    <td className="p-4">{xw.workerName}</td>
                    <td className="p-4 text-right font-medium">{xw.qty} {xw.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-8">
      <h1 className="text-3xl font-bold tracking-tight">Кабинет владельца</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-white p-6 rounded-xl border shadow-sm h-fit">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <Upload className="w-5 h-5 text-blue-600" />
            Импорт сметы (Excel)
          </h2>
          
          {!detectResult ? (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Выберите файл .xlsx</label>
                <input 
                  type="file" 
                  accept=".xlsx"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="block w-full text-sm text-gray-500
                    file:mr-4 file:py-2 file:px-4
                    file:rounded-md file:border-0
                    file:text-sm file:font-semibold
                    file:bg-blue-50 file:text-blue-700
                    hover:file:bg-blue-100"
                />
              </div>
              <button 
                onClick={handleUpload}
                disabled={!file || detecting}
                className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
              >
                {detecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
                Анализировать Excel
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 bg-green-50 text-green-800 rounded-lg text-sm flex items-start gap-2 border border-green-100">
                <Check className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Строка заголовков найдена на индексе {detectResult.headerRowIndex}</p>
                  <p>Найдены колонки: {Object.keys(detectResult.suggestedMap).join(', ')}</p>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Название объекта</label>
                  <input type="text" value={projectName} onChange={e => setProjectName(e.target.value)} className="w-full border rounded-lg px-3 py-2" placeholder="напр. ТЦ Плаза" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Заказчик</label>
                  <input type="text" value={clientName} onChange={e => setClientName(e.target.value)} className="w-full border rounded-lg px-3 py-2" placeholder="напр. ООО Ромашка" />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button 
                  onClick={confirmImport}
                  className="bg-green-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-green-700 flex-1"
                >
                  Подтвердить и загрузить
                </button>
                <button 
                  onClick={() => setDetectResult(null)}
                  className="bg-gray-100 text-gray-700 px-4 py-2 rounded-lg font-medium hover:bg-gray-200"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-8">
          <div className="bg-white p-6 rounded-xl border shadow-sm">
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <Building className="w-5 h-5 text-gray-700" />
              Объекты
            </h2>
            {projects.length === 0 ? (
              <p className="text-gray-500 text-sm">Нет объектов.</p>
            ) : (
              <ul className="space-y-3">
                {projects.map((p: any) => (
                  <li key={p.id} className="p-4 border rounded-lg hover:border-blue-300 transition-colors flex justify-between items-center">
                    <div>
                      <div className="font-semibold text-lg">{p.name}</div>
                      <div className="text-sm text-gray-500">{p.client}</div>
                    </div>
                    <button 
                      onClick={() => viewProjectSummary(p)}
                      className="bg-white border px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-gray-50 text-blue-700 flex items-center gap-1"
                    >
                      <TrendingUp className="w-4 h-4" /> Сводка
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white p-6 rounded-xl border shadow-sm">
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <FileText className="w-5 h-5 text-gray-700" />
              Выполнения (Отчеты)
            </h2>
            {reports.length === 0 ? (
              <p className="text-gray-500 text-sm">Нет отправленных отчетов.</p>
            ) : (
              <ul className="space-y-3">
                {reports.map((r: any) => (
                  <li key={r.id} onClick={() => viewReport(r)} className="p-4 border rounded-lg hover:bg-blue-50 hover:border-blue-200 transition-colors cursor-pointer">
                    <div className="flex justify-between items-start mb-2">
                      <div className="font-semibold">{r.projectName}</div>
                      <span className={`px-2 py-1 rounded text-xs font-medium uppercase ${
                        r.status === 'submitted' ? 'bg-yellow-100 text-yellow-800' :
                        r.status === 'approved' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                      }`}>
                        {r.status === 'approved' ? 'согласован' : 'на согласовании'}
                      </span>
                    </div>
                    <div className="text-sm text-gray-500 flex justify-between">
                      <span>Период: {r.periodStart} по {r.periodEnd}</span>
                      <span>{new Date(r.submittedAt).toLocaleDateString()}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
