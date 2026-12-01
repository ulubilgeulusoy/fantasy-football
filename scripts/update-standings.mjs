import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const leagueId = '1389751536288026624';
const doubleCountWeek = 12;
const api = (path) => fetch(`https://api.sleeper.app/v1${path}`).then(async (response) => {
  if (!response.ok) throw new Error(`Sleeper API ${response.status}: ${path}`);
  return response.json();
});

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, 'data', 'standings.json');
const [league, users, rosters, weekMatchups] = await Promise.all([
  api(`/league/${leagueId}`),
  api(`/league/${leagueId}/users`),
  api(`/league/${leagueId}/rosters`),
  api(`/league/${leagueId}/matchups/${doubleCountWeek}`),
]);

const regularSeasonWeeks = Number(league.settings?.playoff_week_start || 0) - 1;
if (regularSeasonWeeks > 0 && Number(league.settings?.leg || 0) > regularSeasonWeeks) {
  try {
    const previous = JSON.parse(await readFile(output, 'utf8'));
    if (previous.standings) {
      console.log('Regular season has ended; keeping the last generated standings.');
      process.exit(0);
    }
  } catch { /* No previous generated data: create the final table once. */ }
}

const people = new Map(users.map((user) => [user.user_id, user]));
const matchupsById = new Map();
for (const matchup of weekMatchups) {
  if (matchup.matchup_id == null) continue;
  const group = matchupsById.get(matchup.matchup_id) ?? [];
  group.push(matchup);
  matchupsById.set(matchup.matchup_id, group);
}

const adjustments = new Map();
for (const pair of matchupsById.values()) {
  if (pair.length !== 2) continue; // excludes byes and incomplete data
  const [first, second] = pair;
  const firstPoints = Number(first.points ?? 0);
  const secondPoints = Number(second.points ?? 0);
  if (firstPoints === secondPoints) continue;
  const winner = firstPoints > secondPoints ? first : second;
  const loser = winner === first ? second : first;
  adjustments.set(winner.roster_id, { wins: 1, losses: 0, result: 'Week 12 win counted twice' });
  adjustments.set(loser.roster_id, { wins: 0, losses: 1, result: 'Week 12 loss counted twice' });
}

const standings = rosters.map((roster) => {
  const record = roster.settings ?? {};
  const adjustment = adjustments.get(roster.roster_id) ?? { wins: 0, losses: 0, result: 'No Week 12 adjustment' };
  const wins = Number(record.wins ?? 0) + adjustment.wins;
  const losses = Number(record.losses ?? 0) + adjustment.losses;
  const ties = Number(record.ties ?? 0);
  const user = people.get(roster.owner_id) ?? {};
  return {
    rosterId: roster.roster_id,
    team: user.metadata?.team_name || user.display_name || `Team ${roster.roster_id}`,
    manager: user.display_name || 'Unknown manager',
    wins,
    losses,
    ties,
    pointsFor: Number(record.fpts ?? 0) + Number(record.fpts_decimal ?? 0) / 100,
    week12Adjustment: adjustment.result,
  };
}).sort((a, b) => b.wins - a.wins || a.losses - b.losses || b.ties - a.ties || b.pointsFor - a.pointsFor)
  .map((team, index) => ({ rank: index + 1, ...team }));

const payload = {
  leagueId,
  leagueName: league.name,
  season: league.season,
  seasonType: league.season_type,
  currentWeek: league.settings?.leg ?? null,
  regularSeasonWeeks: regularSeasonWeeks || null,
  doubleCountWeek,
  updatedAt: new Date().toISOString(),
  standings,
};

await mkdir(resolve(root, 'data'), { recursive: true });
await writeFile(output, `${JSON.stringify(payload, null, 2)}\n`);
console.log(`Wrote ${standings.length} teams for ${league.name}.`);
