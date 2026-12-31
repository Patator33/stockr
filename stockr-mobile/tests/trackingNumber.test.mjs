// Numéros fictifs : aucun vrai colis ici, le dépôt est public.
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractTrackingNumbers, isValidTrackingNumber } from '../src/trackingNumber.ts';

const PAPER = `colissimo
Preuve de dépôt
Adresse de l'expéditeur :
Poids : 5 kg
Prix total : 17.39 EUR
Date : 31/12/2026
33240 ST ANDRE DE CUBZAC
N° de colis : 8J 01234 56789 5
Option(s) / Supplément(s) :
Tél. portable : 06 12 34 56 78
La Poste - 9 rue du Colonel Pierre Avia, 75015 PARIS N° TVA : FR 39356000000`;

test('lit le numéro du papier et ignore la TVA, les dates et les téléphones', () => {
  assert.deepEqual(extractTrackingNumbers(PAPER), ['8J01234567895']);
});
test('libellé et numéro sur des lignes séparées', () => {
  assert.deepEqual(extractTrackingNumbers('N° de colis :\nOption(s)\n8J 01234 56789 5'), ['8J01234567895']);
});
test('corrige les confusions lettre/chiffre', () => {
  assert.deepEqual(extractTrackingNumbers('N° de colis : BJ O1234 S6789 5'), ['8J01234567895']);
});
test('numéro collé ou en minuscules', () => {
  assert.deepEqual(extractTrackingNumbers('n° de colis:8j01234567895'), ['8J01234567895']);
});
test('la TVA seule ne donne rien', () => {
  assert.deepEqual(extractTrackingNumbers('N° TVA : FR 39356000000'), []);
  assert.deepEqual(extractTrackingNumbers('N° de colis : FR 39356000000'), []);
});
test('texte vide ou sans numéro', () => {
  assert.deepEqual(extractTrackingNumbers(''), []);
  assert.deepEqual(extractTrackingNumbers('bonjour 12 rue des Lilas 33000 Bordeaux'), []);
});
test('plusieurs numéros sans libellé : tous proposés, sans doublon', () => {
  assert.deepEqual(extractTrackingNumbers('8J 01234 56789 5\n6A 00000 00001 7\n8J 01234 56789 5'), ['8J01234567895', '6A00000000017']);
});
test('le numéro qui suit « N° de colis » passe seul', () => {
  assert.deepEqual(extractTrackingNumbers('6A 00000 00001 7\nN° de colis : 8J 01234 56789 5'), ['8J01234567895']);
});
test('format international', () => {
  assert.deepEqual(extractTrackingNumbers('N° de colis : CB 123 456 785 FR'), ['CB123456785FR']);
});
test('clé de contrôle : détecte un chiffre mal lu', () => {
  assert.equal(isValidTrackingNumber('8J01234567895'), true);
  assert.equal(isValidTrackingNumber('8J01234567835'), false);
  assert.equal(isValidTrackingNumber('CB123456785FR'), true);
});
