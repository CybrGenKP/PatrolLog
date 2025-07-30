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

  // Test email configuration endpoint
  app.get("/api/email/test", async (req, res) => {
    try {
      const { testEmailService } = await import('./email-service.js');
      const result = await testEmailService();
      
      // Add more environmental context
      const debugInfo = {
        ...result,
        environment: {
          nodeEnv: process.env.NODE_ENV,
          hasResendKey: !!process.env.RESEND_API_KEY,
          keyLength: process.env.RESEND_API_KEY?.length || 0,
          keyFormat: process.env.RESEND_API_KEY?.startsWith('re_') ? 'valid' : 'invalid',
          timestamp: new Date().toISOString()
        }
      };
      
      if (result.success) {
        res.json(debugInfo);
      } else {
        res.status(500).json(debugInfo);
      }
    } catch (error: any) {
      console.error('❌ Email test failed:', error);
      res.status(500).json({ 
        success: false,
        message: "Email configuration test failed",
        error: error.message,
        environment: {
          nodeEnv: process.env.NODE_ENV,
          hasResendKey: !!process.env.RESEND_API_KEY,
          timestamp: new Date().toISOString()
        }
      });
    }
  });

  // Simple email test endpoint (sends actual test email)
  app.post("/api/email/test-send", async (req, res) => {
    try {
      const { recipientEmail } = req.body;
      if (!recipientEmail) {
        return res.status(400).json({ message: "recipientEmail is required" });
      }

      console.log('🧪 Attempting to send test email to:', recipientEmail);
      
      const { Resend } = await import('resend');
      if (!process.env.RESEND_API_KEY) {
        return res.status(500).json({ message: "RESEND_API_KEY not configured" });
      }

      const testResend = new Resend(process.env.RESEND_API_KEY);
      
      const result = await testResend.emails.send({
        from: 'info@cybrgen.nz',
        to: recipientEmail,
        subject: 'MRCP App - Email Service Test',
        html: `
          <div style="font-family: Arial, sans-serif; padding: 20px;">
            <h2 style="color: #2563eb;">Email Service Test</h2>
            <p>This is a test email from the Mount Roskill Community Patrol application.</p>
            <p><strong>Test Date:</strong> ${new Date().toISOString()}</p>
            <p><strong>Environment:</strong> ${process.env.NODE_ENV || 'unknown'}</p>
            <p>If you received this email, the email service is working correctly.</p>
          </div>
        `
      });

      console.log('✅ Test email sent successfully:', result);
      
      if (result.error) {
        return res.status(500).json({ 
          success: false,
          message: "Test email failed", 
          error: result.error 
        });
      }

      res.json({ 
        success: true,
        message: "Test email sent successfully",
        emailId: result.data?.id
      });

    } catch (error: any) {
      console.error('❌ Test email failed:', error);
      res.status(500).json({ 
        success: false,
        message: "Test email failed", 
        error: error.message,
        details: error
      });
    }
  });

  // Send patrol report via email
  app.post("/api/patrol-sessions/:id/email", async (req, res) => {
    console.log('📧 Email API endpoint called for session:', req.params.id);
    console.log('📧 Request body:', req.body);
    
    try {
      // Validate email addresses
      const validatedEmailData = emailSchema.parse(req.body);
      const { recipientEmail, senderEmail } = validatedEmailData;
      console.log('✅ Email data validated successfully');

      const session = await storage.getPatrolSession(req.params.id);
      if (!session) {
        console.error('❌ Patrol session not found:', req.params.id);
        return res.status(404).json({ message: "Patrol session not found" });
      }
      console.log('✅ Patrol session found:', session.incidentNumber);

      const pois = await storage.getPointsOfInterestBySession(req.params.id);
      console.log('✅ Found', pois.length, 'points of interest');
      
      await sendPatrolReport(session, pois, recipientEmail, senderEmail);
      console.log('✅ Email sent successfully from API route');
      
      res.json({ message: "Patrol report sent successfully" });
    } catch (error) {
      if (error instanceof z.ZodError) {
        console.error('❌ Email validation error:', error.errors);
        return res.status(400).json({ message: "Invalid email format", errors: error.errors });
      }
      
      console.error("❌ Email sending error in API route:", error);
      
      // Provide more specific error messages based on the actual error
      if (error instanceof Error) {
        console.error('❌ Detailed error message:', error.message);
        
        if (error.message.includes('Email service not configured')) {
          return res.status(500).json({ message: "Email service not configured - missing API key" });
        }
        if (error.message.includes('API key invalid') || error.message.includes('unauthorized')) {
          return res.status(500).json({ message: `Email API authentication failed: ${error.message}` });
        }
        if (error.message.includes('domain verification') || error.message.includes('verify a domain')) {
          return res.status(500).json({ message: `Email domain verification required: ${error.message}` });
        }
        if (error.message.includes('network') || error.message.includes('connectivity')) {
          return res.status(500).json({ message: `Network connectivity issue: ${error.message}` });
        }
        if (error.message.includes('Resend API error')) {
          return res.status(500).json({ message: `Email service error: ${error.message}` });
        }
        
        // Pass through any other specific error messages
        return res.status(500).json({ message: `Email sending failed: ${error.message}` });
      }
      
      res.status(500).json({ message: "Failed to send patrol report via email - unknown error" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
