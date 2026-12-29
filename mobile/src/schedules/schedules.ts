import type { SQLiteDatabase } from 'expo-sqlite';

import type { Period } from './period';

export type Schedule = {
  id: number;
  title: string;
  period: Period;
};

type ScheduleRow = {
  id: number;
  title: string;
  start_date: string;
  start_time: string | null;
  end_date: string;
  end_time: string | null;
};

// from부터 to까지의 날짜와 하루라도 겹치는 일정. 같은 날에는 하루 종일인 일정이 먼저다.
export async function listSchedules(
  db: SQLiteDatabase,
  from: string,
  to: string
): Promise<Schedule[]> {
  const rows = await db.getAllAsync<ScheduleRow>(
    `SELECT id, title, start_date, start_time, end_date, end_time FROM schedules
     WHERE start_date <= ? AND end_date >= ?
     ORDER BY start_date, start_time IS NOT NULL, start_time, id`,
    to,
    from
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    period: {
      startDate: row.start_date,
      startTime: row.start_time,
      endDate: row.end_date,
      endTime: row.end_time,
    },
  }));
}

export async function addSchedule(db: SQLiteDatabase, title: string, period: Period) {
  await db.runAsync(
    `INSERT INTO schedules (title, start_date, start_time, end_date, end_time)
     VALUES (?, ?, ?, ?, ?)`,
    title.trim(),
    period.startDate,
    period.startTime,
    period.endDate,
    period.endTime
  );
}

export async function updateSchedule(
  db: SQLiteDatabase,
  id: number,
  title: string,
  period: Period
) {
  await db.runAsync(
    `UPDATE schedules
     SET title = ?, start_date = ?, start_time = ?, end_date = ?, end_time = ? WHERE id = ?`,
    title.trim(),
    period.startDate,
    period.startTime,
    period.endDate,
    period.endTime,
    id
  );
}

export async function removeSchedule(db: SQLiteDatabase, id: number) {
  await db.runAsync('DELETE FROM schedules WHERE id = ?', id);
}
