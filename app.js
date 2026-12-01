const make = (tag, text, className) => { const element = document.createElement(tag); if (text !== undefined) element.textContent = text; if (className) element.className = className; return element; };
const record = (team) => `${team.wins}-${team.losses}${team.ties ? `-${team.ties}` : ''}`;
const fromLabel = (source) => source?.w ? `Winner of matchup ${source.w}` : source?.l ? `Loser of matchup ${source.l}` : 'TBD';
const bracketTeam = (team, source, winner) => { const item = make('div', undefined, `bracket-team${winner ? ' winner' : ''}`); item.append(make('span', team ? `#${team.seed}` : '', 'seed'), make('span', team?.team ?? fromLabel(source))); return item; };

function renderBrackets(brackets) {
  const root = document.querySelector('#brackets');
  root.replaceChildren(...brackets.filter((bracket) => bracket.games.length).map((bracket) => {
    const section = make('section', undefined, 'bracket-card'); section.append(make('h2', bracket.name));
    const rounds = new Map(); bracket.games.forEach((game) => rounds.set(game.round, [...(rounds.get(game.round) ?? []), game]));
    const layout = make('div', undefined, 'bracket-layout'); const lastRound = Math.max(...rounds.keys());
    [...rounds.entries()].sort(([a], [b]) => a - b).forEach(([round, games]) => {
      const column = make('div', undefined, 'bracket-round'); column.append(make('h3', round === lastRound ? 'Final' : `Round ${round}`));
      games.forEach((game) => { const match = make('div', undefined, 'matchup'); match.append(bracketTeam(game.team1, game.team1From, game.winner === game.team1?.rosterId), bracketTeam(game.team2, game.team2From, game.winner === game.team2?.rosterId)); column.append(match); });
      layout.append(column);
    });
    section.append(layout); return section;
  }));
}

async function loadStandings() {
  const response = await fetch('data/standings.json', { cache: 'no-store' }); if (!response.ok) throw new Error('Standings data is unavailable.');
  const data = await response.json(); if (!data.standings) throw new Error(data.status || 'Awaiting first update.');
  document.title = `${data.leagueName} | Custom standings`; document.querySelector('#league-name').textContent = data.leagueName;
  document.querySelector('#updated').textContent = `Updated ${new Date(data.updatedAt).toLocaleString()} · Week ${data.currentWeek ?? '—'}`;
  document.querySelector('#waiver-heading').textContent = data.waiverType ?? 'Waiver'; document.querySelector('#playoff-summary').textContent = `${data.playoffTeams} playoff spots · 14-week regular season`;
  const body = document.querySelector('#standings');
  body.replaceChildren(...data.standings.map((team) => {
    const row = document.createElement('tr'); const status = make('span', team.playoffStatus === 'clinched' ? 'Clinched' : team.playoffStatus === 'eliminated' ? 'Eliminated' : 'In contention', `status ${team.playoffStatus}`);
    [team.rank, team.team, team.manager, record(team), team.pointsFor.toFixed(2), team.maxPointsFor.toFixed(2), team.pointsAgainst.toFixed(2), team.waiver].forEach((value) => row.append(make('td', value)));
    const statusCell = document.createElement('td'); statusCell.append(status); row.append(statusCell); return row;
  }));
  renderBrackets(data.brackets ?? []);
}
loadStandings().catch((error) => { document.querySelector('#updated').textContent = error.message; document.querySelector('#standings').innerHTML = '<tr><td colspan="9">Standings will be published after the first successful update.</td></tr>'; });
