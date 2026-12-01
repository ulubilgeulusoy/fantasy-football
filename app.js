const cells = (values) => values.map((value) => {
  const cell = document.createElement('td');
  cell.textContent = value;
  return cell;
});

async function loadStandings() {
  const response = await fetch('data/standings.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Standings data is unavailable.');
  const data = await response.json();
  if (!data.standings) throw new Error(data.status || 'Awaiting first update.');
  document.title = `${data.leagueName} | Custom standings`;
  document.querySelector('#league-name').textContent = data.leagueName;
  document.querySelector('#updated').textContent = `Updated ${new Date(data.updatedAt).toLocaleString()} · Week ${data.currentWeek ?? '—'}`;
  const body = document.querySelector('#standings');
  body.replaceChildren(...data.standings.map((team) => {
    const row = document.createElement('tr');
    row.append(...cells([team.rank, team.team, team.manager, `${team.wins}-${team.losses}${team.ties ? `-${team.ties}` : ''}`, team.pointsFor.toFixed(2), team.week12Adjustment]));
    return row;
  }));
}

loadStandings().catch((error) => {
  document.querySelector('#updated').textContent = error.message;
  document.querySelector('#standings').innerHTML = '<tr><td colspan="6">Standings will be published after the first successful update.</td></tr>';
});
