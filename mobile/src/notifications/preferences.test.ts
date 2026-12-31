import { migrate } from '../database';
import { openTestDatabase } from '../testing/openTestDatabase';
import { getPreferences, savePreference } from './preferences';

test('처음에는 모두 켜져 있고, 끈 것만 기억한다', async () => {
  const db = openTestDatabase();
  await migrate(db);
  expect(await getPreferences(db)).toEqual({ warnings: true, earthquakes: true, tsunamis: true });

  await Promise.all([
    savePreference(db, 'warnings', false),
    savePreference(db, 'tsunamis', false),
  ]);
  await savePreference(db, 'tsunamis', true);

  expect(await getPreferences(db)).toEqual({ warnings: false, earthquakes: true, tsunamis: true });
});
