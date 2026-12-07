import app/migrate
import envoy
import gleam/erlang/process
import gleam/int
import gleam/result
import mist
import pog
import wisp.{type Request, type Response}
import wisp/wisp_mist

pub type Context {
  Context(db: pog.Connection)
}

pub fn main() -> Nil {
  wisp.configure_logger()
  let secret =
    envoy.get("SECRET_KEY_BASE")
    |> result.unwrap("benchmark-only-secret-key-base")
  let port = envoy.get("PORT") |> result.try(int.parse) |> result.unwrap(3000)
  let assert Ok(url) = envoy.get("DATABASE_URL")
  let pool_name = process.new_name("db_pool")
  let assert Ok(config) = pog.url_config(pool_name, url)
  let assert Ok(started) = pog.start(config)
  let ctx = Context(db: started.data)
  migrate.run(ctx.db, "priv/migrations")

  let assert Ok(_) =
    wisp_mist.handler(handle_request(_, ctx), secret)
    |> mist.new
    |> mist.bind("0.0.0.0")
    |> mist.port(port)
    |> mist.start
  process.sleep_forever()
}

pub fn handle_request(req: Request, ctx: Context) -> Response {
  case wisp.path_segments(req) {
    ["health"] -> health(ctx)
    _ -> wisp.not_found()
  }
}

fn health(ctx: Context) -> Response {
  case pog.query("select 1") |> pog.execute(on: ctx.db) {
    Ok(_) -> wisp.json_response("{\"status\":\"ok\"}", 200)
    Error(_) -> wisp.json_response("{\"status\":\"db_down\"}", 503)
  }
}
