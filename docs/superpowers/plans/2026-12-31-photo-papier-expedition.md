# Photo du papier d'expédition : plan de construction

Spec : `docs/superpowers/specs/2026-12-31-photo-papier-expedition-design.md`

- [x] **Serveur** : modèle `OrderPhoto` (clé `orderId`, cascade), migration, `GET/PUT/DELETE
      /api/orders/[id]/photo` (corps binaire, type vérifié sur les octets, 5 Mo max). Les réponses
      des commandes portent `photo: { updatedAt } | null`, jamais l'image.
- [x] **Site** : `app/web/orders/PaperPhoto.tsx`, voir en grand, ajouter, remplacer, supprimer.
- [x] **Appli, extraction** : `src/trackingNumber.ts`, fonctions pures, testées par `npm test`.
- [x] **Appli, écran** : `src/components/PaperPhoto.tsx`, prise de vue, envoi et lecture en parallèle.
- [ ] **Vérification** : API et site sur une base de test, APK, lecture sur la photo réelle.

Points à surveiller : numéro de TVA pris pour un numéro de colis ; numéro lu après changement de
commande ; envoi en échec alors que la lecture réussit ; fichier qui n'est pas une image ; photo
demandée sans être connecté.
