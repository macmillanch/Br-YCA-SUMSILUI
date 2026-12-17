import { z } from "zod";
import { EVENT_CONTENT_STATUSES, EVENT_INFO_KEYS, SESSION_TYPES } from "@/lib/types";

export const EVENT_CONTENT_STATUS_SCHEMA = z.enum(EVENT_CONTENT_STATUSES as unknown as [string, ...string[]]);

export const PROGRAMME_SESSION_SCHEMA = z.object({
  day: z.number().int().min(1).max(2),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).optional().nullable(),
  start: z.number().int().min(0).max(1440),
  end: z.number().int().min(0).max(1440),
  venue: z.string().trim().max(200).optional().nullable(),
  zone: z.string().trim().max(120).optional().nullable(),
  type: z.enum(SESSION_TYPES as unknown as [string, ...string[]]),
  order: z.number().int().min(0).optional(),
  published: z.boolean().optional(),
});

export const EVENT_ANNOUNCEMENT_SCHEMA = z.object({
  title: z.string().trim().min(2).max(200),
  body: z.string().trim().min(1).max(10000),
  status: EVENT_CONTENT_STATUS_SCHEMA.optional(),
});

export const EVENT_DOCUMENT_SCHEMA = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1000).optional().nullable(),
  url: z.string().trim().min(1).max(2048),
  fileName: z.string().trim().max(255).optional().nullable(),
  mimeType: z.string().trim().max(100).optional().nullable(),
  sizeBytes: z.number().int().min(0).max(100 * 1024 * 1024).optional().nullable(),
  status: EVENT_CONTENT_STATUS_SCHEMA.optional(),
});

export const EVENT_INFO_PAGE_SCHEMA = z.object({
  key: z.enum(EVENT_INFO_KEYS as unknown as [string, ...string[]]),
  title: z.string().trim().min(2).max(200),
  body: z.string().trim().min(1).max(10000),
  status: EVENT_CONTENT_STATUS_SCHEMA.optional(),
});

export const PUBLISH_SCHEMA = z.object({
  published: z.boolean(),
});
