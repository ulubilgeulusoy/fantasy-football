# Custom Sleeper standings

Static GitHub Pages site for Sleeper league `1389751536288026624`.

The table uses Sleeper's regular-season roster record, then treats the Week 12 matchup as one extra result: a Week 12 winner receives one additional win and a loser one additional loss. Ties receive neither adjustment. It also displays PF, Max PF (Sleeper potential points), PA, and either FAAB remaining or waiver priority. The site marks mathematically clinched/eliminated teams for a 14-week regular season and generates both the championship and Toilet Bowl brackets from those custom seeds rather than Sleeper's default seeding.

## Updating standings

The GitHub Actions workflow runs every Tuesday at 16:00 UTC and can also be run manually from the **Actions** tab. It queries Sleeper's public API, writes `data/standings.json`, and commits it back to the default branch when the data changes.

Enable GitHub Pages in the repository: **Settings → Pages → Deploy from a branch**, then choose the default branch and `/ (root)`. In **Settings → Actions → General**, ensure workflows have **Read and write permissions** so the updater can commit its result.

To change the schedule, edit `.github/workflows/update-standings.yml`. The standings freeze after Week 14, while the workflow continues refreshing playoff bracket results.
