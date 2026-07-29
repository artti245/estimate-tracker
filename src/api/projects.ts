import { Router } from "express";
import multer from "multer";
import * as xlsx from "xlsx";
import { db } from "../db/index.ts";
import { eq, and } from "drizzle-orm";
import { projects, estimateLines, importTemplates, reports, completionLines, workers } from "../db/schema.ts";
import { requireAuth, requireRole } from "../middleware/auth.ts";

const upload = multer({ storage: multer.memoryStorage() });
export const projectsRouter = Router();

// Get project summary
projectsRouter.get("/:id/summary", requireAuth, requireRole("owner"), async (req: any, res) => {
  try {
    const projectId = parseInt(req.params.id);

    // Get all estimate lines that are not groups
    const estimates = await db.select().from(estimateLines)
      .where(and(eq(estimateLines.projectId, projectId), eq(estimateLines.isGroup, false)));

    // Get all approved completion lines for this project
    const completions = await db.select({
      estimateLineId: completionLines.estimateLineId,
      qty: completionLines.qty,
      isExtra: completionLines.isExtra,
      workDesc: completionLines.workDesc,
      unit: completionLines.unit,
      brigadeRateSnapshot: completionLines.brigadeRateSnapshot,
      workerName: workers.name,
    })
    .from(completionLines)
    .innerJoin(reports, eq(completionLines.reportId, reports.id))
    .innerJoin(workers, eq(completionLines.workerId, workers.id))
    .where(and(eq(reports.projectId, projectId), eq(reports.status, 'approved')));

    // Build the summary
    const summary = estimates.map(est => {
      const relatedCompletions = completions.filter(c => c.estimateLineId === est.id);
      const factQty = relatedCompletions.reduce((sum, c) => sum + c.qty, 0);
      return {
        id: est.id,
        systemCode: est.systemCode,
        name: est.name,
        unit: est.unit,
        plannedQty: est.plannedQty || 0,
        factQty,
        percent: est.plannedQty ? Math.round((factQty / est.plannedQty) * 100) : 0,
      };
    });

    const extraWorks = completions
      .filter(c => c.isExtra)
      .map(c => ({
        workDesc: c.workDesc,
        qty: c.qty,
        unit: c.unit,
        rate: c.brigadeRateSnapshot,
        workerName: c.workerName,
      }));

    res.json({ estimateSummary: summary, extraWorks });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Step 1: Upload and auto-detect
projectsRouter.post("/import/detect", requireAuth, requireRole("owner"), upload.single("file"), async (req, res): Promise<any> => {
  try {
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });

    const workbook = xlsx.read(req.file.buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const data = xlsx.utils.sheet_to_json(sheet, { header: 1 }) as any[][];

    // Auto-detect header row
    const targetTokens = ["наименование", "кол-во", "количество", "ед", "изм", "стоимость", "работ", "материал"];
    let headerRowIndex = -1;
    let suggestedMap: Record<string, number> = {};

    for (let i = 0; i < Math.min(20, data.length); i++) {
      const row = data[i];
      if (!row) continue;
      
      let matchCount = 0;
      let tempMap: Record<string, number> = {};

      row.forEach((cell, colIndex) => {
        if (typeof cell === 'string') {
          const lower = cell.toLowerCase();
          if (lower.includes("наименование")) { matchCount++; tempMap.name = colIndex; }
          else if (lower.includes("кол-во") || lower.includes("количество")) { matchCount++; tempMap.qty = colIndex; }
          else if (lower.includes("ед") || lower.includes("изм")) { matchCount++; tempMap.unit = colIndex; }
          else if (lower.includes("стоимость работ") || (lower.includes("стоимость") && lower.includes("работ"))) { matchCount++; tempMap.workRate = colIndex; }
          else if (lower.includes("стоимость материал") || (lower.includes("стоимость") && lower.includes("материал"))) { matchCount++; tempMap.materialRate = colIndex; }
          else if (lower.includes("статья") || lower.includes("шифр") || lower.includes("номер")) { tempMap.article = colIndex; }
        }
      });

      if (matchCount >= 3) {
        headerRowIndex = i;
        suggestedMap = tempMap;
        break;
      }
    }

    if (headerRowIndex === -1) {
      return res.status(400).json({ error: "Could not auto-detect header row." });
    }

    // Return detection result
    const sampleData = data.slice(headerRowIndex + 1, headerRowIndex + 6);
    
    // Attempt to extract system code from name (e.g. "В1", "К1" typically found as standalone tokens or prefixes)
    // For MVP, we'll suggest a basic regex if they want, but here we just pass the sample
    
    // Store data temporarily in session or memory? For MVP, we'll just ask them to submit the file again with the mapping.
    // Wait, submitting the file again is wasteful but easier for MVP than server-side state.
    // Or we send back the parsed JSON rows to the client, let them map, and then they send JSON back?
    // Yes! Sending parsed data to client is much better.

    res.json({
      headerRowIndex,
      suggestedMap,
      headers: data[headerRowIndex],
      sampleData,
      allData: data, // For MVP, sending all data to client is fine if it's small enough (e.g. < 5000 rows)
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Step 2: Confirm import
projectsRouter.post("/import/confirm", requireAuth, requireRole("owner"), async (req, res): Promise<any> => {
  try {
    const { projectName, clientName, data, mapping, headerRowIndex, saveTemplate } = req.body;
    
    if (!data || !mapping || !projectName || !clientName) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    // 1. Create project
    const newProject = await db.insert(projects).values({
      name: projectName,
      client: clientName,
    }).returning();
    const projectId = newProject[0].id;

    // 2. Insert estimate lines
    const rows = data.slice(headerRowIndex + 1);
    const linesToInsert = [];

    for (const row of rows) {
      if (!row || row.length === 0) continue;
      
      const name = mapping.name !== undefined ? row[mapping.name] : null;
      if (!name) continue; // Skip empty names

      const qty = mapping.qty !== undefined ? parseFloat(row[mapping.qty]) : null;
      const unit = mapping.unit !== undefined ? row[mapping.unit] : null;
      const articlePath = mapping.article !== undefined ? String(row[mapping.article] || '') : '';
      
      const workRateClient = mapping.workRate !== undefined ? parseFloat(row[mapping.workRate]) : null;
      const materialCost = mapping.materialRate !== undefined ? parseFloat(row[mapping.materialRate]) : null;
      
      // System code extraction: simple regex for MVP (e.g., В1, К1) from name
      let systemCode = null;
      const match = String(name).match(/([А-ЯA-Z]+\d+[а-яa-z]*)/);
      if (match) {
        systemCode = match[1];
      }

      // Group vs Position
      // If it has no qty and no unit, it's likely a group
      const isGroup = (isNaN(qty as number) || qty === null) && !unit;

      linesToInsert.push({
        projectId,
        articlePath,
        systemCode,
        name: String(name),
        unit: isGroup ? null : String(unit || ''),
        plannedQty: isGroup ? null : (isNaN(qty as number) ? null : qty),
        materialCost: isGroup ? null : (isNaN(materialCost as number) ? null : materialCost),
        workRateClient: isGroup ? null : (isNaN(workRateClient as number) ? null : workRateClient),
        isGroup,
      });
    }

    if (linesToInsert.length > 0) {
      await db.insert(estimateLines).values(linesToInsert);
    }

    // 3. Save template if requested
    if (saveTemplate) {
      await db.insert(importTemplates).values({
        client: clientName,
        headerTokens: {},
        columnMap: mapping,
        dataStartOffset: 1,
        systemCodeRule: {},
      });
    }

    res.json({ success: true, projectId, linesImported: linesToInsert.length });
  } catch (error: any) {
    console.error("Import error", error);
    res.status(500).json({ error: error.message });
  }
});
