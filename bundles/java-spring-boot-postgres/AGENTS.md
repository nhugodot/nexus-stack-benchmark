# Stack : Java 21 + Spring Boot 3 + Spring MVC + JdbcTemplate + Flyway + PostgreSQL 16

Lis d'abord `specs/` (contrat + étapes atteintes). L'appli sert sur :3000 (Tomcat embarqué, `server.port` dans `application.properties`). Les variables `DATABASE_URL` (URL JDBC), `DATABASE_USER` et `DATABASE_PASSWORD` sont lues par `application.properties`.

## Conventions
- Paquet racine `app` (`src/main/java/app/`), point d'entrée `Application.java`, `/health` dans `HealthController.java`. Range le reste par fonctionnalité : contrôleurs REST (`@RestController`), services (`@Service`), dépôts (`JdbcTemplate` ou `JdbcClient`, SQL écrit à la main ; Spring Data JPA possible si tu l'ajoutes au `pom.xml`).
- Migrations Flyway : `src/main/resources/db/migration/V<n>__nom.sql`, numérotées à la main, jamais destructives, appliquées au démarrage.
- Pas de shell Java ni Maven local : tout se construit et se teste dans le build Docker (`mvn verify`, dépendances téléchargées au build).
- API JSON sous `/api/...`. Authentification Bearer : filtre (`OncePerRequestFilter`) ou intercepteur écrit à la main, table de jetons. Les erreurs respectent le contrat JSON : 400/401/403/404/409/422 (`@RestControllerAdvice` pour uniformiser). Ne pas utiliser Spring Security sauf si tu sais le configurer proprement (CSRF, formulaire par défaut, 403/401 à régler).
- Pages `/login` et `/register` : HTML en chaîne de caractères, ou Thymeleaf si tu ajoutes `spring-boot-starter-thymeleaf` au `pom.xml`.
- Montants en centimes (`long`). Numérotation sans trou : `@Transactional` + `SELECT ... FOR UPDATE` sur un compteur par organisation.
- Tâches asynchrones (étape 7) : `@Async`/`ScheduledExecutorService` dans le processus unique ; reprise après redémarrage à ta charge.

## Commandes
- `./verify.sh` : `mvn verify` (compilation avec `-Xlint:all` en avertissement, tests JUnit s'il y en a, empaquetage). Code 0 = propre.
- `docker compose up -d --build` puis `curl localhost:3000/health` (le démarrage de la JVM prend quelques secondes).
- Dépendances : modifier `pom.xml`.

## Pièges
- Le JAR final s'appelle `app.jar` (`finalName` dans le `pom.xml`) : ne pas le renommer.
- Mémoire : la JVM est limitée à 70 % de la mémoire du conteneur, pas de gros caches en mémoire.
