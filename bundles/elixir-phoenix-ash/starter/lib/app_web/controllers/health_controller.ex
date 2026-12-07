defmodule AppWeb.HealthController do
  use AppWeb, :controller

  def show(conn, _params) do
    Ecto.Adapters.SQL.query!(App.Repo, "select 1", [])
    json(conn, %{status: "ok"})
  end
end
