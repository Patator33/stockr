// Au démarrage : refuse un secret de session absent ou public, puis lance le planificateur interne,
// qui vérifie chaque heure si une sauvegarde SMB est échue.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { requireSafeSessionSecret } = await import('./lib/startupCheck');
  requireSafeSessionSecret();
  const { runScheduledBackupIfDue } = await import('./lib/backup');
  const tick = () => runScheduledBackupIfDue().catch(e => console.error('[backup] erreur planifiée:', e));
  setTimeout(tick, 60_000);
  setInterval(tick, 60 * 60 * 1000);
}
