import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertPatrolSessionSchema, insertPointOfInterestSchema, emailSchema } from "@shared/schema";
import { z } from "zod";
import { sendPatrolReport } from "./email-service.js";

export async function registerRoutes(app: Express): Promise<Server> {
  // Get all patrol sessions
  app.get("/api/patrol-sessions", async (req, res) => {
    try {
      const sessions = await storage.getAllPatrolSessions();
      res.json(sessions);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch patrol sessions" });
    }
  });

  // Get specific patrol session with POIs
  app.get("/api/patrol-sessions/:id", async (req, res) => {
    try {
      const session = await storage.getPatrolSession(req.params.id);
      if (!session) {
        return res.status(404).json({ message: "Patrol session not found" });
      }
      res.json(session);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch patrol session" });
    }
  });

  // Create new patrol session
  app.post("/api/patrol-sessions", async (req, res) => {
    try {
      const validatedData = insertPatrolSessionSchema.parse(req.body);
      const session = await storage.createPatrolSession(validatedData);
      res.status(201).json(session);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Validation error", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create patrol session" });
    }
  });

  // Update patrol session
  app.patch("/api/patrol-sessions/:id", async (req, res) => {
    try {
      const validatedData = insertPatrolSessionSchema.partial().parse(req.body);
      const session = await storage.updatePatrolSession(req.params.id, validatedData);
      if (!session) {
        return res.status(404).json({ message: "Patrol session not found" });
      }
      res.json(session);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Validation error", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to update patrol session" });
    }
  });

  // Get last patrol session (for carry-forward functionality)
  app.get("/api/patrol-sessions/last/session", async (req, res) => {
    try {
      const session = await storage.getLastPatrolSession();
      res.json(session || null);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch last patrol session" });
    }
  });

  // Create point of interest
  app.post("/api/points-of-interest", async (req, res) => {
    try {
      const validatedData = insertPointOfInterestSchema.parse(req.body);
      const poi = await storage.createPointOfInterest(validatedData);
      res.status(201).json(poi);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Validation error", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create point of interest" });
    }
  });

  // Update point of interest
  app.patch("/api/points-of-interest/:id", async (req, res) => {
    try {
      const validatedData = insertPointOfInterestSchema.partial().parse(req.body);
      const poi = await storage.updatePointOfInterest(req.params.id, validatedData);
      if (!poi) {
        return res.status(404).json({ message: "Point of interest not found" });
      }
      res.json(poi);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Validation error", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to update point of interest" });
    }
  });

  // Delete point of interest
  app.delete("/api/points-of-interest/:id", async (req, res) => {
    try {
      const deleted = await storage.deletePointOfInterest(req.params.id);
      if (!deleted) {
        return res.status(404).json({ message: "Point of interest not found" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "Failed to delete point of interest" });
    }
  });

  // Send patrol report via email
  app.post("/api/patrol-sessions/:id/email", async (req, res) => {
    try {
      // Validate email addresses
      const validatedEmailData = emailSchema.parse(req.body);
      const { recipientEmail, senderEmail } = validatedEmailData;

      const session = await storage.getPatrolSession(req.params.id);
      if (!session) {
        return res.status(404).json({ message: "Patrol session not found" });
      }

      const pois = await storage.getPointsOfInterestBySession(req.params.id);
      
      await sendPatrolReport(session, pois, recipientEmail, senderEmail);
      
      res.json({ message: "Patrol report sent successfully" });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid email format", errors: error.errors });
      }
      console.error("Email sending error:", error);
      res.status(500).json({ message: "Failed to send patrol report via email" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
