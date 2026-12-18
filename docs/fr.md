# SolarEdge Optimizers

Données SolarEdge par optimiseur : puissance, tension, courant et énergie de chaque panneau solaire.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **SolarEdge Optimizers** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et renseignez :

- **ID du site** : le numéro dans l'URL de votre site sur le [portail de monitoring SolarEdge](https://monitoring.solaredge.com) ;
- **Identifiant** et **mot de passe** du portail : ceux que vous utilisez sur ce portail ;
- **Intervalle de rafraîchissement** : fréquence de lecture de chaque optimiseur (5 minutes minimum, 15 par défaut : le portail se rafraîchit lui-même environ toutes les 15 minutes).

**Tester la connexion** vérifie l'identifiant et indique le nombre d'optimiseurs trouvés. L'intégration lit le portail de monitoring (cloud), comme l'intégration Home Assistant qu'elle reproduit : ce n'est pas l'API officielle SolarEdge, qui n'a pas de données par optimiseur.

## Utilisation

Ouvrez l'écran de découverte de l'intégration : un appareil est proposé par optimiseur (par panneau solaire), avec la **puissance** (W), la **tension du panneau** et la **tension de l'optimiseur** (V), le **courant** (A) et l'**énergie cumulée** (kWh). Ajoutez-les à vos tableaux de bord et utilisez-les dans vos scènes. Un optimiseur sans mesure depuis plus d'une heure est considéré hors ligne : ses valeurs en direct passent à 0, comme dans Home Assistant.

## Scènes et tableaux de bord

- **Déclencheur** _Optimiseur hors ligne_ : émis une fois quand un optimiseur n'envoie plus rien depuis plus d'une heure (filtre sur un optimiseur ; variables : nom, numéro de série, dernière mesure).
- **Action** _Actualiser les optimiseurs_ : lit tous les optimiseurs maintenant (sorties : trouvés, mis à jour, en échec).
- **Widget** _Production solaire_ : puissance totale, optimiseurs en ligne, meilleur panneau et bouton d'actualisation.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-solaredge-optimizers/issues).
