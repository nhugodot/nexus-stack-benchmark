import gleam/dynamic/decode
import gleam/list
import gleam/result
import gleam/string
import pog
import simplifile

/// Applies priv/migrations/*.sql in name order, once each (tracked in schema_migrations).
/// A file may hold several statements separated by ";" (split naively: no ";" inside bodies).
pub fn run(db: pog.Connection, dir: String) -> Nil {
  let assert Ok(_) =
    pog.query(
      "create table if not exists schema_migrations (name text primary key)",
    )
    |> pog.execute(on: db)
  let assert Ok(files) = simplifile.read_directory(dir)
  files
  |> list.filter(string.ends_with(_, ".sql"))
  |> list.sort(string.compare)
  |> list.each(apply(db, dir, _))
}

fn apply(db: pog.Connection, dir: String, name: String) -> Nil {
  let assert Ok(done) =
    pog.query("select count(*)::int from schema_migrations where name = $1")
    |> pog.parameter(pog.text(name))
    |> pog.returning({
      use n <- decode.field(0, decode.int)
      decode.success(n)
    })
    |> pog.execute(on: db)
  case done.rows {
    [0] -> {
      let assert Ok(sql) = simplifile.read(dir <> "/" <> name)
      let statements =
        sql
        |> string.split(";")
        |> list.map(string.trim)
        |> list.filter(fn(s) { s != "" })
      let assert Ok(_) =
        pog.transaction(db, fn(conn) {
          use _ <- result.try(
            list.try_each(statements, fn(s) {
              pog.query(s)
              |> pog.execute(on: conn)
              |> result.map(fn(_) { Nil })
              |> result.map_error(fn(_) { "migration failed: " <> name })
            }),
          )
          pog.query("insert into schema_migrations (name) values ($1)")
          |> pog.parameter(pog.text(name))
          |> pog.execute(on: conn)
          |> result.map(fn(_) { Nil })
          |> result.map_error(fn(_) { "recording migration failed: " <> name })
        })
      Nil
    }
    _ -> Nil
  }
}
