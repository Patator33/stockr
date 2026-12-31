import { sessionSecretProblem } from './sessionToken';

/** Arrête le serveur en production si le secret de session n'est pas sûr. */
export function requireSafeSessionSecret() {
  const problem = sessionSecretProblem();
  if (!problem || process.env.NODE_ENV !== 'production') return;
  console.error(`[stockr] Démarrage refusé : ${problem}. Définissez SESSION_SECRET (64 caractères aléatoires) dans la configuration du conteneur.`);
  process.exit(1);
}
