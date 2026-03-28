export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');

  try {
    const espnRes = await fetch('https://site.api.espn.com/apis/v2/sports/soccer/all/scoreboard');
    if (!espnRes.ok) throw new Error('ESPN indisponível');

    const espnData = await espnRes.json();
    const events = Array.isArray(espnData?.events) ? espnData.events : [];

    const games = events.map((e) => {
      const comp = e?.competitions?.[0];
      const competitors = comp?.competitors || [];
      const home = competitors.find(c => c.homeAway === 'home') || competitors[0] || {};
      const away = competitors.find(c => c.homeAway === 'away') || competitors[1] || {};

      const rawClock = e?.status?.displayClock || comp?.status?.displayClock || '0';
      const minute = parseInt(String(rawClock).replace(/[^\d]/g, ''), 10) || 0;

      return {
        league: e?.league?.name || comp?.league?.name || 'Liga',
        home: home?.team?.displayName || home?.team?.name || 'Casa',
        away: away?.team?.displayName || away?.team?.name || 'Fora',
        score: `${home?.score ?? 0}-${away?.score ?? 0}`,
        minute
      };
    }).filter(g => g.home && g.away);

    if (games.length) {
      return res.status(200).json({
        source: 'ESPN',
        notice: 'Leitura principal carregada com fonte pública.',
        games
      });
    }

    throw new Error('ESPN sem jogos');
  } catch (primaryError) {
    try {
      const backupRes = await fetch('https://www.thesportsdb.com/api/v1/json/3/eventsday.php?s=Soccer');
      if (!backupRes.ok) throw new Error('TheSportsDB indisponível');

      const backupData = await backupRes.json();
      const events = Array.isArray(backupData?.events) ? backupData.events : [];

      const games = events.map((g) => ({
        league: g?.strLeague || 'Liga',
        home: g?.strHomeTeam || 'Casa',
        away: g?.strAwayTeam || 'Fora',
        score: `${g?.intHomeScore ?? 0}-${g?.intAwayScore ?? 0}`,
        minute: 45
      })).filter(g => g.home && g.away);

      return res.status(200).json({
        source: 'TheSportsDB',
        notice: 'Fonte principal falhou. Backup gratuito ativado.',
        games
      });
    } catch (backupError) {
      return res.status(200).json({
        source: 'Backup',
        notice: 'As duas fontes externas falharam neste momento.',
        games: []
      });
    }
  }
}
