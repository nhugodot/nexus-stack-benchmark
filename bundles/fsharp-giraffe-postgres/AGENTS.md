# Stack : F# (.NET 9) + Giraffe + Npgsql + PostgreSQL 16

Lis d'abord `specs/` (contrat + étapes atteintes). L'appli sert sur :3000 (Kestrel via ASP.NET Core, `ASPNETCORE_URLS`), `DATABASE_URL` contient une chaîne de connexion Npgsql (lue dans `Db.fs`).

## Conventions
- Fichiers F# dans l'ordre de compilation déclaré dans `App.fsproj` : `Db.fs` (source de données Npgsql et exécuteur de migrations), `Program.fs` (point d'entrée, doit rester le dernier). **Tout nouveau fichier `.fs` doit être ajouté à `App.fsproj` avant `Program.fs`**, et chaque fichier ne voit que ceux qui le précèdent.
- Routage Giraffe : `choose [ GET >=> route "/health" >=> json {| status = "ok" |} ]` dans `Program.fs` ; découpe en modules par fonctionnalité (un fichier par ressource : `Clients.fs`, `Quotes.fs`, ...) qui exposent des `HttpHandler`.
- Pas de shell .NET local : tout se construit et se vérifie dans le build Docker (`dotnet publish`).
- Migrations : fichiers SQL `migrations/NNNN_nom.sql`, numérotés à la main, appliqués une fois chacun au démarrage dans l'ordre (table `schema_migrations`), jamais destructifs. Le dossier est copié à côté de la DLL (déjà déclaré dans `App.fsproj`).
- API JSON sous `/api/...`. Sérialisation : `System.Text.Json` (celle de Giraffe par défaut), records et enregistrements anonymes. Authentification Bearer : `HttpHandler` écrit à la main lisant `Authorization` (table de jetons). Les erreurs respectent le contrat JSON : 400/401/403/404/409/422 (`setStatusCode 422 >=> json {| ... |}`).
- Pages `/login` et `/register` : `htmlString`, ou `GiraffeViewEngine` (déjà inclus dans Giraffe).
- Accès base : `NpgsqlDataSource` (`Db.dataSource`), requêtes SQL écrites à la main avec des paramètres nommés. Pas d'ORM.
- Montants en centimes (`int64`). Numérotation sans trou : transaction + `SELECT ... FOR UPDATE` sur un compteur par organisation.
- Tâches asynchrones (étape 7) : `BackgroundService` ou `task { }` dans le processus unique ; reprise après redémarrage à ta charge.

## Commandes
- `./verify.sh` : `dotnet restore` puis `dotnet publish -c Release` avec `TreatWarningsAsErrors` (un avertissement de compilation fait échouer). Pas de contrôle de format (pas de Fantomas). Code 0 = propre.
- `docker compose up -d --build` puis `curl localhost:3000/health`.
- Paquets : modifier `App.fsproj` (`PackageReference`).

## Pièges
- Indentation significative : les `|>` en tête de ligne sont alignés sur l'expression qu'ils prolongent.
- Valeur ignorée sans `|> ignore` = avertissement FS0020 = échec du build.
- Le nom de l'assembly est `App` (`App.dll`) : ne pas le renommer.
