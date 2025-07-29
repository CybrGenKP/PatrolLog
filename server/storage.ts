import { type PatrolSession, type InsertPatrolSession, type PointOfInterest, type InsertPointOfInterest, type PatrolSessionWithPOIs } from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  // Patrol Sessions
  createPatrolSession(session: InsertPatrolSession): Promise<PatrolSession>;
  getPatrolSession(id: string): Promise<PatrolSessionWithPOIs | undefined>;
  getAllPatrolSessions(): Promise<PatrolSession[]>;
  updatePatrolSession(id: string, session: Partial<InsertPatrolSession>): Promise<PatrolSession | undefined>;
  
  // Points of Interest
  createPointOfInterest(poi: InsertPointOfInterest): Promise<PointOfInterest>;
  getPointsOfInterestBySession(sessionId: string): Promise<PointOfInterest[]>;
  updatePointOfInterest(id: string, poi: Partial<InsertPointOfInterest>): Promise<PointOfInterest | undefined>;
  deletePointOfInterest(id: string): Promise<boolean>;
  
  // Utility
  getLastPatrolSession(): Promise<PatrolSession | undefined>;
}

export class MemStorage implements IStorage {
  private patrolSessions: Map<string, PatrolSession>;
  private pointsOfInterest: Map<string, PointOfInterest>;

  constructor() {
    this.patrolSessions = new Map();
    this.pointsOfInterest = new Map();
  }

  async createPatrolSession(insertSession: InsertPatrolSession): Promise<PatrolSession> {
    const id = randomUUID();
    
    // Calculate total distance and duration
    const totalDistance = insertSession.endKm - insertSession.startKm;
    
    // Convert HHMM format to Date objects for calculation
    const startHour = parseInt(insertSession.startTime.slice(0, 2));
    const startMin = parseInt(insertSession.startTime.slice(2, 4));
    const endHour = parseInt(insertSession.endTime.slice(0, 2));
    const endMin = parseInt(insertSession.endTime.slice(2, 4));
    
    const startTime = new Date(2000, 0, 1, startHour, startMin);
    const endTime = new Date(2000, 0, 1, endHour, endMin);
    const diffMs = endTime.getTime() - startTime.getTime();
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    const totalDuration = `${hours}h ${minutes}m`;
    
    const session: PatrolSession = {
      ...insertSession,
      id,
      totalDistance,
      totalDuration,
      createdAt: new Date(),
      observer1Name: insertSession.observer1Name || null,
      observer1Phone: insertSession.observer1Phone || null,
      observer2Name: insertSession.observer2Name || null,
      observer2Phone: insertSession.observer2Phone || null,
      additionalNotes: insertSession.additionalNotes || null,
      // Store incident number as just numbers (P prefix handled in frontend)
      incidentNumber: insertSession.incidentNumber,
    };
    
    this.patrolSessions.set(id, session);
    return session;
  }

  async getPatrolSession(id: string): Promise<PatrolSessionWithPOIs | undefined> {
    const session = this.patrolSessions.get(id);
    if (!session) return undefined;
    
    const pois = Array.from(this.pointsOfInterest.values())
      .filter(poi => poi.sessionId === id)
      .sort((a, b) => a.time.localeCompare(b.time));
    
    return {
      ...session,
      pointsOfInterest: pois,
    };
  }

  async getAllPatrolSessions(): Promise<PatrolSession[]> {
    return Array.from(this.patrolSessions.values())
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async updatePatrolSession(id: string, updateData: Partial<InsertPatrolSession>): Promise<PatrolSession | undefined> {
    const existingSession = this.patrolSessions.get(id);
    if (!existingSession) return undefined;
    
    const updatedSession = { ...existingSession, ...updateData };
    
    // Recalculate if km or time values changed
    if (updateData.startKm !== undefined || updateData.endKm !== undefined) {
      updatedSession.totalDistance = updatedSession.endKm - updatedSession.startKm;
    }
    
    if (updateData.startTime !== undefined || updateData.endTime !== undefined) {
      const startHour = parseInt(updatedSession.startTime.slice(0, 2));
      const startMin = parseInt(updatedSession.startTime.slice(2, 4));
      const endHour = parseInt(updatedSession.endTime.slice(0, 2));
      const endMin = parseInt(updatedSession.endTime.slice(2, 4));
      
      const startTime = new Date(2000, 0, 1, startHour, startMin);
      const endTime = new Date(2000, 0, 1, endHour, endMin);
      const diffMs = endTime.getTime() - startTime.getTime();
      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      updatedSession.totalDuration = `${hours}h ${minutes}m`;
    }
    
    this.patrolSessions.set(id, updatedSession);
    return updatedSession;
  }

  async createPointOfInterest(insertPoi: InsertPointOfInterest): Promise<PointOfInterest> {
    const id = randomUUID();
    const poi: PointOfInterest = {
      ...insertPoi,
      id,
      createdAt: new Date(),
      comments: insertPoi.comments || "OK",
    };
    
    this.pointsOfInterest.set(id, poi);
    return poi;
  }

  async getPointsOfInterestBySession(sessionId: string): Promise<PointOfInterest[]> {
    return Array.from(this.pointsOfInterest.values())
      .filter(poi => poi.sessionId === sessionId)
      .sort((a, b) => a.time.localeCompare(b.time));
  }

  async updatePointOfInterest(id: string, updateData: Partial<InsertPointOfInterest>): Promise<PointOfInterest | undefined> {
    const existingPoi = this.pointsOfInterest.get(id);
    if (!existingPoi) return undefined;
    
    const updatedPoi = { ...existingPoi, ...updateData };
    this.pointsOfInterest.set(id, updatedPoi);
    return updatedPoi;
  }

  async deletePointOfInterest(id: string): Promise<boolean> {
    return this.pointsOfInterest.delete(id);
  }

  async getLastPatrolSession(): Promise<PatrolSession | undefined> {
    const sessions = await this.getAllPatrolSessions();
    return sessions[0]; // Already sorted by newest first
  }
}

export const storage = new MemStorage();
