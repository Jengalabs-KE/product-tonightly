/**
 * `GET {ADMIN_API_URL}/admin/weekly-summary?week=YYYY-MM-DD` (pt5a): the weekly summary of the test
 * groups, already counted and folded by the API. The console only shows it, so it reads the tables as
 * words and the file as text.
 */
import { z } from "zod";

export const weeklyReport = z.object({
  summary: z.object({
    week: z.object({ monday: z.string(), sunday: z.string(), ended: z.boolean() }),
    madeAt: z.string(),
  }),
  sections: z.array(z.object({ title: z.string(), head: z.array(z.string()), rows: z.array(z.array(z.string())) })),
  notes: z.array(z.string()),
  // pt5: an older API sends none.
  feedback: z
    .array(
      z.object({
        screen: z.string(),
        items: z.array(
          z.object({
            words: z.string(),
            mood: z.string().nullable(),
            app: z.string(),
            day: z.string(),
            // Goes into an image address, so only base64 is taken.
            picture: z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/).nullable(),
          }),
        ),
      }),
    )
    .default([]),
  // The name goes into a download header, so only the one shape the API makes is taken.
  file: z.object({ name: z.string().regex(/^plansy-week-\d{4}-\d{2}-\d{2}\.md$/), text: z.string() }),
});

export type WeeklyReport = z.infer<typeof weeklyReport>;
