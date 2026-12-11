# Stack : Unison 2.0 (UCM 2.0.2) + Unison Cloud local (service HTTP, stockage Storage/OrderedTable) derrière nginx

Lis d'abord `specs/`. **Aucun `ucm` n'est installé dans ton espace de travail** : le code n'est compilé que dans le build Docker. Ton cycle de travail est donc : éditer `src/*.u` → `./verify.sh` (≈ 1 à 3 min, affiche la sortie d'UCM : erreurs de typage ou « BUILD OK ») → `docker compose up -d --build` → `curl localhost:3000/...`. Lis attentivement les messages d'erreur d'UCM (ils indiquent la ligne et le type attendu).

## Organisation
- `src/*.u` : tous les fichiers sont concaténés (ordre alphabétique) dans un seul scratch file Unison ; tu peux en ajouter. Les noms de définition doivent être uniques (préfixe-les : `app.xxx`, `quote.xxx`).
- `src/main.u` : point d'entrée `serveMain` (ne pas modifier sauf besoin réel) : crée la base `Database.named "nexus"`, l'assigne, déploie `app.handler db`.
- `src/app.u` : gestionnaire `app.handler` (routage `(méthode, segments du chemin)`) + aides `app.json`, `app.error`. Ajoute tes routes dans `app.route`.
- Le service tourne dans un « Unison Cloud local » (port 8080 sous `/h/<hash>/`) ; nginx sur :3000 retire ce préfixe. Les chemins reçus par le gestionnaire sont donc ceux de l'API (`/api/...`).
- Pas de service `db` : le stockage est interne à Unison Cloud (tables clé-valeur). **La persistance après `docker compose restart app` n'est pas garantie** dans cette configuration locale ; fais de ton mieux, indique ce que tu observes.

## Bibliothèques installées (noms accessibles directement dans le code)
`@unison/http` (HttpRequest, HttpResponse, Headers, Body, Method), `@unison/cloud` (Database, Storage, OrderedTable, Environment, Cloud), `@unison/json` (Json, Json.Decoder), `@unison/routes`, `@unison/base` (Text, Nat, List, Map, Optional, Uuid, Instant, crypto, Random, URI).

## Aide-mémoire d'API (signatures vérifiées dans UCM 2.0.2)
- Requête : `HttpRequest.method : HttpRequest -> Method`, `Method.toText` (« GET », « POST »…), `HttpRequest.uri : HttpRequest -> URI`, `URI.path : URI -> Path`, `Path.segments : Path -> [Text]`, `HttpRequest.headers`, `Headers.getValues : Text -> Headers -> [Text]` (nom d'en-tête en minuscules à vérifier), `Headers.requireHeader`, `HttpRequest.body : HttpRequest -> Body`, `Body.toBytes : Body -> Bytes`, `Text.fromUtf8 : Bytes ->{Exception} Text`, `Text.toUtf8`.
- Requête, paramètres d'URL : `URI.query` (type `URI.Query`, `Query.getParam : Text -> URI.Query -> [Text]`, `Query.toMap`).
- Réponse : `HttpResponse.ok : Body -> HttpResponse`, `HttpResponse.notFound`, `badRequest`, `noContent`, `error`, `HttpResponse.status.set : Status -> HttpResponse -> HttpResponse`, `HttpResponse.Status.Status : Nat -> Text -> Status`, `HttpResponse.addHeader : Text -> Text -> HttpResponse -> HttpResponse`, `Body.fromText`. Voir `app.json` / `app.error` dans `src/app.u`.
- JSON, écriture : `Json.object : [(Text, Json)] -> Json`, `Json.text`, `Json.nat : Nat -> Json`, `Json.int`, `Json.float`, `Json.boolean`, `Json.array : [Json] -> Json`, `Json.null`, `Json.toText : Json -> Text`.
- JSON, lecture : `Json.fromText : Text ->{Exception} Json` ; décodeurs `Decoder.run : '{g, Decoder} t -> Text ->{g, Exception} t` (aussi `tryRun` qui renvoie `Either DecodingFailure t`), briques `Decoder.text`, `nat`, `int`, `float`, `boolean`, `object`, `array`, `optional`, `value`, etc. (`ls lib.unison_json_1_4_2.Decoder` n'est pas disponible ici : procède par essais, UCM te corrige).
- Stockage (dans `app.handler`, `db : Database` est fourni par la fermeture ; les effets autorisés sont ceux de la signature de `app.handler`) :
  - `OrderedTable.named : Database -> Text -> (k -> k -> Ordering) -> OrderedTable k v`, ex. `OrderedTable.named db "clients" Universal.compare` (table triée, parcourable).
  - `OrderedTable.write : OrderedTable k v -> k -> v ->{Remote} ()`, `OrderedTable.tryRead : OrderedTable k v -> k ->{Remote} Optional v`, `OrderedTable.delete`, `OrderedTable.toStream : OrderedTable k v -> '{Remote, Stream (k, v)} ()` (à collecter avec `Stream.toList`), `OrderedTable.from`, `rangeClosed`, `min`, `max`.
  - Transactions multi-tables : `Storage.transact db do ...` avec `OrderedTable.write.tx`, `OrderedTable.tryRead.tx`, `OrderedTable.delete.tx` (ou, pour `Storage.Table`, `Storage.Transaction.read`, `Transaction.write.tx`, `Transaction.tryRead.tx`, `Transaction.delete.tx`).
  - Tables simples : `Storage.Table.Table : Text -> Table k v` puis `Storage.write db table k v`, `Storage.tryRead db table k`.
  - Stocke des valeurs `Text` (JSON sérialisé) ou des types Unison ; les clés `Text` conviennent.
- Texte et nombres : `Text.split : Char -> Text -> [Text]`, `Text.join : Text -> [Text] -> Text`, `Text.trim`, `Text.isEmpty`, `Text.contains`, `Text.toLowercase`, `Nat.fromText : Text -> Optional Nat`, `Int.fromText`, `Float.fromText`, `Nat.toText`, `Optional.getOrElse`, `List.map`, `List.sortBy`, `Map.get : k -> Map k v -> Optional v`.
- Identifiants et temps : `Uuid.newv4 : '{Random} Uuid`, `Random.bytes : Nat ->{Random} Bytes`, `Random.natIn`, `Instant.now : '{IO, Exception} Instant` (indisponible dans le gestionnaire HTTP : pas d'effet IO), `Instant.toText`.
- Cryptographie : `crypto.hmac : HashAlgorithm -> Bytes -> a -> Bytes` (clé puis donnée), `HashAlgorithm.Sha2_256`, `crypto.hash`, `Bytes.toBase16.text` n'est pas dans ton espace ; utilise un petit encodeur à la main si besoin.
- Mots de passe : pas de bcrypt disponible ; salage + `crypto.hash`/`hmac` Sha2_256 suffit pour ce banc d'essai.

## Pièges
- Unison est typé avec effets (« abilities ») : une fonction qui lit/écrit en base doit déclarer `{Remote}`, `{Storage}`, `{Exception}`, `{Random}`… ; copie la liste d'effets de la signature de `app.handler` pour tes fonctions de routage.
- Indentation significative (comme Haskell/Python) ; `match … with` ; les chaînes JSON se construisent avec `Json.*`, pas à la main.
- Chaque `./verify.sh` recompile tout (≈ 11 s de compilation + démarrage du build Docker) : regroupe tes changements.
- Les tests ne tournent pas dans ton espace ; teste avec `curl` après `docker compose up -d --build` (le premier démarrage prend 10–30 s, attends `/health`).
