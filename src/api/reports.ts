import { Router } from "express";
import { db } from "../db/index.ts";
import { workers, estimateLines, reports, completionLines, projects } from "../db/schema.ts";
import { requireAuth, requireRole } from "../middleware/auth.ts";
import { eq, and } from "drizzle-orm";

export const reportsRouter = Router();

// Get workers for dropdown
reportsRouter.get("/workers", requireAuth, requireRole("owner", "foreman"), async (req, res) => {
  try {
    const allWorkers = await db.select().from(workers).where(eq(workers.active, true));
    res.json(allWorkers);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Get estimate lines for a project to show in dropdown
reportsRouter.get("/estimate-lines/:projectId", requireAuth, requireRole("owner", "foreman"), async (req, res) => {
  try {
    const projectId = parseInt(req.params.projectId);
    // Group by system_code and name conceptually on the frontend, but we return all non-group lines here
    const lines = await db.select().from(estimateLines).where(
      and(eq(estimateLines.projectId, projectId), eq(estimateLines.isGroup, false))
    );
    res.json(lines);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Submit a new report (Foreman)
reportsRouter.post("/submit", requireAuth, requireRole("foreman"), async (req: any, res) => {
  try {
    const { projectId, periodStart, periodEnd, lines } = req.body;
    const foremanId = req.dbUser.id;

    // 1. Create the report
    const newReport = await db.insert(reports).values({
      projectId,
      foremanId,
      periodStart,
      periodEnd,
      status: 'submitted',
      submittedAt: new Date(),
    }).returning();
    const reportId = newReport[0].id;

    // 2. Insert the completion lines
    const completionLinesData = lines.map((l: any) => ({
      reportId,
      workerId: l.workerId,
      estimateLineId: l.estimateLineId || null,
      workDesc: l.workDesc,
      unit: l.unit,
      qty: parseFloat(l.qty),
      isExtra: !!l.isExtra,
      note: l.note || null,
    }));

    if (completionLinesData.length > 0) {
      await db.insert(completionLines).values(completionLinesData);
    }

    res.json({ success: true, reportId });
  } catch (error: any) {
    console.error("Submit report error", error);
    res.status(500).json({ error: error.message });
  }
});

// Get reports for owner
reportsRouter.get("/", requireAuth, requireRole("owner"), async (req: any, res) => {
  try {
    // For MVP, owner sees all reports.
    // To make it easy, we join with projects and users
    const allReports = await db.select({
      id: reports.id,
      status: reports.status,
      periodStart: reports.periodStart,
      periodEnd: reports.periodEnd,
      submittedAt: reports.submittedAt,
      projectName: projects.name,
    })
    .from(reports)
    .innerJoin(projects, eq(reports.projectId, projects.id));
    
    res.json(allReports);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Get single report with lines
reportsRouter.get("/:id", requireAuth, requireRole("owner", "foreman"), async (req: any, res) => {
  try {
    const reportId = parseInt(req.params.id);
    const report = await db.select({
      id: reports.id,
      projectId: reports.projectId,
      status: reports.status,
      periodStart: reports.periodStart,
      periodEnd: reports.periodEnd,
      submittedAt: reports.submittedAt,
      projectName: projects.name,
    })
    .from(reports)
    .innerJoin(projects, eq(reports.projectId, projects.id))
    .where(eq(reports.id, reportId));

    if (report.length === 0) {
      return res.status(404).json({ error: "Report not found" });
    }

    const lines = await db.select({
      id: completionLines.id,
      workDesc: completionLines.workDesc,
      qty: completionLines.qty,
      unit: completionLines.unit,
      isExtra: completionLines.isExtra,
      brigadeRateSnapshot: completionLines.brigadeRateSnapshot,
      workerId: workers.id,
      workerName: workers.name,
      estimateLineId: estimateLines.id,
      systemCode: estimateLines.systemCode,
    })
    .from(completionLines)
    .innerJoin(workers, eq(completionLines.workerId, workers.id))
    .leftJoin(estimateLines, eq(completionLines.estimateLineId, estimateLines.id))
    .where(eq(completionLines.reportId, reportId));

    res.json({ ...report[0], lines });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Approve a report
reportsRouter.post("/:id/approve", requireAuth, requireRole("owner"), async (req: any, res) => {
  try {
    const reportId = parseInt(req.params.id);
    const { lines } = req.body; // array of { id: lineId, brigadeRateSnapshot: rate }

    // Start transaction? Drizzle node-postgres doesn't easily support generic transactions without specific setup, 
    // so we'll just do sequential updates or Promise.all for MVP.
    const updates = lines.map((l: any) => 
      db.update(completionLines)
        .set({ brigadeRateSnapshot: parseFloat(l.brigadeRateSnapshot) || 0 })
        .where(eq(completionLines.id, l.id))
    );
    await Promise.all(updates);

    await db.update(reports)
      .set({ status: 'approved', approvedAt: new Date() })
      .where(eq(reports.id, reportId));

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

reportsRouter.post("/seed-workers", requireAuth, requireRole("owner", "foreman"), async (req, res) => {
  try {
    const existing = await db.select().from(workers);
    if (existing.length === 0) {
      await db.insert(workers).values([
        { name: "Иван Иванов" },
        { name: "Петр Петров" },
        { name: "Алексей Смирнов" },
      ]);
    }
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});
