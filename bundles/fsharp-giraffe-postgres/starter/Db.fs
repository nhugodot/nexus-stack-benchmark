module App.Db

open System
open System.IO
open Npgsql

let connectionString =
    match Environment.GetEnvironmentVariable "DATABASE_URL" with
    | null
    | "" -> "Host=db;Port=5432;Username=app;Password=app;Database=app"
    | value -> value

let dataSource: NpgsqlDataSource = NpgsqlDataSource.Create connectionString

/// Applique migrations/NNNN_nom.sql dans l'ordre, une fois chacun.
let runMigrations (dir: string) : unit =
    use conn = dataSource.OpenConnection()
    use tx = conn.BeginTransaction()

    let exec (sql: string) =
        use cmd = new NpgsqlCommand(sql, conn, tx)
        cmd.ExecuteNonQuery() |> ignore

    exec "SELECT pg_advisory_xact_lock(7001)"
    exec "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)"

    let applied =
        use cmd = new NpgsqlCommand("SELECT name FROM schema_migrations", conn, tx)
        use reader = cmd.ExecuteReader()
        [ while reader.Read() do
              yield reader.GetString 0 ]
        |> Set.ofList

    for path in Directory.GetFiles(dir, "*.sql") |> Array.sort do
        let name = Path.GetFileName path

        if not (applied.Contains name) then
            exec (File.ReadAllText path)
            use cmd = new NpgsqlCommand("INSERT INTO schema_migrations (name) VALUES (@n)", conn, tx)
            cmd.Parameters.AddWithValue("n", name) |> ignore
            cmd.ExecuteNonQuery() |> ignore

    tx.Commit()
