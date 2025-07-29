import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const patrolSessions = pgTable("patrol_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  date: text("date").notNull(),
  patrolType: text("patrol_type").notNull(), // morning, evening, night
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  startKm: integer("start_km").notNull(),
  endKm: integer("end_km").notNull(),
  carNumber: text("car_number").notNull(),
  carColour: text("car_colour").notNull(),
  incidentNumber: text("incident_number").notNull(),
  driverName: text("driver_name").notNull(),
  driverPhone: text("driver_phone").notNull(),
  observer1Name: text("observer1_name"),
  observer1Phone: text("observer1_phone"),
  observer2Name: text("observer2_name"),
  observer2Phone: text("observer2_phone"),
  additionalNotes: text("additional_notes"),
  totalDistance: integer("total_distance").notNull(),
  totalDuration: text("total_duration").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const pointsOfInterest = pgTable("points_of_interest", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull().references(() => patrolSessions.id, { onDelete: "cascade" }),
  location: text("location").notNull(),
  time: text("time").notNull(),
  comments: text("comments").notNull().default("OK"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertPatrolSessionSchema = createInsertSchema(patrolSessions).omit({
  id: true,
  totalDistance: true,
  totalDuration: true,
  createdAt: true,
}).extend({
  incidentNumber: z.string().min(1, "Incident number is required").max(20, "Incident number too long").regex(/^\d+$/, {
    message: "Incident number must contain only numbers",
  }),
  startTime: z.string().regex(/^([01]\d|2[0-3])([0-5]\d)$/, {
    message: "Start time must be in 24-hour format (HHMM)",
  }),
  endTime: z.string().regex(/^([01]\d|2[0-3])([0-5]\d)$/, {
    message: "End time must be in 24-hour format (HHMM)",
  }),
  startKm: z.number().min(0).max(999999, "Odometer reading too high"),
  endKm: z.number().min(0).max(999999, "Odometer reading too high"),
  driverName: z.string().min(1, "Driver name is required").max(100, "Name too long").regex(/^[a-zA-Z\s\-'\.]+$/, {
    message: "Name contains invalid characters",
  }),
  driverPhone: z.string().min(1, "Driver phone is required").max(20, "Phone number too long").regex(/^[\d\s\+\-\(\)]+$/, {
    message: "Invalid phone number format",
  }),
  observer1Name: z.string().max(100, "Name too long").regex(/^[a-zA-Z\s\-'\.]*$/, {
    message: "Name contains invalid characters",
  }).optional(),
  observer1Phone: z.string().max(20, "Phone number too long").regex(/^[\d\s\+\-\(\)]*$/, {
    message: "Invalid phone number format",
  }).optional(),
  observer2Name: z.string().max(100, "Name too long").regex(/^[a-zA-Z\s\-'\.]*$/, {
    message: "Name contains invalid characters",
  }).optional(),
  observer2Phone: z.string().max(20, "Phone number too long").regex(/^[\d\s\+\-\(\)]*$/, {
    message: "Invalid phone number format",
  }).optional(),
  carNumber: z.string().min(1, "Car number is required").max(20, "Car number too long"),
  carColour: z.string().min(1, "Car colour is required").max(30, "Car colour too long"),
  additionalNotes: z.string().max(2000, "Additional notes too long").optional(),
});

export const insertPointOfInterestSchema = createInsertSchema(pointsOfInterest).omit({
  id: true,
  createdAt: true,
}).extend({
  location: z.string().min(1, "Location is required").max(200, "Location too long"),
  time: z.string().regex(/^([01]\d|2[0-3])([0-5]\d)$/, {
    message: "Time must be in 24-hour format (HHMM)",
  }),
  comments: z.string().max(500, "Comments too long").default("OK"),
});

// Email validation schema
export const emailSchema = z.object({
  recipientEmail: z.string().email("Invalid email format").max(320, "Email too long"),
  senderEmail: z.string().email("Invalid email format").max(320, "Email too long").optional(),
});

export type InsertPatrolSession = z.infer<typeof insertPatrolSessionSchema>;
export type PatrolSession = typeof patrolSessions.$inferSelect;
export type InsertPointOfInterest = z.infer<typeof insertPointOfInterestSchema>;
export type PointOfInterest = typeof pointsOfInterest.$inferSelect;

export type PatrolSessionWithPOIs = PatrolSession & {
  pointsOfInterest: PointOfInterest[];
};
