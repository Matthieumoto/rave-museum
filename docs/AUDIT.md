# Audit et refonte 3D (décembre 2026)

Mesures prises sur l'ancienne version (`feat/hangar`), puis sur la nouvelle, depuis la porte d'entrée.

| | Avant | Après |
|---|---|---|
| Danseurs | 72 | 104, plus 10 personnes qui regardent et un DJ |
| Danses différentes | 1, jouée par tout le monde | 13, calées sur le tempo |
| Tenues | 2 | une par personne (tirage au sort toujours identique) |
| Paires de danseurs qui se traversent | 7 en moyenne à chaque instant | 0 |
| Triangles par image | 3,1 M | 1,5 M, ombres comprises |
| Téléchargement | 48,5 Mo | 18,5 Mo |

## Ce qui n'allait pas

**La foule**
- Tout le monde jouait le même extrait de hip-hop de 33 secondes, à une vitesse au hasard, donc jamais sur le rythme.
- L'extrait se déplace de 1,7 m, alors que les danseurs étaient placés à 72 cm les uns des autres. D'où les corps emmêlés.
- Le visiteur traversait les danseurs, les piliers et les enceintes.
- Aucune ombre : les gens semblaient flotter.

**La scène**
- Pas de DJ derrière les platines.
- Enceintes posées sur le côté et encastrées, trois caisses géantes les unes dans les autres, chaises au milieu de la piste.
- Les faisceaux des projecteurs brûlaient l'image de près, et les lasers traversaient les murs.

**Le poids**
- Les textures du hangar étaient enregistrées deux fois, et 15 Mo de textures de contreplaqué étaient en trop.

## Ce qui a changé

- **Danses** (`src/scene/crowd/moves.js`) : dix pas écrits pour le projet (running man, cardboard box, big fish little fish, liquid hands…) et trois passages calmes de la capture d'origine.
- **Placement** (`packing.js`, `cast.js`) : chaque danse est mesurée, et chaque personne reçoit un cercle assez grand pour ses danses. Les cercles ne se touchent jamais. Les danseurs s'écartent quand le visiteur passe.
- **Tenues** (`looks.js`) : T-shirt smiley, tie-dye, salopette, gilet fluo, bob, bandeau, lunettes rondes, bâton lumineux.
- **Structure commune** (`show.js`) : musique, lumières et foule suivent les mêmes 16 mesures : drop, groove, breakdown, montée.
- **Rendu** (`src/post.js`) : fumée volumétrique traversée par l'ombre des danseurs, flaques qui reflètent la scène, anticrénelage, netteté qui s'adapte à l'ordinateur.
- **Scène** (`stage.js`) : DJ, murs d'enceintes, structure en aluminium, projecteurs motorisés, smiley en néon.
- **Son** : plus fort et plus clair près des enceintes, étouffé près de la porte.
- **Stroboscope** : 4 flashs par seconde au lieu de 8, moins intense, et jamais pendant le premier drop. Le bouton « without strobe » le coupe toujours.

## Limites connues

- Le musée demande une souris et un clavier. Sur téléphone, la page d'accueil le dit, mais la visite ne marche pas.
- La fluidité n'a pas été mesurée sur une vraie carte graphique. La netteté baisse toute seule sous 42 images par seconde.

## Vérifier

```bash
npm test
```

Les tests contrôlent, entre autres, qu'aucun danseur n'en traverse un autre, que les pieds touchent le sol et que les boucles s'enchaînent sans saut.
