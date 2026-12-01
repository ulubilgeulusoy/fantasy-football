import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const leagueId = '1389751536288026624';
const doubleCountWeek = 12;
const regularSeasonWeeks = 14;
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, 'data', 'standings.json');
const api = (path) => fetch(`https://api.sleeper.app/v1${path}`).then(async (response) => {
  if (!response.ok) throw new Error(`Sleeper API ${response.status}: ${path}`);
  return response.json();
});
const optionalApi = async (path) => { try { return await api(path); } catch { return []; } };

let previous = null;
try { previous = JSON.parse(await readFile(output, 'utf8')); } catch { /* First update. */ }
const [league, users, rosters, weekMatchups, winnersBracket, losersBracket] = await Promise.all([
  api(`/league/${leagueId}`), api(`/league/${leagueId}/users`), api(`/league/${leagueId}/rosters`),
  api(`/league/${leagueId}/matchups/${doubleCountWeek}`), optionalApi(`/league/${leagueId}/winners_bracket`), optionalApi(`/league/${leagueId}/losers_bracket`),
]);

const currentWeek = Number(league.settings?.leg || 0);
const playoffTeams = Number(league.settings?.playoff_teams || 0);
const people = new Map(users.map((user) => [user.user_id, user]));
const matchupsById = new Map();
for (const matchup of weekMatchups) {
  if (matchup.matchup_id == null) continue;
  matchupsById.set(matchup.matchup_id, [...(matchupsById.get(matchup.matchup_id) ?? []), matchup]);
}
const adjustments = new Map();
for (const pair of matchupsById.values()) {
  if (pair.length !== 2 || Number(pair[0].points ?? 0) === Number(pair[1].points ?? 0)) continue;
  const winner = Number(pair[0].points ?? 0) > Number(pair[1].points ?? 0) ? pair[0] : pair[1];
  const loser = winner === pair[0] ? pair[1] : pair[0];
  adjustments.set(winner.roster_id, { wins: 1, losses: 0 });
  adjustments.set(loser.roster_id, { wins: 0, losses: 1 });
}
const points = (settings, field) => Number(settings[field] ?? 0) + Number(settings[`${field}_decimal`] ?? 0) / 100;
const waiverLabel = (settings) => {
  const budget = Number(league.settings?.waiver_budget ?? 0);
  return budget > 0 ? `$${Math.max(0, budget - Number(settings.waiver_budget_used ?? 0))} FAAB` : settings.waiver_position ? `#${settings.waiver_position}` : '—';
};
let standings = rosters.map((roster) => {
  const settings = roster.settings ?? {}, adjustment = adjustments.get(roster.roster_id) ?? { wins: 0, losses: 0 }, user = people.get(roster.owner_id) ?? {};
  return { rosterId: roster.roster_id, team: user.metadata?.team_name || user.display_name || `Team ${roster.roster_id}`, manager: user.display_name || 'Unknown manager', wins: Number(settings.wins ?? 0) + adjustment.wins, losses: Number(settings.losses ?? 0) + adjustment.losses, ties: Number(settings.ties ?? 0), pointsFor: points(settings, 'fpts'), maxPointsFor: points(settings, 'ppts'), pointsAgainst: points(settings, 'fpts_against'), waiver: waiverLabel(settings) };
}).sort((a, b) => b.wins - a.wins || a.losses - b.losses || b.ties - a.ties || b.pointsFor - a.pointsFor).map((team, index) => ({ rank: index + 1, ...team }));

if (currentWeek > regularSeasonWeeks && previous?.standings?.length) standings = previous.standings;
const remainingWeeks = Math.max(0, regularSeasonWeeks - Math.min(currentWeek, regularSeasonWeeks));
standings = standings.map((team) => {
  let playoffStatus = 'alive';
  if (playoffTeams > 0) {
    if (remainingWeeks === 0) playoffStatus = team.rank <= playoffTeams ? 'clinched' : 'eliminated';
    else {
      const canCatch = standings.filter((other) => other.rosterId !== team.rosterId && other.wins + remainingWeeks >= team.wins).length;
      const alreadyAhead = standings.filter((other) => other.rosterId !== team.rosterId && other.wins > team.wins + remainingWeeks).length;
      if (canCatch < playoffTeams) playoffStatus = 'clinched';
      else if (alreadyAhead >= playoffTeams) playoffStatus = 'eliminated';
    }
  }
  return { ...team, playoffStatus };
});
const byRoster = new Map(standings.map((team) => [team.rosterId, team]));
const teamInBracket = (rosterId) => { const team = byRoster.get(rosterId); return team ? { rosterId, seed: team.rank, team: team.team } : null; };
const normalizeBracket = (name, games) => ({ name, games: (games ?? []).map((game) => ({ id: game.m, round: game.r, team1: teamInBracket(game.t1), team2: teamInBracket(game.t2), winner: game.w ?? null, team1From: game.t1_from ?? null, team2From: game.t2_from ?? null })) });
const payload = { leagueId, leagueName: league.name, season: league.season, seasonType: league.season_type, currentWeek: currentWeek || null, regularSeasonWeeks, playoffTeams, doubleCountWeek, waiverType: Number(league.settings?.waiver_budget ?? 0) > 0 ? 'FAAB remaining' : 'Waiver priority', updatedAt: new Date().toISOString(), standings, brackets: [normalizeBracket('Championship bracket', winnersBracket), normalizeBracket('Consolation bracket', losersBracket)] };
await mkdir(resolve(root, 'data'), { recursive: true });
await writeFile(output, `${JSON.stringify(payload, null, 2)}\n`);
console.log(`Wrote ${standings.length} teams and current playoff brackets for ${league.name}.`);
