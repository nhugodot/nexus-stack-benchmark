module App.Program

open System
open System.IO
open Microsoft.AspNetCore.Builder
open Microsoft.Extensions.DependencyInjection
open Giraffe

let webApp: HttpHandler = choose [ GET >=> route "/health" >=> json {| status = "ok" |} ]

[<EntryPoint>]
let main args =
    Db.runMigrations (Path.Combine(AppContext.BaseDirectory, "migrations"))
    let builder = WebApplication.CreateBuilder(args)
    builder.Services.AddGiraffe() |> ignore
    let app = builder.Build()
    app.UseGiraffe webApp
    app.Run()
    0
