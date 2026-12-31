# Photo du papier d'expédition et lecture du numéro de suivi

## Intention

La Poste remet un papier portant le numéro d'expédition, sans code-barres. Ce numéro est
recopié à la main aujourd'hui. On veut photographier ce papier, garder la photo avec la
commande comme trace, et récupérer le numéro automatiquement.

## Approches

| Approche | Pour | Contre |
|---|---|---|
| **Lecture sur le téléphone (retenue)** | Gratuite, la photo ne part pas chez un tiers | Pas de lecture automatique depuis le site |
| Lecture sur le serveur (Tesseract) | Site et appli | Moins fiable sur une photo de travers ou mal éclairée |
| IA en ligne | Site et appli, robuste | Payante, nom et adresse du client envoyés à un prestataire |

Choix de l'utilisateur : lecture sur le téléphone. Sur le site, la photo est visible et
ajoutable, le numéro se tape à la main.

## Comportement

### Appli
- Sur une commande confirmée ou préparée : bouton « Photographier le papier » à côté du champ
  N° de suivi. Le bouton de scan de code-barres reste.
- La photo est enregistrée dès la prise de vue, puis lue.
- Un numéro trouvé : il remplit le champ. Plusieurs : l'utilisateur choisit dans une liste.
  Aucun : message clair, saisie manuelle, photo conservée.
- La commande n'est jamais marquée expédiée automatiquement : l'utilisateur vérifie et valide.
- Sur une commande expédiée : photo visible en grand, ajout ou remplacement possible. Le numéro
  lu n'écrase jamais un numéro déjà enregistré sans confirmation.

### Site
- Photo visible en grand sur la commande, ajout, remplacement et suppression.
- Le numéro se tape à la main, comme aujourd'hui.

## Choix techniques (proposés)

- Une photo par commande ; en reprendre une remplace la précédente, après confirmation.
- Table séparée `OrderPhoto` (liée à `Order`, suppression en cascade) dans la base SQLite, pour
  que la photo suive la sauvegarde SMB et ne ralentisse pas la liste des commandes.
- Image réduite avant envoi (côté long d'environ 1600 px, JPEG, quelques centaines de Ko). Lecture
  du texte sur l'image d'origine. Le serveur refuse ce qui n'est pas une image ou dépasse 5 Mo.
- `GET`, `PUT`, `DELETE /api/orders/[id]/photo`, avec l'authentification existante. Aucune photo
  accessible sans connexion.
- Appli : `@capacitor/camera` 6 et `@pantrist/capacitor-plugin-ml-kit-text-recognition` 6.2.1,
  compatibles avec Capacitor 6, sans montée de version.
- L'extraction du numéro est une fonction isolée, testée sur des textes d'exemple.

## Hors périmètre

- Lecture automatique depuis le site.
- Une feuille regroupant plusieurs commandes.
- Modification des workflows n8n.

## Format du numéro (vu sur une preuve de dépôt Colissimo réelle)

- Ligne « N° de colis : » suivie de 13 caractères espacés en 2 + 5 + 5 + 1
  (exemple fictif : `8J 01234 56789 0`). Enregistré sans espaces, comme dans les mails Colissimo.
- Priorité au numéro qui suit « N° de colis », même si la lecture le place sur une autre ligne.
- Piège : le n° de TVA de La Poste en bas de page (`FR` + 11 chiffres) a aussi 13 caractères.
  Il doit être écarté, de même que dates, prix, codes postaux et téléphones.
- Confusions de lecture à corriger seulement là où un chiffre est attendu (O/0, I/1, S/5, B/8).
- La photo peut être légèrement inclinée et le cachet peut recouvrir une partie du papier.

La photo d'essai contient le nom et l'adresse d'un client : elle reste hors du dépôt public.
